"""Draws a portrait and a record sleeve for each person in people.json.
draw-people.py <folder>. Needs Pillow. Nobody real is pictured."""
import json, math, pathlib, random, sys
from PIL import Image, ImageDraw, ImageFilter

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
W, H = 1080, 1440
rgb = lambda h: tuple(int(h[i : i + 2], 16) for i in (1, 3, 5))
mix = lambda a, b, t: tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def backdrop(a, b):
    strip = Image.new("RGB", (1, H))
    for y in range(H):
        strip.putpixel((0, y), mix(a, b, y / H))
    return strip.resize((W, H))


def portrait(skin, hair, style, top, back, seed):
    r = random.Random(seed)
    skin, hair, top, back = map(rgb, (skin, hair, top, back))
    im = backdrop(back, mix(back, (15, 12, 25), 0.55))
    d = ImageDraw.Draw(im)
    for i in range(6, 0, -1):
        s = 95 * i
        d.ellipse((W / 2 - s, 560 - s, W / 2 + s, 560 + s), fill=mix(back, (255, 255, 255), 0.04 * (7 - i)))
    shade, dark = mix(skin, (40, 15, 20), 0.25), mix(hair, (0, 0, 0), 0.3)
    e = lambda x0, y0, x1, y1, f: d.ellipse((x0, y0, x1, y1), fill=f)
    if style in ("long", "scarf"):
        d.rounded_rectangle((270, 330, 810, 1150), 260, fill=top if style == "scarf" else hair)
    if style == "bob":
        d.rounded_rectangle((265, 330, 815, 860), 220, fill=hair)
    if style == "afro":
        e(210, 180, 870, 800, hair)
    if style == "curly":
        for i in range(26):
            t = math.pi * (0.9 + 1.2 * i / 25)
            x, y = 540 + 265 * math.cos(t), 590 + 310 * math.sin(t)
            e(x - 95, y - 95, x + 95, y + 95, hair if i % 2 else dark)
    if style == "braids":
        for x in (285, 340, 740, 795):
            for y in range(480, 1130, 62):
                e(x - 34, y, x + 34, y + 74, hair if (y // 62) % 2 else dark)
    if style == "bun":
        e(430, 130, 650, 350, hair)
    e(120, 1010, 960, 1950, top)
    d.rounded_rectangle((450, 800, 630, 1090), 80, fill=shade)
    e(400, 1000, 680, 1120, shade)
    e(322, 560, 392, 690, shade)
    e(688, 560, 758, 690, shade)
    e(350, 350, 730, 900, skin)
    if style == "beard":
        d.pieslice((350, 430, 730, 940), 12, 168, fill=hair)
        e(420, 560, 660, 800, skin)
    if style != "scarf":
        depth = {"buzz": 150, "fringe": 250, "bob": 230}.get(style, 185)
        cap = Image.new("L", (W, H))
        c = ImageDraw.Draw(cap)
        c.ellipse((335, 300, 745, 880), fill=255)
        c.rectangle((0, 330 + depth, W, H), fill=0)
        if style not in ("fringe", "buzz", "cap"):
            c.ellipse((400, 330 + depth - 60, 800, 330 + depth + 260), fill=0)
        im.paste(mix(hair, skin, 0.45) if style == "buzz" else hair, mask=cap)
        d = ImageDraw.Draw(im)
    else:
        d.arc((315, 310, 765, 960), 0, 360, fill=top, width=62)
        d.rounded_rectangle((400, 880, 680, 1100), 90, fill=mix(top, (0, 0, 0), 0.12))
    if style == "cap":
        d.pieslice((330, 270, 750, 720), 180, 360, fill=top)
        d.rounded_rectangle((300, 480, 700, 522), 20, fill=mix(top, (0, 0, 0), 0.3))
    for x in (455, 625):
        d.arc((x - 42, 560, x + 42, 625), 200, 340, fill=dark, width=11)
        e(x - 15, 610, x + 15, 646, (28, 20, 24))
    d.arc((510, 640, 570, 730), 40, 140, fill=shade, width=9)
    d.arc((465, 700, 615, 810), 25, 155, fill=mix(skin, (150, 20, 40), 0.6), width=13)
    if r.random() < 0.35:
        for x in (455, 625):
            e2 = (x - 66, 565, x + 66, 690)
            d.ellipse(e2, outline=(25, 22, 30), width=9)
        d.line((521, 620, 559, 620), fill=(25, 22, 30), width=9)
    return im.filter(ImageFilter.SMOOTH_MORE)


def sleeve(a, b, seed):
    r = random.Random(seed)
    a, b = rgb(a), rgb(b)
    im = backdrop(mix(a, (0, 0, 0), 0.2), a)
    d = ImageDraw.Draw(im)
    x, y = r.randint(340, 740), r.randint(480, 900)
    kind = seed % 3
    for i in range(12, 0, -1):
        s, f = i * 46, b if i % 2 else mix(a, (0, 0, 0), 0.35)
        if kind == 0:
            d.ellipse((x - s, y - s, x + s, y + s), fill=f)
        elif kind == 1:
            d.rectangle((0, H - i * 105, W, H - i * 105 + 58), fill=f)
        else:
            d.polygon([(x, y - s * 1.3), (x + s, y + s), (x - s, y + s)], fill=f)
    return im


for n, p in enumerate(json.load(open(pathlib.Path(__file__).with_name("people.json"), encoding="utf8")), 1):
    if p["look"]:
        skin, hair, style, top, back = p["look"]
        portrait(skin, hair, style, top, back, n).save(out / f"{n:02}-1.jpg", quality=88)
        sleeve(top, back, n).save(out / f"{n:02}-2.jpg", quality=88)
