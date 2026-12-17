// Cycle Chart: serves the app (static assets) and a tiny sync store at /cyclechart/api/sync/<id>.
// The phone encrypts the whole chart with a key made from the sync code (AES-GCM) before sending it, and names it by a
// separate hash of the code. So the server stores only unreadable bytes under an id it can't turn back into the code.
//   GET    /cyclechart/api/sync/<id>   → { data, rev }  or 404
//   PUT    /cyclechart/api/sync/<id>   { data, rev }  → { rev }   rev must match the stored one (0 = create); else 409 { data, rev }
//   DELETE /cyclechart/api/sync/<id>   → { ok }   erase it ("stop syncing and erase")
// Rows not updated for 2 years are deleted by the nightly cron. Nothing is logged.
const DAY = 86_400_000, HOUR = 3_600_000, MAX = 1_000_000, KEEP_DAYS = 730;
const LIMITS = { read: 600, write: 600 }; // per address per hour

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function tooMany(env, request, kind, now) {
  const win = Math.floor(now / HOUR), ip = request.headers.get("cf-connecting-ip") || "unknown";
  const row = await env.SYNC.prepare("INSERT INTO hits (k, n, win) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(`${kind}:${(await sha256(ip)).slice(0, 24)}:${win}`, win).first();
  return (row?.n ?? 1) > LIMITS[kind];
}

export async function syncApi(request, env, id, now = Date.now()) {
  if (!/^[0-9a-f]{64}$/.test(id)) return json({ error: "not found" }, 404);
  const m = request.method;
  if (!["GET", "PUT", "DELETE"].includes(m)) return json({ error: "not allowed" }, 405);
  if (await tooMany(env, request, m === "GET" ? "read" : "write", now)) return json({ error: "Too many tries. Please wait a little." }, 429);
  const load = () => env.SYNC.prepare("SELECT data, rev FROM charts WHERE id = ?").bind(id).first();

  if (m === "GET") { const r = await load(); return r ? json({ data: r.data, rev: r.rev }) : json({ error: "That sync code wasn't found." }, 404); }
  if (m === "DELETE") { await env.SYNC.prepare("DELETE FROM charts WHERE id = ?").bind(id).run(); return json({ ok: true }); }

  const text = await request.text();
  if (text.length > MAX) return json({ error: "Too big to sync." }, 413);
  let body; try { body = JSON.parse(text); } catch { return json({ error: "bad request" }, 400); }
  if (typeof body?.data !== "string" || !Number.isInteger(body.rev) || body.rev < 0) return json({ error: "bad request" }, 400);
  const r = body.rev === 0
    ? await env.SYNC.prepare("INSERT OR IGNORE INTO charts (id, data, rev, updated) VALUES (?, ?, 1, ?)").bind(id, body.data, now).run()
    : await env.SYNC.prepare("UPDATE charts SET data = ?, rev = rev + 1, updated = ? WHERE id = ? AND rev = ?").bind(body.data, now, id, body.rev).run();
  if (r.meta?.changes) return json({ rev: body.rev + 1 });
  const cur = await load();
  return cur ? json({ data: cur.data, rev: cur.rev }, 409) : json({ error: "That sync code wasn't found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/cyclechart\/api\/sync\/([^/]+)$/);
    if (m) return syncApi(request, env, m[1]);
    if (url.pathname.startsWith("/cyclechart/api/")) return json({ error: "not found" }, 404);
    return env.ASSETS.fetch(request);
  },
  async scheduled(_event, env) {
    const now = Date.now();
    await env.SYNC.prepare("DELETE FROM charts WHERE updated < ?").bind(now - KEEP_DAYS * DAY).run();
    await env.SYNC.prepare("DELETE FROM hits WHERE win < ?").bind(Math.floor(now / HOUR) - 2).run();
  },
};
