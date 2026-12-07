from __future__ import annotations

import math
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw, ImageFont

from overlays import OVERLAYS_DIR

ASPECT_SIZES: dict[str, tuple[int, int]] = {
    "portrait": (1200, 1800),
    "landscape": (1800, 1200),
    "square": (1800, 1800),
    "strip": (600, 1800),
    "strip-landscape": (1800, 600),
}

SUPERSAMPLE = 2

_SCRIPT_FONTS = [
    "/System/Library/Fonts/Supplemental/SnellRoundhand.ttc",
    "/System/Library/Fonts/Supplemental/Brush Script.ttf",
    "/System/Library/Fonts/Supplemental/SignPainter.ttc",
    "C:/Windows/Fonts/Gabriola.ttf",
    "C:/Windows/Fonts/segoescb.ttf",
]

_SERIF_FONTS = [
    "/System/Library/Fonts/Supplemental/Didot.ttc",
    "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
    "/System/Library/Fonts/Supplemental/Baskerville.ttc",
    "C:/Windows/Fonts/georgiab.ttf",
]

_BOLD_FONTS = [
    "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/seguisb.ttf",
]


def _load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in candidates:
        p = Path(path)
        if p.is_file():
            try:
                return ImageFont.truetype(str(p), size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def _star_points(cx: float, cy: float, outer_r: float, inner_r: float, points: int = 5, angle_offset: float = -math.pi / 2) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    step = math.pi / points
    for i in range(points * 2):
        r = outer_r if i % 2 == 0 else inner_r
        ang = angle_offset + i * step
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    return pts


def _draw_sparkle(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill: tuple[int, int, int, int]) -> None:
    draw.polygon(_star_points(cx, cy, r, r * 0.24, points=4, angle_offset=-math.pi / 2), fill=fill)


def _draw_snowflake(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, fill: tuple[int, int, int, int], width: int) -> None:
    for i in range(6):
        ang = i * (math.pi / 3.0)
        x1 = cx + math.cos(ang) * r
        y1 = cy + math.sin(ang) * r
        draw.line([(cx, cy), (x1, y1)], fill=fill, width=width)
        branch_r = r * 0.56
        branch_len = r * 0.28
        bx = cx + math.cos(ang) * branch_r
        by = cy + math.sin(ang) * branch_r
        for side in (-0.65, 0.65):
            draw.line(
                [(bx, by), (bx + math.cos(ang + side) * branch_len, by + math.sin(ang + side) * branch_len)],
                fill=fill,
                width=max(2, width - 1),
            )
    draw.ellipse([cx - width * 0.9, cy - width * 0.9, cx + width * 0.9, cy + width * 0.9], fill=fill)


def _draw_heart(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float, fill: tuple[int, int, int, int], rot_deg: float = 0.0) -> None:
    pts: list[tuple[float, float]] = []
    rad = math.radians(rot_deg)
    cos_r, sin_r = math.cos(rad), math.sin(rad)
    scale = size / 18.0
    for step in range(48):
        t = (step / 48.0) * 2.0 * math.pi
        hx = 16.0 * (math.sin(t) ** 3)
        hy = -(13.0 * math.cos(t) - 5.0 * math.cos(2 * t) - 2.0 * math.cos(3 * t) - math.cos(4 * t))
        px = hx * scale
        py = hy * scale
        rx = cx + px * cos_r - py * sin_r
        ry = cy + px * sin_r + py * cos_r
        pts.append((rx, ry))
    draw.polygon(pts, fill=fill)


def _draw_holly_cluster(draw: ImageDraw.ImageDraw, cx: float, cy: float, s: float, flip_x: bool = False) -> None:
    sign = -1.0 if flip_x else 1.0
    leaves = [
        (0.0, 28.0, (22, 101, 52, 245)),
        (48.0, 14.0, (21, 128, 61, 245)),
        (16.0, 72.0, (20, 83, 45, 245)),
    ]
    for ang_deg, length_s, color in leaves:
        ang = math.radians(ang_deg)
        l_len = s * length_s
        l_w = s * 13.0
        pts: list[tuple[float, float]] = []
        for idx in range(13):
            u = idx / 12.0
            wave = math.sin(u * math.pi) * l_w * (1.0 if idx % 2 == 0 else 0.72)
            lx = u * l_len
            ly = wave
            rx = cx + sign * (lx * math.cos(ang) - ly * math.sin(ang))
            ry = cy + (lx * math.sin(ang) + ly * math.cos(ang))
            pts.append((rx, ry))
        for idx in range(12, -1, -1):
            u = idx / 12.0
            wave = -math.sin(u * math.pi) * l_w * (1.0 if idx % 2 == 0 else 0.72)
            lx = u * l_len
            ly = wave
            rx = cx + sign * (lx * math.cos(ang) - ly * math.sin(ang))
            ry = cy + (lx * math.sin(ang) + ly * math.cos(ang))
            pts.append((rx, ry))
        draw.polygon(pts, fill=color)

    berries = [
        (cx + sign * s * 8.0, cy + s * 8.0),
        (cx + sign * s * 18.0, cy + s * 4.0),
        (cx + sign * s * 12.0, cy + s * 17.0),
    ]
    br = s * 6.5
    for bx, by in berries:
        draw.ellipse([bx - br, by - br, bx + br, by + br], fill=(185, 28, 28, 255))
        hr = br * 0.35
        draw.ellipse([bx - br * 0.45, by - br * 0.45, bx - br * 0.45 + hr, by - br * 0.45 + hr], fill=(254, 202, 202, 220))


def _draw_balloon(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    fill: tuple[int, int, int, int],
    string_drift: float,
) -> None:
    knot_y = cy + ry + rx * 0.14
    pts: list[tuple[float, float]] = []
    for i in range(14):
        u = i / 13.0
        sx = cx + math.sin(u * math.pi * 2.0) * (rx * 0.25) + string_drift * u
        sy = knot_y + u * ry * 2.1
        pts.append((sx, sy))
    draw.line(pts, fill=(255, 255, 255, 195), width=max(2, int(rx * 0.08)))
    draw.polygon([(cx - rx * 0.16, knot_y), (cx + rx * 0.16, knot_y), (cx, cy + ry * 0.92)], fill=fill)
    draw.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill)
    draw.ellipse(
        [cx - rx * 0.56, cy - ry * 0.62, cx - rx * 0.16, cy - ry * 0.18],
        fill=(255, 255, 255, 130),
    )


