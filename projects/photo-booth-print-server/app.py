from __future__ import annotations

import argparse
import atexit
import functools
import hmac
import logging
import math
import os
import re
import sys
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from flask import (
    Flask,
    Response,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    session,
    url_for,
)
from werkzeug.exceptions import RequestEntityTooLarge

from config import detect_local_ips, load_config
from image_processor import PRINT_SIZES, create_thumbnail, validate_image_file
from dns_responder import HotspotDnsResponder, booth_names
from mdns_responder import MdnsResponder, extract_mdns_hostname
from overlays import discover_overlays, resolve_overlay_path
from print_queue import PrintManager
from printer_backend import PrinterBackend
from qr_generator import build_wifi_payload, generate_qr_svg

logger = logging.getLogger(__name__)

_EXT_MAP = {
    "jpeg": "jpg",
    "jpg": "jpg",
    "png": "png",
    "webp": "webp",
    "gif": "gif",
    "bmp": "bmp",
    "tiff": "tif",
}


class CooldownTracker:
    """Thread-safe per-session and per-IP cooldown tracker."""

    def __init__(self, cooldown_seconds: int) -> None:
        self.cooldown_seconds = max(0, int(cooldown_seconds))
        self._lock = threading.Lock()
        self._last_seen: dict[str, float] = {}

    def _keys(self, ip: str | None, client_id: str | None) -> list[str]:
        keys: list[str] = []
        if ip:
            keys.append(f"ip:{ip}")
        if client_id:
            keys.append(f"cid:{client_id}")
        return keys

    def remaining(self, ip: str | None, client_id: str | None) -> float:
        if self.cooldown_seconds <= 0:
            return 0.0
        now = time.monotonic()
        max_rem = 0.0
        with self._lock:
            for key in self._keys(ip, client_id):
                last = self._last_seen.get(key)
                if last is not None:
                    rem = self.cooldown_seconds - (now - last)
                    if rem > max_rem:
                        max_rem = rem
        return max(0.0, max_rem)

    def record(self, ip: str | None, client_id: str | None) -> None:
        if self.cooldown_seconds <= 0:
            return
        now = time.monotonic()
        cutoff = now - max(self.cooldown_seconds * 2, 60)
        with self._lock:
            stale = [k for k, ts in self._last_seen.items() if ts < cutoff]
            for k in stale:
                del self._last_seen[k]
            for key in self._keys(ip, client_id):
                self._last_seen[key] = now


