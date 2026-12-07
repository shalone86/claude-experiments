from __future__ import annotations

import gc
import hmac
import json
import logging
import os
import queue
import threading
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from image_processor import create_thumbnail
from printer_backend import PrinterBackend

logger = logging.getLogger(__name__)

MAX_HISTORY = 200


def _now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


class PrintManager:
    """Single-worker print queue manager with pause/resume, history persistence, and reprints."""

    def __init__(
        self,
        config: dict[str, Any],
        printer_backend: PrinterBackend,
        start_worker: bool = True,
    ) -> None:
        self.config = config
        self.printer_backend = printer_backend
        self.event_photos_path: Path = config["event_photos_path"]
        self.thumbs_path: Path = self.event_photos_path / "thumbs"
        self.history_path: Path = self.event_photos_path / "history.json"

        self.event_photos_path.mkdir(parents=True, exist_ok=True)
        self.thumbs_path.mkdir(parents=True, exist_ok=True)

        self._queue: queue.Queue[str] = queue.Queue()
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._job_order: list[str] = []

        self._unpaused = threading.Event()
        self._unpaused.set()
        self._stop_event = threading.Event()
        self._worker: threading.Thread | None = None

        self._load_history()

        if start_worker:
            self._worker = threading.Thread(
                target=self._worker_loop,
                name="PrintWorker",
                daemon=True,
            )
            self._worker.start()

    def _load_history(self) -> None:
        if not self.history_path.exists():
            return
        try:
            with self.history_path.open("r", encoding="utf-8") as fh:
                raw_jobs = json.load(fh)
            if not isinstance(raw_jobs, list):
                return
        except Exception as exc:
            logger.warning("Could not load history.json (%s); starting fresh", exc)
            return

        changed = False
        with self._lock:
            for item in raw_jobs[-MAX_HISTORY:]:
                if not isinstance(item, dict) or not item.get("id"):
                    continue
                job = dict(item)
                if job.get("status") in ("queued", "printing"):
                    job["status"] = "interrupted"
                    job["error"] = "Server restarted before job completed"
                    changed = True

                job_id = str(job["id"])
                self._jobs[job_id] = job
                self._job_order.append(job_id)

                source_name = job.get("source_filename")
                thumb_name = job.get("thumb_filename")
                if source_name and thumb_name:
                    src = self.event_photos_path / str(source_name)
                    thm = self.thumbs_path / str(thumb_name)
                    if src.exists() and not thm.exists():
                        try:
                            create_thumbnail(src, thm)
                        except Exception:
                            pass

            if changed:
                self._save_history_locked()

    def _save_history_locked(self) -> None:
        records = [self._jobs[jid] for jid in self._job_order[-MAX_HISTORY:] if jid in self._jobs]
        tmp_path = self.history_path.with_suffix(".tmp")
        try:
            with tmp_path.open("w", encoding="utf-8") as fh:
                json.dump(records, fh, indent=2)
            os.replace(tmp_path, self.history_path)
        except Exception as exc:
            logger.warning("Failed to persist history.json: %s", exc)
            if tmp_path.exists():
                try:
                    tmp_path.unlink()
                except OSError:
                    pass

    def _trim_history_locked(self) -> None:
        while len(self._job_order) > MAX_HISTORY:
            oldest_id = self._job_order.pop(0)
            self._jobs.pop(oldest_id, None)

    def _queue_position_locked(self, job_id: str) -> int:
        job = self._jobs.get(job_id)
        if not job:
            return 0
        if job["status"] == "printing":
            return 1
        if job["status"] != "queued":
            return 0

        pos = 0
        for jid in self._job_order:
            item = self._jobs.get(jid)
            if not item:
                continue
            if item["status"] in ("printing", "queued"):
                pos += 1
            if jid == job_id:
                return pos
        return pos

    def enqueue(
        self,
        source_filename: str,
        thumb_filename: str,
        mode: str,
        is_reprint: bool = False,
        original_job_id: str | None = None,
        job_id: str | None = None,
        size: str = "4x6",
        copies: int = 1,
        orientation: str = "auto",
        zoom: float = 1.0,
        pan_x: float = 0.0,
        pan_y: float = 0.0,
        rotation: int = 0,
        overlay: str = "",
        text_layer_filename: str | None = None,
        caption_text: str = "",
        caption_placement: str = "image",
        caption_color: str = "#ffffff",
        caption_size: str = "md",
        caption_font: str = "sans",
        caption_x: float = 0.5,
        caption_y: float = 0.85,
        client_id: str | None = None,
    ) -> dict[str, Any]:
        """Add an archived photo job to the print queue."""
        assigned_id = job_id or f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
        job: dict[str, Any] = {
            "id": assigned_id,
            "client_id": str(client_id) if client_id else None,
            "source_filename": source_filename,
            "thumb_filename": thumb_filename,
            "mode": mode if mode in ("fill", "fit") else "fill",
            "size": size,
            "copies": max(1, int(copies)),
            "orientation": orientation if orientation in ("auto", "portrait", "landscape") else "auto",
            "zoom": max(1.0, min(4.0, float(zoom))),
            "pan_x": float(pan_x),
            "pan_y": float(pan_y),
            "rotation": int(rotation) % 360,
            "overlay": str(overlay or ""),
            "text_layer_filename": text_layer_filename,
            "caption_text": str(caption_text or ""),
            "caption_placement": caption_placement if caption_placement in ("image", "border") else "image",
            "caption_color": str(caption_color or "#ffffff"),
            "caption_size": caption_size if caption_size in ("sm", "md", "lg") else "md",
            "caption_font": caption_font if caption_font in ("sans", "serif", "script") else "sans",
            "caption_x": float(caption_x),
            "caption_y": float(caption_y),
            "status": "queued",
            "is_reprint": bool(is_reprint),
            "original_job_id": original_job_id,
            "created_at": _now_iso(),
            "completed_at": None,
            "printer_target": None,
            "error": None,
        }

        with self._lock:
            self._jobs[assigned_id] = job
            self._job_order.append(assigned_id)
            self._trim_history_locked()
            self._save_history_locked()
            position = self._queue_position_locked(assigned_id)
            snapshot = dict(job)

        self._queue.put(assigned_id)
        snapshot["queue_position"] = position
        return snapshot

    def reprint(self, job_id: str, mode: str | None = None) -> dict[str, Any]:
        """Re-enqueue an existing photo job from the event_photos archive."""
        with self._lock:
            original = self._jobs.get(job_id)
            if original is None:
                raise KeyError(f"Unknown job ID: {job_id}")
            source_filename = str(original["source_filename"])
            thumb_filename = str(original["thumb_filename"])
            chosen_mode = mode or str(original.get("mode", "fill"))
            size = str(original.get("size", "4x6"))
            orientation = str(original.get("orientation", "auto"))
            zoom = float(original.get("zoom", 1.0))
            pan_x = float(original.get("pan_x", 0.0))
            pan_y = float(original.get("pan_y", 0.0))
            rotation = int(original.get("rotation", 0))
            overlay = str(original.get("overlay", ""))
            text_layer_filename = original.get("text_layer_filename")
            caption_text = str(original.get("caption_text", ""))
            caption_placement = str(original.get("caption_placement", "image"))
            caption_color = str(original.get("caption_color", "#ffffff"))
            caption_size = str(original.get("caption_size", "md"))
            caption_font = str(original.get("caption_font", "sans"))
            caption_x = float(original.get("caption_x", 0.5))
            caption_y = float(original.get("caption_y", 0.85))

        source_path = self.event_photos_path / source_filename
        if not source_path.exists():
            raise FileNotFoundError(f"Archived photo not found: {source_filename}")

        return self.enqueue(
            source_filename=source_filename,
            thumb_filename=thumb_filename,
            mode=chosen_mode,
            is_reprint=True,
            original_job_id=job_id,
            size=size,
            copies=1,
            orientation=orientation,
            zoom=zoom,
            pan_x=pan_x,
            pan_y=pan_y,
            rotation=rotation,
            overlay=overlay,
            text_layer_filename=str(text_layer_filename) if text_layer_filename else None,
            caption_text=caption_text,
            caption_placement=caption_placement,
            caption_color=caption_color,
            caption_size=caption_size,
            caption_font=caption_font,
            caption_x=caption_x,
            caption_y=caption_y,
        )

    def set_paused(self, paused: bool) -> bool:
        """Pause or resume background printing. Returns the new paused state."""
        if paused:
            self._unpaused.clear()
            logger.info("Printing PAUSED by admin")
        else:
            self._unpaused.set()
            logger.info("Printing RESUMED by admin")
        return self.is_paused()

    def is_paused(self) -> bool:
        return not self._unpaused.is_set()

    def get_job(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None
            copy = dict(job)
            copy["queue_position"] = self._queue_position_locked(job_id)
            copy["paused"] = self.is_paused()
            return copy

    def get_last_job_for_client(self, client_id: str) -> dict[str, Any] | None:
        """Return the newest non-reprint/any job belonging to client_id whose photo still exists."""
        cid = str(client_id or "").strip()
        if not cid:
            return None
        with self._lock:
            candidates = list(reversed(self._job_order))
            for jid in candidates:
                job = self._jobs.get(jid)
                if not job:
                    continue
                owner = str(job.get("client_id") or "")
                if not owner or not hmac.compare_digest(owner, cid):
                    continue
                src_name = str(job.get("source_filename") or "")
                if not src_name or not (self.event_photos_path / src_name).is_file():
                    continue
                return dict(job)
        return None

    def get_snapshot(self, limit: int = 50) -> dict[str, Any]:
        with self._lock:
            queued_count = 0
            printing_count = 0
            total_printed = 0
            for jid in self._job_order:
                job = self._jobs.get(jid)
                if not job:
                    continue
                status = job.get("status")
                if status == "queued":
                    queued_count += 1
                elif status == "printing":
                    printing_count += 1
                elif status == "printed":
                    total_printed += 1

            recent_ids = list(reversed(self._job_order[-limit:]))
            jobs = [dict(self._jobs[jid]) for jid in recent_ids if jid in self._jobs]

        return {
            "paused": self.is_paused(),
            "queue_count": queued_count,
            "printing_count": printing_count,
            "pending_count": queued_count + printing_count,
            "total_printed": total_printed,
            "jobs": jobs,
        }

    def _worker_loop(self) -> None:
        while not self._stop_event.is_set():
            if not self._unpaused.wait(timeout=0.25):
                continue

            try:
                job_id = self._queue.get(timeout=0.25)
            except queue.Empty:
                continue

            try:
                while not self._unpaused.is_set() and not self._stop_event.is_set():
                    self._unpaused.wait(timeout=0.25)

                if self._stop_event.is_set():
                    with self._lock:
                        job = self._jobs.get(job_id)
                        if job and job["status"] == "queued":
                            job["status"] = "interrupted"
                            job["error"] = "Server shutting down"
                            self._save_history_locked()
                    break

                with self._lock:
                    job = self._jobs.get(job_id)
                    if job is None:
                        continue
                    job["status"] = "printing"
                    source_filename = str(job["source_filename"])
                    mode = str(job["mode"])
                    size = str(job.get("size", "4x6"))
                    copies = int(job.get("copies", 1))
                    orientation = str(job.get("orientation", "auto"))
                    zoom = float(job.get("zoom", 1.0))
                    pan_x = float(job.get("pan_x", 0.0))
                    pan_y = float(job.get("pan_y", 0.0))
                    rotation = int(job.get("rotation", 0))
                    overlay = str(job.get("overlay", ""))
                    text_layer_name = job.get("text_layer_filename")
                    caption_text = str(job.get("caption_text", ""))
                    caption_placement = str(job.get("caption_placement", "image"))
                    caption_color = str(job.get("caption_color", "#ffffff"))
                    caption_size = str(job.get("caption_size", "md"))
                    caption_x = float(job.get("caption_x", 0.5))
                    caption_y = float(job.get("caption_y", 0.85))
                    self._save_history_locked()

                source_path = self.event_photos_path / source_filename
                text_layer_path = (
                    self.event_photos_path / str(text_layer_name) if text_layer_name else None
                )
                try:
                    printer_target = self.printer_backend.print_photo(
                        source_path=source_path,
                        job_id=job_id,
                        mode=mode,
                        size=size,
                        copies=copies,
                        orientation=orientation,
                        zoom=zoom,
                        pan_x=pan_x,
                        pan_y=pan_y,
                        rotation=rotation,
                        overlay=overlay,
                        text_layer_path=text_layer_path,
                        caption_text=caption_text,
                        caption_placement=caption_placement,
                        caption_color=caption_color,
                        caption_size=caption_size,
                        caption_x=caption_x,
                        caption_y=caption_y,
                    )
                    with self._lock:
                        job = self._jobs.get(job_id)
                        if job is not None:
                            job["status"] = "printed"
                            job["completed_at"] = _now_iso()
                            job["printer_target"] = printer_target
                            job["error"] = None
                            self._save_history_locked()
                except Exception as exc:
                    logger.exception("Print job %s failed", job_id)
                    with self._lock:
                        job = self._jobs.get(job_id)
                        if job is not None:
                            job["status"] = "failed"
                            job["completed_at"] = _now_iso()
                            job["error"] = str(exc)
                            self._save_history_locked()
                finally:
                    gc.collect()
            finally:
                self._queue.task_done()

    def shutdown(self, timeout: float = 5.0) -> None:
        """Stop the background worker cleanly."""
        self._stop_event.set()
        self._unpaused.set()
        if self._worker is not None and self._worker.is_alive():
            self._worker.join(timeout=timeout)
