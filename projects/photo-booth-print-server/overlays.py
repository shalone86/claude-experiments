from __future__ import annotations

import re
from pathlib import Path
from typing import Any

OVERLAYS_DIR = Path(__file__).resolve().parent / "static" / "overlays"

BUILTIN_ORDER = [
    "merry-christmas",
    "happy-birthday",
    "happy-new-year",
    "celebrate",
    "love-hearts",
    "congrats",
]

BUILTIN_LABELS: dict[str, str] = {
    "merry-christmas": "Merry Christmas",
    "happy-birthday": "Happy Birthday",
    "happy-new-year": "Happy New Year",
    "celebrate": "Celebrate",
    "love-hearts": "Love",
    "congrats": "Congrats!",
}

_VALID_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,48}$")
_VARIANT_KEYS = ("portrait", "landscape", "square", "strip", "strip-landscape")


def aspect_key_for_dimensions(size: str, width: int, height: int) -> str:
    """Return the overlay aspect key matching paper size and dimensions."""
    if str(size).strip().lower() == "2x6":
        return "strip-landscape" if width > height else "strip"
    if width == height:
        return "square"
    if width > height:
        return "landscape"
    return "portrait"


def _label_for_slug(slug: str) -> str:
    if slug in BUILTIN_LABELS:
        return BUILTIN_LABELS[slug]
    parts = [p for p in re.split(r"[-_]+", slug) if p]
    return " ".join(p.capitalize() for p in parts) or slug


def discover_overlays(overlays_dir: Path | None = None) -> list[dict[str, Any]]:
    """Scan overlays_dir for transparent PNG overlays and their aspect variants."""
    root = Path(overlays_dir) if overlays_dir is not None else OVERLAYS_DIR
    if not root.is_dir():
        return []

    base_slugs: list[str] = []
    for entry in sorted(root.iterdir()):
        if not entry.is_file() or entry.suffix.lower() != ".png":
            continue
        stem = entry.stem
        if "--" in stem:
            continue
        if not _VALID_SLUG_RE.match(stem):
            continue
        base_slugs.append(stem)

    order_map = {slug: idx for idx, slug in enumerate(BUILTIN_ORDER)}
    ordered_slugs = sorted(
        base_slugs,
        key=lambda s: (0, order_map[s], s) if s in order_map else (1, 0, s),
    )

    items: list[dict[str, Any]] = []
    for slug in ordered_slugs:
        base_url = f"/static/overlays/{slug}.png"
        variants: dict[str, str] = {"portrait": base_url}
        for key in _VARIANT_KEYS:
            if key == "portrait":
                continue
            variant_path = root / f"{slug}--{key}.png"
            variants[key] = f"/static/overlays/{slug}--{key}.png" if variant_path.is_file() else base_url
        items.append(
            {
                "id": slug,
                "label": _label_for_slug(slug),
                "thumb_url": base_url,
                "variants": variants,
            }
        )
    return items


def resolve_overlay_path(
    overlay_id: str | None,
    size: str = "4x6",
    width: int = 1200,
    height: int = 1800,
    overlays_dir: Path | None = None,
) -> Path | None:
    """Validate overlay_id and return the best matching PNG Path, or None if empty."""
    slug = str(overlay_id or "").strip().lower()
    if not slug:
        return None
    if "--" in slug or not _VALID_SLUG_RE.match(slug):
        raise ValueError(f"Invalid overlay id: {overlay_id!r}")

    root = Path(overlays_dir) if overlays_dir is not None else OVERLAYS_DIR
    base_path = root / f"{slug}.png"
    if not base_path.is_file():
        raise ValueError(f"Unknown overlay '{slug}'.")

    aspect = aspect_key_for_dimensions(size, width, height)
    if aspect != "portrait":
        variant_path = root / f"{slug}--{aspect}.png"
        if variant_path.is_file():
            return variant_path
    return base_path
