"""Render the home-screen icons: a glowing dot-matrix "9:41" on true black.

    python tools/make_icons.py      (needs Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

GLYPHS = {
    "9": [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
    "4": [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02],
    "1": [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
}
TEXT = "9:41"
OUT = Path(__file__).resolve().parent.parent / "icons"


def render(size: int) -> Image.Image:
    s = 4  # supersample
    W = size * s
    cols = 5 + 3 + 1 + 3 + 5 + 1 + 5  # 9 ___ : ___ 4 _ 1  => 23 pitches
    pitch = W * 0.84 / cols
    dot = pitch * 0.81
    x0 = (W - (cols - 1) * pitch - dot) / 2
    y0 = (W - 6 * pitch - dot) / 2
    rad = dot * 0.14

    lit = Image.new("L", (W, W), 0)
    unlit = Image.new("L", (W, W), 0)
    dl, du = ImageDraw.Draw(lit), ImageDraw.Draw(unlit)

    def box(c, r):
        x, y = x0 + c * pitch, y0 + r * pitch
        return [x, y, x + dot, y + dot]

    col = 0
    for ch in TEXT:
        if ch == ":":
            col += 2
            for r in (1.2, 5.2):
                dl.rounded_rectangle(box(col, r), rad, fill=255)
            col += 4
            continue
        rows = GLYPHS[ch]
        for r in range(7):
            for c in range(5):
                on = rows[r] & (0x10 >> c)
                (dl if on else du).rounded_rectangle(box(col + c, r), rad, fill=255)
        col += 6

    img = Image.new("RGB", (W, W), (0, 0, 0))
    img.paste((26, 26, 28), mask=unlit)
    glow_wide = lit.filter(ImageFilter.GaussianBlur(dot * 0.45))
    glow_tight = lit.filter(ImageFilter.GaussianBlur(dot * 0.11))
    img.paste((255, 255, 255), mask=glow_wide.point(lambda v: int(v * 0.5)))
    img.paste((255, 255, 255), mask=glow_tight.point(lambda v: int(v * 0.6)))
    img.paste((255, 255, 255), mask=lit)
    return img.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for n in (180, 192, 512):
        render(n).save(OUT / f"icon-{n}.png", optimize=True)
        print("wrote", OUT / f"icon-{n}.png")
