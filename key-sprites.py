#!/usr/bin/env python3
"""Chroma-key the painted sprites: magenta #FF00FF -> alpha, with despill,
then trim to the alpha bounding box and resize. Backdrop is only resized."""
import os
import numpy as np
from PIL import Image

SRC = os.path.join(os.path.dirname(__file__), "art-src")
OUT = os.path.join(os.path.dirname(__file__), "game", "assets")
os.makedirs(OUT, exist_ok=True)

FILES = {
    "media-generation-warden-mira-0-227c9469-117c-4439-afa1-2f7e733d636b.png": ("warden-mira.png", 512),
    "media-generation-warden-bram-0-0987d2f9-2de7-41db-a68b-78af97e3ed8d.png": ("warden-bram.png", 512),
    "media-generation-warden-sella-0-1299b133-0786-4943-9eb7-03c75e26b8e8.png": ("warden-sella.png", 512),
    "media-generation-enemy-imp-0-bc1d198c-0f08-4476-b334-70aaea321806.png": ("enemy-imp.png", 448),
    "media-generation-enemy-hound-0-8dea5127-2e9e-4d44-9800-1282d232d8b9.png": ("enemy-hound.png", 448),
    "media-generation-enemy-brute-0-34f18b61-13a2-4d5d-973c-44b1f4b92032.png": ("enemy-brute.png", 512),
    "media-generation-tile-gold-blank-0-f93822c0-9814-43d9-8698-e51aa241e39e.png": ("tile-gold.png", 320),
}
BACKDROP = "media-generation-backdrop-gate-road-0-9868a9cb-1db5-4a5a-b287-a5a3e17ddd05.png"


def key_out(path):
    img = Image.open(path).convert("RGB")
    a = np.asarray(img).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # Magenta-ness: both red and blue high while green is low.
    spill = np.minimum(r, b) - g
    # alpha: spill >= 190 -> fully transparent; <= 60 -> fully opaque; soft band between.
    t = np.clip((spill - 60.0) / 130.0, 0.0, 1.0)
    alpha = (1.0 - t) * 255.0
    # Despill / un-premultiply against pure magenta for the semi band.
    af = alpha / 255.0
    key = np.array([255.0, 0.0, 255.0], dtype=np.float32)
    fg = a.copy()
    semi = (af > 0.02) & (af < 0.999)
    if np.any(semi):
        est = (a[semi] - (1.0 - af[semi])[..., None] * key) / af[semi][..., None]
        fg[semi] = np.clip(est, 0, 255)
    # Any remaining magenta tint on opaque pixels: cap red/blue by green+spread.
    opaque = af >= 0.999
    if np.any(opaque):
        mx = np.maximum(fg[..., 0], fg[..., 2])
        excess = mx - (fg[..., 1] + 90.0)
        hit = opaque & (excess > 0) & (fg[..., 1] < 120)
        for ch in (0, 2):
            fg[..., ch] = np.where(hit, fg[..., ch] - excess * 0.7, fg[..., ch])
    out = np.dstack([np.clip(fg, 0, 255), alpha]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def trim_and_resize(img, target_h):
    alpha = np.asarray(img)[..., 3]
    ys, xs = np.where(alpha > 10)
    if len(xs) == 0:
        return img
    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    img = img.crop(box)
    w, h = img.size
    scale = target_h / h
    img = img.resize((max(1, round(w * scale)), target_h), Image.LANCZOS)
    return img


for src_name, (out_name, target_h) in FILES.items():
    img = key_out(os.path.join(SRC, src_name))
    img = trim_and_resize(img, target_h)
    img.save(os.path.join(OUT, out_name), optimize=True)
    print(out_name, img.size, os.path.getsize(os.path.join(OUT, out_name)))

bd = Image.open(os.path.join(SRC, BACKDROP)).convert("RGB")
bd = bd.resize((1600, 900), Image.LANCZOS)
bd.save(os.path.join(OUT, "backdrop-gate.jpg"), quality=88)
print("backdrop-gate.jpg", bd.size, os.path.getsize(os.path.join(OUT, "backdrop-gate.jpg")))
