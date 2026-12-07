from __future__ import annotations

import ipaddress
import logging
import socket
import struct
import threading
import time
from typing import Callable
from urllib.parse import urlparse

from config import detect_local_ips

logger = logging.getLogger(__name__)

MDNS_GROUP = "224.0.0.251"
MDNS_PORT = 5353
DNS_TYPE_A = 1
DNS_TYPE_AAAA = 28
DNS_TYPE_ANY = 255
DNS_CLASS_IN = 0x0001
DNS_CLASS_IN_FLUSH = 0x8001


def extract_mdns_hostname(host_url: str) -> str | None:
    """Return normalized lowercase .local hostname from host_url, or None."""
    raw = str(host_url or "").strip()
    if not raw:
        return None
    if "://" not in raw:
        raw = f"http://{raw}"
    parsed = urlparse(raw)
    host = (parsed.hostname or "").strip().rstrip(".").lower()
    if not host or host == "local" or not host.endswith(".local"):
        return None
    return host


def _is_usable_ipv4(ip: str) -> bool:
    try:
        addr = ipaddress.IPv4Address(ip)
    except ValueError:
        return False
    return not addr.is_loopback and not addr.is_link_local and not addr.is_multicast


def select_reply_ip(peer_ip: str, local_ips: list[str]) -> str | None:
    """Pick the best local IPv4 address for replying to peer_ip."""
    usable: list[str] = []
    seen: set[str] = set()
    for raw in local_ips:
        if raw not in seen and _is_usable_ipv4(raw):
            seen.add(raw)
            usable.append(raw)
    if not usable:
        return None

    try:
        peer_addr = ipaddress.IPv4Address(peer_ip)
    except ValueError:
        peer_addr = None

    if peer_addr is not None and not peer_addr.is_loopback:
        peer_net = ipaddress.IPv4Network(f"{peer_addr}/24", strict=False)
        for ip in usable:
            if ipaddress.IPv4Address(ip) in peer_net:
                return ip

    if "192.168.137.1" in usable:
        return "192.168.137.1"

    for ip in usable:
        if ip != "10.99.99.1":
            return ip

    return usable[0]


def encode_dns_name(name: str) -> bytes:
    """Encode a dotted DNS domain name into wire-format length-prefixed labels."""
    cleaned = name.strip().strip(".")
    if not cleaned:
        raise ValueError("DNS name cannot be empty")
    parts: list[bytes] = []
    for label in cleaned.split("."):
        encoded = label.encode("ascii")
        if not encoded or len(encoded) > 63:
            raise ValueError(f"Invalid DNS label {label!r} in {name!r}")
        parts.append(bytes([len(encoded)]) + encoded)
    return b"".join(parts) + b"\x00"


def decode_dns_name(packet: bytes, offset: int) -> tuple[str, int]:
    """Decode a wire-format DNS name (including RFC 1035 pointers) safely."""
    labels: list[str] = []
    cur = offset
    next_offset: int | None = None
    visited: set[int] = set()
    pkt_len = len(packet)

    for _ in range(64):
        if cur in visited or cur < 0 or cur >= pkt_len:
            raise ValueError("Malformed DNS name pointer or offset")
        visited.add(cur)
        length = packet[cur]
        if length == 0:
            if next_offset is None:
                next_offset = cur + 1
            return ".".join(labels), next_offset
        if (length & 0xC0) == 0xC0:
            if cur + 1 >= pkt_len:
                raise ValueError("Truncated DNS compression pointer")
            if next_offset is None:
                next_offset = cur + 2
            cur = ((length & 0x3F) << 8) | packet[cur + 1]
            continue
        if length & 0xC0:
            raise ValueError("Unsupported DNS label type")
        end = cur + 1 + length
        if end > pkt_len:
            raise ValueError("Truncated DNS label")
        labels.append(packet[cur + 1 : end].decode("ascii", errors="replace"))
        cur = end

    raise ValueError("Excessive DNS compression jumps")


