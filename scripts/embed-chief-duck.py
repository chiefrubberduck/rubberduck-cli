#!/usr/bin/env python3
"""Bake the chief duck icon (assets/duck-still-reference.png, the
pilgrimapp.org/walk duck) into lib/chief-duck-data.js as a deflated
RGBA pixel map. Run once when the reference changes; the CLI itself
needs no image tooling (node zlib inflates it at load, zero deps).

Mapping (duck-local units, shared with the procedural styles):
  u = 0 at the duck's center, v = 0 at the waterline, crown ~29.8.
In the 198x198 reference: center x=99, waterline y=163 (base sits a
few px in the water, ripple strokes below), 4.5 px per unit.
"""
from PIL import Image
import zlib, base64, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets' / 'duck-still-reference.png'
OUT = ROOT / 'lib' / 'chief-duck-data.js'

CROP = (32, 25, 166, 170)      # duck + ripple strokes, small margin
EMBED_W = 108                  # > widest on-screen render (SS buffer)
CENTER_X, WATER_Y, PX_PER_UNIT = 99, 163, 4.5   # in reference coords

im = Image.open(SRC).convert('RGBA').crop(CROP)
scale = EMBED_W / im.width
embed_h = round(im.height * scale)
small = im.resize((EMBED_W, embed_h), Image.LANCZOS)

cx = (CENTER_X - CROP[0]) * scale
water_y = (WATER_Y - CROP[1]) * scale
k = PX_PER_UNIT * scale

blob = base64.b64encode(zlib.compress(small.tobytes(), 9)).decode()
lines = '\n'.join(f"  '{blob[i:i+96]}' +" for i in range(0, len(blob), 96)).rstrip('+')

OUT.write_text(f"""'use strict';

// the chief himself: the meditating duck from pilgrimapp.org/walk,
// copied pixel for pixel (assets/duck-still-reference.png) and baked
// in as a deflated RGBA map — see scripts/embed-chief-duck.py.
// {EMBED_W}x{embed_h} px. mapping to duck-local units (u right from
// center, v up from the waterline): ix = cx + u*k, iy = waterY - v*k.

module.exports = {{
  w: {EMBED_W},
  h: {embed_h},
  cx: {cx:.3f},
  waterY: {water_y:.3f},
  k: {k:.4f},
  data:
{lines},
}};
""")
print(f'{OUT}: {EMBED_W}x{embed_h}, cx={cx:.2f} waterY={water_y:.2f} k={k:.3f}, '
      f'{len(blob)} base64 chars, file {OUT.stat().st_size} bytes')
