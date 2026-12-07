"""Unicast DNS responder for the PhotoBooth hotspot (192.168.137.1:53).

Why this exists: Android (and other) phones on the Windows Mobile Hotspot send
``print.local`` as a normal unicast DNS query to the hotspot gateway, where the
Windows ICS DNS proxy (SharedAccess / ipnathlp.dll) answers it. ICS strips the
``.local`` suffix and answers with records owned by ``print.`` instead of
``print.local.`` (TTL 0), so the phone's resolver throws the answer away as not
matching its question and the page never loads.

ICS binds the wildcard ``0.0.0.0:53``. Windows delivers datagrams to the most
specific bound socket, so binding ``192.168.137.1:53`` here takes over the
queries that hotspot clients send to the gateway, while ICS keeps doing DHCP.
We answer the booth's own names directly and resolve every other A/AAAA name
through Windows' own resolver (the same thing ICS did), so phones still get
internet when the PC has an upstream connection.
"""

from __future__ import annotations

import logging
import socket
import struct
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from mdns_responder import decode_dns_name

logger = logging.getLogger(__name__)

HOTSPOT_IP = "192.168.137.1"
DNS_PORT = 53
TYPE_A = 1
TYPE_AAAA = 28
TYPE_ANY = 255
CLASS_IN = 1
RCODE_NOERROR = 0
RCODE_SERVFAIL = 2
RCODE_NXDOMAIN = 3
LOCAL_TTL = 60
FORWARD_TTL = 30


def booth_names(mdns_host: str | None) -> set[str]:
    """Names the booth answers itself: print.local, print, print.mshome.net."""
    names: set[str] = set()
    host = (mdns_host or "").strip().rstrip(".").lower()
    if host:
        names.add(host)
        label = host.split(".", 1)[0]
        names.add(label)
        names.add(f"{label}.mshome.net")
    return names


def parse_query(packet: bytes) -> tuple[int, int, str, int, int, bytes] | None:
    """Return (txid, flags, qname, qtype, qclass, raw_question) or None if not a plain query."""
    if len(packet) < 12:
        return None
    txid, flags, qdcount = struct.unpack_from("!HHH", packet, 0)
    if flags & 0x8000 or (flags >> 11) & 0xF != 0 or qdcount < 1:
        return None
    try:
        qname, end = decode_dns_name(packet, 12)
    except ValueError:
        return None
    if end + 4 > len(packet):
        return None
    qtype, qclass = struct.unpack_from("!HH", packet, end)
    return txid, flags, qname, qtype, qclass, packet[12 : end + 4]


def build_response(
    txid: int,
    query_flags: int,
    raw_question: bytes,
    *,
    answers: list[tuple[int, bytes]] | None = None,
    rcode: int = RCODE_NOERROR,
    ttl: int = LOCAL_TTL,
    authoritative: bool = False,
) -> bytes:
    """Build a response that echoes the question verbatim and owns answers by that exact name.

    Each answer is (rrtype, rdata). Answer names are a pointer to the question
    name (offset 12), so they always match what the client asked.
    """
    answers = answers or []
    flags = 0x8000 | 0x0080 | (query_flags & 0x0100) | (rcode & 0xF)
    if authoritative:
        flags |= 0x0400
    header = struct.pack("!HHHHHH", txid, flags, 1, len(answers), 0, 0)
    body = b"".join(
        b"\xc0\x0c" + struct.pack("!HHIH", rrtype, CLASS_IN, ttl, len(rdata)) + rdata
        for rrtype, rdata in answers
    )
    return header + raw_question + body


def resolve_via_system(qname: str, qtype: int) -> tuple[int, list[tuple[int, bytes]]]:
    """Resolve A/AAAA through Windows' resolver. Returns (rcode, answers)."""
    family = socket.AF_INET if qtype == TYPE_A else socket.AF_INET6
    try:
        infos = socket.getaddrinfo(qname, None, family, socket.SOCK_STREAM)
    except socket.gaierror as exc:
        if getattr(exc, "errno", None) in (getattr(socket, "EAI_AGAIN", -3), 11002):
            return RCODE_SERVFAIL, []
        return RCODE_NXDOMAIN, []
    except (UnicodeError, OSError):
        return RCODE_SERVFAIL, []
    out: list[tuple[int, bytes]] = []
    seen: set[bytes] = set()
    for info in infos:
        addr = info[4][0].split("%", 1)[0]
        try:
            raw = socket.inet_pton(family, addr)
        except OSError:
            continue
        if family == socket.AF_INET6 and raw[:2] == b"\xfe\x80":
            continue  # link-local is useless to a hotspot client
        if raw not in seen:
            seen.add(raw)
            out.append((qtype, raw))
    return RCODE_NOERROR, out