def create_app(
    config_path: str | Path | None = None,
    config_overrides: dict[str, Any] | None = None,
    start_worker: bool = True,
) -> Flask:
    """Create and configure the Flask photo booth application."""
    cfg = load_config(config_path=config_path, overrides=config_overrides)

    base_dir = Path(__file__).resolve().parent
    app = Flask(
        __name__,
        template_folder=str(base_dir / "templates"),
        static_folder=str(base_dir / "static"),
    )
    app.secret_key = cfg.get("secret_key") or os.urandom(24)
    app.config["MAX_CONTENT_LENGTH"] = cfg["max_upload_mb"] * 1024 * 1024
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

    printer_backend = PrinterBackend(cfg)
    print_manager = PrintManager(cfg, printer_backend, start_worker=start_worker)
    cooldown = CooldownTracker(cfg["cooldown_seconds"])

    app.extensions["booth"] = {
        "config": cfg,
        "printer_backend": printer_backend,
        "print_manager": print_manager,
        "cooldown": cooldown,
    }
    atexit.register(print_manager.shutdown)

    def require_admin(fn: Callable[..., Any]) -> Callable[..., Any]:
        @functools.wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            if not session.get("admin_authed"):
                return jsonify({"error": "Admin authentication required"}), 401
            return fn(*args, **kwargs)

        return wrapper

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_exc: RequestEntityTooLarge) -> Any:
        msg = f"Photo exceeds maximum upload size ({cfg['max_upload_mb']} MB)."
        if request.path.startswith("/api/"):
            return jsonify({"error": msg}), 413
        return msg, 413

    @app.route("/", methods=["GET"])
    def index() -> Response:
        client_id = request.cookies.get("booth_client_id")
        new_cookie = False
        if not client_id:
            client_id = uuid.uuid4().hex
            new_cookie = True

        size_options = [
            {"id": sid, "label": PRINT_SIZES[sid]["label"]}
            for sid in cfg["available_sizes"]
            if sid in PRINT_SIZES
        ]

        resp = app.make_response(
            render_template(
                "index.html",
                cooldown_seconds=cfg["cooldown_seconds"],
                dry_run=cfg["effective_dry_run"],
                max_upload_mb=cfg["max_upload_mb"],
                available_sizes=size_options,
                default_size=cfg["default_size"],
                max_copies=cfg["max_copies"],
                overlays=discover_overlays(),
            )
        )
        if new_cookie:
            resp.set_cookie(
                "booth_client_id",
                client_id,
                httponly=True,
                samesite="Lax",
                max_age=86400,
            )
        return resp

    @app.route("/api/overlays", methods=["GET"])
    def api_overlays() -> Any:
        return jsonify({"overlays": discover_overlays()})

    @app.route("/api/last-photo", methods=["GET"])
    def api_last_photo() -> Any:
        client_id = request.cookies.get("booth_client_id")
        if not client_id:
            return jsonify({"available": False}), 200
        job = print_manager.get_last_job_for_client(client_id)
        if job is None:
            return jsonify({"available": False}), 200
        jid = str(job["id"])
        return jsonify(
            {
                "available": True,
                "job": {
                    "id": jid,
                    "size": job.get("size", cfg["default_size"]),
                    "mode": job.get("mode", "fill"),
                    "orientation": job.get("orientation", "auto"),
                    "zoom": job.get("zoom", 1.0),
                    "pan_x": job.get("pan_x", 0.0),
                    "pan_y": job.get("pan_y", 0.0),
                    "rotation": job.get("rotation", 0),
                    "copies": job.get("copies", 1),
                    "overlay": job.get("overlay", ""),
                    "caption_text": job.get("caption_text", ""),
                    "caption_placement": job.get("caption_placement", "image"),
                    "caption_color": job.get("caption_color", "#ffffff"),
                    "caption_size": job.get("caption_size", "md"),
                    "caption_font": job.get("caption_font", "sans"),
                    "caption_x": job.get("caption_x", 0.5),
                    "caption_y": job.get("caption_y", 0.85),
                    "image_url": f"/api/last-photo/image?v={jid}",
                    "thumb_url": f"/api/last-photo/thumb?v={jid}",
                },
            }
        )

    @app.route("/api/last-photo/image", methods=["GET"])
    def api_last_photo_image() -> Any:
        client_id = request.cookies.get("booth_client_id")
        if not client_id:
            return jsonify({"error": "No last photo available."}), 404
        job = print_manager.get_last_job_for_client(client_id)
        if job is None:
            return jsonify({"error": "No last photo available."}), 404
        filename = str(job.get("source_filename") or "")
        resp = send_from_directory(print_manager.event_photos_path, filename)
        resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.route("/api/last-photo/thumb", methods=["GET"])
    def api_last_photo_thumb() -> Any:
        client_id = request.cookies.get("booth_client_id")
        if not client_id:
            return jsonify({"error": "No last photo available."}), 404
        job = print_manager.get_last_job_for_client(client_id)
        if job is None:
            return jsonify({"error": "No last photo available."}), 404
        thumb_name = str(job.get("thumb_filename") or "")
        if thumb_name and (print_manager.thumbs_path / thumb_name).is_file():
            resp = send_from_directory(print_manager.thumbs_path, thumb_name)
        else:
            resp = send_from_directory(print_manager.event_photos_path, str(job.get("source_filename") or ""))
        resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.route("/api/print", methods=["POST"])
    def api_print() -> Any:
        client_ip = request.remote_addr
        client_id = request.cookies.get("booth_client_id")
        new_cookie = False
        if not client_id:
            client_id = uuid.uuid4().hex
            new_cookie = True

        rem = cooldown.remaining(client_ip, client_id)
        if rem > 0:
            retry_after = max(1, math.ceil(rem))
            resp = jsonify(
                {
                    "error": f"Please wait {retry_after}s before printing another photo.",
                    "retry_after": retry_after,
                }
            )
            resp.status_code = 429
            resp.headers["Retry-After"] = str(retry_after)
            return resp

        if "photo" not in request.files:
            return jsonify({"error": "No photo file provided."}), 400

        upload = request.files["photo"]
        if not upload or not upload.filename:
            return jsonify({"error": "No photo selected."}), 400

        raw_mode = request.form.get("mode", "fill").strip().lower()
        if raw_mode not in ("fill", "fit"):
            return jsonify({"error": "Invalid layout mode. Choose 'fill' or 'fit'."}), 400

        raw_size = request.form.get("size", cfg["default_size"]).strip().lower()
        if raw_size not in cfg["available_sizes"]:
            return jsonify({"error": f"Unsupported print size '{raw_size}'."}), 400

        try:
            copies = int(request.form.get("copies", "1").strip())
        except ValueError:
            return jsonify({"error": "Invalid copies count."}), 400
        if copies < 1 or copies > cfg["max_copies"]:
            return jsonify({"error": f"Copies must be between 1 and {cfg['max_copies']}."}), 400

        raw_orientation = request.form.get("orientation", "auto").strip().lower()
        if raw_orientation not in ("auto", "portrait", "landscape"):
            return jsonify({"error": "Invalid frame orientation."}), 400

        try:
            rotation = int(request.form.get("rotation", "0").strip()) % 360
        except ValueError:
            return jsonify({"error": "Invalid rotation."}), 400
        if rotation not in (0, 90, 180, 270):
            return jsonify({"error": "Rotation must be 0, 90, 180, or 270."}), 400

        try:
            zoom = max(1.0, min(4.0, float(request.form.get("zoom", "1.0"))))
            pan_x = max(-2.0, min(2.0, float(request.form.get("pan_x", "0.0"))))
            pan_y = max(-2.0, min(2.0, float(request.form.get("pan_y", "0.0"))))
        except ValueError:
            return jsonify({"error": "Invalid zoom or pan parameters."}), 400

        raw_overlay = request.form.get("overlay", "").strip().lower()
        if raw_overlay:
            try:
                resolve_overlay_path(raw_overlay)
            except ValueError as exc:
                return jsonify({"error": str(exc)}), 400

        caption_text = request.form.get("caption_text", "").strip()[:80]
        caption_placement = request.form.get("caption_placement", "image").strip().lower()
        if caption_placement not in ("image", "border"):
            return jsonify({"error": "Invalid caption placement. Choose 'image' or 'border'."}), 400

        raw_color = request.form.get("caption_color", "").strip()
        if re.match(r"^#[0-9a-fA-F]{6}$", raw_color):
            caption_color = raw_color.lower()
        else:
            caption_color = "#111827" if caption_placement == "border" else "#ffffff"

        caption_size = request.form.get("caption_size", "md").strip().lower()
        if caption_size not in ("sm", "md", "lg"):
            caption_size = "md"

        caption_font = request.form.get("caption_font", "sans").strip().lower()
        if caption_font not in ("sans", "serif", "script"):
            caption_font = "sans"

        try:
            caption_x = max(0.05, min(0.95, float(request.form.get("caption_x", "0.5"))))
            caption_y = max(0.05, min(0.95, float(request.form.get("caption_y", "0.85"))))
        except ValueError:
            return jsonify({"error": "Invalid caption position parameters."}), 400

        job_id = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
        tmp_path = print_manager.event_photos_path / f".upload_{job_id}.tmp"
        text_layer_filename: str | None = None
        tmp_text_path = print_manager.event_photos_path / f".text_{job_id}.tmp"
        try:
            upload.save(tmp_path)
            img_format = validate_image_file(tmp_path)
        except ValueError as exc:
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass
            return jsonify({"error": str(exc)}), 400
        except Exception:
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass
            logger.exception("Failed saving uploaded photo")
            return jsonify({"error": "Failed to process uploaded photo."}), 500

        ext = _EXT_MAP.get(img_format, "img")
        source_filename = f"{job_id}.{ext}"
        source_path = print_manager.event_photos_path / source_filename
        os.replace(tmp_path, source_path)

        text_upload = request.files.get("text_layer")
        if text_upload and text_upload.filename:
            try:
                text_upload.save(tmp_text_path)
                if tmp_text_path.stat().st_size > 4 * 1024 * 1024:
                    raise ValueError("Text overlay layer exceeds 4 MB limit.")
                text_fmt = validate_image_file(tmp_text_path)
                if text_fmt != "png":
                    raise ValueError("Text overlay layer must be a PNG image.")
                text_layer_filename = f"{job_id}_text.png"
                os.replace(tmp_text_path, print_manager.event_photos_path / text_layer_filename)
            except ValueError as exc:
                for p in (tmp_text_path, source_path):
                    if p.exists():
                        try:
                            p.unlink()
                        except OSError:
                            pass
                return jsonify({"error": str(exc)}), 400
            except Exception:
                if tmp_text_path.exists():
                    try:
                        tmp_text_path.unlink()
                    except OSError:
                        pass
                logger.exception("Failed saving text layer")
                return jsonify({"error": "Failed to process text overlay layer."}), 500

        thumb_filename = f"{job_id}.jpg"
        thumb_path = print_manager.thumbs_path / thumb_filename
        try:
            create_thumbnail(source_path, thumb_path)
        except Exception:
            logger.warning("Failed to create thumbnail for %s", job_id, exc_info=True)

        job = print_manager.enqueue(
            source_filename=source_filename,
            thumb_filename=thumb_filename,
            mode=raw_mode,
            job_id=job_id,
            size=raw_size,
            copies=copies,
            orientation=raw_orientation,
            zoom=zoom,
            pan_x=pan_x,
            pan_y=pan_y,
            rotation=rotation,
            overlay=raw_overlay,
            text_layer_filename=text_layer_filename,
            caption_text=caption_text,
            caption_placement=caption_placement,
            caption_color=caption_color,
            caption_size=caption_size,
            caption_font=caption_font,
            caption_x=caption_x,
            caption_y=caption_y,
            client_id=client_id,
        )
        cooldown.record(client_ip, client_id)

        payload = {
            "job_id": job["id"],
            "status": job["status"],
            "queue_position": job["queue_position"],
            "paused": print_manager.is_paused(),
            "size": job["size"],
            "copies": job["copies"],
            "cooldown_seconds": cfg["cooldown_seconds"],
            "message": "Sent to printer! Pick up your photo at the booth.",
        }
        resp = jsonify(payload)
        resp.status_code = 202
        if new_cookie:
            resp.set_cookie(
                "booth_client_id",
                client_id,
                httponly=True,
                samesite="Lax",
                max_age=86400,
            )
        return resp

    @app.route("/api/job/<job_id>", methods=["GET"])
    def api_job_status(job_id: str) -> Any:
        job = print_manager.get_job(job_id)
        if job is None:
            return jsonify({"error": "Print job not found."}), 404
        return jsonify(
            {
                "id": job["id"],
                "status": job["status"],
                "queue_position": job["queue_position"],
                "paused": job["paused"],
                "error": job.get("error"),
            }
        )

    @app.route("/admin", methods=["GET"])
    def admin_page() -> str:
        authed = bool(session.get("admin_authed"))
        return render_template(
            "admin.html",
            authenticated=authed,
            error=None,
            host_url=cfg["host_url"],
            detected_ips=detect_local_ips(),
            port=cfg["port"],
            dry_run=cfg["effective_dry_run"],
            dry_run_reason=cfg["dry_run_reason"],
        )

    @app.route("/admin/login", methods=["POST"])
    def admin_login() -> Any:
        data = request.get_json(silent=True) or {}
        submitted = str(data.get("pin") if "pin" in data else request.form.get("pin", "")).strip()
        expected = str(cfg["admin_pin"])
        wants_json = request.is_json or "application/json" in request.headers.get("Accept", "")

        if hmac.compare_digest(submitted, expected):
            session["admin_authed"] = True
            if wants_json:
                return jsonify({"authenticated": True})
            return redirect(url_for("admin_page"))

        if not app.config.get("TESTING"):
            time.sleep(0.4)

        if wants_json:
            return jsonify({"error": "Incorrect PIN"}), 401

        return (
            render_template(
                "admin.html",
                authenticated=False,
                error="Incorrect PIN. Please try again.",
                host_url=cfg["host_url"],
                detected_ips=[],
                port=cfg["port"],
                dry_run=cfg["effective_dry_run"],
                dry_run_reason=cfg["dry_run_reason"],
            ),
            401,
        )

    @app.route("/admin/logout", methods=["POST"])
    def admin_logout() -> Any:
        session.pop("admin_authed", None)
        return redirect(url_for("admin_page"))

    @app.route("/api/admin/status", methods=["GET"])
    @require_admin
    def api_admin_status() -> Any:
        snapshot = print_manager.get_snapshot()
        printer = printer_backend.get_status()
        return jsonify(
            {
                **snapshot,
                "printer": printer,
                "server": {
                    "host_url": cfg["host_url"],
                    "detected_ips": detect_local_ips(),
                    "port": cfg["port"],
                    "platform": sys.platform,
                },
            }
        )

    @app.route("/api/admin/pause", methods=["POST"])
    @require_admin
    def api_admin_pause() -> Any:
        data = request.get_json(silent=True)
        if isinstance(data, dict) and "paused" in data:
            new_paused = bool(data["paused"])
        else:
            new_paused = not print_manager.is_paused()
        state = print_manager.set_paused(new_paused)
        return jsonify({"paused": state})

    @app.route("/api/admin/reprint/<job_id>", methods=["POST"])
    @require_admin
    def api_admin_reprint(job_id: str) -> Any:
        try:
            new_job = print_manager.reprint(job_id)
        except (KeyError, FileNotFoundError) as exc:
            return jsonify({"error": str(exc)}), 404
        return jsonify(new_job), 202

    @app.route("/admin/thumb/<filename>", methods=["GET"])
    @require_admin
    def admin_thumb(filename: str) -> Any:
        if (
            not filename
            or Path(filename).name != filename
            or ".." in filename
            or "/" in filename
            or "\\" in filename
        ):
            return jsonify({"error": "Invalid filename"}), 400
        return send_from_directory(print_manager.thumbs_path, filename)

    @app.route("/qr", methods=["GET"])
    def qr_page() -> str:
        wifi_payload = build_wifi_payload(
            ssid=cfg["ssid"],
            password=cfg["wifi_password"],
            security=cfg["wifi_security"],
        )
        wifi_svg = generate_qr_svg(wifi_payload)
        url_svg = generate_qr_svg(cfg["host_url"])
        return render_template(
            "qr.html",
            wifi_svg=wifi_svg,
            url_svg=url_svg,
            ssid=cfg["ssid"],
            wifi_password=cfg["wifi_password"],
            host_url=cfg["host_url"],
        )

    return app


