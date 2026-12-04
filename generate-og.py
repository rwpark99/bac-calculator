#!/usr/bin/env python3
"""Build-time only: write qr.png and og.png. Not included in the deployed app."""
from pathlib import Path
import json
from PIL import Image, ImageDraw, ImageFont

data = json.loads(Path('qr-matrix.json').read_text())
matrix, margin = data['matrix'], data['margin']
n = len(matrix)
cell = 20
size = (n + margin * 2) * cell
img = Image.new('RGB', (size, size), '#ffffff')
px = img.load()
dark = (28, 20, 18)
for r, row in enumerate(matrix):
    for c, v in enumerate(row):
        if not v:
            continue
        x0 = (c + margin) * cell
        y0 = (r + margin) * cell
        for y in range(y0, y0 + cell):
            for x in range(x0, x0 + cell):
                px[x, y] = dark
img.save('qr.png', optimize=True)

W, H = 1200, 630
og = Image.new('RGB', (W, H), '#f3efe8')
d = ImageDraw.Draw(og)
d.rectangle((0, 0, W, 12), fill='#6b1c28')
d.rectangle((0, H - 12, W, H), fill='#6b1c28')
icon = Image.new('RGBA', (180, 180), (0, 0, 0, 0))
idraw = ImageDraw.Draw(icon)
idraw.rounded_rectangle((0, 0, 179, 179), radius=40, fill='#6b1c28')
font_dir = '/usr/share/fonts/truetype/sand-box/google/Gothic A1'
bold = ImageFont.truetype(f'{font_dir}/GothicA1-Bold.ttf', 96)
med = ImageFont.truetype(f'{font_dir}/GothicA1-Bold.ttf', 72)
reg = ImageFont.truetype(f'{font_dir}/GothicA1-Medium.ttf', 36)
sm = ImageFont.truetype(f'{font_dir}/GothicA1-Regular.ttf', 28)
bbox = idraw.textbbox((0, 0), '%', font=bold)
tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
idraw.text(((180 - tw) / 2 - bbox[0], (180 - th) / 2 - bbox[1] - 4), '%', font=bold, fill='white')
og.paste(icon, (90, (H - 180) // 2), icon)
d.text((320, 150), '술깨', font=med, fill='#5c121c')
d.text((320, 235), '혈중알코올농도 계산기', font=reg, fill='#5c121c')
d.text((320, 310), '위드마크 공식으로 보는 추정치', font=reg, fill='#6a5c56')
d.text((320, 380), '추정치이며 운전 판단에 쓰지 마세요.', font=sm, fill='#8b1e2d')
d.text((320, 450), 'sulkkae.pages.dev', font=sm, fill='#6a5c56')
og.save('og.png', optimize=True)
print('qr.png', Path('qr.png').stat().st_size, 'og.png', Path('og.png').stat().st_size)
