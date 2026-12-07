from __future__ import annotations

import re
import textwrap
from pathlib import Path
from typing import Any
from PIL import Image, ImageDraw, ImageFont, ImageOps

from overlays import resolve_overlay_path

Image.MAX_IMAGE_PIXELS = 80_000_000

PRINT_DPI = 300
PORTRAIT_SIZE = (1200, 1800)
LANDSCAPE_SIZE = (1800, 1200)
FIT_BORDER_RATIO = 0.03  # 3% of short edge
THUMB_MAX_SIZE = (320, 320)

PRINT_SIZES: dict[str, dict[str, Any]] = {
    "2x6": {
        "label": '2\u00d76"',
        "portrait": (600, 1800),
        "landscape": (1800, 600),
        "square": False,
        "paper_id": 525,
        "form_name": '5x15(2x6")',
    },
    "4x6": {
        "label": '4\u00d76"',
        "portrait": (1200, 1800),
        "landscape": (1800, 1200),
        "square": False,
        "paper_id": 501,
        "form_name": '10x15(4x6")',
    },
    "6x6": {
        "label": '6\u00d76"',
        "portrait": (1800, 1800),
        "landscape": (1800, 1800),
        "square": True,
        "paper_id": 517,
        "form_name": '15x15(6x6")',
    },
    "6x8": {
        "label": '6\u00d78"',
        "portrait": (1800, 2400),
        "landscape": (2400, 1800),
        "square": False,
        "paper_id": 505,
        "form_name": '15x20(6x8")',
    },
}

RESAMPLE_LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
_TRANSPOSE = getattr(Image, "Transpose", Image)
ROTATE_90 = _TRANSPOSE.ROTATE_90
ROTATE_90_CW = _TRANSPOSE.ROTATE_270
ROTATE_180 = _TRANSPOSE.ROTATE_180
ROTATE_270_CW = _TRANSPOSE.ROTATE_90


def validate_image_file(path: Path) -> str:
    """Verify that path is a readable image file and return its lowercase format."""
    try:
        with Image.open(path) as img:
            fmt = (img.format or "").lower()
            img.verify()
    except Exception as exc:
        raise ValueError(f"Invalid or unsupported image file: {exc}") from exc

    if not fmt:
        raise ValueError("Unable to determine image format")
    return fmt


def to_rgb(img: Image.Image) -> Image.Image:
    """Convert an image to RGB, compositing any alpha transparency onto pure white."""
    has_transparency = img.mode in ("RGBA", "LA", "PA") or (
        img.mode == "P" and "transparency" in img.info
    )
    if has_transparency:
        rgba = img.convert("RGBA")
        try:
            canvas = Image.new("RGB", rgba.size, (255, 255, 255))
            canvas.paste(rgba, mask=rgba.split()[3])
            return canvas
        finally:
            rgba.close()

    if img.mode != "RGB":
        return img.convert("RGB")
    return img.copy()


def load_oriented_rgb(path: Path) -> Image.Image:
    """Load an image, apply EXIF orientation first, and convert to RGB."""
    with Image.open(path) as raw:
        transposed = ImageOps.exif_transpose(raw)
        try:
            return to_rgb(transposed)
        finally:
            if transposed is not raw:
                transposed.close()


def compute_layout_boxes(
    target_w: int,
    target_h: int,
    mode: str,
    border_caption: bool = False,
) -> tuple[int, int, int, int]:
    """Return photo box (x, y, w, h) inside target_w x target_h."""
    if border_caption:
        side = round(min(target_w, target_h) * 0.035)
        bottom = max(round(target_h * 0.14), round(min(target_w, target_h) * 0.16))
        return (
            side,
            side,
            max(1, target_w - 2 * side),
            max(1, target_h - side - bottom),
        )
    if mode == "fit":
        margin = round(min(target_w, target_h) * FIT_BORDER_RATIO)
        return (
            margin,
            margin,
            max(1, target_w - 2 * margin),
            max(1, target_h - 2 * margin),
        )
    return (0, 0, target_w, target_h)


