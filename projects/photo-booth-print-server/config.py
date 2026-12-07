from __future__ import annotations

import json
import socket
import sys
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent

DEFAULT_CONFIG: dict[str, Any] = {
    "ssid": "PhotoBooth",
    "wifi_password": "print1234",
    "wifi_security": "WPA",
    "host_url": "http://192.168.137.1",
    "host": "0.0.0.0",
    "port": 80,
    "printer_name": "CP-D80",
    "admin_pin": "1234",
    "cooldown_seconds": 10,
    "dry_run": False,
    "max_upload_mb": 20,
    "waitress_threads": 4,
    "event_photos_dir": "event_photos",
    "dry_run_prints_dir": "dry_run_prints",
    "dry_run_paper_orientation": "auto",
    "available_sizes": ["2x6", "4x6", "6x6", "6x8"],
    "default_size": "4x6",
    "max_copies": 5,
    "paper_size_ids": {"2x6": 525, "4x6": 501, "6x6": 517, "6x8": 505},
}

_VALID_SIZES = ("2x6", "4x6", "6x6", "6x8")


def _resolve_dir(base_dir: Path, raw_path: str | Path) -> Path:
    """Resolve a configured directory path relative to the config base directory."""
    path = Path(raw_path)
    if path.is_absolute():
        return path
    return (base_dir / path).resolve()


def load_config(
    config_path: str | Path | None = None,
    overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Load runtime configuration from config.json merged over defaults."""
    resolved_path = Path(config_path).resolve() if config_path else (BASE_DIR / "config.json")
    base_dir = resolved_path.parent

    cfg: dict[str, Any] = dict(DEFAULT_CONFIG)
    if resolved_path.exists():
        with resolved_path.open("r", encoding="utf-8") as fh:
            loaded = json.load(fh)
        if not isinstance(loaded, dict):
            raise ValueError(f"Expected JSON object in {resolved_path}")
        cfg.update(loaded)

    if overrides:
        cfg.update(overrides)

    cfg["ssid"] = str(cfg.get("ssid", DEFAULT_CONFIG["ssid"]))
    cfg["wifi_password"] = str(cfg.get("wifi_password", DEFAULT_CONFIG["wifi_password"]))
    cfg["wifi_security"] = str(cfg.get("wifi_security", DEFAULT_CONFIG["wifi_security"])) or "WPA"
    cfg["host_url"] = str(cfg.get("host_url", DEFAULT_CONFIG["host_url"])).rstrip("/")
    cfg["host"] = str(cfg.get("host", DEFAULT_CONFIG["host"])) or "0.0.0.0"
    cfg["port"] = int(cfg.get("port", DEFAULT_CONFIG["port"]))
    cfg["printer_name"] = str(cfg.get("printer_name", DEFAULT_CONFIG["printer_name"]))
    cfg["admin_pin"] = str(cfg.get("admin_pin", DEFAULT_CONFIG["admin_pin"]))
    cfg["cooldown_seconds"] = max(0, int(cfg.get("cooldown_seconds", DEFAULT_CONFIG["cooldown_seconds"])))
    cfg["dry_run"] = bool(cfg.get("dry_run", DEFAULT_CONFIG["dry_run"]))
    cfg["max_upload_mb"] = max(1, int(cfg.get("max_upload_mb", DEFAULT_CONFIG["max_upload_mb"])))
    cfg["waitress_threads"] = max(1, int(cfg.get("waitress_threads", DEFAULT_CONFIG["waitress_threads"])))

    paper_orient = str(cfg.get("dry_run_paper_orientation", "auto")).lower()
    if paper_orient not in ("auto", "portrait", "landscape"):
        paper_orient = "auto"
    cfg["dry_run_paper_orientation"] = paper_orient

    raw_sizes = cfg.get("available_sizes", DEFAULT_CONFIG["available_sizes"])
    if isinstance(raw_sizes, list):
        valid_sizes = [str(s) for s in raw_sizes if str(s) in _VALID_SIZES]
    else:
        valid_sizes = []
    if not valid_sizes:
        valid_sizes = ["4x6"]
    cfg["available_sizes"] = valid_sizes

    default_size = str(cfg.get("default_size", DEFAULT_CONFIG["default_size"]))
    if default_size not in valid_sizes:
        default_size = valid_sizes[0]
    cfg["default_size"] = default_size

    cfg["max_copies"] = max(1, min(20, int(cfg.get("max_copies", DEFAULT_CONFIG["max_copies"]))))

    merged_ids = dict(DEFAULT_CONFIG["paper_size_ids"])
    raw_ids = cfg.get("paper_size_ids")
    if isinstance(raw_ids, dict):
        for k, v in raw_ids.items():
            if str(k) in _VALID_SIZES:
                merged_ids[str(k)] = int(v)
    cfg["paper_size_ids"] = merged_ids

    if cfg["dry_run"]:
        cfg["effective_dry_run"] = True
        cfg["dry_run_reason"] = "config"
    elif sys.platform != "win32":
        cfg["effective_dry_run"] = True
        cfg["dry_run_reason"] = f"non-windows platform ({sys.platform})"
    else:
        cfg["effective_dry_run"] = False
        cfg["dry_run_reason"] = None

    cfg["base_dir"] = base_dir
    cfg["config_path"] = resolved_path
    cfg["event_photos_path"] = _resolve_dir(base_dir, cfg["event_photos_dir"])
    cfg["dry_run_prints_path"] = _resolve_dir(base_dir, cfg["dry_run_prints_dir"])
    return cfg


def detect_local_ips() -> list[str]:
    """Return likely non-loopback IPv4 addresses for this host without external requests."""
    ips: list[str] = []

    for target in ("192.168.137.1", "8.8.8.8"):
        sock: socket.socket | None = None
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.settimeout(0.2)
            sock.connect((target, 80))
            addr = sock.getsockname()[0]
            if addr and not addr.startswith("127.") and addr not in ips:
                ips.append(addr)
        except OSError:
            pass
        finally:
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass

    try:
        _, _, host_ips = socket.gethostbyname_ex(socket.gethostname())
        for addr in host_ips:
            if addr and not addr.startswith("127.") and addr not in ips:
                ips.append(addr)
    except OSError:
        pass

    return ips
