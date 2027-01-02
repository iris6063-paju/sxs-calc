// Skill effects for the 2D arena. Everything is drawn with code (canvas paths, no picture files): toon shapes with a
// dark rim, an element colour and a white-hot core. RECIPE maps every hero skill id to an effect; monster and
// Fantomon skills are matched by name (MOB_FX), then by element and range shape.
export const TW = 64, TH = 54, SQ = TH / TW; // one grid cell on the board, in world pixels
const TAU = Math.PI * 2;
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), eo = (k) => 1 - Math.pow(1 - cl(k), 3), ei = (k) => cl(k) ** 2, lerp = (a, b, k) => a + (b - a) * k;
const eb = (k) => { k = cl(k); const s = 1.9; return 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2); };
const hump = (k) => Math.sin(Math.PI * cl(k));
const rnd = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a));

/* palettes: [core, light, main, dark rim] */
export const PAL = {
  phy: ['#ffffff', '#fff1cf', '#ffb35c', '#8a4a1c'], wind: ['#ffffff', '#c9ffe9', '#37dba6', '#0c6f58'], water: ['#ffffff', '#c4ecff', '#3fa9ff', '#1550b0'],
  fire: ['#fffbe0', '#ffd95a', '#ff7a1f', '#b32410'], light: ['#ffffff', '#fff7bd', '#ffd62e', '#b87a0c'], dark: ['#fff0ff', '#dba6ff', '#8f3cf5', '#3b1080'],
  chaos: ['#ffffff', '#ffc0ea', '#e843a6', '#741458'], none: ['#ffffff', '#dcffd9', '#62dc84', '#1f7f46'], gold: ['#ffffff', '#fff3b0', '#ffc83a', '#a8640c'],
  ice: ['#ffffff', '#e2f8ff', '#86d8ff', '#2c79c0'], blood: ['#fff2ee', '#ffb0a0', '#ff4a3d', '#7d1414'], steel: ['#ffffff', '#eef4fb', '#b7c8dc', '#4a5a70'],
  earth: ['#fff6e0', '#e8c79a', '#b98a55', '#5b3c1e'], sunset: ['#fffbe6', '#ffd08a', '#ff6a4a', '#8c1f4a'], shadow: ['#e9d9ff', '#9a7bd0', '#4b2a86', '#170a30'],
};

/* ── cached soft glows ── */
const GLOW = new Map();
function glowImg(col) {
  let g = GLOW.get(col); if (g) return g;
  g = document.createElement('canvas'); g.width = g.height = 96; const c = g.getContext('2d'), r = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  r.addColorStop(0, col); r.addColorStop(0.3, col + 'aa'); r.addColorStop(0.65, col + '33'); r.addColorStop(1, col + '00'); c.fillStyle = r; c.fillRect(0, 0, 96, 96); GLOW.set(col, g); return g;
}
export function glow(c, x, y, r, col, a = 1, sq = 1) {
  if (a <= 0 || r <= 0) return; const p = c.globalCompositeOperation, ga = c.globalAlpha;
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = ga * Math.min(1, a); c.drawImage(glowImg(col), x - r, y - r * sq, r * 2, r * 2 * sq); c.globalCompositeOperation = p; c.globalAlpha = ga;
}

/* ── shapes ── */
/** a curved blade: outer radius R, thickness w, from angle a0 (tail) to a1 (head) */
function bladePath(c, x, y, R, w, a0, a1, sq, rot) {
  const n = 20, co = Math.cos(rot), si = Math.sin(rot), pt = (r, a, first) => { const px = Math.cos(a) * r, py = Math.sin(a) * r * sq, X = x + px * co - py * si, Y = y + px * si + py * co; first ? c.moveTo(X, Y) : c.lineTo(X, Y); };
  c.beginPath();
  for (let i = 0; i <= n; i++) pt(R, lerp(a0, a1, i / n), !i);
  for (let i = n; i >= 0; i--) { const u = i / n; pt(R - w * Math.pow(u, 0.75) * Math.min(1, (1 - u) * 6), lerp(a0, a1, u)); }
  c.closePath();
}
function blade(c, x, y, R, w, a0, a1, P, al = 1, sq = 1, rot = 0) {
  if (Math.abs(a1 - a0) < 0.03) return;
  c.save(); c.globalAlpha *= al; c.lineJoin = 'round';
  bladePath(c, x, y, R, w, a0, a1, sq, rot); c.strokeStyle = P[3]; c.lineWidth = Math.max(2, w * 0.16); c.globalAlpha *= 0.8; c.stroke(); c.globalAlpha /= 0.8; c.fillStyle = P[2]; c.fill();
  const d = a1 - a0; bladePath(c, x, y, R * 0.985, w * 0.68, a0 + d * 0.12, a1 - d * 0.015, sq, rot); c.fillStyle = P[1]; c.fill();
  bladePath(c, x, y, R * 0.97, w * 0.34, a0 + d * 0.28, a1 - d * 0.03, sq, rot); c.fillStyle = P[0]; c.fill(); c.restore();
}
function starPath(c, x, y, R, r, n, rot = 0, sq = 1) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i & 1 ? r : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * sq); } c.closePath(); }
function ellipse(c, x, y, r, sq = SQ) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, r), Math.max(0.01, r * sq), 0, 0, TAU); }
function band(c, x, y, r0, r1, sq = SQ) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, r1), Math.max(0.01, r1 * sq), 0, 0, TAU); if (r0 > 0) c.ellipse(x, y, r0, r0 * sq, 0, 0, TAU, true); }
/** pointed crystal / rock / thorn standing at (x, y), leaning by `lean` */
function shard(c, x, y, w, h, lean, P) {
  const tx = x + lean, ty = y - h; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * 0.55 + lean * 0.45, y - h * 0.55); c.lineTo(tx, ty); c.lineTo(x + w * 0.65 + lean * 0.4, y - h * 0.45); c.lineTo(x + w, y); c.closePath();
  c.fillStyle = P[2]; c.fill(); c.strokeStyle = P[3]; c.lineWidth = 2.4; c.stroke();
  c.beginPath(); c.moveTo(x - w * 0.1, y); c.lineTo(x - w * 0.55 + lean * 0.45, y - h * 0.55); c.lineTo(tx, ty); c.closePath(); c.fillStyle = P[1]; c.fill();
  c.beginPath(); c.moveTo(x - w * 0.62, y - h * 0.16); c.lineTo(x - w * 0.4 + lean * 0.45, y - h * 0.5); c.lineTo(tx - lean * 0.12, ty + h * 0.16); c.closePath(); c.fillStyle = P[0]; c.globalAlpha *= 0.75; c.fill(); c.globalAlpha /= 0.75;
}
function zig(c, x0, y0, x1, y1, amp, seg, seed) {
  const s = (n) => { const v = Math.sin(n * 91.7 + seed * 47.3) * 43758.5; return v - Math.floor(v) - 0.5; }, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  c.beginPath(); c.moveTo(x0, y0); for (let i = 1; i < seg; i++) { const k = i / seg, o = s(i) * amp * 2 * Math.min(1, Math.min(k, 1 - k) * 5); c.lineTo(x0 + dx * k + nx * o, y0 + dy * k + ny * o); } c.lineTo(x1, y1);
}
function lightning(c, x0, y0, x1, y1, P, w, seed, al = 1) {
  const L = Math.hypot(x1 - x0, y1 - y0), seg = Math.max(4, Math.round(L / 22)), amp = Math.min(18, 5 + L * 0.06);
  c.save(); c.globalAlpha *= al; c.lineJoin = c.lineCap = 'round';
  zig(c, x0, y0, x1, y1, amp, seg, seed); c.strokeStyle = P[3]; c.lineWidth = w * 2.3; c.globalAlpha *= 0.55; c.stroke(); c.globalAlpha /= 0.55; c.strokeStyle = P[2]; c.lineWidth = w * 1.6; c.stroke(); c.strokeStyle = P[0]; c.lineWidth = w * 0.7; c.stroke(); c.restore();
}
function swordPath(c, L, w) { // along +x from the guard
  c.beginPath(); c.moveTo(0, -w * 0.5); c.lineTo(L * 0.82, -w * 0.42); c.lineTo(L, 0); c.lineTo(L * 0.82, w * 0.42); c.lineTo(0, w * 0.5); c.closePath();
}
function sword(c, x, y, ang, L, P, al = 1) {
  c.save(); c.globalAlpha *= al; c.translate(x, y); c.rotate(ang); c.lineJoin = 'round'; const w = L * 0.2;
  swordPath(c, L, w); c.fillStyle = P[1]; c.fill(); c.strokeStyle = P[3]; c.lineWidth = Math.max(1.6, L * 0.035); c.stroke();
  c.fillStyle = P[0]; c.beginPath(); c.moveTo(2, -w * 0.1); c.lineTo(L * 0.86, 0); c.lineTo(2, w * 0.12); c.fill();
  c.fillStyle = P[2]; c.beginPath(); c.roundRect(-L * 0.06, -w, L * 0.09, w * 2, 2); c.fill(); c.stroke(); c.beginPath(); c.roundRect(-L * 0.28, -w * 0.22, L * 0.23, w * 0.44, 2); c.fill(); c.stroke(); c.restore();
}
function shieldPath(c, x, y, s) { c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x + s * 0.5, y - s * 0.72, x + s * 0.86, y - s * 0.74); c.quadraticCurveTo(x + s * 0.94, y + s * 0.4, x, y + s); c.quadraticCurveTo(x - s * 0.94, y + s * 0.4, x - s * 0.86, y - s * 0.74); c.quadraticCurveTo(x - s * 0.5, y - s * 0.72, x, y - s); c.closePath(); }
function shieldIcon(c, x, y, s, P, sx = 1) {
  c.save(); c.translate(x, y); c.scale(sx, 1); shieldPath(c, 0, 0, s); c.fillStyle = P[2]; c.fill(); c.strokeStyle = P[3]; c.lineWidth = s * 0.12; c.stroke(); shieldPath(c, 0, 0, s * 0.74); c.fillStyle = P[1]; c.fill();
  c.fillStyle = P[0]; c.fillRect(-s * 0.09, -s * 0.5, s * 0.18, s * 0.95); c.fillRect(-s * 0.38, -s * 0.24, s * 0.76, s * 0.18); c.restore();
}
/** magic circle drawn once per palette, then squashed onto the ground */
const CIRC = new Map();
function circleImg(P, kind = 0) {
  const key = P[2] + kind; let g = CIRC.get(key); if (g) return g;
  g = document.createElement('canvas'); g.width = g.height = 360; const c = g.getContext('2d'); c.translate(180, 180); c.lineJoin = 'round';
  const pass = (col, k) => {
    c.strokeStyle = col; c.lineWidth = 7 * k; c.beginPath(); c.arc(0, 0, 168, 0, TAU); c.stroke(); c.lineWidth = 3.4 * k; c.beginPath(); c.arc(0, 0, 148, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, 84, 0, TAU); c.stroke();
    const n = kind === 1 ? 4 : kind === 2 ? 5 : 3; for (let j = 0; j < 2; j++) { c.beginPath(); for (let i = 0; i <= n; i++) { const a = (i / n) * TAU + (j * Math.PI) / n - Math.PI / 2; c.lineTo(Math.cos(a) * 146, Math.sin(a) * 146); } c.closePath(); c.lineWidth = 4 * k; c.stroke(); }
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; c.lineWidth = 3 * k; c.beginPath(); c.moveTo(Math.cos(a) * 152, Math.sin(a) * 152); c.lineTo(Math.cos(a) * (i % 3 ? 158 : 164), Math.sin(a) * (i % 3 ? 158 : 164)); c.stroke(); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; c.beginPath(); c.arc(Math.cos(a) * 112, Math.sin(a) * 112, 11, 0, TAU); c.lineWidth = 3 * k; c.stroke(); }
    starPath(c, 0, 0, 58, 16, 4, 0); c.lineWidth = 3.4 * k; c.stroke();
  };
  c.globalAlpha = 0.5; pass(P[2], 2.3); c.globalAlpha = 1; pass(P[2], 1.25); pass(P[1], 0.55); CIRC.set(key, g); return g;
}

