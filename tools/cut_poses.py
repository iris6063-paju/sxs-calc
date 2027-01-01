"""Cut the drawn pose sheets into sprites of the 2D arena:  python tools/cut_poses.py [--only id,id] [--check dir]

Input : art_src/poses/<sheet>.png + sheets.json (tools/gen_poses.mjs)
Output: assets/poses/<id>.webp (all poses of one figure in one picture) + assets/poses/index.json
        id: { w, h, k, f: [[x, y, w, h, fx, fy], ...], hd: [[cx, cy, r], ...], r }
        f  = one box per pose with its foot point, hd = head circle per pose (portraits), k = height factor of wide or slim figures,
        r  = 1 when the figure looks to the right
Poses : hero  idle, step, pass, wind-up, strike, cast, hit, down     others  idle, move, wind-up, strike, hit
"""
import sys, os, json, math
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

SRC, OUT = 'art_src/poses', 'assets/poses'
H_OUT = {'h': 264, 's': 190, 'e': 250, 'b': 400}   # height of the idle pose in the saved picture
# what the automatic cut gets wrong. Figure id → {'hd': [x, y, r] as a share of the idle box, 'flip': [poses drawn the wrong way round]};
# sheet id → {'cols': poses drawn per row, 'take': which of them to use, in order} or {'grid': 'b'} (3 + 2 poses in two rows)
FIX = json.load(open('tools/poses_fix.json', encoding='utf8')) if os.path.exists('tools/poses_fix.json') else {}


def label(mask):
    """8-connected components by runs → (label map, list of (area, x0, y0, x1, y1, cx, cy))"""
    H, W = mask.shape; par = []; rows = []
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    prev = []
    for y in range(H):
        d = np.diff(np.concatenate(([0], mask[y].astype(np.int8), [0]))); s = np.nonzero(d == 1)[0]; e = np.nonzero(d == -1)[0]; cur = []
        j = 0
        for a, b in zip(s.tolist(), e.tolist()):
            i = len(par); par.append(i)
            while j < len(prev) and prev[j][1] < a: j += 1
            q = j
            while q < len(prev) and prev[q][0] <= b:
                ra, rb = find(prev[q][2]), find(i)
                if ra != rb: par[max(ra, rb)] = min(ra, rb)
                q += 1
            cur.append((a, b, i))
        rows.append(cur); prev = cur
    ids = {}; lab = np.zeros((H, W), np.int32); st = []
    for y, cur in enumerate(rows):
        for a, b, i in cur:
            r = find(i); k = ids.setdefault(r, len(ids) + 1); lab[y, a:b] = k
            if k > len(st): st.append([0, W, H, 0, 0, 0.0, 0.0])
            t = st[k - 1]; n = b - a; t[0] += n; t[1] = min(t[1], a); t[2] = min(t[2], y); t[3] = max(t[3], b); t[4] = max(t[4], y + 1); t[5] += n * (a + b - 1) / 2; t[6] += n * y
    return lab, [(t[0], t[1], t[2], t[3], t[4], t[5] / t[0], t[6] / t[0]) for t in st]


def cells(kind, W, H, n, K=5):
    if kind == 'h': return [(r, W * (c + .5) / 4, H * (r + .5) / 2, W / 4, H / 2) for r in range(2) for c in range(4)]
    if kind == 'b': return [(0, W * (c + .5) / 3, H * .25, W / 3, H / 2) for c in range(3)] + [(1, W * (c + .5) / 2, H * .75, W / 2, H / 2) for c in range(2)]
    return [(r, W * (c + .5) / K, H * (r + .5) / n, W / K, H / n) for r in range(n) for c in range(K)]


def bbox(m):
    ys = np.nonzero(m.any(1))[0]; xs = np.nonzero(m.any(0))[0]; return xs[0], ys[0], xs[-1] + 1, ys[-1] + 1


