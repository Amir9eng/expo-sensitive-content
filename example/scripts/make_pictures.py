"""Draws the example's harmless chat pictures: a sunset over hills (assets/sunset.png) and a cat (assets/cat.png)."""
from PIL import Image, ImageDraw

W, H = 600, 450


def sunset(path):
    image = Image.new("RGB", (W, H))
    pixels = image.load()
    for y in range(H):
        t = y / H
        for x in range(W):
            pixels[x, y] = (int(255 - 40 * t), int(150 - 90 * t), int(90 + 60 * t))
    draw = ImageDraw.Draw(image)
    draw.ellipse([220, 170, 380, 330], fill=(255, 214, 102))
    draw.polygon([(0, 330), (150, 250), (300, 320), (450, 240), (600, 310), (600, 450), (0, 450)], fill=(74, 52, 92))
    draw.polygon([(0, 380), (200, 320), (420, 390), (600, 350), (600, 450), (0, 450)], fill=(46, 34, 66))
    image.save(path, optimize=True)


def cat(path):
    image = Image.new("RGB", (W, H), (190, 226, 214))
    draw = ImageDraw.Draw(image)
    body = (242, 160, 80)
    draw.ellipse([180, 220, 420, 440], fill=body)  # body
    draw.ellipse([210, 90, 390, 260], fill=body)  # head
    draw.polygon([(220, 140), (235, 50), (290, 110)], fill=body)  # ears
    draw.polygon([(380, 140), (365, 50), (310, 110)], fill=body)
    for x in (260, 340):  # eyes
        draw.ellipse([x - 14, 150, x + 14, 182], fill=(40, 40, 40))
    draw.polygon([(290, 200), (310, 200), (300, 212)], fill=(220, 100, 120))  # nose
    for dy in (-6, 6):  # whiskers
        draw.line([(240, 208 + dy), (180, 200 + dy * 2)], fill=(80, 60, 40), width=3)
        draw.line([(360, 208 + dy), (420, 200 + dy * 2)], fill=(80, 60, 40), width=3)
    draw.arc([380, 300, 500, 440], start=200, end=330, fill=body, width=26)  # tail
    image.save(path, optimize=True)


sunset("assets/sunset.png")
cat("assets/cat.png")
