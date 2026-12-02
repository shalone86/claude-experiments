"""Draws the Three Feed launcher icon: a glowing wireframe icosahedron.

Pure geometry (no image models). Writes PNGs into app/res/mipmap-*.
Run: python3 tools/make_icons.py
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "app", "res")
BG = (10, 12, 17)
CYAN = (110, 231, 240)
VIOLET = (155, 140, 255)

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def icosahedron():
    p = (1 + 5 ** 0.5) / 2
    v = []
    for a in (-1, 1):
        for b in (-p, p):
            v += [(0, a, b), (a, b, 0), (b, 0, a)]
    edges = []
    for i in range(len(v)):
        for j in range(i + 1, len(v)):
            d = math.dist(v[i], v[j])
            if abs(d - 2) < 1e-6:
                edges.append((i, j))
    return v, edges


def rotate(pt, ax, ay):
    x, y, z = pt
    y, z = y * math.cos(ax) - z * math.sin(ax), y * math.sin(ax) + z * math.cos(ax)
    x, z = x * math.cos(ay) + z * math.sin(ay), -x * math.sin(ay) + z * math.cos(ay)
    return x, y, z


def mix(a, b, t):
    return tuple(int(round(a[k] + (b[k] - a[k]) * t)) for k in range(3))


def draw_shape(size, scale, mono=False):
    """Returns an RGBA layer with the wireframe centred, radius = scale * size."""
    ss = 4
    S = size * ss
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    verts, edges = icosahedron()
    pts = [rotate(p, 0.55, 0.35) for p in verts]
    r = max(math.sqrt(x * x + y * y + z * z) for x, y, z in pts)
    R = scale * S / r
    cx = cy = S / 2
    proj = [(cx + x * R, cy - y * R, z / r) for x, y, z in pts]
    width = max(2, int(S * 0.018))
    # back edges first, dimmer
    order = sorted(edges, key=lambda e: proj[e[0]][2] + proj[e[1]][2])
    for i, j in order:
        za = (proj[i][2] + proj[j][2]) / 2  # -1 back .. 1 front
        front = (za + 1) / 2
        if mono:
            col = (255, 255, 255, int(110 + 145 * front))
        else:
            t = (proj[i][1] + proj[j][1]) / 2 / S
            c = mix(CYAN, VIOLET, t)
            col = c + (int(90 + 165 * front),)
        w = int(width * (0.6 + 0.6 * front))
        d.line([proj[i][:2], proj[j][:2]], fill=col, width=w)
    for x, y, z in proj:
        front = (z + 1) / 2
        rad = S * (0.012 + 0.014 * front)
        col = (255, 255, 255, int(120 + 135 * front))
        d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=col)
    return layer.resize((size, size), Image.LANCZOS)


def glow(layer, size):
    g = layer.copy().filter(ImageFilter.GaussianBlur(radius=max(1, size * 0.035)))
    out = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    out.alpha_composite(g)
    out.alpha_composite(g)
    out.alpha_composite(layer)
    return out


def save(img, density, name):
    folder = os.path.join(RES, "mipmap-" + density)
    os.makedirs(folder, exist_ok=True)
    img.save(os.path.join(folder, name + ".png"), optimize=True)


def main():
    for dens, k in DENSITIES.items():
        # Adaptive icon layers: 108dp canvas, keep the shape inside the 66dp safe circle.
        fg_size = int(round(108 * k))
        save(glow(draw_shape(fg_size, 0.27), fg_size), dens, "ic_launcher_fg")
        save(draw_shape(fg_size, 0.27, mono=True), dens, "ic_launcher_mono")

        # Legacy icon (Android 7): rounded square with the shape.
        size = int(round(48 * k))
        S = size * 4
        base = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        bd = ImageDraw.Draw(base)
        pad = int(S * 0.04)
        bd.rounded_rectangle([pad, pad, S - pad, S - pad], radius=int(S * 0.22), fill=BG + (255,))
        base = base.resize((size, size), Image.LANCZOS)
        base.alpha_composite(glow(draw_shape(size, 0.34), size))
        save(base, dens, "ic_launcher")

    # A large preview for the README / release page.
    big = Image.new("RGBA", (512, 512), BG + (255,))
    big.alpha_composite(glow(draw_shape(512, 0.36), 512))
    os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
    big.save(os.path.join(ROOT, "docs", "icon.png"), optimize=True)
    print("icons written")


if __name__ == "__main__":
    main()