def parse_mdns_queries(packet: bytes) -> tuple[int, list[tuple[str, int, int]]]:
    """Parse a DNS packet; return (txid, queries) for query packets only."""
    if len(packet) < 12:
        return 0, []
    txid, flags, qdcount, _an, _ns, _ar = struct.unpack_from("!HHHHHH", packet, 0)
    if flags & 0x8000:
        return txid, []

    queries: list[tuple[str, int, int]] = []
    offset = 12
    pkt_len = len(packet)
    for _ in range(qdcount):
        try:
            qname, offset = decode_dns_name(packet, offset)
        except ValueError:
            break
        if offset + 4 > pkt_len:
            break
        qtype, qclass = struct.unpack_from("!HH", packet, offset)
        offset += 4
        queries.append((qname.rstrip(".").lower(), qtype, qclass))
    return txid, queries


def build_mdns_a_response(
    hostname: str,
    ipv4: str,
    *,
    txid: int = 0,
    ttl: int = 120,
    include_question: bool = False,
    qtype: int = DNS_TYPE_A,
    cache_flush: bool = True,
) -> bytes:
    """Build an authoritative RFC 6762 mDNS A-record response packet."""
    wire_name = encode_dns_name(hostname)
    qdcount = 1 if include_question else 0
    header = struct.pack("!HHHHHH", txid & 0xFFFF, 0x8400, qdcount, 1, 0, 0)
    question = wire_name + struct.pack("!HH", qtype, DNS_CLASS_IN) if include_question else b""
    rr_class = DNS_CLASS_IN_FLUSH if cache_flush else DNS_CLASS_IN
    rdata = socket.inet_aton(ipv4)
    answer = wire_name + struct.pack("!HHIH", DNS_TYPE_A, rr_class, ttl, len(rdata)) + rdata
    return header + question + answer