/* ═════════ effect layer ═════════ */
export class FX {
  constructor() { this.g = []; this.a = []; this.p = []; this.shake = 0; this.dimV = 0; this.dimT = 0; this.t = 0; this.quality = 1; }
  clear() { this.g.length = this.a.length = this.p.length = 0; this.shake = 0; this.dimV = this.dimT = 0; }
  /** f(ctx, k 0..1, seconds) is called while the effect lives; layer 'g' = on the ground, 'a' = above the units */
  add(layer, delay, dur, f, on) { (layer === 'g' ? this.g : this.a).push({ t: -delay, d: dur, f, on }); }
  at(delay, fn) { this.a.push({ t: -delay, d: 0.001, f: null, on: fn }); }
  part(o) { if (this.p.length < 900) this.p.push({ t: -(o.delay || 0), vx: 0, vy: 0, g: 0, drag: 0, rot: rnd(TAU), vr: 0, s1: 0, a: 1, ...o }); }
  bump(v) { this.shake = Math.max(this.shake, v); }
  dim(d = 0.5) { this.dimT = Math.max(this.dimT, d); }
  update(dt) {
    this.t += dt; this.shake = Math.max(0, this.shake - dt * 26); this.dimT = Math.max(0, this.dimT - dt); this.dimV += ((this.dimT > 0 ? 1 : 0) - this.dimV) * Math.min(1, dt * 9);
    for (const L of [this.g, this.a]) for (let i = L.length - 1; i >= 0; i--) { const e = L[i], was = e.t; e.t += dt; if (was < 0 && e.t >= 0 && e.on) { const f = e.on; e.on = null; f(); } if (e.t >= e.d) L.splice(i, 1); }
    for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.t += dt; if (p.t < 0) continue; if (p.t >= p.d) { this.p.splice(i, 1); continue; } p.vy += p.g * dt; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; } p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
  }
  draw(c, layer) {
    for (const e of layer === 'g' ? this.g : this.a) if (e.t >= 0 && e.f) { c.save(); e.f(c, cl(e.t / e.d), e.t); c.restore(); }
    c.save(); for (const p of this.p) if (p.t >= 0 && (p.ground ? 'g' : 'a') === layer) drawPart(c, p); c.restore();
  }
  get busy() { return this.a.length + this.g.length + this.p.length; }
}
function drawPart(c, p) {
  const k = p.t / p.d, s = lerp(p.s, p.s1, k), al = p.a * (p.hold ? cl((1 - k) / 0.3) : 1 - k * k); if (s <= 0.05 || al <= 0) return;
  c.globalAlpha = al; c.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; c.fillStyle = p.col; c.strokeStyle = p.rim || p.col;
  switch (p.sh) {
    case 'spark': { const v = Math.hypot(p.vx, p.vy) || 1, L = Math.min(34, 4 + v * 0.05) * (s / p.s + 0.2); c.lineCap = 'round'; c.lineWidth = s; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - (p.vx / v) * L, p.y - (p.vy / v) * L); c.stroke(); break; }
    case 'star': starPath(c, p.x, p.y, s, s * 0.28, 4, p.rot); c.fill(); if (p.rim) { c.lineWidth = 1.3; c.stroke(); } break;
    case 'shard': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.55, s * 0.5); c.lineTo(-s * 0.6, s * 0.35); c.closePath(); c.fill(); if (p.rim) { c.lineWidth = 1.6; c.stroke(); } c.restore(); break;
    case 'puff': c.beginPath(); c.arc(p.x, p.y, s, 0, TAU); if (p.rim) { c.lineWidth = 2.4; c.stroke(); } c.fill(); break;
    case 'bubble': c.lineWidth = 1.6; c.beginPath(); c.arc(p.x, p.y, s, 0, TAU); c.globalAlpha = al * 0.25; c.fill(); c.globalAlpha = al; c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x - s * 0.35, p.y - s * 0.35, s * 0.22, 0, TAU); c.fill(); break;
    case 'plus': { const w = s * 0.36; c.beginPath(); c.roundRect(p.x - s, p.y - w, s * 2, w * 2, w * 0.6); c.roundRect(p.x - w, p.y - s, w * 2, s * 2, w * 0.6); if (p.rim) { c.lineWidth = 2.6; c.stroke(); } c.fill(); break; }
    case 'leaf': c.save(); c.translate(p.x, p.y); c.rotate(p.rot + Math.sin(p.t * 6) * 0.6); c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.8, s, 0); c.quadraticCurveTo(0, s * 0.8, -s, 0); c.fill(); if (p.rim) { c.lineWidth = 1.2; c.stroke(); } c.restore(); break;
    case 'note': c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.t * 5 + p.rot) * 0.3); c.beginPath(); c.ellipse(0, 0, s * 0.5, s * 0.36, -0.4, 0, TAU); c.fill(); c.lineWidth = s * 0.16; c.beginPath(); c.moveTo(s * 0.44, -s * 0.1); c.lineTo(s * 0.44, -s * 1.4); c.quadraticCurveTo(s * 1.05, -s * 1.1, s * 0.95, -s * 0.6); c.stroke(); c.restore(); break;
    case 'up': c.save(); c.translate(p.x, p.y); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.8, 0); c.lineTo(s * 0.32, 0); c.lineTo(s * 0.32, s); c.lineTo(-s * 0.32, s); c.lineTo(-s * 0.32, 0); c.lineTo(-s * 0.8, 0); c.closePath(); if (p.rim) { c.lineWidth = 2.4; c.lineJoin = 'round'; c.stroke(); } c.fill(); c.restore(); break;
    default: c.beginPath(); c.arc(p.x, p.y, s, 0, TAU); c.fill();
  }
}

