"""Vygeneruje PNG ikony (pre iPad a Android) – rovnaký motív ako icon.svg.

Spustenie (len pri zmene ikony, appka to nepotrebuje):
    python3 tools/make_icons.py
Vyžaduje Pillow (pip install pillow).
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"
STAR = [(256, 78), (302, 198), (430, 204), (330, 284), (364, 408),
        (256, 338), (148, 408), (182, 284), (82, 204), (210, 198)]


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, stops, diagonal=False):
    """Lineárny gradient cez zoznam (pozícia, farba)."""
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = ((x + y) / (2 * size)) if diagonal else (y / size)
            for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
                if p0 <= t <= p1:
                    px[x, y] = lerp(c0, c1, (t - p0) / (p1 - p0))
                    break
    return img


def make(size=512, rounded=True):
    bg = gradient(size, [(0, (42, 18, 96)), (1, (11, 6, 24))])
    star_fill = gradient(size, [(0, (255, 110, 199)), (0.55, (166, 107, 255)), (1, (63, 243, 224))], diagonal=True)
    s = size / 512
    pts = [(x * s, y * s) for x, y in STAR]

    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    glow = mask.filter(ImageFilter.GaussianBlur(14 * s))
    img = bg.copy()
    img.paste(Image.new("RGB", (size, size), (255, 110, 199)), (0, 0), glow.point(lambda v: v // 2))
    img.paste(star_fill, (0, 0), mask)

    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("DejaVuSans-Bold.ttf", int(120 * s))
    except OSError:
        font = ImageFont.load_default()
    d.text((256 * s, 258 * s), "K", font=font, fill="white", anchor="mm")
    for cx, cy, r in [(410, 100, 14), (96, 382, 10), (420, 430, 7)]:
        d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill="white")

    if rounded:
        corner = Image.new("L", (size, size), 0)
        ImageDraw.Draw(corner).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(112 * s), fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(img, (0, 0), corner)
        return out
    return img.convert("RGBA")


def main():
    OUT.mkdir(exist_ok=True)
    base = make(512, rounded=True)
    full = make(512, rounded=False)  # bez rohov: pre "maskable" a iPad (zaobľuje si sám)
    base.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png")
    base.save(OUT / "icon-512.png")
    full.save(OUT / "icon-maskable-512.png")
    full.resize((180, 180), Image.LANCZOS).convert("RGB").save(OUT / "icon-180.png")
    print("Ikony uložené do", OUT)


if __name__ == "__main__":
    main()
