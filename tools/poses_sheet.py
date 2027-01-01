"""Contact sheet of cut figures with foot points and head circles:  python tools/poses_sheet.py out.png id [id …] | --kind hero|m|p|s [from count]"""
import sys, json
from PIL import Image, ImageDraw
idx = json.load(open('assets/poses/index.json', encoding='utf8')); out = sys.argv[1]; A = sys.argv[2:]
if A[0] == '--kind': ids = [k for k in idx if k.startswith(A[1])]; s = int(A[2]) if len(A) > 2 else 0; ids = ids[s : s + (int(A[3]) if len(A) > 3 else 12)]
else: ids = A
CW, RH, n = 190, 170, 8 if any(i.startswith('hero') for i in ids) else 5; cols = 1 if n == 8 else 2
W = Image.new('RGB', (cols * (n * CW + 70), ((len(ids) + cols - 1) // cols) * RH), (150, 170, 160)); d = ImageDraw.Draw(W)
for q, k in enumerate(ids):
    e = idx[k]; im = Image.open(f'assets/poses/{k}.webp').convert('RGBA'); s = 128 / e['H'] * e['k']; X0 = (q % cols) * (n * CW + 70); Y = (q // cols) * RH + 156; d.text((X0 + 2, Y - 150), k, fill=(0, 0, 0))
    for j, (x, y, w, h, fx, fy) in enumerate(e['f']):
        p = im.crop((x, y, x + w, y + h)).resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS); cx = X0 + 110 + j * CW; W.paste(p, (round(cx - fx * s), round(Y - fy * s)), p); d.line((cx - 8, Y, cx + 8, Y), fill=(255, 0, 0)); d.line((cx, Y - 4, cx, Y + 6), fill=(255, 0, 0))
        hx, hy, r = e['hd'][j]; d.ellipse((cx + (hx - fx - r) * s, Y + (hy - fy - r) * s, cx + (hx - fx + r) * s, Y + (hy - fy + r) * s), outline=(255, 230, 0))
W.save(out)