def main() -> None:
    parser = argparse.ArgumentParser(description="Headless Photo Booth Print Server")
    parser.add_argument("--config", type=str, default=None, help="Path to config.json")
    parser.add_argument("--port", type=int, default=None, help="Override listen port")
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    overrides: dict[str, Any] = {}
    env_port = os.environ.get("BOOTH_PORT")
    if args.port is not None:
        overrides["port"] = args.port
    elif env_port:
        overrides["port"] = int(env_port)

    app = create_app(config_path=args.config, config_overrides=overrides or None)
    cfg = app.extensions["booth"]["config"]
    listen_port = int(cfg["port"])

    if sys.platform != "win32" and listen_port < 1024:
        geteuid = getattr(os, "geteuid", None)
        if geteuid is not None and geteuid() != 0:
            logger.warning(
                "Port %d requires root on %s; falling back to port 8080 for local testing.",
                listen_port,
                sys.platform,
            )
            listen_port = 8080
            cfg["port"] = listen_port

    detected_ips = detect_local_ips()
    dual_stack = cfg["host"] == "0.0.0.0"
    if dual_stack:
        logger.info(
            "Starting Photo Booth server on http://0.0.0.0:%d and http://[::]:%d",
            listen_port,
            listen_port,
        )
    else:
        logger.info("Starting Photo Booth server on http://%s:%d", cfg["host"], listen_port)
    logger.info("Admin URL: http://127.0.0.1:%d/admin | QR URL: http://127.0.0.1:%d/qr", listen_port, listen_port)
    if detected_ips:
        logger.info("Detected local IP(s): %s", ", ".join(detected_ips))
    logger.info("Configured printer match: '%s'", cfg["printer_name"])
    if cfg["effective_dry_run"]:
        logger.info(
            "DRY-RUN ACTIVE (%s) -> saving 300 DPI prints to %s",
            cfg["dry_run_reason"],
            cfg["dry_run_prints_path"],
        )

    from waitress import serve

    mdns_host = extract_mdns_hostname(cfg["host_url"])
    mdns: MdnsResponder | None = None
    if mdns_host:
        mdns = MdnsResponder(mdns_host, ip_provider=detect_local_ips)
        mdns.start()

    # Phones on the hotspot ask the gateway (unicast DNS) for print.local; ICS answers
    # it wrongly, so we answer it ourselves on 192.168.137.1:53 (Windows only).
    hotspot_dns: HotspotDnsResponder | None = None
    if mdns_host and os.name == "nt":
        hotspot_dns = HotspotDnsResponder(booth_names(mdns_host))
        hotspot_dns.start()

    serve_kwargs: dict[str, Any] = {
        "threads": cfg["waitress_threads"],
        "max_request_body_size": (cfg["max_upload_mb"] + 1) * 1024 * 1024,
        "channel_timeout": 60,
    }
    if dual_stack:
        serve_kwargs["listen"] = f"*:{listen_port}"
    else:
        serve_kwargs["host"] = cfg["host"]
        serve_kwargs["port"] = listen_port

    try:
        serve(app, **serve_kwargs)
    finally:
        if mdns is not None:
            mdns.stop()
        if hotspot_dns is not None:
            hotspot_dns.stop()


if __name__ == "__main__":
    main()
