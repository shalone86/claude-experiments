package io.github.shalone86.threefeed;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;

/**
 * Three Feed: a thin WebView shell.
 *
 * The feed UI lives in assets/web (HTML, CSS, JS). It is served from
 * https://appassets.androidplatform.net/ so it has a normal web origin
 * (localStorage works). Two extra paths are answered here in Java:
 *   /proxy?u=URL  fetches a feed on the phone (no browser CORS limits)
 *   /img?u=URL    fetches a picture, shrinks it and keeps it on disk (offline)
 * Every other link opens in the phone's browser.
 */
public class MainActivity extends Activity {

    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html";
    static final String UA = "android:io.github.shalone86.threefeed:v1.0 (personal feed reader)";
    static final int BG = 0xFF0A0C11;

    static final int FEED_MAX = 4 * 1024 * 1024;      // biggest feed we read
    static final int PAGE_HEAD_MAX = 384 * 1024;      // enough of a page to find og:image
    static final int IMG_MAX = 15 * 1024 * 1024;      // biggest picture we download
    static final int IMG_WIDTH = 1080;                // thumbnails are shrunk to this width
    static final long CACHE_MAX = 150L * 1024 * 1024; // picture cache limit
    static final long CACHE_TRIM_TO = 100L * 1024 * 1024;
    static final long CACHE_DAYS = 30;

    WebView web;
    File imgDir;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.setStatusBarColor(BG);
        w.setNavigationBarColor(BG);

        imgDir = new File(getCacheDir(), "img");
        imgDir.mkdirs();
        trimCacheLater();