/* ═════════ building blocks (F = FX, times in seconds) ═════════ */
const burstParts = (F, x, y, n, P, o = {}) => { for (let i = 0; i < n * F.quality; i++) { const a = o.dir != null ? o.dir + rnd(-1, 1) * (o.spread || 0.5) : rnd(TAU), v = rnd(o.v0 || 60, o.v1 || 260); F.part({ delay: o.delay || 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * (o.sq || 1) - (o.up || 0), g: o.g || 0, drag: o.drag == null ? 3 : o.drag, d: rnd(0.25, o.d || 0.6), s: rnd(o.s0 || 2, o.s1 || 5), sh: o.sh || 'spark', col: P[i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2], rim: o.rim ? P[3] : null, vr: rnd(-9, 9), add: o.add, ground: o.ground }); } };
function slash(F, x, y, R, ang, P, o = {}) {
  const len = o.len || 2.5, dir = o.dir || 1, w = o.w || R * 0.42, sq = o.sq || 0.62, d = o.d || 0.4;
  F.add('a', o.delay || 0, d, (c, k) => { const h = eo(k / 0.5), t = eo((k - 0.28) / 0.72), a0 = -dir * len / 2 + dir * len * t, a1 = -dir * len / 2 + dir * len * h; glow(c, x, y, R * 1.25, P[2], 0.5 * (1 - k)); blade(c, x, y, R, w * (1 - 0.4 * k), a0, a1, P, 1 - ei((k - 0.55) / 0.45), sq, ang); });
}
function impact(F, x, y, R, P, delay = 0, n = 7) {
  const rot = rnd(TAU);
  F.add('a', delay, 0.24, (c, k) => { const r = R * (0.45 + 0.75 * eo(k)); glow(c, x, y, r * 1.6, P[2], 1 - k); c.globalAlpha = 1 - ei(k); starPath(c, x, y, r, r * 0.34, n, rot); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke(); c.fill(); starPath(c, x, y, r * 0.68, r * 0.26, n, rot); c.fillStyle = P[0]; c.fill(); });
}
function ring(F, x, y, R, P, o = {}) {
  F.add(o.layer || 'g', o.delay || 0, o.d || 0.5, (c, k) => { const r = R * (o.from || 0.15) + R * (1 - (o.from || 0.15)) * eo(k), w = (o.w || 16) * 1.15 * (1 - k * 0.72); c.globalAlpha = 1 - ei((k - 0.25) / 0.75); band(c, x, y, r - w - 2.5, r + 2.5, o.sq || SQ); c.fillStyle = P[3]; c.globalAlpha *= 0.6; c.fill('evenodd'); c.globalAlpha /= 0.6; band(c, x, y, r - w, r, o.sq || SQ); c.fillStyle = P[2]; c.fill('evenodd'); band(c, x, y, r - w * 0.55, r - w * 0.12, o.sq || SQ); c.fillStyle = P[0]; c.fill('evenodd'); });
}
function gcircle(F, x, y, R, P, o = {}) {
  const im = circleImg(P, o.kind || 0), d = o.d || 0.9, sp = o.spin || 1.2;
  F.add('g', o.delay || 0, d, (c, k, t) => { const r = R * eb(k / 0.25), al = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; glow(c, x, y, r * 1.25, P[2], 0.55 * al, SQ); c.globalAlpha = al; c.translate(x, y); c.scale(1, SQ); c.rotate(t * sp); c.drawImage(im, -r, -r, r * 2, r * 2); });
}
function puffs(F, x, y, R, P, n = 8, delay = 0) { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd(0.4), v = R * rnd(1.5, 2.6); F.part({ delay, x: x + Math.cos(a) * R * 0.2, y: y + Math.sin(a) * R * 0.15, vx: Math.cos(a) * v, vy: Math.sin(a) * v * SQ - R * 0.3, drag: 4.5, d: rnd(0.35, 0.6), s: R * rnd(0.22, 0.36), s1: R * 0.05, sh: 'puff', col: P[i % 2 ? 1 : 2], rim: P[3], hold: 1 }); } }
function boom(F, x, y, R, P, delay = 0, o = {}) {
  F.add('a', delay, 0.42, (c, k) => {
    glow(c, x, y, R * 1.9, P[2], 0.9 * (1 - k)); const r = R * eo(k / 0.6); c.globalAlpha = 1 - ei((k - 0.4) / 0.6);
    if (k < 0.75) { c.beginPath(); c.ellipse(x, y, r, r * 0.86, 0, 0, TAU); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 3; c.fill(); c.stroke(); c.beginPath(); c.ellipse(x, y, r * 0.78, r * 0.66, 0, 0, TAU); c.fillStyle = P[1]; c.fill(); c.beginPath(); c.ellipse(x, y, r * 0.5, r * 0.42, 0, 0, TAU); c.fillStyle = P[0]; c.fill(); }
  }, () => F.bump(o.shake == null ? Math.min(9, R * 0.07) : o.shake));
  puffs(F, x, y, R, P, o.puffs || 9, delay + 0.08); ring(F, x, y + R * 0.2, R * 1.7, P, { delay, w: 14 }); burstParts(F, x, y, 12, P, { delay, v0: 120, v1: 380, s1: 4.5 });
}
/** projectile from a to b; o: { size, arc, d, sh, end } */
function orb(F, a, b, P, o = {}) {
  const d = o.d || Math.min(0.42, 0.14 + Math.hypot(b.x - a.x, b.y - a.y) / 1500), s = o.size || 11, arc = o.arc || 0, dl = o.delay || 0; let last = 0;
  F.add('a', dl, d, (c, k, t) => {
    const x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k) - Math.sin(Math.PI * k) * arc, k2 = Math.max(0, k - 0.05), ang = Math.atan2(y - (lerp(a.y, b.y, k2) - Math.sin(Math.PI * k2) * arc), x - lerp(a.x, b.x, k2));
    glow(c, x, y, s * 3.1, P[2], 0.95); c.translate(x, y); c.rotate(ang);
    if (o.sh === 'spear') { c.beginPath(); c.moveTo(s * 2.4, 0); c.lineTo(0, -s * 0.55); c.lineTo(-s * 3, 0); c.lineTo(0, s * 0.55); c.closePath(); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 2; c.stroke(); c.fill(); c.beginPath(); c.moveTo(s * 2, 0); c.lineTo(0, -s * 0.22); c.lineTo(-s * 1.8, 0); c.lineTo(0, s * 0.22); c.fillStyle = P[0]; c.fill(); }
    else if (o.sh === 'rock') { c.rotate(t * 9); starPath(c, 0, 0, s * 1.3, s * 1.02, 4, 0); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 2.4; c.fill(); c.stroke(); c.fillStyle = P[1]; c.beginPath(); c.arc(-s * 0.3, -s * 0.3, s * 0.42, 0, TAU); c.fill(); }
    else if (o.sh === 'wave') blade(c, -s * 2.2, 0, s * 2.6, s * 1.5, -1.15, 1.15, P, 1, 1.15);
    else {
      c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(-s * 2.2, -s * 0.7, -s * (o.tail || 4.2), 0); c.quadraticCurveTo(-s * 2.2, s * 0.7, 0, s); c.arc(0, 0, s, Math.PI / 2, -Math.PI / 2, true); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 2.2; c.stroke(); c.fill();
      c.beginPath(); c.moveTo(0, -s * 0.66); c.quadraticCurveTo(-s, -s * 0.4, -s * 2.2, 0); c.quadraticCurveTo(-s, s * 0.4, 0, s * 0.66); c.arc(0, 0, s * 0.66, Math.PI / 2, -Math.PI / 2, true); c.fillStyle = P[1]; c.fill(); c.beginPath(); c.arc(s * 0.12, 0, s * 0.42, 0, TAU); c.fillStyle = P[0]; c.fill();
    }
    if (F.t - last > 0.022) { last = F.t; F.part({ x, y, vx: rnd(-26, 26), vy: rnd(-26, 26), d: rnd(0.18, 0.4), s: rnd(2, s * 0.42), sh: o.psh || 'dot', col: P[rnd() < 0.5 ? 1 : 2], add: !o.psh }); }
  });
  if (o.end) F.at(dl + d, o.end); return dl + d;
}
function beam(F, a, b, w, P, o = {}) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  F.add('a', o.delay || 0, o.d || 0.42, (c, k, t) => {
    const g = eo(k / 0.18), q = (1 - ei((k - 0.6) / 0.4)) * (1 + Math.sin(t * 60) * 0.07), W = w * q, l = L * g; if (W < 0.5) return;
    glow(c, a.x, a.y, w * 2.4, P[2], 0.9 * q); glow(c, a.x + dx * g, a.y + dy * g, w * 2.8, P[2], 0.9 * q); c.translate(a.x, a.y); c.rotate(ang);
    const bar = (h, col, al) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo(0, -h * 0.35); c.quadraticCurveTo(l * 0.08, -h, l * 0.2, -h); c.lineTo(l * 0.96, -h); c.quadraticCurveTo(l + h * 0.6, 0, l * 0.96, h); c.lineTo(l * 0.2, h); c.quadraticCurveTo(l * 0.08, h, 0, h * 0.35); c.closePath(); c.fill(); };
    bar(W * 0.62, P[3], 0.45); bar(W * 0.5, P[2], 0.95); bar(W * 0.34, P[1], 1); bar(W * 0.18, P[0], 1);
  });
}
function pillar(F, x, y, w, P, o = {}) {
  const h = o.h || 330, d = o.d || 0.5;
  F.add('a', o.delay || 0, d, (c, k) => { const q = hump(Math.pow(k, 0.55)) * w; if (q < 0.5) return; glow(c, x, y, w * 2.6, P[2], 0.9 * (1 - k), SQ); const bar = (s, col, al) => { const g = c.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, col + '00'); g.addColorStop(0.35, col); g.addColorStop(1, col); c.globalAlpha = al; c.fillStyle = g; c.beginPath(); c.moveTo(x - q * s * 0.75, y - h); c.lineTo(x + q * s * 0.75, y - h); c.lineTo(x + q * s, y); c.ellipse(x, y, q * s, q * s * 0.42, 0, 0, Math.PI); c.closePath(); c.fill(); }; bar(0.62, P[2], 0.55); bar(0.44, P[1], 0.9); bar(0.24, P[0], 1); }, () => F.bump(o.shake || 0));
}
function spikesAt(F, x, y, P, o = {}) {
  const n = o.n || 3, h = o.h || 58, L = []; for (let i = 0; i < n; i++) L.push([(i - (n - 1) / 2) * (o.gap || 17) + rnd(-4, 4), rnd(-5, 5), h * rnd(0.65, 1.1), rnd(-9, 9) + (i - (n - 1) / 2) * 7, rnd(7, 11)]);
  L.sort((a, b) => a[1] - b[1]);
  F.add('a', o.delay || 0, o.d || 0.62, (c, k) => { const g = eb(k / 0.2), al = 1 - ei((k - 0.7) / 0.3); c.globalAlpha = al; glow(c, x, y - 12, 44, P[2], 0.6 * (1 - k)); for (const [ox, oy, hh, ln, w] of L) shard(c, x + ox, y + oy, w, hh * g, ln * g, P); }, () => { burstParts(F, x, y - 10, 5, P, { sh: 'shard', up: 120, g: 520, v0: 30, v1: 120, s0: 3, s1: 6, rim: 1, drag: 0.5 }); });
}
function tornado(F, x, y, R, H, P, o = {}) {
  const d = o.d || 0.95;
  F.add('a', o.delay || 0, d, (c, k, t) => {
    const al = Math.min(1, k * 7) * (1 - ei((k - 0.72) / 0.28)), n = 9; glow(c, x, y - H * 0.4, R * 1.4, P[2], 0.4 * al);
    for (let i = 0; i < n; i++) { const q = i / (n - 1), r = R * (0.24 + 0.76 * Math.pow(q, 0.85)), cx = x + Math.sin(t * 7 + q * 4) * 9 * q + (o.dx || 0) * k, cy = y - q * H, a = t * (15 - q * 5) + i * 1.3; c.globalAlpha = al * 0.95; for (let j = 0; j < 2; j++) blade(c, cx, cy, r, 5 + 9 * q, a + j * Math.PI, a + j * Math.PI + 2.3, P, 1, 0.34); }
  });
  for (let i = 0; i < 14 * F.quality; i++) F.part({ delay: (o.delay || 0) + rnd(d * 0.7), x: x + rnd(-R, R), y: y - rnd(H), vx: rnd(-150, 150), vy: rnd(-120, 10), d: 0.45, s: rnd(3, 6), sh: o.leaf ? 'leaf' : 'spark', col: P[1 + (i & 1)], vr: 8 });
}
function flames(F, x, y, w, P, o = {}) { for (let i = 0; i < (o.n || 12) * F.quality; i++) F.part({ delay: (o.delay || 0) + rnd(o.over || 0.3), x: x + rnd(-w, w), y: y + rnd(-w, w) * 0.4, vx: rnd(-14, 14), vy: -rnd(60, o.v || 170), d: rnd(0.3, 0.6), s: rnd(o.s0 || 5, o.s1 || 12), s1: 0, sh: 'puff', col: P[i % 3 === 0 ? 1 : 2], add: i % 2 === 0 }); }
function meteor(F, x, y, R, P, delay = 0, o = {}) {
  const d = 0.34, sx = x + (o.dx == null ? 210 : o.dx), sy = y - 340, ang = Math.atan2(y - sy, x - sx);
  F.add('g', delay, d, (c, k) => { c.globalAlpha = 0.5 * k; ellipse(c, x, y, R * (0.4 + 0.8 * k)); c.fillStyle = P[3]; c.fill(); });
  F.add('a', delay, d, (c, k) => { const q = ei(k) * 0.6 + k * 0.4, px = lerp(sx, x, q), py = lerp(sy, y - R * 0.3, q); glow(c, px, py, R * 2, P[2], 1); c.translate(px, py); c.rotate(ang); for (const [s, col] of [[1.12, P[3]], [1, P[2]], [0.7, P[1]]]) { c.beginPath(); c.moveTo(0, -R * 0.62 * s); c.quadraticCurveTo(-R * 1.9, -R * 0.36 * s, -R * 4.4 * s, 0); c.quadraticCurveTo(-R * 1.9, R * 0.36 * s, 0, R * 0.62 * s); c.closePath(); c.fillStyle = col; c.fill(); } c.rotate(k * 5); starPath(c, 0, 0, R * 0.62, R * 0.5, 5); c.fillStyle = o.rock || '#6b4230'; c.strokeStyle = P[3]; c.lineWidth = 3; c.fill(); c.stroke(); c.fillStyle = P[1]; c.beginPath(); c.arc(R * 0.15, -R * 0.1, R * 0.2, 0, TAU); c.fill(); });
  boom(F, x, y - R * 0.2, R * 1.15, P, delay + d, { puffs: 10 }); cracks(F, x, y, R * 1.5, P, delay + d); return delay + d;
}
function cracks(F, x, y, R, P, delay = 0, d = 0.95) {
  const L = [], wedge = (px, py, a, len, w) => { const pts = [[px, py]]; let q = a; for (let j = 0; j < 4; j++) { q = a + rnd(-0.55, 0.55); px += Math.cos(q) * len * 0.25; py += Math.sin(q) * len * 0.25 * SQ; pts.push([px, py]); if (w > 5 && j < 3 && rnd() < 0.75) wedge(px, py, q + (rnd() < 0.5 ? -0.8 : 0.8), len * 0.36, w * 0.5); } L.push([pts, w]); };
  const n = 8; for (let i = 0; i < n; i++) wedge(0, 0, (i / n) * TAU + rnd(0.5), R * rnd(0.62, 0.95), 9);
  F.add('g', delay, d, (c, k) => { const g = eo(k / 0.16), al = 1 - ei((k - 0.55) / 0.45); c.translate(x, y); c.scale(g, g); c.globalAlpha = 0.5 * al; ellipse(c, 0, 0, R * 0.42); c.fillStyle = '#3a2418'; c.fill(); for (const [m, col, a] of [[1, '#2c1a12', 0.85], [0.42, P[2], 0.9 * (1 - k)]]) { c.globalAlpha = al * a; c.fillStyle = col; for (const [p, w] of L) { c.beginPath(); const N = p.length - 1; p.forEach(([px, py], i) => c.lineTo(px, py - (w * m * (1 - i / N)) / 2)); for (let i = N; i >= 0; i--) c.lineTo(p[i][0], p[i][1] + (w * m * (1 - i / N)) / 2); c.closePath(); c.fill(); } } });
}
function debris(F, x, y, n, P, delay = 0) { burstParts(F, x, y, n, P, { delay, sh: 'shard', up: 230, g: 780, v0: 40, v1: 210, s0: 4, s1: 9, rim: 1, drag: 0.3, d: 0.75 }); }
/** a sphere of light with triangular rays that opens over the area */
function starburst(F, x, y, R, P, delay = 0, o = {}) {
  const n = o.n || 18, ch = o.charge == null ? 0.22 : o.charge;
  if (ch) F.add('a', delay, ch, (c, k) => { glow(c, x, y, R * 0.9 * (1 - k * 0.5), P[2], 0.9 * k); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + k * 2.4, r1 = R * (1.1 - k), r0 = r1 * 0.55; c.strokeStyle = P[i % 2 ? 0 : 1]; c.lineWidth = 2.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.85); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.85); c.stroke(); } });
  F.add('a', delay + ch, 0.5, (c, k, t) => {
    const r = R * (0.25 + 0.75 * eo(k / 0.45)), al = 1 - ei((k - 0.45) / 0.55); glow(c, x, y, R * 1.6, P[2], 0.75 * al); c.globalAlpha = al; c.lineJoin = 'round';
    c.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + t * 0.7, w = 0.11, q = r * (i & 1 ? 1.2 : 1.36); c.moveTo(x + Math.cos(a - w) * r * 0.96, y + Math.sin(a - w) * r * 0.86); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9); c.lineTo(x + Math.cos(a + w) * r * 0.96, y + Math.sin(a + w) * r * 0.86); c.closePath(); } c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = 2; c.stroke(); c.fill();
    const w = r * 0.2 * (1 - k * 0.8); band(c, x, y, r - w, r, 0.88); c.fillStyle = P[2]; c.fill('evenodd'); band(c, x, y, r - w * 0.7, r - w * 0.2, 0.88); c.fillStyle = P[0]; c.fill('evenodd'); c.globalAlpha = al * 0.3 * (1 - k); c.beginPath(); c.ellipse(x, y, r, r * 0.88, 0, 0, TAU); c.fillStyle = P[0]; c.fill();
  }, () => F.bump(o.shake == null ? 5 : o.shake));
  burstParts(F, x, y, 14, P, { delay: delay + ch, sh: 'star', v0: 90, v1: 300, s0: 4, s1: 9, d: 0.75 }); return delay + ch;
}
/** swirling dark (or coloured) ring with shards flying out */
function swirlburst(F, x, y, R, P, delay = 0, o = {}) {
  F.add('a', delay, o.d || 0.62, (c, k, t) => { const r = R * (0.35 + 0.65 * eo(k / 0.5)), al = Math.min(1, k * 8) * (1 - ei((k - 0.55) / 0.45)); glow(c, x, y, R * 1.35, P[2], 0.75 * al); c.globalAlpha = al * 0.5; ellipse(c, x, y, r * 0.8, 0.8); c.fillStyle = P[3]; c.fill(); for (let i = 0; i < 4; i++) { const a = t * 9 + (i * TAU) / 4; blade(c, x, y, r * (1 - i * 0.13), r * 0.22, a, a + 2.5 - i * 0.2, P, al, 0.8); } }, () => F.bump(o.shake || 4));
  burstParts(F, x, y, 11, P, { delay: delay + 0.1, sh: 'shard', v0: 110, v1: 330, s0: 4, s1: 10, rim: 1 });
}
function dome(F, x, y, R, P, delay = 0, d = 0.95) {
  F.add('a', delay, d, (c, k, t) => {
    const r = R * eb(k / 0.28), al = 1 - ei((k - 0.65) / 0.35); glow(c, x, y - R * 0.7, r * 1.3, P[2], 0.4 * al); c.globalAlpha = al; c.save(); c.beginPath(); c.arc(x, y - R * 0.72, r, 0, TAU); c.clip(); c.fillStyle = P[2]; c.globalAlpha = al * 0.24; c.fillRect(x - r, y - R * 2, r * 2, R * 3); c.globalAlpha = al * 0.5; c.strokeStyle = P[1]; c.lineWidth = 1.8; const h = R * 0.32;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const cx = x + (i + (j & 1) * 0.5) * h * 1.74, cy = y - R * 0.72 + j * h * 1.5; c.beginPath(); for (let q = 0; q < 6; q++) c.lineTo(cx + Math.cos(q * 1.047 + 0.5236) * h, cy + Math.sin(q * 1.047 + 0.5236) * h); c.closePath(); c.stroke(); }
    const sx = x + Math.cos(t * 5) * r * 0.6; c.globalAlpha = al * 0.5; c.fillStyle = P[0]; c.beginPath(); c.ellipse(sx, y - R, r * 0.12, r * 1.4, 0.5, 0, TAU); c.fill(); c.restore(); c.globalAlpha = al; c.beginPath(); c.arc(x, y - R * 0.72, r, 0, TAU); c.lineWidth = 5; c.strokeStyle = P[2]; c.stroke(); c.lineWidth = 2; c.strokeStyle = P[0]; c.stroke();
  });
}
function aura(F, u, P, o = {}) {
  const x = u.x, y = u.y, w = u.w * 1.15;
  ring(F, x, y, w * 2, P, { delay: o.delay, w: 12, d: 0.6 });
  F.add('a', o.delay || 0, 0.85, (c, k, t) => { const al = hump(Math.pow(k, 0.6)); glow(c, x, y - u.h * 0.4, w * 2.1, P[2], 0.55 * al); c.globalAlpha = al; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + t * 1.6, px = x + Math.cos(a) * w, py = y + Math.sin(a) * w * 0.42, h = u.h * (0.45 + 0.4 * hump((k * 2 + i * 0.27) % 1)), q = 5.5; c.beginPath(); c.moveTo(px - q, py); c.quadraticCurveTo(px - q * 0.8, py - h * 0.6, px + Math.sin(t * 9 + i) * 5, py - h); c.quadraticCurveTo(px + q * 1.1, py - h * 0.5, px + q, py); c.closePath(); c.fillStyle = i & 1 ? P[1] : P[2]; c.globalAlpha = al * 0.75; c.fill(); } });
  for (let i = 0; i < 6; i++) F.part({ delay: (o.delay || 0) + 0.1 + i * 0.07, x: x + rnd(-w, w), y: y - rnd(4, 20), vy: -rnd(70, 130), d: 0.7, s: o.icon === 'note' ? 9 : 7, s1: 5, sh: o.icon || 'up', col: P[1], rim: P[3], hold: 1, rot: 0 });
}
function badge(F, u, P, draw, delay = 0) { const y0 = u.y - u.h - 18; F.add('a', delay, 0.95, (c, k) => { const s = eb(k / 0.25), al = 1 - ei((k - 0.7) / 0.3); glow(c, u.x, y0, 40, P[2], 0.8 * al); c.globalAlpha = al; c.translate(u.x, y0 - k * 8); c.scale(s, s); draw(c); }); }
function healFx(F, t, P, delay = 0) {
  const { x, y, h, w } = t; pillar(F, x, y, w * 1.5, P, { delay, h: h * 2, d: 0.7 }); ring(F, x, y, w * 2.1, P, { delay, w: 10, d: 0.7 });
  for (let i = 0; i < 7; i++) F.part({ delay: delay + i * 0.06, x: x + rnd(-w * 1.2, w * 1.2), y: y - rnd(h * 0.2, h * 0.7), vy: -rnd(40, 90), d: 0.8, s: rnd(5, 9), s1: 4, sh: 'plus', col: i & 1 ? '#ffffff' : P[1], rim: P[3], hold: 1 });
}
/** a rolling wave: crest arc of water moving away from the caster */
function waveArc(F, x, y, dir, R0, R1, half, P, delay = 0, d = 0.5) {
  F.add('a', delay, d, (c, k, t) => {
    const r = lerp(R0, R1, eo(k)), al = Math.min(1, k * 8) * (1 - ei((k - 0.6) / 0.4)), h = 34 * hump(0.2 + k * 0.75), n = 22; c.globalAlpha = al; c.lineJoin = 'round';
    const px = (a, rr) => x + Math.cos(a) * rr, py = (a, rr) => y + Math.sin(a) * rr * SQ;
    const body = (lift, inner, col, rim) => { c.beginPath(); for (let i = 0; i <= n; i++) { const a = dir - half + (2 * half * i) / n; c.lineTo(px(a, r), py(a, r) - h * lift * (0.8 + 0.2 * Math.sin(i * 1.7 + t * 14)) * hump(0.06 + (i / n) * 0.88)); } for (let i = n; i >= 0; i--) { const a = dir - half + (2 * half * i) / n; c.lineTo(px(a, r - inner), py(a, r - inner)); } c.closePath(); c.fillStyle = col; if (rim) { c.strokeStyle = rim; c.lineWidth = 3; c.stroke(); } c.fill(); };
    body(1, 34, P[2], P[3]); body(0.62, 22, P[1]); c.strokeStyle = P[0]; c.lineWidth = 4.5; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= n; i++) { const a = dir - half + (2 * half * i) / n; c.lineTo(px(a, r), py(a, r) - h * (0.8 + 0.2 * Math.sin(i * 1.7 + t * 14)) * hump(0.06 + (i / n) * 0.88)); } c.stroke();
    if (Math.random() < 0.7) { const a = dir + rnd(-half, half); F.part({ x: px(a, r), y: py(a, r) - h * 0.8, vx: Math.cos(a) * 60, vy: -rnd(40, 130), g: 480, d: 0.45, s: rnd(2, 5), col: P[rnd() < 0.5 ? 0 : 1] }); }
  });
}
function whirlpool(F, x, y, R, P, delay = 0, d = 0.85) {
  F.add('g', delay, d, (c, k, t) => { const r = R * eo(k / 0.3), al = 1 - ei((k - 0.7) / 0.3); c.globalAlpha = al * 0.7; ellipse(c, x, y, r); c.fillStyle = P[3]; c.fill(); for (let i = 0; i < 6; i++) { const q = 1 - i * 0.155, a = t * (6 + i * 1.8) + i * 0.9; blade(c, x, y, r * q, r * 0.17, a, a + 3.4, P, al, SQ); } });
  for (let i = 0; i < 16 * F.quality; i++) { const a = rnd(TAU); F.part({ delay: delay + rnd(d * 0.7), x: x + Math.cos(a) * R * 0.85, y: y + Math.sin(a) * R * 0.85 * SQ, vx: -Math.sin(a) * 90, vy: -rnd(90, 190), g: 520, d: 0.55, s: rnd(3, 6), col: P[i & 1], sh: i % 4 ? 'dot' : 'bubble' }); }
}
function skull(c, s, P) { c.lineJoin = 'round'; c.beginPath(); c.arc(0, -s * 0.18, s * 0.78, Math.PI * 0.86, Math.PI * 2.14); c.lineTo(s * 0.42, s * 0.72); c.lineTo(-s * 0.42, s * 0.72); c.closePath(); c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = s * 0.16; c.stroke(); c.fill(); c.fillStyle = P[3]; for (const q of [-1, 1]) { c.beginPath(); c.ellipse(q * s * 0.32, -s * 0.08, s * 0.2, s * 0.25, q * 0.25, 0, TAU); c.fill(); } c.beginPath(); c.moveTo(0, s * 0.18); c.lineTo(s * 0.1, s * 0.36); c.lineTo(-s * 0.1, s * 0.36); c.fill(); c.fillRect(-s * 0.2, s * 0.48, s * 0.06, s * 0.24); c.fillRect(-s * 0.03, s * 0.48, s * 0.06, s * 0.24); c.fillRect(s * 0.14, s * 0.48, s * 0.06, s * 0.24); }
/** five-fingered shadow hand rising from the ground and closing */
function handUp(F, x, y, S, P, delay = 0) {
  F.add('a', delay, 0.8, (c, k, t) => {
    const up = eb(k / 0.3), al = 1 - ei((k - 0.72) / 0.28), grip = eo((k - 0.35) / 0.25); glow(c, x, y - S * 0.6, S * 1.4, P[2], 0.6 * al); c.globalAlpha = al; c.translate(x, y + 6); c.scale(up, up); c.lineJoin = c.lineCap = 'round';
    const draw = (gr, col) => { c.strokeStyle = c.fillStyle = col; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * (0.42 - 0.2 * grip), L = S * (i === 2 ? 0.98 : i === 1 || i === 3 ? 0.9 : 0.68), kx = Math.cos(a) * L * 0.55, ky = -S * 0.42 + Math.sin(a) * L * 0.5, b = a + (i - 2) * -0.5 * grip * 1.6 + (i === 2 ? grip * 0.4 : 0); c.lineWidth = S * 0.17 + gr; c.beginPath(); c.moveTo((i - 2) * S * 0.1, -S * 0.4); c.lineTo(kx, ky); c.lineTo(kx + Math.cos(b) * L * 0.5, ky + Math.sin(b) * L * 0.5); c.stroke(); } c.lineWidth = gr; c.beginPath(); c.moveTo(-S * 0.24, 0); c.lineTo(-S * 0.34, -S * 0.5); c.lineTo(S * 0.34, -S * 0.5); c.lineTo(S * 0.24, 0); c.closePath(); c.fill(); if (gr) c.stroke(); };
    draw(9, P[2]); draw(1, P[3]); c.globalAlpha = al * 0.35; draw(-S * 0.09, P[1]);
  });
  gcircle(F, x, y, S * 0.95, P, { delay, d: 0.85, spin: -2 });
  for (let i = 0; i < 10 * F.quality; i++) F.part({ delay: delay + rnd(0.5), x: x + rnd(-S * 0.7, S * 0.7), y: y - rnd(12), vy: -rnd(40, 130), d: 0.6, s: rnd(5, 11), sh: 'puff', col: P[i & 1 ? 3 : 2] });
}
function chain(c, x0, y0, x1, y1, P, al) { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / 13)), a = Math.atan2(y1 - y0, x1 - x0); c.save(); c.globalAlpha *= al; c.lineWidth = 3; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; c.save(); c.translate(lerp(x0, x1, k), lerp(y0, y1, k)); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 8, i & 1 ? 2 : 4.6, 0, 0, TAU); c.strokeStyle = P[3]; c.lineWidth = 5; c.stroke(); c.strokeStyle = P[1]; c.lineWidth = 2.4; c.stroke(); c.restore(); } c.restore(); }
function roar(F, x, y, R, P, delay = 0) { for (let i = 0; i < 3; i++) ring(F, x, y, R, P, { delay: delay + i * 0.1, w: 13, d: 0.5, layer: i ? 'g' : 'a' }); F.bump(4); }
function rays(F, x, y, R, P, n = 10, delay = 0) { F.add('a', delay, 0.34, (c, k) => { c.lineCap = 'round'; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2, r0 = R * eo(k) * 0.55, r1 = R * eo(k * 1.4); c.globalAlpha = 1 - k; c.strokeStyle = P[i & 1 ? 1 : 0]; c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.stroke(); } }); }

