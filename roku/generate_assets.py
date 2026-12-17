#!/usr/bin/env python3
"""Rasterize the channel icons, splashes, scrim, and 1080p backdrop.

Artwork is drawn at the exact pixel sizes Roku checks. The backdrop is the
existing public photo, scaled up to the FHD coordinate space.
"""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
SRC_BACKDROP = REPO / "public" / "tvos-backdrop.jpg"
OUT = ROOT / "images"

FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_SEMI = "/usr/share/fonts/truetype/macos/Inter-SemiBold.ttf"
FALLBACK = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
FALLBACK_BOLD = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"

INK = (248, 250, 252)
MUTED = (220, 230, 245)
AMBER = (245, 158, 11)
NIGHT = (5, 7, 11)


def font(path: str, size: int, fallback: str) -> ImageFont.FreeTypeFont:
    chosen = path if Path(path).exists() else fallback
    return ImageFont.truetype(chosen, size)


def sample_scene(backdrop: Image.Image) -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    rgb = backdrop.convert("RGB")
    width, height = rgb.size
    glow = rgb.getpixel((width // 2, int(height * 0.46)))
    sky = rgb.getpixel((width // 2, int(height * 0.18)))
    return glow, sky


def vertical_gradient(size: tuple[int, int], stops: list[tuple[float, tuple[int, int, int, int]]]) -> Image.Image:
    width, height = size
    column = Image.new("RGBA", (1, height))
    pixels = column.load()
    for y in range(height):
        t = 0 if height == 1 else y / (height - 1)
        rgba = stops[-1][1]
        for index in range(len(stops) - 1):
            left_t, left = stops[index]
            right_t, right = stops[index + 1]
            if t <= right_t or index == len(stops) - 2:
                span = right_t - left_t
                mix = 0 if span <= 0 else (t - left_t) / span
                mix = max(0.0, min(1.0, mix))
                mix = mix * mix * (3 - 2 * mix)
                rgba = tuple(int(left[channel] + (right[channel] - left[channel]) * mix) for channel in range(4))
                break
        pixels[0, y] = rgba
    return column.resize((width, height), Image.Resampling.NEAREST)


def atmosphere(size: tuple[int, int], glow: tuple[int, int, int], sky: tuple[int, int, int], photo: Image.Image | None, photo_alpha: float) -> Image.Image:
    width, height = size
    base = vertical_gradient(
        size,
        [
            (0.0, (*NIGHT, 255)),
            (0.42, (sky[0] // 5, sky[1] // 5, max(sky[2] // 4, 16), 255)),
            (1.0, (*NIGHT, 255)),
        ],
    )
    glow_layer = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow_layer)
    ellipse = [
        int(width * 0.08),
        int(height * 0.46),
        int(width * 0.92),
        int(height * 0.78),
    ]
    draw.ellipse(ellipse, fill=(*glow, 150))
    draw.ellipse(
        [int(width * 0.28), int(height * 0.50), int(width * 0.72), int(height * 0.66)],
        fill=(255, 196, 140, 90),
    )
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=max(8, width // 48)))
    frame = Image.alpha_composite(base, glow_layer)
    if photo is not None and photo_alpha > 0:
        scaled = photo.convert("RGB").resize(size, Image.Resampling.LANCZOS)
        scaled = ImageEnhance.Brightness(scaled).enhance(0.55)
        scaled = ImageEnhance.Color(scaled).enhance(0.85)
        veil = Image.new("RGBA", size, (0, 0, 0, 0))
        veil.paste(scaled)
        # Fade the photo so type stays on a near-solid night field.
        mask = vertical_gradient(
            size,
            [
                (0.0, (255, 255, 255, int(255 * photo_alpha * 0.35))),
                (0.48, (255, 255, 255, int(255 * photo_alpha))),
                (1.0, (255, 255, 255, int(255 * photo_alpha * 0.25))),
            ],
        )
        frame = Image.composite(Image.alpha_composite(frame, veil), frame, mask.getchannel("A"))
    return frame.convert("RGB")


def tracked(draw: ImageDraw.ImageDraw, text: str, origin: tuple[int, int], face: ImageFont.FreeTypeFont, fill: tuple[int, int, int], tracking: int) -> None:
    x, y = origin
    for glyph in text:
        draw.text((x, y), glyph, font=face, fill=fill)
        box = draw.textbbox((x, y), glyph, font=face)
        x += (box[2] - box[0]) + tracking


def draw_poster(size: tuple[int, int], glow: tuple[int, int, int], sky: tuple[int, int, int]) -> Image.Image:
    width, height = size
    image = atmosphere(size, glow, sky, None, 0)
    draw = ImageDraw.Draw(image)
    pad = max(16, int(width * 0.08))
    kicker = font(FONT_SEMI, max(11, int(height * 0.075)), FALLBACK_BOLD)
    word = font(FONT_MED, max(28, int(height * 0.22)), FALLBACK)
    kicker_y = int(height * 0.34)
    tracked(draw, "MORNING", (pad, kicker_y), kicker, MUTED, max(1, width // 140))
    draw.text((pad, kicker_y + int(height * 0.12)), "Board", font=word, fill=INK)
    bar_y = kicker_y + int(height * 0.40)
    bar_w = max(22, int(width * 0.16))
    draw.rounded_rectangle((pad, bar_y, pad + bar_w, bar_y + max(2, height // 70)), radius=1, fill=AMBER)
    return image


def draw_splash(size: tuple[int, int], glow: tuple[int, int, int], sky: tuple[int, int, int], photo: Image.Image) -> Image.Image:
    del glow, sky
    width, height = size
    image = photo.convert("RGB").resize(size, Image.Resampling.LANCZOS)
    image = ImageEnhance.Brightness(image).enhance(0.78)
    image = ImageEnhance.Color(image).enhance(0.92)
    scrim = vertical_gradient(
        size,
        [
            (0.00, (*NIGHT, 214)),
            (0.30, (*NIGHT, 96)),
            (0.50, (*NIGHT, 28)),
            (0.72, (*NIGHT, 110)),
            (1.00, (*NIGHT, 176)),
        ],
    )
    image = Image.alpha_composite(image.convert("RGBA"), scrim).convert("RGB")
    draw = ImageDraw.Draw(image)
    title = font(FONT_MED, max(42, int(height * 0.064)), FALLBACK)
    text = "Morning Board"
    box = draw.textbbox((0, 0), text, font=title)
    text_w = box[2] - box[0]
    text_h = box[3] - box[1]
    x = (width - text_w) // 2
    y = int(height * 0.34) - text_h // 2
    bar_w = max(36, int(width * 0.042))
    bar_h = max(3, height // 300)
    bar_x = (width - bar_w) // 2
    bar_y = y - int(height * 0.04)
    draw.rounded_rectangle((bar_x, bar_y, bar_x + bar_w, bar_y + bar_h), radius=1, fill=AMBER)
    draw.text((x, y), text, font=title, fill=INK)
    return image


def amber_dot() -> Image.Image:
    size = 64
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.ellipse((4, 4, 60, 60), fill=(*AMBER, 70))
    draw.ellipse((10, 10, 54, 54), fill=(*AMBER, 255))
    draw.ellipse((20, 16, 36, 30), fill=(255, 220, 160, 110))
    return image.resize((32, 32), Image.Resampling.LANCZOS)


def save_png(image: Image.Image, path: Path) -> None:
    image.save(path, format="PNG", optimize=True)


def main() -> int:
    if not SRC_BACKDROP.exists():
        print(f"missing backdrop: {SRC_BACKDROP}", file=sys.stderr)
        return 1
    OUT.mkdir(parents=True, exist_ok=True)
    photo = Image.open(SRC_BACKDROP).convert("RGB")
    glow, sky = sample_scene(photo)

    board = photo.resize((1920, 1080), Image.Resampling.LANCZOS)
    board = board.filter(ImageFilter.UnsharpMask(radius=1.1, percent=35, threshold=2))
    board.save(
        OUT / "tvos-backdrop.jpg",
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling=2,
    )

    scrim = vertical_gradient(
        (1920, 1080),
        [
            (0.00, (*NIGHT, 176)),
            (0.20, (*NIGHT, 132)),
            (0.46, (*NIGHT, 68)),
            (0.64, (*NIGHT, 128)),
            (1.00, (*NIGHT, 188)),
        ],
    )
    save_png(scrim, OUT / "scrim_fhd.png")
    save_png(amber_dot(), OUT / "dot_amber.png")
    save_png(draw_poster((290, 218), glow, sky), OUT / "channel-poster_hd.png")
    save_png(draw_poster((214, 144), glow, sky), OUT / "channel-poster_sd.png")
    save_png(draw_splash((1920, 1080), glow, sky, photo), OUT / "splash_fhd.png")
    save_png(draw_splash((1280, 720), glow, sky, photo), OUT / "splash_hd.png")

    for name in sorted(path.name for path in OUT.iterdir() if path.is_file()):
        path = OUT / name
        print(f"{name:28} {path.stat().st_size:8d}  {Image.open(path).size} {Image.open(path).mode}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
