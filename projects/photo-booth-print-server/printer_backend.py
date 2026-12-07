from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from image_processor import PRINT_DPI, PRINT_SIZES, compute_draw_rect, prepare_print_image

logger = logging.getLogger(__name__)

# Windows GDI GetDeviceCaps indices for printable page pixels
HORZRES = 8
VERTRES = 10

_STATUS_FLAGS: list[tuple[int, str]] = [
    (0x00000001, "Paused"),
    (0x00000002, "Error"),
    (0x00000004, "Deleting"),
    (0x00000008, "Paper Jam"),
    (0x00000010, "Paper Out"),
    (0x00000020, "Manual Feed"),
    (0x00000040, "Paper Problem"),
    (0x00000080, "Offline"),
    (0x00000100, "IO Active"),
    (0x00000200, "Busy"),
    (0x00000400, "Printing"),
    (0x00000800, "Output Bin Full"),
    (0x00001000, "Not Available"),
    (0x00002000, "Waiting"),
    (0x00004000, "Processing"),
    (0x00008000, "Initializing"),
    (0x00010000, "Warming Up"),
    (0x00020000, "Toner Low"),
    (0x00040000, "No Toner"),
    (0x00080000, "Page Punt"),
    (0x00100000, "User Intervention"),
    (0x00200000, "Out of Memory"),
    (0x00400000, "Door Open"),
    (0x00800000, "Server Unknown"),
    (0x01000000, "Power Save"),
]


def decode_printer_status(status_bits: int) -> str:
    """Decode Windows PRINTER_STATUS_* bitmask into a human-readable string."""
    if status_bits == 0:
        return "Ready"
    labels = [label for bit, label in _STATUS_FLAGS if status_bits & bit]
    return ", ".join(labels) if labels else f"Status 0x{status_bits:x}"


def resolve_printer_name(
    configured_name: str,
    available_printers: list[str],
    default_printer: str | None,
) -> tuple[str | None, bool]:
    """Match configured printer by case-insensitive substring or fall back to default."""
    needle = (configured_name or "").strip().lower()
    if needle:
        for name in available_printers:
            if name.lower() == needle:
                return name, False
        for name in available_printers:
            if needle in name.lower():
                return name, False

    if default_printer:
        return default_printer, True
    if available_printers:
        return available_printers[0], True
    return None, True


