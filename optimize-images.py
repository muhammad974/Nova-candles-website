#!/usr/bin/env python3
"""
NOVA Candles - image optimizer.

Put your ORIGINAL photos (jpg / png) in the _source-images folder, with the same
folder layout and file names as before:
    _source-images/products/<name>.jpg      (800x1000 portrait recommended)
    _source-images/collections/<name>.jpg
    _source-images/banners/<name>.jpg       (1600x900)
    _source-images/contact-banner.jpg, bulk-banner.jpg   (wide banners)
    _source-images/logo.png
Then run:   python3 optimize-images.py     (needs:  pip install pillow)

It writes small, fast WebP versions into the images folder. The website uses
those .webp files (several sizes per photo, the browser picks the right one).
Only the _source-images folder is NOT needed on your hosting.
"""
import os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(ROOT, "_source-images"), os.path.join(ROOT, "images")

# folder -> list of (suffix, width, quality). Empty suffix = the main file name.xyz.webp
SIZES = {
    "products":    [("", 800, 76), ("-480", 480, 74)],
    "collections": [("", 800, 76), ("-480", 480, 74)],
    "banners":     [("", 1600, 74), ("-1200", 1200, 74), ("-800", 800, 72)],
    ".":           [("", 1600, 72), ("-1000", 1000, 72), ("-640", 640, 70)],   # contact / bulk banners
}

def save(im, path, width, q, alpha=False):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im = im.convert("RGBA" if alpha else "RGB")
    im.save(path, "WEBP", quality=q, method=6)
    return os.path.getsize(path)

total_in = total_out = 0
for folder, sizes in SIZES.items():
    d = os.path.join(SRC, folder)
    if not os.path.isdir(d):
        continue
    for fn in sorted(os.listdir(d)):
        stem, ext = os.path.splitext(fn)
        if ext.lower() not in (".jpg", ".jpeg", ".png") or (folder == "." and stem == "logo"):
            continue
        im = Image.open(os.path.join(d, fn))
        outdir = os.path.join(OUT, folder) if folder != "." else OUT
        os.makedirs(outdir, exist_ok=True)
        total_in += os.path.getsize(os.path.join(d, fn))
        for suf, w, q in sizes:
            total_out += save(im, os.path.join(outdir, stem + suf + ".webp"), w, q)
        print("ok", folder, fn)

logo = os.path.join(SRC, "logo.png")
if os.path.exists(logo):
    im = Image.open(logo)
    save(im, os.path.join(OUT, "logo.webp"), 300, 80, alpha=True)
    print("ok logo")
print("done. originals %.0f KB -> main webp set %.0f KB" % (total_in / 1024, total_out / 1024))