/* ═════════ acts: X = { F, u, tg[], first, P, from, to, r, dir, d } → seconds until the hits land ═════════ */
const mid = (u, k = 0.5) => ({ x: u.x, y: u.y - u.h * k });
const spread = (X) => (X.tg.length ? X.tg : [{ x: X.to.x, y: X.to.y, h: 60, w: 24 }]);
const ahead = (X, L) => ({ x: X.from.x + Math.cos(X.dir) * L, y: X.from.y + Math.sin(X.dir) * L });
const Rof = (t) => Math.max(44, Math.min(120, t.h * 0.62));
export const ACT = {
  /* physical */
  slash(X, o = {}) { const n = o.n || 1, P = o.P || X.P; X.tg.slice(0, 6).forEach((t) => { const m = mid(t), R = Rof(t) * 1.45 * (o.big || 1); for (let i = 0; i < n; i++) slash(X.F, m.x - Math.cos(X.dir) * R * 0.45, m.y - Math.sin(X.dir) * R * 0.45, R, X.dir + (i % 2 ? 0.42 : -0.32) + rnd(-0.2, 0.2), P, { delay: i * 0.09, dir: i % 2 ? -1 : 1, w: R * (o.big ? 0.5 : 0.42), len: 2.9, sq: 0.86 }); burstParts(X.F, m.x, m.y, 6, P, { delay: 0.1, v0: 120, v1: 300 }); if (o.big) { impact(X.F, m.x, m.y, R * 0.8, P, 0.12); X.F.bump(5); } }); return 0.14; },
  smash(X, o = {}) { const P = o.P || X.P, F = X.F; const L = o.area ? [X.to] : X.tg.slice(0, 5); for (const t of L) { const R = o.area ? X.r : 46; F.at(0.12, () => F.bump(o.shake || 7)); impact(F, t.x, t.y - (t.h || 40) * 0.35, 50, P, 0.1); cracks(F, t.x, t.y, R * 1.1, P, 0.1); ring(F, t.x, t.y, R * 1.6, P, { delay: 0.1, w: 18 }); debris(F, t.x, t.y, 9, PAL.earth, 0.1); puffs(F, t.x, t.y, 38, PAL.earth, 7, 0.1); } return 0.14; },
  cross(X, o = {}) { const P = o.P || X.P; for (const t of X.tg.slice(0, 8)) { const m = mid(t), R = Rof(t); slash(X.F, m.x, m.y, R, 0.78, P, { len: 2.2 }); slash(X.F, m.x, m.y, R, -0.78 + Math.PI, P, { len: 2.2, delay: 0.09 }); impact(X.F, m.x, m.y, R * 0.6, P, 0.16, 4); } if (o.ring) ring(X.F, X.u.x, X.u.y, X.r * 1.2, P, { w: 16 }); return 0.16; },
  whirl(X, o = {}) { const P = o.P || X.P, { x, y } = X.u, n = o.n || 2, R = Math.max(70, X.r + 26); X.F.add('a', 0, 0.2 + n * 0.13, (c, k, t) => { const al = 1 - ei((k - 0.75) / 0.25); glow(c, x, y - 20, R * 1.2, P[2], 0.35 * al, SQ); for (let i = 0; i < 3; i++) { const a = t * 17 + (i * TAU) / 3; blade(c, x, y - 18, R * eo(k * 4) * (1 - i * 0.12), R * 0.24, a, a + 1.9, P, al, 0.6); } }); ring(X.F, x, y, R * 1.25, P, { w: 12 }); puffs(X.F, x, y, 40, PAL.earth, 6, 0.05); return 0.16; },
  bladewave(X, o = {}) { const P = o.P || X.P, n = o.n || 1, e = ahead(X, o.len || 250); for (let i = 0; i < n; i++) orb(X.F, { x: X.from.x + rnd(-6, 6), y: X.from.y + (n > 1 ? (i - (n - 1) / 2) * 16 : 0) }, { x: e.x, y: e.y + (n > 1 ? (i - (n - 1) / 2) * 34 : 0) }, P, { sh: 'wave', size: o.size || 19, d: 0.34, delay: i * 0.09 }); slash(X.F, X.from.x, X.from.y, 46, X.dir, P, { d: 0.22 }); return 0.17; },
  thrust(X, o = {}) { const P = o.P || X.P, F = X.F, e = X.first ? mid(X.first) : ahead(X, 150), a = X.from, dx = e.x - a.x, dy = e.y - a.y, ang = Math.atan2(dy, dx), L = Math.hypot(dx, dy) + (o.through || 70); F.add('a', 0, 0.3, (c, k) => { const g = eo(k / 0.4), t = eo((k - 0.25) / 0.75) * 0.9; c.translate(a.x, a.y); c.rotate(ang); glow(c, L * g, 0, 60, P[2], 1 - k); for (const [w, col, s] of [[15, P[3], 1.03], [12, P[2], 1], [7, P[1], 0.95], [3, P[0], 0.9]]) { c.fillStyle = col; c.beginPath(); c.moveTo(L * t, 0); c.quadraticCurveTo(L * lerp(t, g, 0.7), -w, L * g * s, 0); c.quadraticCurveTo(L * lerp(t, g, 0.7), w, L * t, 0); c.fill(); } }); for (let i = 0; i < 8; i++) F.part({ x: a.x + dx * rnd(), y: a.y + dy * rnd() + rnd(-26, 26), vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, d: 0.25, s: 2.6, sh: 'spark', col: P[1] }); for (const t of X.tg.slice(0, 5)) impact(F, t.x, t.y - t.h * 0.5, 46, P, 0.12); if (o.shield) F.add('a', 0, 0.3, (c, k) => shieldIcon(c, lerp(a.x, e.x, eo(k)), lerp(a.y, e.y, eo(k)), 26, PAL.gold)); return 0.14; },
  claw(X, o = {}) { const P = o.P || X.P; for (const t of X.tg.slice(0, 5)) { const m = mid(t), R = Rof(t); for (let i = -1; i <= 1; i++) slash(X.F, m.x + i * 17, m.y + i * 5, R * 0.92, 0.55, P, { len: 1.7, w: R * 0.22, delay: 0.02 * (i + 1) }); } return 0.12; },
  bite(X, o = {}) { const P = o.P || PAL.blood; for (const t of X.tg.slice(0, 4)) { const m = mid(t), R = Rof(t) * 0.8; X.F.add('a', 0, 0.36, (c, k) => { const g = k < 0.4 ? 1 - eo(k / 0.4) : 0, al = 1 - ei((k - 0.6) / 0.4); c.globalAlpha = al; c.lineJoin = 'round'; for (const s of [-1, 1]) { c.beginPath(); const y0 = m.y + s * (R * 0.12 + g * R); c.moveTo(m.x - R, y0 + s * R * 0.5); for (let i = 0; i <= 6; i++) { const x = m.x - R + (i * R) / 3; c.lineTo(x, y0 + s * R * 0.32); if (i < 6) c.lineTo(x + R / 6, y0 - s * R * 0.2); } c.lineTo(m.x + R, y0 + s * R * 0.5); c.quadraticCurveTo(m.x, y0 + s * R * 0.95, m.x - R, y0 + s * R * 0.5); c.closePath(); c.fillStyle = '#fffaf0'; c.strokeStyle = P[3]; c.lineWidth = 3; c.fill(); c.stroke(); } }); impact(X.F, m.x, m.y, R * 0.8, P, 0.14); } return 0.14; },
  punch(X, o = {}) { const P = o.P || X.P; for (const t of X.tg.slice(0, 5)) { const m = mid(t), R = Rof(t); impact(X.F, m.x, m.y, R, P, 0.05, 9); rays(X.F, m.x, m.y, R * 1.5, P, 11, 0.05); ring(X.F, t.x, t.y, R * 1.3, P, { delay: 0.05, w: 12 }); } X.F.at(0.05, () => X.F.bump(o.shake || 5)); return 0.09; },
  roar(X, o = {}) { const P = o.P || X.P; roar(X.F, X.u.x, X.u.y - 8, Math.max(130, X.r + 40), P); rays(X.F, X.from.x, X.from.y - 20, 90, P, 14); return 0.2; },
  phantom(X, o = {}) { const P = o.P || PAL.shadow, t = X.first; if (!t) return 0.1; const m = mid(t), R = Rof(t); for (let i = 0; i < (o.n || 4); i++) { const a = (i / 4) * TAU + 0.5, sx = m.x + Math.cos(a) * R * 1.5, sy = m.y + Math.sin(a) * R, ex = m.x * 2 - sx, ey = m.y * 2 - sy; X.F.add('a', i * 0.05, 0.24, (c, k) => { const h = eo(k * 1.6), q = eo(k * 1.6 - 0.5); c.strokeStyle = P[3]; c.lineCap = 'round'; for (const [w, col] of [[11, P[3]], [7, P[2]], [3, P[0]]]) { c.strokeStyle = col; c.lineWidth = w * (1 - k * 0.7); c.beginPath(); c.moveTo(lerp(sx, ex, q), lerp(sy, ey, q)); c.lineTo(lerp(sx, ex, h), lerp(sy, ey, h)); c.stroke(); } }); } X.F.dim(0.25); impact(X.F, m.x, m.y, R * 0.7, P, 0.2, 5); return 0.2; },
  ricochet(X) { const P = PAL.gold, F = X.F; let a = X.from, dl = 0; for (const t of X.tg.slice(0, 6)) { const b = mid(t), s = a, d = 0.15, st = dl; F.add('a', st, d, (c, k, q) => { const x = lerp(s.x, b.x, k), y = lerp(s.y, b.y, k) - hump(k) * 22; glow(c, x, y, 42, P[2], 0.9); shieldIcon(c, x, y, 19, PAL.gold, Math.cos(q * 30)); }); dl += d; impact(F, b.x, b.y, 38, P, dl); a = b; } F.add('a', dl, 0.18, (c, k, q) => { const x = lerp(a.x, X.from.x, k), y = lerp(a.y, X.from.y, k) - hump(k) * 40; shieldIcon(c, x, y, 17, PAL.gold, Math.cos(q * 30)); }); return 0.16; },
  swordrain(X, o = {}) { const P = o.P || PAL.gold, n = o.n || 6, F = X.F; for (let i = 0; i < n; i++) { const t = X.tg.length ? X.tg[i % X.tg.length] : X.to, x = t.x + rnd(-X.r * 0.5, X.r * 0.5), y = t.y + rnd(-14, 14), dl = i * 0.055; F.add('a', dl, 0.62, (c, k) => { const q = ei(k / 0.26), yy = lerp(y - 300, y - 44, q), al = 1 - ei((k - 0.72) / 0.28); if (k < 0.3) glow(c, x, yy, 50, P[2], 0.8); sword(c, x, yy - 30, Math.PI / 2, o.L || 78, P, al); }); F.at(dl + 0.16, () => { F.bump(3); burstParts(F, x, y, 5, P, { up: 80, g: 400, v0: 40, v1: 160 }); }); ring(F, x, y, 42, P, { delay: dl + 0.16, w: 9, d: 0.35 }); } return 0.2; },
  arrows(X, o = {}) { const P = o.P || PAL.gold, F = X.F; for (let i = 0; i < (o.n || 9); i++) { const t = X.tg.length ? X.tg[i % X.tg.length] : X.to, b = { x: t.x + rnd(-X.r * 0.55, X.r * 0.55), y: t.y + rnd(-18, 10) }; orb(F, { x: b.x - 110, y: b.y - 330 }, b, P, { sh: 'spear', size: 8, d: 0.2, delay: i * 0.04, end: () => burstParts(F, b.x, b.y, 4, P, { up: 60, v1: 130 }) }); } return 0.24; },
  eclipse(X, o = {}) { const P = PAL.blood, t = X.first; if (!t) return 0.2; const m = mid(t, 0.62), R = Rof(t) * 1.15; X.F.dim(0.7); X.F.add('g', 0, 0.85, (c, k, q) => { const al = Math.min(1, k * 7) * (1 - ei((k - 0.75) / 0.25)); glow(c, m.x, m.y, R * 2.1, '#ff5a3a', al); c.globalAlpha = al; starPath(c, m.x, m.y, R * 1.35, R * 1.08, 16, q); c.fillStyle = P[2]; c.fill(); c.beginPath(); c.arc(m.x, m.y, R * 1.02, 0, TAU); c.fillStyle = '#1c0a12'; c.strokeStyle = P[1]; c.lineWidth = 3; c.fill(); c.stroke(); }); return ACT.slash(X, { n: o.n || 5, P }) + 0.08; },
  blast(X, o = {}) { boom(X.F, X.to.x, X.to.y - 16, Math.max(48, X.r * 0.9), o.P || X.P, 0); cracks(X.F, X.to.x, X.to.y, Math.max(50, X.r), o.P || X.P, 0, 0.6); return 0.08; },
  burn(X, o = {}) { const P = o.P || X.P; for (const t of X.tg.slice(0, 6)) flames(X.F, t.x, t.y, t.w * 0.9, P, { n: 13, over: 0.18, v: 190 }); return 0.08; },
  /* elements: projectiles */
  orb(X, o = {}) { const P = o.P || X.P, n = o.n || 1; let w = 0.2; const L = spread(X).slice(0, o.all ? 6 : 3); for (const t of L) for (let i = 0; i < n; i++) { const b = o.ground ? { x: X.to.x, y: X.to.y - 14 } : mid(t); const e = orb(X.F, X.from, { x: b.x + (n > 1 ? rnd(-14, 14) : 0), y: b.y + (n > 1 ? rnd(-16, 16) : 0) }, P, { size: o.size || 11, arc: o.arc || (n > 1 ? rnd(-40, 50) : 10), sh: o.sh, psh: o.psh, delay: i * 0.07, end: () => { if (o.boom) boom(X.F, b.x, b.y, o.boom * (o.ground ? Math.max(46, X.r * 0.8) : 40), P); else { impact(X.F, b.x, b.y, 38, P); burstParts(X.F, b.x, b.y, 7, P); } } }); if (!i) w = e; } gcircle(X.F, X.u.x, X.u.y, 40, P, { d: 0.45 }); return Math.min(0.42, w + 0.02); },
  chain(X, o = {}) { const P = o.P || X.P, F = X.F; let a = { x: X.from.x, y: X.from.y - 18 }, dl = 0.03; for (const t of X.tg.slice(0, 7)) { const b = mid(t), s = a; F.add('a', dl, 0.34, (c, k, q) => { lightning(c, s.x, s.y, b.x, b.y, P, 4.6 * (1 - k * 0.6), Math.floor(q * 26) + dl * 50, 1 - ei(k)); glow(c, b.x, b.y, 52, P[2], 1 - k); }); impact(F, b.x, b.y, 38, P, dl + 0.03, 6); dl += 0.09; a = b; } return 0.12; },
  bolt(X, o = {}) { const P = o.P || X.P, F = X.F, n = o.n || 1; F.dim(0.35); for (const t of spread(X).slice(0, 7)) for (let i = 0; i < n; i++) { const x = t.x + (n > 1 ? rnd(-20, 20) : 0), y = t.y - 4, dl = 0.12 + i * 0.1; F.add('a', dl, 0.32, (c, k, q) => { const s = Math.floor(q * 24) + i * 7; lightning(c, x + 34, y - 380, x, y, P, (o.w || 7) * (1 - k * 0.6), s, 1 - ei(k)); if (k < 0.5) lightning(c, x + 12, y - 170, x - 46, y - 60, P, 3, s + 3, 1 - k * 2); glow(c, x, y, 95, P[2], 1 - k, 0.7); }, () => F.bump(o.shake || 5)); ring(F, x, y, 72, P, { delay: dl, w: 13, d: 0.4 }); burstParts(F, x, y, 7, P, { delay: dl, up: 90, v0: 60, v1: 240 }); } if (!o.nocirc) for (const t of spread(X).slice(0, 4)) gcircle(F, t.x, t.y, 46, P, { d: 0.55, kind: 1 }); return 0.16; },
  beam(X, o = {}) { const P = o.P || X.P, e = X.first ? mid(X.first) : ahead(X, 200), a = { x: X.from.x + Math.cos(X.dir) * 18, y: X.from.y + Math.sin(X.dir) * 12 - 4 }, L = Math.max(o.len || 300, Math.hypot(e.x - a.x, e.y - a.y) + 60), an = Math.atan2(e.y - a.y, e.x - a.x), n = o.n || 1; for (let i = 0; i < n; i++) beam(X.F, a, { x: a.x + Math.cos(an + (n > 1 ? (i - (n - 1) / 2) * 0.13 : 0)) * L, y: a.y + Math.sin(an + (n > 1 ? (i - (n - 1) / 2) * 0.13 : 0)) * L }, o.w || 44, P, { delay: 0.1 + i * 0.12 }); X.F.add('a', 0, 0.12, (c, k) => { glow(c, a.x, a.y, 60 * k, P[2], 1); c.beginPath(); c.arc(a.x, a.y, 13 * k, 0, TAU); c.fillStyle = P[0]; c.fill(); }); X.F.at(0.1, () => X.F.bump(4)); return 0.18; },
  jet(X, o = {}) {
    const P = o.P || X.P, F = X.F, L = o.len || 235, a = { x: X.from.x + Math.cos(X.dir) * 14, y: X.from.y + Math.sin(X.dir) * 10 };
    F.add('a', 0, 0.62, (c, k, t) => {
      const g = eo(k / 0.35), tail = ei((k - 0.55) / 0.45), al = 1 - ei((k - 0.75) / 0.25); glow(c, a.x + Math.cos(X.dir) * L * 0.55 * g, a.y + Math.sin(X.dir) * L * 0.55 * g, L * 0.62, P[2], 0.6 * al); c.translate(a.x, a.y); c.rotate(X.dir); c.globalAlpha = al; c.lineJoin = 'round';
      const cone = (s, col, rim) => { const n = 11, up = [], dn = []; for (let i = 0; i <= n; i++) { const q = i / n, x = L * lerp(tail, g, q), w = (7 + 46 * Math.pow(q, 0.8) * (1 - Math.pow(q, 7))) * s; up.push([x, -w * (1 + 0.24 * Math.sin(q * 15 - t * 34))]); dn.push([x, w * (1 + 0.24 * Math.sin(q * 13 - t * 31 + 2))]); } c.beginPath(); c.moveTo(up[0][0], 0); for (const p of up) c.lineTo(p[0], p[1]); c.quadraticCurveTo(L * g + 26 * s, 0, dn[n][0], dn[n][1]); for (const p of dn.reverse()) c.lineTo(p[0], p[1]); c.closePath(); if (rim) { c.strokeStyle = rim; c.lineWidth = 5; c.stroke(); } c.fillStyle = col; c.fill(); };
      cone(1, P[2], P[3]); cone(0.66, P[1]); cone(0.32, P[0]);
    });
    for (let i = 0; i < 22 * F.quality; i++) { const b = X.dir + rnd(-0.3, 0.3), v = rnd(0.8, 1.3) * L * 2; F.part({ delay: rnd(0.4), x: a.x, y: a.y, vx: Math.cos(b) * v, vy: Math.sin(b) * v - 20, drag: 2.2, d: rnd(0.35, 0.6), s: rnd(5, 10), s1: 1, sh: 'puff', col: P[i % 2 ? 1 : 2], rim: P[3], hold: 1 }); } return 0.18;
  },
  /* elements: ground and area */
  spikesline(X, o = {}) { const P = o.P || PAL.ice, n = o.n || 5; for (let i = 0; i < n; i++) { const e = ahead(X, 46 + i * 47); spikesAt(X.F, e.x, e.y + X.u.h * 0.42, P, { delay: i * 0.05, h: 46 + i * 7, n: o.w || 3 }); } X.F.bump(3); return 0.17; },
  spikes(X, o = {}) { const P = o.P || PAL.ice, F = X.F, R = X.r, L = spread(X).slice(0, 7); if (o.frost) F.add('g', 0, 1, (c, k) => { c.globalAlpha = 0.55 * (1 - ei((k - 0.5) / 0.5)); starPath(c, X.to.x, X.to.y, R * 1.2 * eo(k * 3), R * 0.95 * eo(k * 3), 12, 0.2, SQ); c.fillStyle = P[1]; c.strokeStyle = P[0]; c.lineWidth = 3; c.fill(); c.stroke(); }); L.forEach((t, i) => spikesAt(F, t.x, t.y + 4, P, { delay: 0.06 + i * 0.03, h: Math.min(110, (t.h || 60) * 0.85), n: 4 })); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; spikesAt(F, X.to.x + Math.cos(a) * R * 0.75, X.to.y + Math.sin(a) * R * 0.75 * SQ, P, { delay: 0.08 + i * 0.03, h: 38, n: 2 }); } if (o.nova) ring(F, X.to.x, X.to.y, R * 1.6, P, { w: 22 }); F.bump(4); return 0.17; },
  nova(X, o = {}) { const P = o.P || X.P; const c = o.self ? X.u : X.to; ring(X.F, c.x, c.y, X.r * 1.35, P, { w: 26, d: 0.5 }); ring(X.F, c.x, c.y, X.r * 1.05, P, { w: 16, d: 0.45, delay: 0.08 }); burstParts(X.F, c.x, c.y - 14, 18, P, { sh: o.sh || 'shard', v0: 130, v1: 330, sq: SQ, s0: 5, s1: 10, rim: 1 }); X.F.bump(4); return 0.14; },
  tornado(X, o = {}) { const P = o.P || X.P, n = o.n || 1, R = Math.max(34, X.r * 0.62); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = X.to.x + (n > 1 ? Math.cos(a) * R * 0.7 : 0), y = X.to.y + (n > 1 ? Math.sin(a) * R * 0.45 : 0) + 6; tornado(X.F, x, y, n > 1 ? R * 0.75 : R, o.h || Math.min(210, 105 + X.r * 0.7), P, { delay: i * 0.07, d: o.d || 0.9, dx: n > 1 ? rnd(-30, 30) : 0, leaf: o.leaf }); } ring(X.F, X.to.x, X.to.y, X.r * 1.2, P, { w: 14 }); return 0.2; },
  vortex(X, o = {}) { const P = o.P || X.P, { x, y } = X.to, R = Math.max(90, X.r * 1.5); X.F.add('a', 0, 0.62, (c, k, t) => { const r = R * (1.1 - eo(k) * 0.75), al = hump(Math.pow(k, 0.45)); glow(c, x, y, R * 1.1, P[2], 0.5 * al, SQ); for (let i = 0; i < 8; i++) { const a = t * 11 + (i * TAU) / 8; blade(c, x, y - 10, r * (1 - (i % 4) * 0.16), 24, a, a + 1.7, P, al, SQ); } }); for (let i = 0; i < 16; i++) { const a = rnd(TAU); X.F.part({ delay: rnd(0.2), x: x + Math.cos(a) * R, y: y + Math.sin(a) * R * SQ, vx: -Math.cos(a) * R * 2.6, vy: -Math.sin(a) * R * SQ * 2.6, d: 0.38, s: 3.4, sh: 'spark', col: P[1] }); } if (o.blast) X.F.at(0.3, () => { ring(X.F, x, y, R, P, { w: 18 }); X.F.bump(4); }); return 0.24; },
  fireball(X, o = {}) { return ACT.orb(X, { size: 17, boom: 1, ground: 1, arc: 34, ...o }); },
  firering(X, o = {}) { const P = o.P || PAL.fire, F = X.F, c0 = o.at === 'to' ? X.to : X.u, R = X.r * 1.05 + 14; F.add('a', 0, 0.62, (c, k, t) => { const r = R * eo(k / 0.5), al = 1 - ei((k - 0.6) / 0.4), n = 26; glow(c, c0.x, c0.y, r * 1.3, P[2], 0.55 * al, SQ); c.globalAlpha = al; const L = []; for (let i = 0; i < n; i++) L.push((i / n) * TAU + t * 2.4); L.sort((p, q) => Math.sin(p) - Math.sin(q)); for (const a of L) { const x = c0.x + Math.cos(a) * r, y = c0.y + Math.sin(a) * r * SQ, h = 26 + 20 * hump((t * 3 + a * 2.7) % 1); for (const [s, col] of [[1, P[2]], [0.62, P[1]], [0.3, P[0]]]) { c.fillStyle = col; c.beginPath(); c.moveTo(x - 11 * s, y); c.quadraticCurveTo(x - 9 * s, y - h * s * 0.6, x + Math.sin(t * 12 + a) * 5, y - h * s); c.quadraticCurveTo(x + 10 * s, y - h * s * 0.5, x + 11 * s, y); c.fill(); } } }); ring(F, c0.x, c0.y, R * 1.15, P, { w: 18 }); if (o.whirl) F.add('a', 0, 0.55, (c, k, t) => { for (let i = 0; i < 4; i++) { const a = t * 14 + (i * TAU) / 4; blade(c, c0.x, c0.y - 14, R * (0.55 + 0.35 * eo(k)), R * 0.26, a, a + 1.4, P, 1 - ei(k), SQ); } }); return 0.18; },
  meteor(X, o = {}) { const P = o.P || PAL.fire, n = o.n || 1; X.F.dim(0.4); let w = 0; if (n === 1) { gcircle(X.F, X.to.x, X.to.y, X.r + 20, P, { d: 0.6 }); w = meteor(X.F, X.to.x, X.to.y, Math.max(34, X.r * 0.5), P, 0.05, o); } else for (let i = 0; i < n; i++) { const t = spread(X)[i % spread(X).length], x = t.x + rnd(-X.r * 0.4, X.r * 0.4), y = t.y + rnd(-X.r * 0.3, X.r * 0.3); const q = meteor(X.F, x, y, o.size || 22, P, i * 0.08, o); if (!i) w = q; } return w + 0.02; },
  stars(X, o = {}) { const P = o.P || PAL.light, F = X.F; gcircle(F, X.to.x, X.to.y, X.r + 24, P, { kind: 2, d: 0.9 }); for (let i = 0; i < (o.n || 10); i++) { const a = rnd(TAU), r = rnd(X.r), x = X.to.x + Math.cos(a) * r, y = X.to.y + Math.sin(a) * r * SQ, dl = i * 0.045; F.add('a', dl, 0.26, (c, k) => { const px = lerp(x + 90, x, k), py = lerp(y - 260, y, ei(k)); glow(c, px, py, 32, P[2], 1); starPath(c, px, py, 14, 5.6, 5, k * 6); c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = 2; c.stroke(); c.fill(); }); impact(F, x, y - 4, 26, P, dl + 0.25, 5); } return 0.27; },
  startrail(X, o = {}) { const P = o.P || PAL.fire, F = X.F; X.tg.slice(0, 7).forEach((t, i) => { const m = mid(t); for (let j = 0; j < 2; j++) orb(F, { x: X.from.x + rnd(-20, 20), y: X.from.y - 40 - rnd(30) }, { x: m.x, y: m.y }, P, { size: 11, arc: 90 + j * 40, delay: i * 0.03 + j * 0.12, d: 0.3, tail: 6, end: () => { impact(F, m.x, m.y, 36, P); flames(F, t.x, t.y, 16, P, { n: 6 }); } }); }); ring(F, X.u.x, X.u.y, 70, P); return 0.3; },
  starburst(X, o = {}) { const c = o.self ? { x: X.u.x, y: X.u.y - 24 } : { x: X.to.x, y: X.to.y - 22 }; X.F.dim(o.dim || 0.45); gcircle(X.F, c.x, c.y + 22, X.r + 26, o.P || X.P, { d: 0.7, kind: 1 }); return starburst(X.F, c.x, c.y, Math.max(62, X.r * (o.k || 1) + 22), o.P || X.P, 0, o) + 0.03; },
  swirl(X, o = {}) { const c = o.self ? { x: X.u.x, y: X.u.y - 18 } : { x: X.to.x, y: X.to.y - 18 }; X.F.dim(0.35); swirlburst(X.F, c.x, c.y, Math.max(58, X.r + 24), o.P || X.P, 0.04, o); gcircle(X.F, c.x, c.y + 18, X.r + 20, o.P || X.P, { d: 0.7, spin: -2.4 }); return 0.2; },
  wave(X, o = {}) { const P = o.P || PAL.water, n = o.n || 1, all = o.ring; for (let i = 0; i < n; i++) waveArc(X.F, X.u.x, X.u.y, all ? 0 : X.dir, 24, (all ? X.r + 40 : o.len || 250), all ? Math.PI : 0.62, P, i * 0.13, 0.5); if (all) waveArc(X.F, X.u.x, X.u.y, Math.PI / 2, 10, X.r + 10, Math.PI, P, 0.12, 0.45); X.F.bump(3); return 0.2; },
  pool(X, o = {}) { const P = o.P || PAL.water, c = o.self ? X.u : X.to; whirlpool(X.F, c.x, c.y, Math.max(60, X.r + 22), P, 0, o.d || 0.85); if (o.big) { tornado(X.F, c.x, c.y, X.r * 0.55, 130, P, { delay: 0.12, d: 0.7 }); X.F.bump(5); } return 0.22; },
  splash(X, o = {}) { const P = o.P || PAL.water; for (const t of spread(X).slice(0, 6)) { ring(X.F, t.x, t.y, 60, P, { w: 12, delay: 0.05 }); for (let i = 0; i < 16; i++) X.F.part({ delay: 0.05, x: t.x + rnd(-10, 10), y: t.y - 4, vx: rnd(-130, 130), vy: -rnd(150, 330), g: 820, d: 0.6, s: rnd(3, 7), col: P[i % 3], sh: i % 5 ? 'dot' : 'bubble' }); } return 0.1; },
  threads(X, o = {}) { const P = o.P || PAL.water; gcircle(X.F, X.u.x, X.u.y, 70, P, { d: 0.9 }); X.tg.slice(0, 9).forEach((t, i) => { const m = mid(t), a = X.from, bx = (a.x + m.x) / 2 + (i % 2 ? 50 : -50), by = Math.min(a.y, m.y) - 60 - i * 8; X.F.add('a', i * 0.02, 0.6, (c, k, q) => { const g = eo(k / 0.3), al = 1 - ei((k - 0.6) / 0.4), m = mid(t); c.globalAlpha = al; c.lineCap = 'round'; for (const [w, col] of [[8, P[3]], [5, P[2]], [2, P[0]]]) { c.strokeStyle = col; c.lineWidth = w * (0.8 + 0.2 * Math.sin(q * 30)); c.beginPath(); for (let j = 0; j <= 16; j++) { const s = (j / 16) * g, x = (1 - s) * (1 - s) * a.x + 2 * s * (1 - s) * bx + s * s * m.x, y = (1 - s) * (1 - s) * a.y + 2 * s * (1 - s) * by + s * s * m.y; j ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } }); splashAt(X.F, m.x, m.y, P, 0.18); }); return 0.2; },
  /* dark */
  curse(X, o = {}) { const P = o.P || PAL.dark; if (o.light) { for (const t of X.tg.slice(0, 6)) flames(X.F, t.x, t.y, t.w * 0.8, P, { n: 9, over: 0.15 }); return 0.08; } gcircle(X.F, X.to.x, X.to.y, X.r + 22, P, { d: 1, spin: -1.6 }); for (const t of spread(X).slice(0, 7)) { badge(X.F, t, P, (c) => (o.icon === 'eye' ? eye(c, 20, P) : skull(c, 17, P)), 0.08); for (let i = 0; i < 9; i++) X.F.part({ delay: rnd(0.4), x: t.x + rnd(-24, 24), y: t.y - rnd(10), vy: -rnd(50, 130), d: 0.65, s: rnd(5, 11), sh: 'puff', col: P[i % 2 ? 2 : 3], a: 0.8 }); } return 0.2; },
  hand(X, o = {}) { const P = o.P || PAL.dark; X.F.dim(0.45); const L = X.tg.length > 1 ? X.tg.slice(0, 6) : [X.to]; for (const t of L) handUp(X.F, t.x, t.y + 8, X.tg.length > 1 ? 78 : Math.max(92, X.r * 0.95), P); return 0.3; },
  scythe(X, o = {}) { const P = o.P || PAL.dark; X.F.dim(0.3); for (const t of X.tg.slice(0, 5)) { const m = mid(t), R = Rof(t) * 1.35; for (let i = 0; i < (o.n || 1); i++) slash(X.F, m.x, m.y - 8, R, (i ? 2.6 : -0.5), P, { len: 3.5, w: R * 0.46, d: 0.42, delay: i * 0.15, dir: i ? -1 : 1 }); if (o.souls) for (let i = 0; i < 4; i++) orb(X.F, { x: m.x + rnd(-20, 20), y: m.y }, X.from, PAL.dark, { size: 6, arc: 60 + i * 22, delay: 0.24 + i * 0.05, d: 0.4 }); } return 0.17; },
  lances(X, o = {}) { const P = o.P || PAL.dark, n = o.n || 3, e = ahead(X, o.len || 270); for (let i = 0; i < n; i++) { const oy = (i - (n - 1) / 2) * 26; orb(X.F, { x: X.from.x - 14, y: X.from.y + oy }, { x: e.x, y: e.y + oy }, P, { sh: 'spear', size: 13, d: 0.28, delay: i * 0.05 }); } for (const t of X.tg.slice(0, 5)) impact(X.F, t.x, t.y - t.h * 0.5, 42, P, 0.16); return 0.17; },
  shadows(X, o = {}) { const P = o.P || PAL.shadow; X.F.dim(0.5); const c0 = o.at === 'to' ? X.to : X.u; X.F.add('g', 0, 0.8, (c, k, t) => { const R = (X.r + 26) * eo(k / 0.35); c.globalAlpha = 0.72 * (1 - ei((k - 0.6) / 0.4)); starPath(c, c0.x, c0.y, R, R * 0.82, 14, t * 0.8, SQ); c.fillStyle = P[3]; c.strokeStyle = P[2]; c.lineWidth = 4; c.fill(); c.stroke(); }); for (const t of X.tg.slice(0, 7)) spikesAt(X.F, t.x, t.y + 4, P, { h: Math.min(100, t.h * 0.8), n: 4, delay: 0.1 }); return 0.18; },
  implode(X, o = {}) { const P = o.P || PAL.dark, { x } = X.to, y = X.to.y - 20, R = Math.max(56, X.r + 18), F = X.F; F.dim(0.5); F.add('a', 0, 0.26, (c, k) => { const r = R * (1 - eo(k) * 0.72); glow(c, x, y, R * 1.3, P[2], k); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + k * 3; c.strokeStyle = P[1]; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.2); c.lineTo(x + Math.cos(a + 0.2) * r, y + Math.sin(a + 0.2) * r * 0.8); c.stroke(); } c.beginPath(); c.arc(x, y, R * 0.3 * (0.4 + k * 0.6), 0, TAU); c.fillStyle = P[3]; c.strokeStyle = P[1]; c.fill(); c.stroke(); }); swirlburst(F, x, y, R, P, 0.25, { shake: 7 }); boom(F, x, y, R * 0.62, P, 0.25); return 0.28; },
  drain(X, o = {}) { return ACT.scythe(X, { souls: 1, ...o }); },
  rune(X, o = {}) { const P = o.P || PAL.dark; for (const t of spread(X).slice(0, 5)) { gcircle(X.F, t.x, t.y, 66, P, { d: 1, kind: 2, spin: 2 }); pillar(X.F, t.x, t.y, 40, P, { delay: 0.14, d: 0.5, h: 240 }); X.F.add('a', 0, 0.75, (c, k, q) => { const m = mid(t); c.globalAlpha = hump(Math.pow(k, 0.6)); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + q * 4; starPath(c, m.x + Math.cos(a) * 40, m.y + Math.sin(a) * 20, 9, 3, 4, q * 5); c.fillStyle = PAL[['fire', 'water', 'wind', 'light', 'dark'][i]][2]; c.strokeStyle = P[3]; c.lineWidth = 1.6; c.stroke(); c.fill(); } }); } return 0.22; },
  chains(X, o = {}) { const P = o.P || PAL.gold; gcircle(X.F, X.to.x, X.to.y, X.r + 20, P, { d: 0.9, kind: 1 }); for (const t of spread(X).slice(0, 7)) { const m = mid(t); X.F.add('a', 0.05, 0.75, (c, k) => { const g = eo(k / 0.3), al = 1 - ei((k - 0.7) / 0.3); for (const s of [[-62, 12], [62, 12], [-46, -70], [46, -70]]) chain(c, t.x + s[0], t.y + s[1], lerp(t.x + s[0], m.x, g), lerp(t.y + s[1], m.y, g), P, al); }); impact(X.F, m.x, m.y, 40, P, 0.2); } return 0.22; },
  /* light */
  purify(X, o = {}) { const P = o.P || PAL.light; ACT.beam(X, { P, w: 50 }); const e = X.first || X.to; X.F.add('a', 0.14, 0.5, (c, k) => { const s = 58 * eb(k / 0.3), al = 1 - ei((k - 0.5) / 0.5), x = e.x, y = e.y - (e.h || 60) * 0.55; glow(c, x, y, s * 1.7, P[2], al); c.globalAlpha = al; for (const [w, col] of [[0.34, P[3]], [0.28, P[2]], [0.16, P[0]]]) { c.fillStyle = col; c.beginPath(); c.roundRect(x - s * w * 0.5, y - s, s * w, s * 2.1, 4); c.roundRect(x - s * 0.66, y - s * 0.44 - s * w * 0.5, s * 1.32, s * w, 4); c.fill(); } }); return 0.2; },
  pillars(X, o = {}) { const P = o.P || PAL.light; X.F.dim(0.4); gcircle(X.F, X.to.x, X.to.y, X.r + 24, P, { d: 0.9, kind: 1 }); spread(X).slice(0, 7).forEach((t, i) => { pillar(X.F, t.x, t.y, o.w || 54, P, { delay: 0.1 + i * 0.04, shake: 4 }); burstParts(X.F, t.x, t.y - 20, 6, P, { delay: 0.14, sh: 'star', up: 60, s0: 4, s1: 8 }); }); return 0.18; },
  phantomblade(X, o = {}) { const P = o.P || PAL.light, n = o.n || 4, F = X.F; for (let i = 0; i < n; i++) { const oy = (i - (n - 1) / 2) * 22, a = { x: X.from.x - 26, y: X.from.y + oy - 10 }, L = o.len || 280, dl = i * 0.045; F.add('a', dl, 0.36, (c, k) => { const g = ei(k), x = a.x + Math.cos(X.dir) * L * g, y = a.y + Math.sin(X.dir) * L * g; glow(c, x, y, 38, P[2], 0.8 * (1 - k)); sword(c, x, y, X.dir, 58, P, 1 - ei((k - 0.7) / 0.3)); }); } return 0.18; },
  /* support */
  buff(X, o = {}) { const P = o.P || PAL.gold; const L = X.tg.length ? X.tg : [X.u]; gcircle(X.F, X.u.x, X.u.y, 64, P, { d: 0.95 }); for (const t of L.slice(0, 8)) { aura(X.F, t, P, { icon: o.icon }); if (o.badge) badge(X.F, t, P, (c) => BADGE[o.badge](c, P), 0.1); } return 0.32; },
  shield(X, o = {}) { const P = o.P || PAL.gold; const L = X.tg.length ? X.tg : [X.u]; gcircle(X.F, X.u.x, X.u.y, 60, P, { d: 0.9, kind: 1 }); for (const t of L.slice(0, 8)) { dome(X.F, t.x, t.y, Math.max(44, t.h * 0.62), P, 0.05); badge(X.F, t, P, (c) => shieldIcon(c, 0, 0, 19, P), 0.12); } return 0.32; },
  heal(X, o = {}) { const P = o.P || PAL.none; const L = X.tg.length ? X.tg : [X.u]; gcircle(X.F, X.u.x, X.u.y, o.big ? 130 : 58, P, { d: 1.05, kind: 2 }); for (const t of L.slice(0, 8)) { healFx(X.F, t, P, 0.08); if (o.leaf) for (let i = 0; i < 6; i++) X.F.part({ delay: rnd(0.3), x: t.x + rnd(-30, 30), y: t.y - t.h - rnd(20), vx: rnd(-20, 20), vy: rnd(40, 80), d: 0.9, s: 6, sh: 'leaf', col: P[1 + (i & 1)], rim: P[3], hold: 1 }); if (o.note) for (let i = 0; i < 5; i++) X.F.part({ delay: i * 0.08, x: t.x + rnd(-34, 34), y: t.y - rnd(20, 50), vy: -70, d: 0.9, s: 11, s1: 8, sh: 'note', col: PAL.gold[i & 1 ? 1 : 2], rim: PAL.gold[3], hold: 1 }); } if (o.rain) for (let i = 0; i < 46 * X.F.quality; i++) { const t = L[i % L.length]; X.F.part({ delay: rnd(0.55), x: t.x + rnd(-58, 58) + 30, y: t.y - 230, vx: -50, vy: 560, d: 0.42, s: 2.2, s1: 2, sh: 'spark', col: i & 1 ? '#bff4ff' : P[1], hold: 1 }); } return 0.34; },
  swords(X, o = {}) { const P = o.P || PAL.light, t = X.u; gcircle(X.F, t.x, t.y, 72, P, { d: 1.1, kind: 1 }); X.F.add('a', 0, 1.05, (c, k, q) => { const al = Math.min(1, k * 6) * (1 - ei((k - 0.8) / 0.2)), L = []; for (let i = 0; i < 6; i++) L.push((i / 6) * TAU + q * 3); L.sort((a, b) => Math.sin(a) - Math.sin(b)); for (const a of L) { const x = t.x + Math.cos(a) * 52 * eb(k * 3), y = t.y - t.h * 0.55 + Math.sin(a) * 18; glow(c, x, y, 24, P[2], 0.7 * al); sword(c, x, y - 18, Math.PI / 2, 40, P, al); } }); return 0.34; },
  summon(X, o = {}) { const P = o.P || PAL.none, x = X.u.x + (X.u.team ? -54 : 54), y = X.u.y + 10; gcircle(X.F, x, y, 62, P, { d: 0.9, kind: o.kind || 0 }); pillar(X.F, x, y, 46, P, { delay: 0.16, h: 260, d: 0.55 }); puffs(X.F, x, y - 16, 44, ['#fff', '#fff', P[1], P[2]], 9, 0.3); burstParts(X.F, x, y - 20, 10, P, { delay: 0.3, sh: 'star', s0: 4, s1: 8 }); return 0.36; },
  petals(X, o = {}) { const P = o.P || PAL.chaos; for (let i = 0; i < 40 * X.F.quality; i++) { const a = rnd(TAU), v = rnd(70, 260); X.F.part({ delay: rnd(0.14), x: X.to.x, y: X.to.y - 26, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, drag: 2, d: rnd(0.5, 0.95), s: rnd(5, 9), sh: 'leaf', col: P[1 + (i & 1)], rim: P[3], vr: rnd(-8, 8) }); } ring(X.F, X.to.x, X.to.y, X.r + 40, P); impact(X.F, X.to.x, X.to.y - 26, 50, P); return 0.14; },
  energy(X, o = {}) { const P = o.P || PAL.light; for (const t of X.tg.length ? X.tg.slice(0, 6) : [X.u]) { starburst(X.F, t.x, t.y - t.h * 0.45, 66, P, 0, { n: 12, shake: 3 }); aura(X.F, t, P, { icon: 'up' }); } return 0.3; },
};
function splashAt(F, x, y, P, delay) { burstParts(F, x, y, 9, P, { delay, sh: 'dot', up: 90, g: 620, v0: 40, v1: 170, s0: 2.5, s1: 6 }); impact(F, x, y, 32, P, delay, 6); }
function eye(c, s, P) { c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.95, s, 0); c.quadraticCurveTo(0, s * 0.95, -s, 0); c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = 3.4; c.stroke(); c.fill(); c.beginPath(); c.arc(0, 0, s * 0.42, 0, TAU); c.fillStyle = P[2]; c.fill(); c.beginPath(); c.ellipse(0, 0, s * 0.12, s * 0.38, 0, 0, TAU); c.fillStyle = P[3]; c.fill(); }
const BADGE = {
  sword: (c, P) => { sword(c, -12, 12, -0.8, 40, P); }, swords: (c, P) => { sword(c, -13, 13, -0.8, 38, P); sword(c, 13, 13, -2.35, 38, P); }, shield: (c, P) => shieldIcon(c, 0, 0, 19, P),
  wing: (c, P) => { c.lineJoin = 'round'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 10); for (let i = 0; i < 4; i++) c.quadraticCurveTo(s * (26 - i * 4), -14 + i * 7, s * (22 - i * 5), -4 + i * 6); c.closePath(); c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = 3; c.stroke(); c.fill(); } },
  heart: (c, P) => { c.beginPath(); c.moveTo(0, 15); c.bezierCurveTo(-25, -4, -13, -21, 0, -8); c.bezierCurveTo(13, -21, 25, -4, 0, 15); c.fillStyle = P[2]; c.strokeStyle = P[3]; c.lineWidth = 3.4; c.stroke(); c.fill(); c.fillStyle = P[0]; c.beginPath(); c.arc(-7, -7, 3.6, 0, TAU); c.fill(); },
  fist: (c, P) => { c.lineJoin = 'round'; c.fillStyle = P[1]; c.strokeStyle = P[3]; c.lineWidth = 3; c.beginPath(); c.roundRect(-14, -8, 28, 22, 6); c.stroke(); c.fill(); for (let i = 0; i < 4; i++) { c.beginPath(); c.roundRect(-14 + i * 7, -14, 7.4, 15, 3.4); c.stroke(); c.fill(); } }, skull: (c, P) => skull(c, 17, P), eye: (c, P) => eye(c, 20, P),
  fire: (c, P) => { for (const [s, col] of [[1, P[2]], [0.62, P[1]], [0.32, P[0]]]) { c.beginPath(); c.moveTo(0, 18); c.bezierCurveTo(-20 * s, 16, -16 * s, -4, -4 * s, 18 - 38 * s); c.bezierCurveTo(-1, 18 - 24 * s, 16 * s, -2, 14 * s, 8); c.bezierCurveTo(13 * s, 16, 8 * s, 18, 0, 18); if (s === 1) { c.strokeStyle = P[3]; c.lineWidth = 3.4; c.stroke(); } c.fillStyle = col; c.fill(); } },
};