class PrinterBackend:
    """Handles Windows GDI silent printing and macOS/Windows dry-run file output."""

    def __init__(self, config: dict[str, Any]) -> None:
        self.config = config

    def _get_windows_printers(self) -> tuple[list[str], str | None]:
        import win32print

        flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        raw_printers = win32print.EnumPrinters(flags, None, 1)
        available = [item[2] for item in raw_printers if len(item) >= 3 and item[2]]

        default_printer: str | None = None
        try:
            default_printer = win32print.GetDefaultPrinter()
        except Exception:
            default_printer = None
        return available, default_printer

    def get_status(self) -> dict[str, Any]:
        """Return detected printer name, status text, fallback flag, and dry-run metadata."""
        configured = self.config.get("printer_name", "CP-D80")
        if self.config.get("effective_dry_run"):
            return {
                "name": f"Dry Run ({configured})",
                "configured_name": configured,
                "status": "Dry Run - saving 300 DPI images to dry_run_prints/",
                "is_fallback": False,
                "dry_run": True,
                "dry_run_reason": self.config.get("dry_run_reason"),
                "spooler_jobs": 0,
                "available_printers": [],
            }

        try:
            import win32print

            available, default_printer = self._get_windows_printers()
            selected, is_fallback = resolve_printer_name(
                configured,
                available,
                default_printer,
            )
            if not selected:
                return {
                    "name": "No Printer Found",
                    "configured_name": configured,
                    "status": "No Windows printers installed",
                    "is_fallback": True,
                    "dry_run": False,
                    "dry_run_reason": None,
                    "spooler_jobs": 0,
                    "available_printers": available,
                }

            status_text = "Ready"
            spooler_jobs = 0
            handle = None
            try:
                handle = win32print.OpenPrinter(selected)
                info = win32print.GetPrinter(handle, 2)
                status_text = decode_printer_status(int(info.get("Status", 0)))
                spooler_jobs = int(info.get("cJobs", 0))
            except Exception as exc:
                status_text = f"Status unavailable ({exc})"
            finally:
                if handle is not None:
                    try:
                        win32print.ClosePrinter(handle)
                    except Exception:
                        pass

            return {
                "name": selected,
                "configured_name": configured,
                "status": status_text,
                "is_fallback": is_fallback,
                "dry_run": False,
                "dry_run_reason": None,
                "spooler_jobs": spooler_jobs,
                "available_printers": available,
            }
        except Exception as exc:
            logger.exception("Failed to query Windows printer status")
            return {
                "name": "Printer Query Error",
                "configured_name": configured,
                "status": str(exc),
                "is_fallback": True,
                "dry_run": False,
                "dry_run_reason": None,
                "spooler_jobs": 0,
                "available_printers": [],
            }

    def print_photo(
        self,
        source_path: Path,
        job_id: str,
        mode: str,
        size: str = "4x6",
        copies: int = 1,
        orientation: str = "auto",
        zoom: float = 1.0,
        pan_x: float = 0.0,
        pan_y: float = 0.0,
        rotation: int = 0,
        overlay: str = "",
        text_layer_path: Path | None = None,
        caption_text: str = "",
        caption_placement: str = "image",
        caption_color: str = "#ffffff",
        caption_size: str = "md",
        caption_x: float = 0.5,
        caption_y: float = 0.85,
    ) -> str:
        """Process and print a photo (or save to dry_run_prints/ in dry-run mode)."""
        copy_count = max(1, int(copies))
        if self.config.get("effective_dry_run"):
            return self._dry_run_print(
                source_path=source_path,
                job_id=job_id,
                mode=mode,
                size=size,
                copies=copy_count,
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
        return self._windows_print(
            source_path=source_path,
            job_id=job_id,
            mode=mode,
            size=size,
            copies=copy_count,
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

    def _dry_run_print(
        self,
        source_path: Path,
        job_id: str,
        mode: str,
        size: str = "4x6",
        copies: int = 1,
        orientation: str = "auto",
        zoom: float = 1.0,
        pan_x: float = 0.0,
        pan_y: float = 0.0,
        rotation: int = 0,
        overlay: str = "",
        text_layer_path: Path | None = None,
        caption_text: str = "",
        caption_placement: str = "image",
        caption_color: str = "#ffffff",
        caption_size: str = "md",
        caption_x: float = 0.5,
        caption_y: float = 0.85,
    ) -> str:
        paper_orient = self.config.get("dry_run_paper_orientation", "auto")
        paper_size: tuple[int, int] | None = None
        if paper_orient == "portrait":
            paper_size = (1200, 1800)
        elif paper_orient == "landscape":
            paper_size = (1800, 1200)

        out_dir: Path = self.config["dry_run_prints_path"]
        out_dir.mkdir(parents=True, exist_ok=True)
        if size == "4x6" and copies == 1:
            filename = f"{job_id}_{mode}.jpg"
        elif copies == 1:
            filename = f"{job_id}_{size}_{mode}.jpg"
        else:
            filename = f"{job_id}_{size}_{mode}_x{copies}.jpg"
        out_path = out_dir / filename

        print_img = prepare_print_image(
            source_path,
            mode=mode,
            paper_size=paper_size,
            size=size,
            orientation=orientation,
            zoom=zoom,
            pan_x=pan_x,
            pan_y=pan_y,
            rotation=rotation,
            overlay_id=overlay or None,
            text_layer_path=text_layer_path,
            caption_text=caption_text,
            caption_placement=caption_placement,
            caption_color=caption_color,
            caption_size=caption_size,
            caption_x=caption_x,
            caption_y=caption_y,
        )
        try:
            print_img.save(
                out_path,
                format="JPEG",
                quality=95,
                subsampling=0,
                dpi=(PRINT_DPI, PRINT_DPI),
            )
            logger.info(
                "[DRY RUN] Saved %dx%d @ %d DPI (%s, x%d) print image -> %s",
                print_img.width,
                print_img.height,
                PRINT_DPI,
                size,
                copies,
                out_path,
            )
        finally:
            print_img.close()

        return out_path.name

    def _windows_print(
        self,
        source_path: Path,
        job_id: str,
        mode: str,
        size: str = "4x6",
        copies: int = 1,
        orientation: str = "auto",
        zoom: float = 1.0,
        pan_x: float = 0.0,
        pan_y: float = 0.0,
        rotation: int = 0,
        overlay: str = "",
        text_layer_path: Path | None = None,
        caption_text: str = "",
        caption_placement: str = "image",
        caption_color: str = "#ffffff",
        caption_size: str = "md",
        caption_x: float = 0.5,
        caption_y: float = 0.85,
    ) -> str:
        import win32con
        import win32gui
        import win32print
        import win32ui
        from PIL import ImageWin

        available, default_printer = self._get_windows_printers()
        target_printer, is_fallback = resolve_printer_name(
            self.config.get("printer_name", "CP-D80"),
            available,
            default_printer,
        )
        if not target_printer:
            raise RuntimeError("No Windows printer found")

        if is_fallback:
            logger.warning(
                "Configured printer '%s' not found; falling back to '%s'",
                self.config.get("printer_name"),
                target_printer,
            )

        size_spec = PRINT_SIZES.get(size, PRINT_SIZES["4x6"])
        configured_ids = self.config.get("paper_size_ids") or {}
        paper_id = int(configured_ids.get(size, size_spec["paper_id"]))
        form_name = str(size_spec["form_name"])

        dm = None
        handle = None
        try:
            handle = win32print.OpenPrinter(target_printer)
            printer_info = win32print.GetPrinter(handle, 2)
            dm = printer_info.get("pDevMode")
            if dm is not None:
                dm.PaperSize = paper_id
                dm.FormName = form_name
                dm.Fields |= win32con.DM_PAPERSIZE | win32con.DM_FORMNAME
                try:
                    win32print.DocumentProperties(
                        0,
                        handle,
                        target_printer,
                        dm,
                        dm,
                        win32con.DM_IN_BUFFER | win32con.DM_OUT_BUFFER,
                    )
                except Exception as exc:
                    logger.warning(
                        "Driver '%s' rejected PaperSize=%d (%s); using driver default: %s",
                        target_printer,
                        paper_id,
                        form_name,
                        exc,
                    )
                    dm = win32print.GetPrinter(handle, 2).get("pDevMode")
        finally:
            if handle is not None:
                try:
                    win32print.ClosePrinter(handle)
                except Exception:
                    pass

        raw_hdc = None
        hdc = None
        print_img = None
        doc_started = False
        doc_ended = False
        try:
            raw_hdc = win32gui.CreateDC("WINSPOOL", target_printer, dm)
            hdc = win32ui.CreateDCFromHandle(raw_hdc)
            printable_w = int(hdc.GetDeviceCaps(HORZRES))
            printable_h = int(hdc.GetDeviceCaps(VERTRES))

            print_img = prepare_print_image(
                source_path,
                mode=mode,
                paper_size=(printable_w, printable_h),
                size=size,
                orientation=orientation,
                zoom=zoom,
                pan_x=pan_x,
                pan_y=pan_y,
                rotation=rotation,
                overlay_id=overlay or None,
                text_layer_path=text_layer_path,
                caption_text=caption_text,
                caption_placement=caption_placement,
                caption_color=caption_color,
                caption_size=caption_size,
                caption_x=caption_x,
                caption_y=caption_y,
            )

            hdc.StartDoc(f"PhotoBooth_{job_id}")
            doc_started = True

            dest_rect = compute_draw_rect(
                print_img.width,
                print_img.height,
                printable_w,
                printable_h,
            )
            dib = ImageWin.Dib(print_img)
            for _ in range(copies):
                hdc.StartPage()
                dib.draw(hdc.GetHandleOutput(), dest_rect)
                hdc.EndPage()

            hdc.EndDoc()
            doc_ended = True

            logger.info(
                "Printed job %s (%s x%d, %dx%d -> %dx%d) on '%s'",
                job_id,
                size,
                copies,
                print_img.width,
                print_img.height,
                printable_w,
                printable_h,
                target_printer,
            )
            return target_printer
        except Exception:
            if hdc is not None and doc_started and not doc_ended:
                try:
                    hdc.AbortDoc()
                except Exception:
                    pass
            raise
        finally:
            if print_img is not None:
                print_img.close()
            if raw_hdc is not None:
                try:
                    win32gui.DeleteDC(raw_hdc)
                except Exception:
                    pass