class MdnsResponder:
    """Lightweight RFC 6762 mDNS A-record responder running on UDP 5353."""

    def __init__(
        self,
        hostname: str,
        ip_provider: Callable[[], list[str]] | None = None,
        ttl: int = 120,
    ) -> None:
        self.hostname = hostname.strip().rstrip(".").lower()
        self._ip_provider = ip_provider or detect_local_ips
        self._ttl = max(10, int(ttl))
        self._sock: socket.socket | None = None
        self._joined_ips: set[str] = set()
        self._recent_client_logs: dict[tuple[str, int], float] = {}
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None

    def _create_socket(self) -> socket.socket:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM, socket.IPPROTO_UDP)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if hasattr(socket, "SO_REUSEPORT"):
            try:
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
            except OSError:
                pass
        sock.bind(("", MDNS_PORT))
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 255)
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_LOOP, 1)
        sock.settimeout(1.0)
        return sock

    def _send_multicast(self, src_ip: str, packet: bytes) -> None:
        if self._sock is None:
            return
        try:
            self._sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(src_ip))
            self._sock.sendto(packet, (MDNS_GROUP, MDNS_PORT))
        except OSError as exc:
            logger.debug("mDNS multicast send via %s failed: %s", src_ip, exc)

    def _refresh_memberships(self, announce_new: bool = True) -> list[str]:
        if self._sock is None:
            return []
        active_ips = [ip for ip in self._ip_provider() if _is_usable_ipv4(ip)]
        active_set = set(active_ips)
        self._joined_ips &= active_set

        newly_joined: list[str] = []
        for ip in active_ips:
            if ip in self._joined_ips:
                continue
            try:
                mreq = struct.pack("=4s4s", socket.inet_aton(MDNS_GROUP), socket.inet_aton(ip))
                self._sock.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, mreq)
                self._joined_ips.add(ip)
                newly_joined.append(ip)
            except OSError as exc:
                logger.debug("mDNS failed joining %s on %s: %s", MDNS_GROUP, ip, exc)

        if announce_new and newly_joined:
            for ip in newly_joined:
                pkt = build_mdns_a_response(self.hostname, ip, txid=0, ttl=self._ttl, cache_flush=True)
                self._send_multicast(ip, pkt)
            logger.info("mDNS joined & announced '%s' on: %s", self.hostname, ", ".join(newly_joined))
        return active_ips

    def _handle_packet(self, data: bytes, peer: tuple[str, int], local_ips: list[str]) -> None:
        txid, queries = parse_mdns_queries(data)
        if not queries:
            return
        matched = [
            q for q in queries if q[0] == self.hostname and q[1] in (DNS_TYPE_A, DNS_TYPE_AAAA, DNS_TYPE_ANY)
        ]
        if not matched:
            return

        peer_ip, peer_port = peer
        reply_ip = select_reply_ip(peer_ip, local_ips)
        if not reply_ip:
            return

        if peer_ip not in local_ips:
            now = time.monotonic()
            for _qn, qtype, _qc in matched:
                key = (peer_ip, qtype)
                last_log = self._recent_client_logs.get(key)
                if last_log is None or (now - last_log) >= 10.0:
                    self._recent_client_logs[key] = now
                    logger.info(
                        "mDNS query for '%s' (qtype=%d) from %s:%d -> replying %s",
                        self.hostname,
                        qtype,
                        peer_ip,
                        peer_port,
                        reply_ip,
                    )
            if len(self._recent_client_logs) > 256:
                cutoff = now - 60.0
                self._recent_client_logs = {
                    k: ts for k, ts in self._recent_client_logs.items() if ts >= cutoff
                }

        if peer_port != MDNS_PORT:
            first_qtype = matched[0][1]
            pkt = build_mdns_a_response(
                self.hostname,
                reply_ip,
                txid=txid,
                ttl=self._ttl,
                include_question=True,
                qtype=first_qtype,
                cache_flush=False,
            )
            if self._sock is not None:
                try:
                    self._sock.sendto(pkt, (peer_ip, peer_port))
                except OSError as exc:
                    logger.debug("mDNS legacy unicast reply to %s:%d failed: %s", peer_ip, peer_port, exc)
            return

        mcast_pkt = build_mdns_a_response(
            self.hostname,
            reply_ip,
            txid=0,
            ttl=self._ttl,
            include_question=False,
            cache_flush=True,
        )
        qu_requested = any((qclass & 0x8000) != 0 for _qn, _qt, qclass in matched)
        if qu_requested and self._sock is not None:
            try:
                self._sock.sendto(mcast_pkt, (peer_ip, MDNS_PORT))
            except OSError as exc:
                logger.debug("mDNS QU unicast reply to %s failed: %s", peer_ip, exc)
        self._send_multicast(reply_ip, mcast_pkt)

    def _serve_loop(self) -> None:
        last_refresh = time.monotonic()
        cached_ips = [ip for ip in self._ip_provider() if _is_usable_ipv4(ip)]

        while not self._stop_event.is_set() and self._sock is not None:
            now = time.monotonic()
            if now - last_refresh >= 5.0:
                cached_ips = self._refresh_memberships(announce_new=True)
                last_refresh = now

            try:
                data, peer = self._sock.recvfrom(4096)
            except socket.timeout:
                continue
            except OSError:
                if self._stop_event.is_set():
                    break
                time.sleep(0.25)
                continue

            if not cached_ips:
                cached_ips = self._refresh_memberships(announce_new=True)
            try:
                self._handle_packet(data, peer, cached_ips)
            except Exception as exc:  # noqa: BLE001
                logger.debug("mDNS query handling error from %s: %s", peer, exc)

    def start(self) -> bool:
        """Bind UDP 5353 and start the background responder thread."""
        if not self.hostname:
            return False
        if self._thread is not None and self._thread.is_alive():
            return True

        self._stop_event.clear()
        try:
            self._sock = self._create_socket()
        except OSError as exc:
            logger.warning("mDNS responder disabled (could not bind UDP 5353): %s", exc)
            self._sock = None
            return False

        self._refresh_memberships(announce_new=False)
        for ip in sorted(self._joined_ips):
            pkt = build_mdns_a_response(self.hostname, ip, txid=0, ttl=self._ttl, cache_flush=True)
            self._send_multicast(ip, pkt)

        joined_list = ", ".join(sorted(self._joined_ips)) if self._joined_ips else "none yet"
        logger.info("mDNS responder listening on UDP 5353 for '%s' (joined: %s)", self.hostname, joined_list)

        self._thread = threading.Thread(target=self._serve_loop, name="PhotoBooth-mDNS", daemon=True)
        self._thread.start()
        return True

    def stop(self) -> None:
        """Stop the background responder thread and close the UDP socket."""
        self._stop_event.set()
        sock = self._sock
        self._sock = None
        if sock is not None:
            try:
                sock.close()
            except OSError:
                pass
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None
        self._joined_ips.clear()