def _alpha_composite_layer(
    base_rgb: Image.Image,
    layer_path: Path,
    dest_box: tuple[int, int, int, int],
) -> None:
    """Alpha-composite a PNG overlay/text layer onto base_rgb inside dest_box."""
    box_x, box_y, box_w, box_h = dest_box
    with Image.open(layer_path) as raw_layer:
        rgba = raw_layer.convert("RGBA") if raw_layer.mode != "RGBA" else raw_layer.copy()
    resized = None
    patch_rgba = None
    composited = None
    flattened = None
    try:
        if rgba.size != (box_w, box_h):
            resized = rgba.resize((box_w, box_h), RESAMPLE_LANCZOS)
            layer_img = resized
        else:
            layer_img = rgba
        patch_rgba = base_rgb.crop((box_x, box_y, box_x + box_w, box_y + box_h)).convert("RGBA")
        composited = Image.alpha_composite(patch_rgba, layer_img)
        flattened = composited.convert("RGB")
        base_rgb.paste(flattened, (box_x, box_y))
    finally:
        for obj in (flattened, composited, patch_rgba, resized, rgba):
            if obj is not None:
                obj.close()


def _parse_hex_rgb(color: str, default: tuple[int, int, int]) -> tuple[int, int, int]:
    cleaned = str(color or "").strip()
    if re.match(r"^#[0-9a-fA-F]{6}$", cleaned):
        return (int(cleaned[1:3], 16), int(cleaned[3:5], 16), int(cleaned[5:7], 16))
    return default


