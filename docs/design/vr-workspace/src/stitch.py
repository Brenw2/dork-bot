#!/usr/bin/env python3
"""Stitch the theme variants (src/.tmp/_th-<theme>.png) into ../06-themes.png, 2 x 2."""
import os
from PIL import Image
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.tmp')
names = ['classic', 'terminal', 'paper', 'arcade']
cells = [Image.open(os.path.join(d, f'_th-{n}.png')).convert('RGB').resize((1000, 562), Image.LANCZOS) for n in names]
board = Image.new('RGB', (2012, 1136), (34, 34, 34))
for i, c in enumerate(cells):
    board.paste(c, (6 + (i % 2) * 1000, 6 + (i // 2) * 562))
board.save(os.path.join(d, '..', '..', '06-themes.png'))
print(board.size)
