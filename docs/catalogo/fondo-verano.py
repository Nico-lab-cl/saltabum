# Genera img/fondo-verano.jpg (rayos de sol de la página «Promo de verano»). Necesita PyMuPDF: pip install pymupdf
# Uso: python docs/catalogo/fondo-verano.py
import math
import pathlib

import pymupdf

W, H = 816, 1056
AQUI = pathlib.Path(__file__).parent
doc = pymupdf.open()
p = doc.new_page(width=W, height=H)
p.draw_rect(pymupdf.Rect(0, 0, W, H), color=None, fill=(1, 0xC2 / 255, 0x3A / 255))
# Sol arriba a la derecha y 24 rayos más claros
cx, cy, R, n = W * 0.86, H * 0.08, 3000, 48
for k in range(0, n, 2):
    a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
    p.draw_polyline(
        [(cx, cy), (cx + R * math.cos(a0), cy + R * math.sin(a0)), (cx + R * math.cos(a1), cy + R * math.sin(a1)), (cx, cy)],
        color=None, fill=(1, 0xCF / 255, 0x5C / 255), closePath=True,
    )
p.draw_circle((cx, cy), 180, color=None, fill=(1, 0xD3 / 255, 0x6A / 255))
p.draw_circle((cx, cy), 150, color=None, fill=(1, 0xD5 / 255, 0x6E / 255))
p.get_pixmap(matrix=pymupdf.Matrix(2, 2)).save(AQUI / "img" / "fondo-verano.jpg")