def sheet(job):
    sid, info = job; sf = FIX.get(sid, {}); size = info['kind']; kind = sf.get('grid', size); notes = []
    im = Image.open(f'{SRC}/{sid}.png').convert('RGBA'); a = np.array(im); al = a[..., 3].astype(np.int16)
    al = np.where(al < 28, 0, np.where(al > 225, 255, al)); a[..., 3] = al.astype(np.uint8); H, W = al.shape
    half = (al[: H // 2 * 2, : W // 2 * 2].reshape(H // 2, 2, W // 2, 2).max((1, 3)) > 90); lab, st = label(half); h2, w2 = half.shape
    C = cells(kind, w2, h2, len(info['rows']), sf.get('cols', 5)); big = sorted([i for i, t in enumerate(st) if t[0] > 400], key=lambda i: -st[i][0])
    rows = len(info['rows']); R = 2 if kind in 'hb' else rows; main = {}
    # one body per cell: bodies are taken row by row, biggest first, and ordered from left to right
    for r in range(R):
        want = [i for i, c in enumerate(C) if c[0] == r]; y0, y1 = h2 * r / R, h2 * (r + 1) / R
        got = [i for i in big if y0 <= st[i][6] < y1][: len(want)]
        if got and st[got[-1]][0] < 0.16 * st[got[0]][0]: notes.append(f'row {r}: small body')
        if len(got) < len(want): notes.append(f'row {r}: {len(got)} of {len(want)} bodies')
        for i in got:
            if st[i][3] - st[i][1] > C[want[0]][3] * 1.75: notes.append(f'row {r}: a body is {st[i][3] - st[i][1]} wide (touching?)')
        for c, i in zip(want, sorted(got, key=lambda i: st[i][5])): main[c] = i
    if len(main) < len(C): return sid, None, notes
    own = np.zeros(len(st) + 1, np.int32)
    for i, t in enumerate(st):
        if i in main.values(): own[i + 1] = [c for c, m in main.items() if m == i][0] + 1; continue
        if t[0] < 14: continue
        best, bd = None, 1e9
        for c, m in main.items():
            b = st[m]; dx = max(b[1] - t[3], t[1] - b[3], 0); dy = max(b[2] - t[4], t[2] - b[4], 0); d = math.hypot(dx, dy) + 0.02 * math.hypot(t[5] - b[5], t[6] - b[6])
            if d < bd: best, bd = c, d
        if bd < C[0][3] * 0.5: own[i + 1] = best + 1
    who = np.kron(own[lab], np.ones((2, 2), np.int32)); g = who.copy()
    for _ in range(2):   # the soft edge around a body belongs to it
        for s, d in ((np.s_[1:], np.s_[:-1]), (np.s_[:-1], np.s_[1:])):
            g[s] = np.where(g[s] == 0, g[d], g[s]); g[:, s] = np.where(g[:, s] == 0, g[:, d], g[:, s])
    out = {}
    for ri, name in enumerate(info['rows']):
        idx = [i for i, c in enumerate(C) if kind in 'hb' or c[0] == ri]; idx = [idx[i] for i in sf.get('take', range(len(idx)))]; fix = FIX.get(name, {}); P = []
        for i in idx:
            m = (g == i + 1) & (al[: g.shape[0], : g.shape[1]] > 0); x0, y0, x1, y1 = bbox(m); px = a[y0:y1, x0:x1].copy(); px[..., 3] = np.where(m[y0:y1, x0:x1], px[..., 3], 0)
            core = np.kron((lab == main[i] + 1), np.ones((2, 2), bool))[y0:y1, x0:x1]; P.append([px, core])
        for j in fix.get('flip', []): P[j] = [P[j][0][:, ::-1], P[j][1][:, ::-1]]
        idle = P[0][1]; ix0, iy0, ix1, iy1 = bbox(idle); ih = iy1 - iy0; sc = H_OUT[size] / ih; frames = []; heads = []
        for j, (px, core) in enumerate(P):
            hh, ww = core.shape; cx0, cy0, cx1, cy1 = bbox(core); mass = core.sum(0) @ np.arange(ww) / core.sum(); low = core[max(cy0, cy1 - int(ih * .1)) : cy1]; foot = low.sum(0) @ np.arange(ww) / max(1, low.sum())
            lying = j == len(P) - 1 or (kind == 'h' and j == 6); fx = mass if lying else foot * .5 + mass * .5; frames.append([px, fx, cy1])
            # head: the widest mass in the upper part of the body, on the side the figure looks to
            top = cy0 + int((cy1 - cy0) * (.06 if kind == 'h' else .04)); band = core[top : top + max(4, int((cy1 - cy0) * .42))]; col = band.sum(0); q = float(col @ np.arange(ww) / max(1, col.sum()))
            if kind != 'h': q = q * .55 + (cx0 + (cx1 - cx0) * .36) * .45
            heads.append([q, cy0 + (cy1 - cy0) * (.3 if kind == 'h' else .36), ih * (.27 if kind == 'h' else .33)])
        if 'hd' in fix: heads[0] = [ix0 + (ix1 - ix0) * fix['hd'][0], iy0 + ih * fix['hd'][1], ih * fix['hd'][2]]
        for j, v in fix.get('heads', {}).items():
            c = P[int(j)][1]; bx0, by0, bx1, by1 = bbox(c); heads[int(j)] = [bx0 + (bx1 - bx0) * v[0], by0 + (by1 - by0) * v[1], ih * v[2]]
        # one picture per figure: shelves at most 2000 px wide
        box = []; X = Y = shelf = mw = 0
        for px, fx, fy in frames:
            w, h = max(1, round(px.shape[1] * sc)), max(1, round(px.shape[0] * sc))
            if X and X + w > 2000: X = 0; Y += shelf + 2; shelf = 0
            box.append([X, Y, w, h, round(fx * sc, 1), round(fy * sc, 1)]); X += w + 2; shelf = max(shelf, h); mw = max(mw, X)
        atlas = Image.new('RGBA', (mw, Y + shelf), (0, 0, 0, 0))
        for (px, _, _), b in zip(frames, box):
            p = px.astype(np.float32); p[..., :3] *= p[..., 3:] / 255; L = [Image.fromarray(p[..., q]).resize((b[2], b[3]), Image.LANCZOS) for q in range(4)]; v = np.stack([np.array(q) for q in L], -1).clip(0, 255)
            v[..., :3] = np.where(v[..., 3:] > 0, v[..., :3] * 255 / np.maximum(v[..., 3:], 1), 0); atlas.paste(Image.fromarray(v.clip(0, 255).round().astype(np.uint8), 'RGBA'), (b[0], b[1]))
        os.makedirs(OUT, exist_ok=True); atlas.save(f'{OUT}/{name}.webp', quality=78, alpha_quality=80, method=6)
        asp = (ix1 - ix0) / ih; k = max(.74, min(1.08, math.sqrt(.86 / asp))) if kind != 'h' else 1
        out[name] = {'w': atlas.width, 'h': atlas.height, 'H': round(ih * sc), 'k': round(k, 3), 'f': box, 'hd': [[round(v * sc, 1) for v in h] for h in heads], **({'r': 1} if kind == 'h' else {})}
    return sid, out, notes


if __name__ == '__main__':
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    info = json.load(open(f'{SRC}/sheets.json', encoding='utf8')); jobs = [(s, v) for s, v in info.items() if os.path.exists(f'{SRC}/{s}.png') and (not only or s in only or set(only) & set(v['rows']))]
    f = f'{OUT}/index.json'; idx = json.load(open(f, encoding='utf8')) if os.path.exists(f) else {}; bad = 0
    with ProcessPoolExecutor(10) as ex:
        for sid, out, notes in ex.map(sheet, jobs):
            if notes: print(sid, '|', '; '.join(notes))
            if out: idx.update(out)
            else: bad += 1
    os.makedirs(OUT, exist_ok=True); json.dump(dict(sorted(idx.items())), open(f, 'w', encoding='utf8'), separators=(',', ':'))
    size = sum(os.path.getsize(f'{OUT}/{k}.webp') for k in idx if os.path.exists(f'{OUT}/{k}.webp')); print(f'{len(jobs)} sheets, {bad} not cut, {len(idx)} figures, {size / 1e6:.2f} MB')
