#!/usr/bin/env python3
"""Stitch the three straight-ahead views (src/.tmp/_ov-L|C|R.png) into ../01-overview.png."""
import os
from PIL import Image
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.tmp')
parts = [Image.open(os.path.join(d, f'_ov-{k}.png')).convert('RGB') for k in 'LCR']
out = Image.new('RGB', (sum(p.width for p in parts), parts[0].height))
x = 0
for p in parts:
    out.paste(p, (x, 0)); x += p.width
out.save(os.path.join(d, '..', '..', '01-overview.png'))
print(out.size)

# themes board: the group scene in each theme, 2 x 2
names = ['classic', 'terminal', 'paper', 'arcade']
cells = [Image.open(os.path.join(d, f'_th-{n}.png')).convert('RGB').resize((1000, 562), Image.LANCZOS) for n in names]
board = Image.new('RGB', (2000 + 12, 1124 + 12), (34, 34, 34))
for i, c in enumerate(cells):
    board.paste(c, ((i % 2) * 1012, (i // 2) * 574))
board.save(os.path.join(d, '..', '..', '05-themes.png'))
print(board.size)