def _draw_banner_text(
    draw: ImageDraw.ImageDraw,
    w: int,
    h: int,
    text: str,
    *,
    font_candidates: list[str],
    fill: tuple[int, int, int, int],
    pill_fill: tuple[int, int, int, int],
    pill_outline: tuple[int, int, int, int] | None = None,
    shadow_fill: tuple[int, int, int, int] = (0, 0, 0, 150),
    bottom_offset_ratio: float = 0.055,
    font_scale: float = 0.068,
) -> None:
    short_edge = min(w, h)
    font_size = max(28, int(short_edge * font_scale))
    max_text_w = w * 0.84
    font = _load_font(font_candidates, font_size)
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    while tw > max_text_w and font_size > 20:
        font_size = int(font_size * 0.9)
        font = _load_font(font_candidates, font_size)
        bbox = draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]

    th = bbox[3] - bbox[1]
    pad_x = int(short_edge * 0.055)
    pad_y = int(short_edge * 0.022)
    pill_w = min(int(w * 0.90), tw + pad_x * 2)
    pill_h = th + pad_y * 2
    cx = w / 2.0
    cy = h - max(pill_h * 0.65, h * bottom_offset_ratio)

    x0 = int(cx - pill_w / 2.0)
    y0 = int(cy - pill_h / 2.0)
    x1 = int(cx + pill_w / 2.0)
    y1 = int(cy + pill_h / 2.0)
    radius = pill_h // 2

    if pill_fill[3] > 0:
        draw.rounded_rectangle(
            [x0, y0, x1, y1],
            radius=radius,
            fill=pill_fill,
            outline=pill_outline,
            width=max(2, int(short_edge * 0.004)) if pill_outline else 0,
        )

    tx = cx - (bbox[0] + bbox[2]) / 2.0
    ty = cy - (bbox[1] + bbox[3]) / 2.0
    off = max(2, int(short_edge * 0.003))
    draw.text((tx + off, ty + off), text, font=font, fill=shadow_fill)
    draw.text((tx, ty), text, font=font, fill=fill)