class HotspotDnsResponder:
    """Background UDP DNS server bound to the hotspot gateway address."""

    def __init__(
        self,
        names: set[str],
        *,
        bind_ip: str = HOTSPOT_IP,
        answer_ip: str = HOTSPOT_IP,
        port: int = DNS_PORT,
        resolver=resolve_via_system,
    ) -> None:
        self.names = {n.lower() for n in names}
        self.bind_ip = bind_ip
        self.answer_ip = answer_ip
        self.port = port
        self._resolver = resolver
        self._sock: socket.socket | None = None
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._pool = ThreadPoolExecutor(max_workers=6, thread_name_prefix="dns")

    def answer(self, packet: bytes) -> bytes | None:
        """Compute the reply for one query packet (synchronous; used by tests too)."""
        parsed = parse_query(packet)
        if parsed is None:
            return None
        txid, flags, qname, qtype, qclass, raw_q = parsed
        name = qname.rstrip(".").lower()
        if name in self.names:
            answers: list[tuple[int, bytes]] = []
            if qtype in (TYPE_A, TYPE_ANY) and qclass in (CLASS_IN, TYPE_ANY):
                answers.append((TYPE_A, socket.inet_aton(self.answer_ip)))
            return build_response(txid, flags, raw_q, answers=answers, authoritative=True)
        if qtype in (TYPE_A, TYPE_AAAA) and qclass == CLASS_IN:
            rcode, answers = self._resolver(name, qtype)
            return build_response(txid, flags, raw_q, answers=answers, rcode=rcode, ttl=FORWARD_TTL)
        # HTTPS/SVCB (65), TXT, etc.: say "no such record" so clients fall back to A/AAAA quickly.
        return build_response(txid, flags, raw_q)

    def _reply(self, packet: bytes, peer: tuple[str, int]) -> None:
        try:
            resp = self.answer(packet)
            sock = self._sock
            if resp and sock is not None:
                sock.sendto(resp, peer)
                parsed = parse_query(packet)
                if parsed and parsed[2].rstrip(".").lower() in self.names:
                    logger.info("DNS %s (qtype=%d) from %s -> %s", parsed[2], parsed[3], peer[0], self.answer_ip)
        except Exception as exc:  # never let one bad packet kill the server
            logger.debug("DNS reply to %s failed: %s", peer, exc)

    def _bind(self) -> socket.socket:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.bind((self.bind_ip, self.port))
        sock.settimeout(1.0)
        return sock

    def _serve_loop(self) -> None:
        warned = False
        while not self._stop.is_set():
            if self._sock is None:
                try:
                    self._sock = self._bind()
                    logger.info("Hotspot DNS listening on %s:%d for %s", self.bind_ip, self.port, sorted(self.names))
                    warned = False
                except OSError as exc:
                    if not warned:
                        logger.info("Hotspot DNS waiting for %s:%d (%s); retrying", self.bind_ip, self.port, exc)
                        warned = True
                    self._stop.wait(5)
                    continue
            try:
                data, peer = self._sock.recvfrom(4096)
            except socket.timeout:
                continue
            except OSError as exc:
                # Hotspot adapter went away (stopped/restarted): rebind when it returns.
                if self._stop.is_set():
                    break
                logger.info("Hotspot DNS socket error (%s); rebinding", exc)
                try:
                    self._sock.close()
                except OSError:
                    pass
                self._sock = None
                time.sleep(1)
                continue
            self._pool.submit(self._reply, data, peer)

    def start(self) -> None:
        if self._thread is not None:
            return
        self._thread = threading.Thread(target=self._serve_loop, name="hotspot-dns", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread is not None:
            self._thread.join(timeout=3)
        if self._sock is not None:
            try:
                self._sock.close()
            except OSError:
                pass
            self._sock = None
        self._pool.shutdown(wait=False)
