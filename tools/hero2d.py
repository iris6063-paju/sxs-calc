"""Clean the SD master figures for the 2D arena:  python tools/hero2d.py [debug.png]

Input : assets/sheets/<design>/master.webp (cut by extract_sheets.py)
Output: assets/sprites2d/hero_<design>.webp + entries in assets/sprites2d/index.json (w, h, fx, fy = foot point)
Removes the drawn ground shadow and the page colour left between legs, hair and cape, then adds a thin ink rim.
"""
import sys, json, os
import numpy as np
from PIL import Image, ImageFilter
from collections import deque

OUT = 'assets/sprites2d'; idx_f = os.path.join(OUT, 'index.json')
idx = json.load(open(idx_f, encoding='utf8')) if os.path.exists(idx_f) else {}

def comps(mask):
    H, W = mask.shape; seen = np.zeros_like(mask); out = []
    for sy, sx in zip(*np.nonzero(mask)):
        if seen[sy, sx]: continue
        q = deque([(sy, sx)]); seen[sy, sx] = True; pts = []
        while q:
            y, x = q.popleft(); pts.append((y, x))
            for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1)):
                if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; q.append((ny, nx))
        out.append(np.array(pts))
    return out

shots = []
for d in ['warrior', 'mage', 'knight', 'duelist', 'sorcerer', 'sage']:
    im = Image.open(f'assets/sheets/{d}/master.webp').convert('RGBA'); a = np.array(im).astype(np.int16); H, W = a.shape[:2]
    rgb, al = a[..., :3], a[..., 3]
    kill = np.zeros((H, W), bool)
    # page colour left inside the figure: flat cream patches (cloth and hair highlights vary more)
    ref = np.array([253, 243, 237])
    near = (np.abs(rgb - ref).max(axis=2) <= 11) & (al > 128)
    for p in comps(near):
        if len(p) < 60: continue
        v = rgb[p[:, 0], p[:, 1]].std(axis=0).max(); lum = rgb[p[:, 0], p[:, 1]].mean()
        if v < 3.2: kill[p[:, 0], p[:, 1]] = True; print(d, 'page patch', len(p), round(float(v), 2), p.mean(axis=0).round())
    # the drawn ground shadow: smooth greyish mauve in the bottom fifth
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    sh = (al > 40) & (r > 165) & (g > 145) & (r - g < 42) & (r - g > 6) & (np.abs(g - b) < (24 if d == 'knight' else 22)) & ((r + g + b) < (738 if d == 'knight' else 735))
    sh[:int(H * 0.82)] = False
    for p in comps(sh):
        if len(p) >= 90 and (p[:, 1].max() - p[:, 1].min()) > 18 and rgb[p[:, 0], p[:, 1]].std(axis=0).max() < (19 if d == 'knight' else 13): kill[p[:, 0], p[:, 1]] = True; print(d, 'shadow', len(p), rgb[p[:, 0], p[:, 1]].mean(axis=0).round())
    # page colour that touches the removed shadow or the outside, near the feet only
    pale = (rgb.min(axis=2) > 222) & (al > 0) & ~kill; pale[:int(H * 0.78)] = False
    if d == 'knight': pale[:, :int(W * 0.36)] = False  # the sword blade reaches the ground here
    q = deque(zip(*np.nonzero((kill | (al < 40)) & (np.arange(H)[:, None] >= int(H * 0.78)))))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1)):
            if 0 <= ny < H and 0 <= nx < W and pale[ny, nx]: pale[ny, nx] = False; kill[ny, nx] = True; q.append((ny, nx))
    # one pixel around the removed patches is anti-aliased page colour: fade it when it is bright
    k = kill.copy()
    for _ in range(2):
        n = np.zeros_like(k); n[1:] |= k[:-1]; n[:-1] |= k[1:]; n[:, 1:] |= k[:, :-1]; n[:, :-1] |= k[:, 1:]
        k |= n & (rgb.min(axis=2) > 175)
    al = np.where(k, 0, al)
    # drop loose crumbs
    for p in comps(al > 30):
        if len(p) < 40 or np.ptp(p[:, 0]) <= 4: al[p[:, 0], p[:, 1]] = 0  # specks and leftover panel lines
    a[..., 3] = al; im = Image.fromarray(a.astype(np.uint8)); bb = im.getbbox(); im = im.crop(bb)
    pad = 6; S = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2)); S.paste(im, (pad, pad))
    # ink rim
    A = S.getchannel('A'); rim = A.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
    ink = Image.new('RGBA', S.size, (42, 27, 20, 255)); ink.putalpha(rim); ink.alpha_composite(S)
    m = np.array(ink)[..., 3] > 120; ys = np.nonzero(m.any(axis=1))[0]; fy = int(ys.max()) - 3
    xs = np.nonzero(m[int(fy - ink.height * 0.1):fy].any(axis=0))[0]; fx = int((xs.min() + xs.max()) / 2)
    ink.save(f'{OUT}/hero_{d}.webp', quality=92, method=6); idx['hero_' + d] = {'w': ink.width, 'h': ink.height, 'fx': fx, 'fy': fy}; shots.append(ink); print(d, ink.size, fx, fy)
json.dump(idx, open(idx_f, 'w', encoding='utf8', newline='\n'))
if len(sys.argv) > 1:
    D = Image.new('RGB', (sum(s.width for s in shots) + 70, 380), (70, 130, 90)); x = 5
    for s in shots: D.paste(s, (x, 10), s); x += s.width + 10
    D.save(sys.argv[1])