def _draw_fallback_caption(
    base_rgb: Image.Image,
    caption_text: str,
    *,
    border_caption: bool,
    box_y: int,
    box_h: int,
    caption_color: str,
    caption_size: str,
    caption_x: float,
    caption_y: float,
) -> None:
    """Server-side Pillow fallback text renderer when no browser PNG text layer is sent."""
    text = str(caption_text or "").strip()
    if not text:
        return

    w, h = base_rgb.size
    short = min(w, h)
    scale_map = {"sm": 0.045, "md": 0.062, "lg": 0.082}
    px_size = max(18, int(short * scale_map.get(caption_size, 0.062)))
    if border_caption:
        strip_h = max(24, h - (box_y + box_h))
        px_size = min(px_size, int(strip_h * 0.44))

    font: ImageFont.FreeTypeFont | ImageFont.ImageFont | None = None
    for candidate in (
        "C:/Windows/Fonts/seguisb.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ):
        if Path(candidate).is_file():
            try:
                font = ImageFont.truetype(candidate, size=px_size)
                break
            except Exception:
                continue
    if font is None:
        font = ImageFont.load_default()

    default_rgb = (17, 24, 39) if border_caption else (255, 255, 255)
    fill_rgb = _parse_hex_rgb(caption_color, default_rgb)

    wrapped = textwrap.fill(text, width=26)
    lines = wrapped.splitlines() or [text]
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    try:
        draw = ImageDraw.Draw(overlay, "RGBA")
        line_h = int(px_size * 1.18)
        total_h = line_h * len(lines)
        if border_caption:
            cx = w / 2.0
            top_y = box_y + box_h + max(4, (h - (box_y + box_h) - total_h) / 2.0)
        else:
            cx = max(0.08, min(0.92, float(caption_x))) * w
            cy = max(0.08, min(0.92, float(caption_y))) * h
            top_y = cy - total_h / 2.0

        shadow_off = max(2, int(px_size * 0.06))
        for idx, line in enumerate(lines):
            bbox = draw.textbbox((0, 0), line, font=font)
            tw = bbox[2] - bbox[0]
            lx = cx - tw / 2.0 - bbox[0]
            ly = top_y + idx * line_h
            if not border_caption:
                draw.text((lx + shadow_off, ly + shadow_off), line, font=font, fill=(0, 0, 0, 165))
            draw.text((lx, ly), line, font=font, fill=(fill_rgb[0], fill_rgb[1], fill_rgb[2], 255))

        base_rgba = base_rgb.convert("RGBA")
        composited = Image.alpha_composite(base_rgba, overlay)
        base_rgb.paste(composited.convert("RGB"), (0, 0))
        composited.close()
        base_rgba.close()
    finally:
        overlay.close()


def format_print_image(
    img: Image.Image,
    size: str = "4x6",
    mode: str = "fill",
    orientation: str = "auto",
    zoom: float = 1.0,
    pan_x: float = 0.0,
    pan_y: float = 0.0,
    rotation: int = 0,
    overlay_id: str | None = None,
    overlay_path: Path | None = None,
    text_layer_path: Path | None = None,
    caption_text: str = "",
    caption_placement: str = "image",
    caption_color: str = "#ffffff",
    caption_size: str = "md",
    caption_x: float = 0.5,
    caption_y: float = 0.85,
) -> Image.Image:
    """Format an image to exact 300 DPI print dimensions with framing, overlay, and caption."""
    if size not in PRINT_SIZES:
        raise ValueError(f"Unsupported print size: {size}")
    if mode not in ("fill", "fit"):
        raise ValueError(f"Unsupported layout mode: {mode}")
    if orientation not in ("auto", "portrait", "landscape"):
        raise ValueError(f"Unsupported orientation: {orientation}")

    norm_rot = int(rotation) % 360
    if norm_rot not in (0, 90, 180, 270):
        raise ValueError(f"Rotation must be a multiple of 90 degrees, got {rotation}")

    rgb = to_rgb(img) if img.mode != "RGB" else img
    rotated = rgb
    try:
        if norm_rot == 90:
            rotated = rgb.transpose(ROTATE_90_CW)
        elif norm_rot == 180:
            rotated = rgb.transpose(ROTATE_180)
        elif norm_rot == 270:
            rotated = rgb.transpose(ROTATE_270_CW)

        spec = PRINT_SIZES[size]
        if spec["square"]:
            target_w, target_h = spec["portrait"]
        elif orientation == "portrait":
            target_w, target_h = spec["portrait"]
        elif orientation == "landscape":
            target_w, target_h = spec["landscape"]
        else:
            target_w, target_h = (
                spec["landscape"] if rotated.width > rotated.height else spec["portrait"]
            )

        has_text_layer = text_layer_path is not None and Path(text_layer_path).is_file()
        has_caption = bool(str(caption_text or "").strip()) or has_text_layer
        border_caption = (caption_placement == "border") and has_caption
        box_x, box_y, box_w, box_h = compute_layout_boxes(
            target_w,
            target_h,
            mode,
            border_caption=border_caption,
        )

        src_w, src_h = rotated.size
        zoom_val = max(1.0, min(4.0, float(zoom)))
        base_scale = (
            max(box_w / src_w, box_h / src_h)
            if mode == "fill"
            else min(box_w / src_w, box_h / src_h)
        )
        scale = base_scale * zoom_val
        draw_w = src_w * scale
        draw_h = src_h * scale

        max_pan_x = abs(draw_w - box_w) / (2.0 * box_w)
        max_pan_y = abs(draw_h - box_h) / (2.0 * box_h)
        clamped_px = max(-max_pan_x, min(max_pan_x, float(pan_x)))
        clamped_py = max(-max_pan_y, min(max_pan_y, float(pan_y)))

        dx = (box_x + box_w / 2.0 + clamped_px * box_w) - draw_w / 2.0
        dy = (box_y + box_h / 2.0 + clamped_py * box_h) - draw_h / 2.0

        dst_x0 = max(box_x, round(dx))
        dst_y0 = max(box_y, round(dy))
        dst_x1 = min(box_x + box_w, round(dx + draw_w))
        dst_y1 = min(box_y + box_h, round(dy + draw_h))

        result = Image.new("RGB", (target_w, target_h), (255, 255, 255))
        if dst_x1 > dst_x0 and dst_y1 > dst_y0:
            crop_x0 = max(0.0, min(float(src_w), (dst_x0 - dx) / scale))
            crop_y0 = max(0.0, min(float(src_h), (dst_y0 - dy) / scale))
            crop_x1 = max(crop_x0 + 1e-6, min(float(src_w), (dst_x1 - dx) / scale))
            crop_y1 = max(crop_y0 + 1e-6, min(float(src_h), (dst_y1 - dy) / scale))

            patch = rotated.resize(
                (dst_x1 - dst_x0, dst_y1 - dst_y0),
                RESAMPLE_LANCZOS,
                box=(crop_x0, crop_y0, crop_x1, crop_y1),
            )
            try:
                result.paste(patch, (dst_x0, dst_y0))
            finally:
                patch.close()

        in_photo_frame = border_caption or mode == "fit"
        ov_dest = (box_x, box_y, box_w, box_h) if in_photo_frame else (0, 0, target_w, target_h)
        resolved_overlay = overlay_path
        if resolved_overlay is None and overlay_id:
            resolved_overlay = resolve_overlay_path(
                overlay_id,
                size=size,
                width=ov_dest[2],
                height=ov_dest[3],
            )
        if resolved_overlay is not None and Path(resolved_overlay).is_file():
            _alpha_composite_layer(result, Path(resolved_overlay), ov_dest)

        if has_text_layer and text_layer_path is not None:
            _alpha_composite_layer(result, Path(text_layer_path), (0, 0, target_w, target_h))
        elif str(caption_text or "").strip():
            _draw_fallback_caption(
                result,
                caption_text,
                border_caption=border_caption,
                box_y=box_y,
                box_h=box_h,
                caption_color=caption_color,
                caption_size=caption_size,
                caption_x=caption_x,
                caption_y=caption_y,
            )

        result.info["dpi"] = (PRINT_DPI, PRINT_DPI)
        return result
    finally:
        if rotated is not rgb:
            rotated.close()
        if rgb is not img:
            rgb.close()


def format_4x6(img: Image.Image, mode: str = "fill") -> Image.Image:
    """Format an RGB image to exact 4x6 at 300 DPI (1200x1800 or 1800x1200)."""
    return format_print_image(img, size="4x6", mode=mode)


def orient_for_paper(img: Image.Image, paper_width: int, paper_height: int) -> Image.Image:
    """Rotate image 90 degrees when its orientation differs from physical paper."""
    if paper_width <= 0 or paper_height <= 0 or paper_width == paper_height:
        return img
    if img.width == img.height:
        return img

    img_landscape = img.width > img.height
    paper_landscape = paper_width > paper_height
    if img_landscape != paper_landscape:
        rotated = img.transpose(ROTATE_90)
        rotated.info["dpi"] = img.info.get("dpi", (PRINT_DPI, PRINT_DPI))
        return rotated
    return img


def compute_draw_rect(
    img_w: int,
    img_h: int,
    printable_w: int,
    printable_h: int,
) -> tuple[int, int, int, int]:
    """Compute target GDI draw rectangle (x0, y0, x1, y1) inside printable device area."""
    if printable_w <= 0 or printable_h <= 0:
        return (0, 0, max(1, printable_w), max(1, printable_h))

    img_ratio = img_w / img_h
    paper_ratio = printable_w / printable_h
    if abs(paper_ratio - img_ratio) / img_ratio <= 0.05:
        return (0, 0, printable_w, printable_h)

    scale = min(printable_w / img_w, printable_h / img_h)
    draw_w = max(1, round(img_w * scale))
    draw_h = max(1, round(img_h * scale))
    x0 = (printable_w - draw_w) // 2
    y0 = (printable_h - draw_h) // 2
    return (x0, y0, x0 + draw_w, y0 + draw_h)


def create_thumbnail(source_path: Path, thumb_path: Path) -> None:
    """Create a lightweight EXIF-corrected JPEG thumbnail for the admin UI."""
    thumb_path.parent.mkdir(parents=True, exist_ok=True)
    img = load_oriented_rgb(source_path)
    try:
        img.thumbnail(THUMB_MAX_SIZE, RESAMPLE_LANCZOS)
        img.save(thumb_path, format="JPEG", quality=80, optimize=True)
    finally:
        img.close()


def prepare_print_image(
    source_path: Path,
    mode: str = "fill",
    paper_size: tuple[int, int] | None = None,
    size: str = "4x6",
    orientation: str = "auto",
    zoom: float = 1.0,
    pan_x: float = 0.0,
    pan_y: float = 0.0,
    rotation: int = 0,
    overlay_id: str | None = None,
    overlay_path: Path | None = None,
    text_layer_path: Path | None = None,
    caption_text: str = "",
    caption_placement: str = "image",
    caption_color: str = "#ffffff",
    caption_size: str = "md",
    caption_x: float = 0.5,
    caption_y: float = 0.85,
) -> Image.Image:
    """Load, EXIF-transpose, format to target 300 DPI dimensions, and orient for paper."""
    oriented = load_oriented_rgb(source_path)
    try:
        formatted = format_print_image(
            oriented,
            size=size,
            mode=mode,
            orientation=orientation,
            zoom=zoom,
            pan_x=pan_x,
            pan_y=pan_y,
            rotation=rotation,
            overlay_id=overlay_id,
            overlay_path=overlay_path,
            text_layer_path=text_layer_path,
            caption_text=caption_text,
            caption_placement=caption_placement,
            caption_color=caption_color,
            caption_size=caption_size,
            caption_x=caption_x,
            caption_y=caption_y,
        )
    finally:
        oriented.close()

    if paper_size is None:
        return formatted

    final_img = orient_for_paper(formatted, paper_size[0], paper_size[1])
    if final_img is not formatted:
        formatted.close()
    return final_img
