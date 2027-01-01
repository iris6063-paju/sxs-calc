// Figures of the 2D arena, the cards and the unit list (assets/poses: drawn by tools/gen_poses.mjs, cut by tools/cut_poses.py).
// Every figure is one picture with several poses. Heroes: idle, step, pass, wind-up, strike, cast, hit, down; everybody else:
// idle, move, wind-up, strike, hit. Pictures load on demand; a missing one falls back to the drawn sticker of sprites.js.
import { drawMob, drawPet } from './sprites.js';

const BASE = new URL('../assets/poses/', import.meta.url);
const SUM_ID = { golem: 's3181', wolf: 's3182', plant: 's3183', frog: 's3184', relic: 's3190' };
const POSE = { idle: [0, 0], step: [1, 1], pass: [2, 0], wind: [3, 2], strike: [4, 3], cast: [5, 2], hit: [6, 4], down: [7, 4] };
export const POSE_KO = ['대기', '걷기', '걷기', '준비', '공격', '시전', '피격', '쓰러짐'];
let index = null, waiting = null; const imgs = new Map(), figs = new Map();
const told = () => { clearTimeout(waiting); waiting = setTimeout(() => window.dispatchEvent(new Event('sxs-art')), 40); };
export const indexP = fetch(new URL('index.json', BASE)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => { index = j; told(); });
function img(id) { let e = imgs.get(id); if (!e) { e = new Image(); e.decoding = 'async'; e.onload = told; e.src = new URL(id + '.webp', BASE).href; imgs.set(id, e); } return e.complete && e.naturalWidth ? e : null; }
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** one figure: its poses with foot points; flat colour versions (flash, ghost trail, frozen, gray) are painted once per pose and kept */
class Figure {
  constructor(id, fallback) { this.id = id; this.fallback = fallback; this.v = new Map(); this.img = null; }
  ready() {
    if (this.img) return true; if (!index) return false; const m = index[this.id];
    if (!m) { const c = cvs(256, 256); this.fallback(c.getContext('2d'), 256, 256); this.img = c; this.m = { H: 236, k: 1, f: [[0, 0, 256, 256, 128, 246]], hd: [[128, 100, 90]] }; return true; }
    const im = img(this.id); if (!im) return false; this.img = im; this.m = m; return true;
  }
  get n() { return this.m.f.length; }
  get right() { return !!this.m.r; }
  /** pose name → its number in this figure's picture */
  pose(name) { const p = POSE[name], n = this.n; return n === 1 ? 0 : n === 8 ? p[0] : p[1]; }
  /** has its own picture of lying on the ground */
  get lies() { return this.n === 8; }
  /** draws pose i with the foot point at 0, 0 in the picture's own scale; col = flat colour or 'gray' */
  draw(c, i, col) { const b = this.m.f[i]; if (col) c.drawImage(this.tone(i, col), -b[4], -b[5]); else c.drawImage(this.img, b[0], b[1], b[2], b[3], -b[4], -b[5], b[2], b[3]); }
  tone(i, col) {
    const key = i + col; let c = this.v.get(key); if (c) return c; const [X, Y, w, h] = this.m.f[i]; c = cvs(w, h); const x = c.getContext('2d'), put = () => x.drawImage(this.img, X, Y, w, h, 0, 0, w, h); put();
    if (col === 'gray') { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#777'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#a5a2aa'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; put(); } else { x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, w, h); }
    if (this.v.size > 40) this.v.delete(this.v.keys().next().value); this.v.set(key, c); return c;
  }
  /** round portrait for the order bar */
  portrait() { if (this.por) return this.por; const c = cvs(96, 96), x = c.getContext('2d'), [X, Y] = this.m.f[0], [hx, hy, r] = this.m.hd[0]; x.beginPath(); x.arc(48, 48, 48, 0, 7); x.clip(); x.imageSmoothingQuality = 'high'; const f = this.m.f[0], s = 48 / r; x.drawImage(this.img, X, Y, f[2], f[3], 48 - hx * s, 48 - hy * s, f[2] * s, f[3] * s); return (this.por = c); }
}

/** m: roster entry, or { kind, cls | key | petId }; info: { mob, pet, owner } (owner = roster entry of a clone's original) → shared Figure */
export function figureFor(m, info = {}) {
  let id, fb = () => {};
  if (m.clone && info.owner && !info.owner.clone) return figureFor(info.owner, info.from || {});
  if (m.kind === 'hero') { id = 'hero_' + m.cls; fb = (c, w, h) => drawMob(c, w, h, { en: 'hero', ty: 0, art: 'knight', hue: 210 }); }
  else if (m.kind === 'pet') { id = 'p' + m.petId; if (info.pet) fb = (c, w, h) => drawPet(c, w, h, info.pet); }
  else if (m.kind === 'summon') { id = SUM_ID[m.art] || 's3190'; fb = (c, w, h) => drawMob(c, w, h, { ty: 0, en: m.name, art: m.art, hue: 200 }); }
  else { id = 'm' + String(m.key).split('|')[0]; if (info.mob) fb = (c, w, h) => drawMob(c, w, h, info.mob); }
  let s = figs.get(id); if (!s) { s = new Figure(id, fb); figs.set(id, s); } s.ready(); return s;
}

/** a figure on a card, looking to the right like the rest of the page: gently breathing, or one pose (same scale for all poses) */
export function drawCard(canvas, m, info, t = 0, pose = null) {
  const s = figureFor(m, info), x = canvas.getContext('2d'), W = canvas.width, H = canvas.height; if (!s.ready()) return;
  const F = s.m.f, i = Math.min(pose || 0, s.n - 1), f = F[i], dir = s.right ? 1 : -1, strip = pose != null, b = t ? Math.sin(t * 2.6) : 0;
  const k = strip ? Math.min((W * 0.98) / Math.max(...F.map((b) => b[2])), (H * 0.98) / Math.max(...F.map((b) => b[3]))) : Math.min((W * 0.98) / f[2], (H * 0.95) / f[3]);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.translate(W / 2 - dir * k * (f[2] / 2 - f[4]), H * 0.985); x.transform(1, 0, b * 0.012, 1, 0, 0); x.scale(dir * k * (1 - b * 0.008), k * (1 + b * 0.014 - (t ? 0.014 : 0))); s.draw(x, i); x.setTransform(1, 0, 0, 1, 0, 0);
}

const MOOD = { base: 'idle', joy: 'cast', cast: 'cast', focus: 'strike', hit: 'hit', panic: 'hit', angry: 'wind', down: 'down', sad: 'down' };
/** inline style of a small square face, cut from the pose that fits the mood; '' while loading */
export function faceStyle(m, info, mood, px) {
  const s = figureFor(m, info); if (!s.ready() || !index[s.id]) return ''; const i = s.pose(MOOD[mood] || 'idle'), [X, Y] = s.m.f[i], [hx, hy, r] = s.m.hd[i], k = px / (2 * r);
  return `width:${px}px;height:${px}px;background-image:url(${new URL(s.id + '.webp', BASE).href});background-size:${(s.m.w * k).toFixed(1)}px ${(s.m.h * k).toFixed(1)}px;background-position:${(-(X + hx - r) * k).toFixed(1)}px ${(-(Y + hy - r) * k).toFixed(1)}px`;
}