        web = new WebView(this);
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " ThreeFeed/1.0");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient()); // lets the page show confirm() boxes
        setContentView(web);

        if (saved == null || web.restoreState(saved) == null) {
            web.loadUrl(HOME);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.evaluateJavascript("window.__pause && window.__pause()", null);
            web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.__resume && window.__resume()", null);
        }
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        // The page closes its own panels first; it answers "true" when it handled Back.
        web.evaluateJavascript("String(!!(window.__back && window.__back()))",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String v) {
                        if (v == null || !v.contains("true")) leave();
                    }
                });
    }

    void leave() {
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ---------------------------------------------------------------- WebView

    class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            Uri u = Uri.parse(url);
            if (HOST.equals(u.getHost())) return false;
            String scheme = u.getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, u);
                    i.addCategory(Intent.CATEGORY_BROWSABLE);
                    startActivity(i);
                } catch (Exception ignored) {
                    // No browser installed: nothing to do.
                }
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            if (!"GET".equalsIgnoreCase(req.getMethod())) return text(405, "Method not allowed");
            String path = u.getPath() == null ? "/" : u.getPath();
            try {
                if ("/proxy".equals(path)) return proxyFeed(u.getQueryParameter("u"), "1".equals(u.getQueryParameter("head")));
                if ("/img".equals(path)) return proxyImage(u.getQueryParameter("u"));
                return asset(path);
            } catch (Exception e) {
                return text(502, String.valueOf(e.getMessage()));
            }
        }
    }

    // ---------------------------------------------------------------- assets

    WebResourceResponse asset(String path) {
        if (path.equals("/") || path.isEmpty()) path = "/index.html";
        String name = path.substring(1);
        if (name.contains("..")) return text(404, "Not found");
        try {
            InputStream in = getAssets().open("web/" + name);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime(name), "utf-8", 200, "OK", h, in);
        } catch (IOException e) {
            return text(404, "Not found");
        }
    }

    static String mime(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".html")) return "text/html";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".js")) return "text/javascript";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    // ---------------------------------------------------------------- feeds

    WebResourceResponse proxyFeed(String url, boolean headOnly) throws IOException {
        if (!isHttps(url)) return text(400, "Only https feeds");
        HttpURLConnection c = open(url, "application/rss+xml, application/atom+xml, application/json, text/xml, text/html;q=0.8, */*;q=0.5");
        try {
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) {
                return text(502, "HTTP " + code);
            }
            byte[] body = readAll(c.getInputStream(), headOnly ? PAGE_HEAD_MAX : FEED_MAX, headOnly);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-store");
            h.put("X-Final-Url", c.getURL().toString());
            return new WebResourceResponse("text/plain", "utf-8", 200, "OK", h, new ByteArrayInputStream(body));
        } finally {
            c.disconnect();
        }
    }

    // ---------------------------------------------------------------- pictures

    WebResourceResponse proxyImage(String url) throws Exception {
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) return text(400, "Bad picture");
        File f = new File(imgDir, sha1(url));
        if (f.length() > 0) {
            f.setLastModified(System.currentTimeMillis());
            return image(f);
        }
        // Plain http pictures are fetched over https only.
        if (url.startsWith("http://")) url = "https://" + url.substring(7);
        HttpURLConnection c = open(url, "image/webp,image/*;q=0.9,*/*;q=0.5");
        byte[] raw;
        try {
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) return text(502, "HTTP " + code);
            raw = readAll(c.getInputStream(), IMG_MAX, false);
        } finally {
            c.disconnect();
        }

        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (o.outWidth <= 0 || o.outHeight <= 0) return text(415, "Not a picture");
        int sample = 1;
        while (o.outWidth / (sample * 2) >= IMG_WIDTH) sample *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = sample;
        Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (b == null) return text(415, "Not a picture");
        if (b.getWidth() > IMG_WIDTH) {
            int h = Math.max(1, Math.round(b.getHeight() * (IMG_WIDTH / (float) b.getWidth())));
            Bitmap scaled = Bitmap.createScaledBitmap(b, IMG_WIDTH, h, true);
            if (scaled != b) b.recycle();
            b = scaled;
        }
        File tmp = new File(imgDir, f.getName() + "." + Thread.currentThread().getId() + ".tmp");
        FileOutputStream out = new FileOutputStream(tmp);
        try {
            b.compress(Bitmap.CompressFormat.WEBP, 80, out);
        } finally {
            out.close();
            b.recycle();
        }
        if (!tmp.renameTo(f)) {
            tmp.delete();
        }
        if (f.length() > 0) return image(f);
        return text(500, "Could not keep picture");
    }

    WebResourceResponse image(File f) throws IOException {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "max-age=31536000");
        return new WebResourceResponse("image/webp", null, 200, "OK", h, new FileInputStream(f));
    }

    void trimCacheLater() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File[] files = imgDir.listFiles();
                    if (files == null) return;
                    long now = System.currentTimeMillis();
                    long cutoff = now - CACHE_DAYS * 24L * 3600L * 1000L;
                    long total = 0;
                    for (File f : files) {
                        if (f.getName().endsWith(".tmp") || f.lastModified() < cutoff) f.delete();
                        else total += f.length();
                    }
                    if (total <= CACHE_MAX) return;
                    files = imgDir.listFiles();
                    if (files == null) return;
                    Arrays.sort(files, new Comparator<File>() {
                        @Override
                        public int compare(File a, File b) {
                            return Long.compare(a.lastModified(), b.lastModified());
                        }
                    });
                    for (File f : files) {
                        if (total <= CACHE_TRIM_TO) break;
                        total -= f.length();
                        f.delete();
                    }
                } catch (Exception ignored) {
                }
            }
        }, "cache-trim").start();
    }

    // ---------------------------------------------------------------- helpers

    static boolean isHttps(String url) {
        return url != null && url.startsWith("https://") && url.length() < 2048;
    }

    static HttpURLConnection open(String url, String accept) throws IOException {
        // Follow redirects by hand so an https link can never be sent to plain http.
        for (int hop = 0; hop < 5; hop++) {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", accept);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new IOException("Redirect without a place to go");
                String next = new URL(new URL(url), loc).toString();
                if (!next.startsWith("https://")) throw new IOException("Redirect to plain http refused");
                url = next;
                continue;
            }
            return c;
        }
        throw new IOException("Too many redirects");
    }

    static byte[] readAll(InputStream in, int max, boolean truncate) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                if (out.size() + n > max) {
                    if (truncate) {
                        out.write(buf, 0, Math.max(0, max - out.size()));
                        break;
                    }
                    throw new IOException("Too big");
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    static String sha1(String s) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        byte[] d = md.digest(s.getBytes("UTF-8"));
        StringBuilder sb = new StringBuilder();
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    static WebResourceResponse text(int code, String msg) {
        byte[] b;
        try {
            b = (msg == null ? "" : msg).getBytes("UTF-8");
        } catch (Exception e) {
            b = new byte[0];
        }
        String reason = code == 200 ? "OK" : code == 404 ? "Not Found" : code == 400 ? "Bad Request" : "Error";
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", code, reason, h, new ByteArrayInputStream(b));
    }
}