def _draw_frame_border(
    draw: ImageDraw.ImageDraw,
    w: int,
    h: int,
    *,
    outer_color: tuple[int, int, int, int],
    inner_color: tuple[int, int, int, int] | None = None,
) -> None:
    short = min(w, h)
    m1 = int(short * 0.024)
    w1 = max(3, int(short * 0.006))
    draw.rectangle([m1, m1, w - m1, h - m1], outline=outer_color, width=w1)
    if inner_color is not None:
        m2 = m1 + max(8, int(short * 0.014))
        w2 = max(2, int(short * 0.0028))
        draw.rectangle([m2, m2, w - m2, h - m2], outline=inner_color, width=w2)


def _render_merry_christmas(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    gold = (245, 196, 81, 245)
    crimson = (153, 27, 27, 232)
    snow = (255, 255, 255, 230)

    _draw_frame_border(draw, w, h, outer_color=(185, 28, 28, 235), inner_color=gold)

    s = short / 460.0
    margin = int(short * 0.032)
    _draw_holly_cluster(draw, margin, margin, s * 0.72, flip_x=False)
    _draw_holly_cluster(draw, w - margin, margin, s * 0.72, flip_x=True)

    sw = max(2, int(short * 0.004))
    _draw_snowflake(draw, int(w * 0.24), int(short * 0.085), short * 0.034, snow, sw)
    _draw_snowflake(draw, int(w * 0.76), int(short * 0.085), short * 0.034, snow, sw)
    _draw_sparkle(draw, int(w * 0.50), int(short * 0.055), short * 0.024, gold)

    _draw_banner_text(
        draw,
        w,
        h,
        "Merry Christmas",
        font_candidates=_SCRIPT_FONTS + _SERIF_FONTS,
        fill=(255, 250, 235, 255),
        pill_fill=crimson,
        pill_outline=gold,
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.072,
    )


def _render_happy_birthday(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    _draw_frame_border(draw, w, h, outer_color=(245, 158, 11, 225))

    rx = short * 0.052
    ry = short * 0.064
    _draw_balloon(draw, w * 0.09, short * 0.095, rx, ry, (239, 68, 68, 242), rx * 0.4)
    _draw_balloon(draw, w * 0.17, short * 0.075, rx * 0.9, ry * 0.9, (59, 130, 246, 242), -rx * 0.3)
    _draw_balloon(draw, w * 0.91, short * 0.095, rx, ry, (245, 158, 11, 245), -rx * 0.4)
    _draw_balloon(draw, w * 0.83, short * 0.075, rx * 0.9, ry * 0.9, (16, 185, 129, 242), rx * 0.3)

    confetti = [
        (0.28, 0.05, (236, 72, 153, 230)),
        (0.38, 0.035, (250, 204, 21, 235)),
        (0.62, 0.038, (59, 130, 246, 230)),
        (0.72, 0.052, (16, 185, 129, 230)),
        (0.06, 0.45, (250, 204, 21, 220)),
        (0.94, 0.45, (236, 72, 153, 220)),
        (0.06, 0.72, (59, 130, 246, 220)),
        (0.94, 0.72, (16, 185, 129, 220)),
    ]
    cr = short * 0.011
    for fx, fy, color in confetti:
        cx, cy = w * fx, h * fy
        draw.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=color)

    _draw_banner_text(
        draw,
        w,
        h,
        "Happy Birthday!",
        font_candidates=_BOLD_FONTS,
        fill=(255, 255, 255, 255),
        pill_fill=(219, 39, 119, 235),
        pill_outline=(253, 224, 71, 250),
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.064,
    )


def _render_happy_new_year(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    gold = (251, 191, 36, 245)
    champagne = (254, 243, 199, 235)
    _draw_frame_border(draw, w, h, outer_color=gold, inner_color=champagne)

    # Corner Art-Deco accents & firework bursts
    for fx, fy in [(w * 0.13, short * 0.10), (w * 0.87, short * 0.10)]:
        r = short * 0.058
        for i in range(12):
            ang = i * (math.pi / 6.0)
            inner = r * 0.28
            outer = r * (1.0 if i % 2 == 0 else 0.68)
            col = gold if i % 2 == 0 else champagne
            draw.line(
                [(fx + math.cos(ang) * inner, fy + math.sin(ang) * inner),
                 (fx + math.cos(ang) * outer, fy + math.sin(ang) * outer)],
                fill=col,
                width=max(2, int(short * 0.004)),
            )
            tip_r = max(2, short * 0.005)
            tx, ty = fx + math.cos(ang) * outer, fy + math.sin(ang) * outer
            draw.ellipse([tx - tip_r, ty - tip_r, tx + tip_r, ty + tip_r], fill=col)

    _draw_sparkle(draw, w * 0.30, short * 0.06, short * 0.022, champagne)
    _draw_sparkle(draw, w * 0.70, short * 0.06, short * 0.022, champagne)
    _draw_sparkle(draw, w * 0.50, short * 0.05, short * 0.028, gold)

    _draw_banner_text(
        draw,
        w,
        h,
        "Happy New Year",
        font_candidates=_SERIF_FONTS + _BOLD_FONTS,
        fill=(254, 243, 199, 255),
        pill_fill=(15, 23, 42, 232),
        pill_outline=gold,
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.064,
    )


def _render_celebrate(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    _draw_frame_border(draw, w, h, outer_color=(37, 99, 235, 220))

    # Top bunting garland
    m = int(short * 0.026)
    colors = [
        (239, 68, 68, 240),
        (245, 158, 11, 240),
        (16, 185, 129, 240),
        (59, 130, 246, 240),
        (168, 85, 247, 240),
    ]
    num_flags = 9 if w >= h else 7
    span = w - 2 * m
    step = span / num_flags
    rope_pts: list[tuple[float, float]] = []
    for i in range(num_flags + 1):
        u = i / num_flags
        sag = math.sin(u * math.pi) * (short * 0.032)
        rope_pts.append((m + i * step, m + short * 0.015 + sag))
    draw.line(rope_pts, fill=(255, 255, 255, 225), width=max(2, int(short * 0.004)))

    for i in range(num_flags):
        p0 = rope_pts[i]
        p1 = rope_pts[i + 1]
        mid_x = (p0[0] + p1[0]) / 2.0
        tip_y = (p0[1] + p1[1]) / 2.0 + short * 0.055
        inset = step * 0.08
        draw.polygon(
            [(p0[0] + inset, p0[1]), (p1[0] - inset, p1[1]), (mid_x, tip_y)],
            fill=colors[i % len(colors)],
        )

    for fx, fy, c in [(0.07, 0.35, colors[1]), (0.93, 0.35, colors[0]), (0.07, 0.70, colors[3]), (0.93, 0.70, colors[2])]:
        draw.polygon(_star_points(w * fx, h * fy, short * 0.022, short * 0.01, points=5), fill=c)

    _draw_banner_text(
        draw,
        w,
        h,
        "Let's Celebrate!",
        font_candidates=_BOLD_FONTS,
        fill=(255, 255, 255, 255),
        pill_fill=(37, 99, 235, 232),
        pill_outline=(250, 204, 21, 245),
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.064,
    )


def _render_love_hearts(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    rose = (225, 29, 72, 232)
    pink = (244, 114, 182, 235)
    gold = (245, 196, 81, 235)

    _draw_frame_border(draw, w, h, outer_color=rose, inner_color=gold)

    _draw_heart(draw, w * 0.11, short * 0.09, short * 0.036, rose, rot_deg=-15)
    _draw_heart(draw, w * 0.20, short * 0.065, short * 0.022, pink, rot_deg=12)
    _draw_heart(draw, w * 0.89, short * 0.09, short * 0.036, rose, rot_deg=15)
    _draw_heart(draw, w * 0.80, short * 0.065, short * 0.022, pink, rot_deg=-12)
    _draw_sparkle(draw, w * 0.50, short * 0.055, short * 0.022, gold)

    _draw_heart(draw, w * 0.09, h * 0.86, short * 0.024, pink, rot_deg=-10)
    _draw_heart(draw, w * 0.91, h * 0.86, short * 0.024, pink, rot_deg=10)

    _draw_banner_text(
        draw,
        w,
        h,
        "Love",
        font_candidates=_SCRIPT_FONTS + _SERIF_FONTS,
        fill=(255, 255, 255, 255),
        pill_fill=rose,
        pill_outline=gold,
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.082,
    )


def _render_congrats(draw: ImageDraw.ImageDraw, w: int, h: int) -> None:
    short = min(w, h)
    gold = (245, 196, 81, 245)
    navy = (30, 41, 59, 236)

    _draw_frame_border(draw, w, h, outer_color=gold, inner_color=(255, 255, 255, 210))

    draw.polygon(_star_points(w * 0.11, short * 0.085, short * 0.036, short * 0.016, 5), fill=gold)
    draw.polygon(_star_points(w * 0.20, short * 0.060, short * 0.020, short * 0.009, 5), fill=(254, 243, 199, 235))
    draw.polygon(_star_points(w * 0.89, short * 0.085, short * 0.036, short * 0.016, 5), fill=gold)
    draw.polygon(_star_points(w * 0.80, short * 0.060, short * 0.020, short * 0.009, 5), fill=(254, 243, 199, 235))
    _draw_sparkle(draw, w * 0.50, short * 0.055, short * 0.025, gold)

    _draw_banner_text(
        draw,
        w,
        h,
        "Congratulations!",
        font_candidates=_SERIF_FONTS + _BOLD_FONTS,
        fill=(254, 243, 199, 255),
        pill_fill=navy,
        pill_outline=gold,
        bottom_offset_ratio=0.065 if h >= w else 0.095,
        font_scale=0.062,
    )


THEMES: dict[str, Callable[[ImageDraw.ImageDraw, int, int], None]] = {
    "merry-christmas": _render_merry_christmas,
    "happy-birthday": _render_happy_birthday,
    "happy-new-year": _render_happy_new_year,
    "celebrate": _render_celebrate,
    "love-hearts": _render_love_hearts,
    "congrats": _render_congrats,
}


def generate_all(output_dir: Path | None = None) -> list[Path]:
    out = Path(output_dir) if output_dir is not None else OVERLAYS_DIR
    out.mkdir(parents=True, exist_ok=True)
    generated: list[Path] = []
    resample = getattr(Image, "Resampling", Image).LANCZOS

    for slug, renderer in THEMES.items():
        for aspect, (w, h) in ASPECT_SIZES.items():
            hi = Image.new("RGBA", (w * SUPERSAMPLE, h * SUPERSAMPLE), (0, 0, 0, 0))
            try:
                draw = ImageDraw.Draw(hi, "RGBA")
                renderer(draw, w * SUPERSAMPLE, h * SUPERSAMPLE)
                final_img = hi.resize((w, h), resample)
            finally:
                hi.close()

            filename = f"{slug}.png" if aspect == "portrait" else f"{slug}--{aspect}.png"
            target = out / filename
            try:
                final_img.save(target, format="PNG", optimize=True)
                generated.append(target)
            finally:
                final_img.close()
    return generated


if __name__ == "__main__":
    paths = generate_all()
    total_bytes = sum(p.stat().st_size for p in paths)
    print(f"Generated {len(paths)} overlays ({total_bytes / 1024:.1f} KB total) in {OVERLAYS_DIR}")