/* ═════════ which effect a skill uses ═════════ */
const A = (act, o) => [act, o];
/** hero skills by id */
export const RECIPE = {
  // 전사
  10008: A('slash'), 10009: A('smash', { shake: 6 }), 10011: A('slash', { n: 2, P: PAL.sunset }), 10012: A('bladewave'), 10013: A('cross', { ring: 1 }), 10014: A('whirl', { n: 4 }), 10015: A('smash', { area: 1 }), 10018: A('vortex', {}), 10024: A('shield', { P: PAL.light }), 10043: A('vortex', { blast: 1 }), 10051: A('buff', { P: PAL.blood, badge: 'fist' }), 10052: A('smash', { area: 1, shake: 10, P: PAL.earth }), 10054: A('phantom'),
  // 마법사
  10000: A('orb', { size: 12, psh: 'bubble' }), 10001: A('orb', { n: 5, size: 9 }), 10003: A('wave'), 10005: A('spikes', { P: PAL.steel }), 10006: A('tornado'), 10019: A('summon', { P: PAL.earth }), 10020: A('heal'), 10028: A('fireball'), 10031: A('firering'), 10035: A('spikesline'), 10036: A('tornado', { h: 90, d: 0.7, leaf: 1 }), 10060: A('buff', { P: PAL.dark, badge: 'sword' }), 10072: A('jet'),
  // 기사
  10010: A('punch', { P: PAL.gold }), 10044: A('spikes', { frost: 1, nova: 1 }), 10046: A('shield', { P: PAL.gold }), 10048: A('ricochet'), 10049: A('roar', { P: PAL.blood }), 10066: A('buff', { P: PAL.gold, badge: 'shield' }),
  // 투사
  10016: A('thrust', { P: PAL.gold }), 10026: A('bladewave', { size: 23, P: PAL.fire }), 10042: A('rune', { P: PAL.fire }), 10053: A('bladewave', { n: 5, P: PAL.sunset, size: 15 }), 10055: A('phantom', { P: PAL.dark, n: 3 }), 10061: A('buff', { P: PAL.fire, badge: 'fire' }),
  // 주술사
  10004: A('stars'), 10030: A('chain', { P: PAL.light }), 10034: A('startrail'), 10038: A('spikes', { frost: 1, nova: 1 }), 10041: A('energy'), 10075: A('beam', { P: PAL.light, n: 2 }),
  // 현자
  10021: A('heal', { P: PAL.gold, big: 1 }), 10025: A('summon', { P: PAL.none }), 10029: A('curse'), 10058: A('summon', { P: PAL.fire }), 10076: A('shadows', { at: 'to', P: PAL.dark }), 10081: A('orb', { size: 12 }),
  // 가디언
  10017: A('threads'), 10032: A('shield', { P: PAL.light }), 10039: A('slash', { big: 1, P: PAL.gold }), 10073: A('thrust', { shield: 1, P: PAL.gold }), 10079: A('purify'),
  // 버서커
  10063: A('buff', { P: PAL.blood, badge: 'fist' }), 10065: A('eclipse'), 10069: A('whirl', { n: 2, P: PAL.dark }), 10074: A('arrows', { P: PAL.gold }), 10086: A('buff', { P: PAL.wind, badge: 'wing' }),
  // 소서러
  10037: A('bolt', { w: 10, shake: 8 }), 10057: A('tornado', { n: 3 }), 10062: A('pool'), 10070: A('meteor'), 10098: A('orb', { size: 15, boom: 1.5 }),
  // 비술사
  10040: A('hand'), 10064: A('implode'), 10071: A('summon', { P: PAL.water }), 10078: A('scythe'), 10080: A('summon', { P: PAL.blood }),
  // 수호자
  10047: A('wave', { ring: 1 }), 10082: A('slash', { n: 3, P: PAL.water }), 10083: A('swords'), 10084: A('chains', { P: PAL.light }), 10085: A('phantomblade'), 10099: A('pool', { self: 1, big: 1 }),
  // 정복자
  10068: A('buff', { P: PAL.fire, badge: 'skull' }), 10088: A('bladewave', { n: 3 }), 10089: A('lances', { n: 3 }), 10100: A('slash', { n: 3, P: PAL.fire }), 10101: A('thrust', { P: PAL.fire }), 10104: A('shadows'),
  // 파멸자
  10002: A('starburst'), 10056: A('wave', { n: 3 }), 10091: A('tornado', { n: 3, h: 110 }), 10092: A('buff', { P: PAL.light, badge: 'swords' }), 10093: A('bolt', { n: 3 }), 10102: A('buff', { P: PAL.light, badge: 'shield' }),
  // 지배자
  10059: A('rune'), 10077: A('shield', { P: PAL.dark }), 10095: A('summon', { P: PAL.earth }), 10096: A('heal', { P: PAL.water, rain: 1 }), 10097: A('summon', { P: PAL.dark }), 10103: A('orb', { n: 3, size: 11, boom: 1 }),
  // 4차 수호자
  10067: A('slash', { big: 1.25, P: PAL.blood }), 10105: A('pillars'), 10106: A('starburst', { self: 1, dim: 0.6 }), 10107: A('starburst', { n: 14 }), 10108: A('buff', { P: PAL.light, badge: 'wing' }), 10109: A('slash', { n: 4, P: PAL.steel }),
  // 4차 정복자
  10087: A('smash', { shake: 9, P: PAL.steel }), 10090: A('curse', { icon: 'eye' }), 10110: A('slash', { n: 3, big: 1.05, P: PAL.sunset }), 10111: A('firering', { whirl: 1 }), 10112: A('tornado', { P: PAL.ice }), 10113: A('phantom', { P: PAL.shadow, n: 6 }),
  // 4차 파멸자
  10094: A('summon', { P: PAL.fire }), 10114: A('spikesline', { w: 4, n: 6 }), 10115: A('tornado', { n: 3, P: PAL.blood, h: 130 }), 10116: A('tornado', { n: 4 }), 10117: A('orb', { size: 15, boom: 1.3 }), 10118: A('orb', { n: 2, size: 15, sh: 'wave' }),
  // 4차 지배자
  10119: A('summon', { P: PAL.water }), 10120: A('drain', { n: 2 }), 10121: A('implode', { P: PAL.chaos }), 10122: A('lances', { n: 5, P: PAL.shadow }), 10123: A('heal', { P: PAL.gold, note: 1 }), 10124: A('curse', { icon: 'eye' }),
};
/** monster / Fantomon skills by name (English data names and the Korean labels), first match wins */
/** skills of the crucible beasts and the raid boss, by game id */
const KIT = {
  14095: A('pillars', { P: PAL.light }), 14096: A('tornado', { n: 4 }), 14097: A('whirl', { n: 4, P: PAL.wind }), 14098: A('stars', { P: PAL.wind }),
  14114: A('meteor', { n: 3 }), 14115: A('beam', { P: PAL.fire, w: 40 }), 14116: A('firering'), 14117: A('meteor', { size: 34 }),
  14274: A('orb', { size: 14, n: 2, P: PAL.chaos }), 14275: A('beam', { P: PAL.water, w: 46 }), 14276: A('shadows'), 14277: A('wave', { ring: 1, n: 2 }),
  14430: A('fireball'), 14431: A('blast', { P: PAL.fire }), 14432: A('tornado', { n: 3, P: PAL.fire }), 14433: A('orb', { size: 16, boom: 1, P: PAL.light }), 14434: A('bolt', { P: PAL.light }), 14435: A('bolt', { n: 2, P: PAL.light }), 14436: A('bolt', { n: 3, P: PAL.gold }),
  14831: A('beam', { P: PAL.steel, w: 34 }), 14832: A('burn', { P: PAL.light }), 14833: A('implode', { P: PAL.dark }), 14834: A('starburst', { P: PAL.light }), 14835: A('beam', { P: PAL.water, w: 56 }), 14836: A('starburst', { self: 1, P: PAL.gold }), 14837: A('meteor', { n: 5, P: PAL.light }),
  14979: A('smash', { area: 1, shake: 7 }), 14980: A('jet', { P: PAL.ice, len: 300 }), 14981: A('jet', { P: PAL.blood, len: 300 }), 14982: A('swordrain', { P: PAL.ice, n: 9 }), 14983: A('firering', { P: PAL.fire }),
  14228: A('hand', { P: PAL.chaos }), 14230: A('meteor', { n: 5, P: PAL.chaos }), 14231: A('smash', { area: 1, shake: 11, P: PAL.chaos }),
};
const MOB_FX = [
  [/폭발/, 'blast', {}], [/작열/, 'burn', { P: PAL.fire }], [/열상/, 'slash', { P: PAL.wind }], [/격돌/, 'smash', { P: PAL.steel }], [/유령 바다/, 'splash', {}], [/침식|룬$/, 'curse', { light: 1 }],
  [/shield|방패|태세|웅크|가죽|피부|껍질|스탠스|보호|실드|수호|결계/i, 'shield', {}], [/heal|회복|치유|재생|축복|은총|활력|수분/i, 'heal', {}], [/summon|소환|분신|부화|병사/i, 'summon', { P: PAL.dark }], [/격노|고무|힘|각성|집중|강화|rage|awaken/i, 'buff', { P: PAL.blood, badge: 'fist' }],
  [/scythe|reap/i, 'scythe', {}], [/meteor|rock fall|earth's shake|flying mountain/i, 'meteor', { n: 3, P: PAL.earth, size: 24 }], [/thunder|lightning|electro|crackl|landmine|flashbang|zap/i, 'bolt', { P: PAL.light }], [/laser|cannon|flare|ray|beam|genesis|purge|breath of light|spotlight|gaze/i, 'beam', {}],
  [/bomb|grenade|missile|barrage|explo|erupt|hole|self-destruct|bombard|guidance/i, 'orb', { boom: 1, size: 12, sh: 'rock', arc: 90, n: 2 }], [/web|silk|entangle|thread/i, 'threads', { P: PAL.steel }], [/curse|hex|nightmare|life and death|eye|gloom|mire|침식|열상/i, 'curse', {}], [/tentacle|tendril|grip|grasp|hand|embrace/i, 'hand', {}],
  [/bite|fang|gnaw|incisor|pinch|gnash|jaw|chomp|tongue/i, 'bite', {}], [/claw|scratch|swipe|tiger/i, 'claw', {}], [/petal|blossom|flower|floral|seed|fragrant|lotus/i, 'petals', {}], [/vine|thorn|spike|spiky|stinger/i, 'spikes', { P: PAL.none }],
  [/meow|howl|roar|shock|sound|sonic|scream|pulse|impact pulse|tide of fear/i, 'roar', {}], [/ice|frost|glacial|cold|northwind|snow/i, 'spikes', { P: PAL.ice, frost: 1 }], [/whirl|gale|cyclone|tornado|storm|hurricane|wind|zephyr|spin|dance/i, 'tornado', {}],
  [/vortex|whirlpool/i, 'pool', {}], [/tidal|wave|tide|surge|splash|water|aqua|hydro|undercurrent|swordwave/i, 'wave', {}], [/flame breath|flame jet|breath|jet/i, 'jet', {}], [/anchor|chain|fist of|command/i, 'chains', { P: PAL.dark }], [/charge|dash|rush|ram|sprint|horn|pierce|thrust|lance|spear|drill|cruise|collision|shuttle|stampede|ride/i, 'thrust', {}],
  [/flying sword|descending sword|sword formation|judgment|royal|edict|decree/i, 'swordrain', { P: PAL.gold }], [/sword|blade|slash|chop|axe|cut|sweep|cross|cleave|leaf/i, 'slash', { n: 2 }], [/punch|fist|uppercut|smack|slam|bash|smash|hammer|crash|swing|strike|stomp|leap|throw|launch|crush|kick|swat|poke|lash|brawl|tackle/i, 'punch', {}],
];
const BY_EL = { fire: ['fireball', {}], water: ['splash', {}], wind: ['tornado', {}], light: ['starburst', {}], dark: ['swirl', {}], chaos: ['swirl', { P: PAL.chaos }], phy: ['smash', { area: 1 }], none: ['buff', {}] };
const AREA_EL = { fire: ['firering', {}], water: ['wave', { ring: 1 }], wind: ['tornado', { n: 3 }], light: ['starburst', { self: 1 }], dark: ['swirl', { self: 1 }], chaos: ['swirl', { self: 1, P: PAL.chaos }], phy: ['whirl', {}], none: ['roar', {}] };
const LINE_EL = { fire: ['jet', {}], water: ['wave', {}], wind: ['bladewave', { n: 2 }], light: ['beam', {}], dark: ['lances', {}], chaos: ['bladewave', { n: 3, P: PAL.chaos }], phy: ['thrust', {}], none: ['roar', {}] };
const nameCache = new Map();
/** the effect of one cast event; far = the target is more than 1.6 cells away */
export function recipeFor(ev, far, id) {
  if (id && (RECIPE[id] || KIT[id])) return RECIPE[id] || KIT[id];
  const nm = typeof id === 'string' ? id + ' ' + ev.n : ev.n || ''; // monsters: the client's skill name (their label in the log is a plain one)
  if (ev.sup && !ev.n) return ['buff', {}];
  const el = ev.el && BY_EL[ev.el] ? ev.el : 'none', key = nm + '|' + ev.sh + '|' + el + '|' + (far ? 1 : 0) + (ev.sup ? 's' : ''); let r = nameCache.get(key); if (r) return r;
  const hit = MOB_FX.find(([re]) => re.test(nm));
  if (hit && !(ev.sup && !['shield', 'heal', 'summon', 'buff', 'curse'].includes(hit[1])) && !(!ev.sup && ['shield', 'heal', 'summon', 'buff'].includes(hit[1]))) {
    r = [hit[1], hit[2]];
    if (hit[1] === 'spikes' && ev.sh === 'F') r = ['spikesline', hit[2]];
    if (['bite', 'claw', 'slash', 'punch'].includes(hit[1]) && far && ev.sh === 'S') r = ['orb', { sh: hit[1] === 'punch' ? 'rock' : 'wave', size: 12 }];
    if (hit[1] === 'wave' && ev.sh === 'S') r = ['orb', { psh: 'bubble', size: 12 }]; if (hit[1] === 'wave' && (ev.sh === 'T' || ev.sh === 'TQ')) r = ['pool', {}]; if (hit[1] === 'wave' && (ev.sh === 'A' || ev.sh === 'Q')) r = ['wave', { ring: 1 }];
    if (hit[1] === 'tornado' && (ev.sh === 'A' || ev.sh === 'Q')) r = ['whirl', { n: 3 }]; if (hit[1] === 'punch' && (ev.sh === 'A' || ev.sh === 'Q')) r = ['smash', { area: 1, shake: 8 }];
  } else if (ev.sup) r = ['buff', { P: ev.el && ev.el !== 'none' ? PAL[ev.el] : PAL.gold }];
  else r = ev.sh === 'S' ? (far ? ['orb', {}] : el === 'phy' || el === 'none' ? ['slash', {}] : ['orb', {}]) : ev.sh === 'F' ? LINE_EL[el] : ev.sh === 'A' || ev.sh === 'Q' ? AREA_EL[el] : BY_EL[el];
  nameCache.set(key, r); return r;
}
/** small spark when one hit lands */
export function hitSpark(F, x, y, el, crit, block) {
  const P = PAL[el] || PAL.phy, R = crit ? 42 : 27;
  if (block) { F.add('a', 0, 0.26, (c, k) => { c.globalAlpha = 1 - ei(k); shieldIcon(c, x, y, 20 + 8 * eo(k), PAL.steel); }); return; }
  impact(F, x, y, R, crit ? [P[0], '#fff2a8', P[2], P[3]] : P, 0, crit ? 8 : 5); burstParts(F, x, y, crit ? 9 : 4, P, { v0: 90, v1: crit ? 340 : 220, s1: 4 });
}
/** a pull toward the caster: a taut rope from its hand to a noose around the unit, drawn while the unit is dragged in */
function tether(F, a, t, P, d) {
  F.add('a', 0, d + 0.12, (c, k, q) => {
    const s = { x: a.x + a.face * a.w * 0.5, y: a.y - a.h * 0.45 }, m = mid(t, 0.42), al = 1 - ei((k - 0.8) / 0.2), rx = t.w * 0.56, ry = rx * 0.34, L = Math.hypot(m.x - s.x, m.y - s.y) || 1, nx = -(m.y - s.y) / L, ny = (m.x - s.x) / L;
    c.globalAlpha = al; c.lineCap = 'round';
    for (const [w, col] of [[9, P[3]], [5.5, P[2]], [2, P[0]]]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      for (let j = 0; j <= 12; j++) { const f = j / 12, sh = Math.sin(q * 46 + f * 9) * 3.5 * Math.sin(f * Math.PI), x = lerp(s.x, m.x, f) + nx * sh, y = lerp(s.y, m.y, f) + ny * sh; j ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke(); c.beginPath(); c.ellipse(m.x, m.y, rx, ry, 0, 0, TAU); c.stroke(); c.beginPath(); c.ellipse(m.x, m.y + ry * 0.9, rx * 0.96, ry, 0, 0, TAU); c.stroke();
    }
  });
}
export const kit = { tether, slash, ring, puffs, boom, impact, burstParts, gcircle, pillar, flames, glow, starPath, healFx, blade };
