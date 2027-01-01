// Painted grounds of the 2D arena: one large picture per theme, drawn with code (no picture files), plus the list of
// lights that flicker on top of it. World origin = centre of the board; one cell = TW × TH.
import { TW, TH } from './fx2d.js';
import { GROUNDS } from './grounds.js';

// every cell the engine lets a unit stand on (21 rows × 20 columns), plus one spare column so the centre line stays in the middle
export const COLS = 21, ROWS = 21, BX = (COLS * TW) / 2, BY = (ROWS * TH) / 2; // half size of the board
export const AREA = { x0: -1330, y0: -1010, w: 2660, h: 1930 };
export const SCREEN = { x: -190, y: -BY - 262, w: 380, h: 238 }; // the terminal behind the arena
const TAU = Math.PI * 2, INK = '#2f211a';
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
function mix(a, b, k) { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); }
const lt = (c, k) => mix(c, '#ffffff', k), dk = (c, k) => mix(c, '#1a0f18', k);

/* ── props (feet at x, y) ── */
function blob(c, pts, fill, ink = INK, lw = 3) { c.beginPath(); pts.forEach(([x, y, r]) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }); c.strokeStyle = ink; c.lineWidth = lw * 2; c.lineJoin = 'round'; c.stroke(); c.fillStyle = fill; c.fill(); }
function shadow(c, x, y, rx, ry = rx * 0.36, a = 0.26) { c.fillStyle = `rgba(20,12,24,${a})`; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
function tree(c, x, y, s, col, R) {
  shadow(c, x + 6 * s, y, 44 * s); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - 9 * s, y); c.quadraticCurveTo(x - 5 * s, y - 22 * s, x - 7 * s, y - 46 * s); c.lineTo(x + 7 * s, y - 46 * s); c.quadraticCurveTo(x + 5 * s, y - 20 * s, x + 12 * s, y); c.closePath(); c.fillStyle = '#8a5a35'; c.strokeStyle = INK; c.lineWidth = 3; c.fill(); c.stroke();
  const P = [[-24, -58, 22], [22, -56, 23], [0, -80, 28], [-16, -74, 20], [18, -78, 20], [0, -52, 22]].map(([a, b, r]) => [x + (a + R() * 5) * s, y + (b + R() * 5) * s, r * s]);
  blob(c, P, col); c.save(); c.beginPath(); P.forEach(([a, b, r]) => { c.moveTo(a + r, b); c.arc(a, b, r, 0, TAU); }); c.clip(); c.fillStyle = dk(col, 0.22); c.beginPath(); c.ellipse(x + 10 * s, y - 40 * s, 52 * s, 24 * s, -0.15, 0, TAU); c.fill(); c.fillStyle = lt(col, 0.28); c.beginPath(); c.ellipse(x - 14 * s, y - 90 * s, 24 * s, 14 * s, -0.4, 0, TAU); c.fill(); c.restore();
}
function pine(c, x, y, s, col, snow) {
  shadow(c, x + 5 * s, y, 34 * s); c.lineJoin = 'round'; c.fillStyle = '#7a4c2c'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.rect(x - 6 * s, y - 18 * s, 12 * s, 18 * s); c.fill(); c.stroke();
  for (let i = 0; i < 3; i++) { const w = (36 - i * 8) * s, by = y - (14 + i * 26) * s, h = 44 * s; c.beginPath(); c.moveTo(x - w, by); c.quadraticCurveTo(x, by + 10 * s, x + w, by); c.lineTo(x, by - h); c.closePath(); c.fillStyle = i ? lt(col, i * 0.07) : col; c.fill(); c.stroke(); if (snow) { c.beginPath(); c.moveTo(x - w * 0.62, by - h * 0.4); c.quadraticCurveTo(x - w * 0.2, by - h * 0.22, x, by - h * 0.42); c.quadraticCurveTo(x + w * 0.25, by - h * 0.2, x + w * 0.62, by - h * 0.4); c.lineTo(x, by - h); c.closePath(); c.fillStyle = '#ffffff'; c.fill(); c.stroke(); } }
}
function bush(c, x, y, s, col, R, berry) { shadow(c, x, y, 26 * s); blob(c, [[x - 14 * s, y - 9 * s, 12 * s], [x + 13 * s, y - 9 * s, 13 * s], [x, y - 17 * s, 15 * s]], col); c.fillStyle = lt(col, 0.25); c.beginPath(); c.ellipse(x - 5 * s, y - 23 * s, 9 * s, 5 * s, -0.3, 0, TAU); c.fill(); if (berry) for (let i = 0; i < 5; i++) { c.fillStyle = berry; c.beginPath(); c.arc(x + (R() - 0.5) * 34 * s, y - (4 + R() * 18) * s, 3 * s, 0, TAU); c.fill(); } }
function rock(c, x, y, s, col, R) { shadow(c, x + 3 * s, y, 26 * s); const p = []; for (let i = 0; i < 8; i++) { const a = Math.PI + (i / 7) * Math.PI, r = (20 + R() * 8) * s; p.push([x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r]); } c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.quadraticCurveTo(x, y + 9 * s, p[0][0], p[0][1]); c.closePath(); c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.fill(); c.stroke(); c.beginPath(); c.moveTo(p[1][0] + 3, p[1][1]); c.lineTo(p[3][0], p[3][1] + 4); c.lineTo(p[4][0] - 2, p[4][1] + 12 * s); c.lineTo(p[1][0] + 8 * s, y - 5 * s); c.closePath(); c.fillStyle = lt(col, 0.26); c.fill(); }
function tuft(c, x, y, s, col) { c.strokeStyle = col; c.lineWidth = 2.4 * s; c.lineCap = 'round'; for (const [dx, h] of [[-5, 7], [-1.5, 11], [2.5, 10], [6, 6]]) { c.beginPath(); c.moveTo(x + dx * 0.4 * s, y); c.quadraticCurveTo(x + dx * 0.5 * s, y - h * 0.6 * s, x + dx * s, y - h * s); c.stroke(); } }
function flower(c, x, y, s, col) { c.fillStyle = col; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; c.beginPath(); c.arc(x + Math.cos(a) * 3 * s, y + Math.sin(a) * 2.5 * s, 2.3 * s, 0, TAU); c.fill(); } c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(x, y, 1.8 * s, 0, TAU); c.fill(); }
function column(c, x, y, h, w, col, broken) {
  shadow(c, x + 8, y + 2, w * 1.1); c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 3.4; const box = (bx, by, bw, bh, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(bx, by, bw, bh, 3); c.fill(); c.stroke(); };
  c.beginPath(); c.moveTo(x - w * 0.42, y - 10); c.lineTo(x - w * 0.38, y - h); if (broken) { c.lineTo(x - w * 0.1, y - h - 12); c.lineTo(x + w * 0.1, y - h + 4); c.lineTo(x + w * 0.38, y - h + 12); } else c.lineTo(x + w * 0.38, y - h); c.lineTo(x + w * 0.42, y - 10); c.closePath(); c.fillStyle = col; c.fill(); c.stroke();
  c.save(); c.clip(); c.fillStyle = dk(col, 0.16); c.fillRect(x + w * 0.1, y - h - 14, w * 0.4, h + 14); c.strokeStyle = dk(col, 0.24); c.lineWidth = 2; for (const q of [-0.22, -0.04, 0.15]) { c.beginPath(); c.moveTo(x + q * w, y - h); c.lineTo(x + q * w, y); c.stroke(); } c.restore();
  c.strokeStyle = INK; c.lineWidth = 3.4; box(x - w * 0.56, y - 13, w * 1.12, 15, lt(col, 0.12)); if (!broken) { box(x - w * 0.5, y - h - 8, w, 10, lt(col, 0.1)); box(x - w * 0.6, y - h - 19, w * 1.2, 13, lt(col, 0.2)); }
}
/** a hanging banner: kept as a light so that the stage can let it wave */
function banner(L, x, y, h, w, col, gold = '#f0c04c') { L.push({ k: 'banner', x, y, h, w, col, gold, p: x * 0.013 }); }
export function waveBanner(c, b, t) {
  const { x, y, h, w, col, gold } = b, sw = (q) => (Math.sin(t * 1.9 + b.p - q * 2.6) * 7 + Math.sin(t * 3.1 + b.p * 3) * 2) * q * q, N = 6; // how far the cloth swings at share q of its length
  const side = (dx, up) => { for (let i = 0; i <= N; i++) { const q = (up ? N - i : i) / N; c.lineTo(x + dx + sw(q), y + h * q); } };
  c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); side(-w / 2, 0); c.lineTo(x + sw(1), y + h - w * 0.36); side(w / 2, 1); c.closePath(); c.fillStyle = col; c.fill(); c.stroke();
  c.fillStyle = b.dk || (b.dk = dk(col, 0.2)); c.beginPath(); side(w * 0.16, 0); side(w / 2 - 1.5, 1); c.closePath(); c.fill(); c.strokeStyle = gold; c.lineWidth = 3.4; for (const d of [-w / 2 + 5, w / 2 - 5]) { c.beginPath(); side(d, 0); c.stroke(); }
  c.fillStyle = gold; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, r = w * (i & 1 ? 0.09 : 0.24); c.lineTo(x + sw(0.42) + Math.cos(a) * r, y + h * 0.42 + Math.sin(a) * r); } c.fill();
  c.strokeStyle = INK; c.lineWidth = 3; c.fillStyle = '#8a5a35'; c.beginPath(); c.roundRect(x - w * 0.62, y - 5, w * 1.24, 8, 3); c.fill(); c.stroke();
}
function brazier(c, x, y, L, s = 1) { shadow(c, x, y, 20 * s); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.fillStyle = '#5a4a44'; c.beginPath(); c.moveTo(x - 12 * s, y); c.lineTo(x - 4 * s, y - 22 * s); c.lineTo(x + 4 * s, y - 22 * s); c.lineTo(x + 12 * s, y); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#7a665c'; c.beginPath(); c.moveTo(x - 18 * s, y - 34 * s); c.quadraticCurveTo(x, y - 8 * s, x + 18 * s, y - 34 * s); c.closePath(); c.fill(); c.stroke(); L.push({ k: 'fire', x, y: y - 32 * s, s }); }
function lantern(c, x, y, L, s = 1, col = '#ffd27a') { shadow(c, x, y, 16 * s); c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; c.fillStyle = '#a9a69c'; const b = (dx, dy, w, h, f) => { c.fillStyle = f || '#a9a69c'; c.beginPath(); c.roundRect(x + dx * s, y + dy * s, w * s, h * s, 2); c.fill(); c.stroke(); }; b(-14, -8, 28, 8); b(-6, -30, 12, 22); b(-12, -52, 24, 22, '#c2bfb4'); b(-7, -48, 14, 14, col); c.fillStyle = '#8f8c83'; c.beginPath(); c.moveTo(x - 20 * s, y - 52 * s); c.quadraticCurveTo(x, y - 60 * s, x, y - 74 * s); c.quadraticCurveTo(x, y - 60 * s, x + 20 * s, y - 52 * s); c.closePath(); c.fill(); c.stroke(); L.push({ k: 'glow', x, y: y - 41 * s, s, c: '#ffc85a' }); }
function cactus(c, x, y, s) { shadow(c, x, y, 20 * s); c.lineCap = 'round'; c.lineJoin = 'round'; const p = () => { c.beginPath(); c.moveTo(x, y - 6 * s); c.lineTo(x, y - 56 * s); c.moveTo(x, y - 24 * s); c.lineTo(x - 18 * s, y - 24 * s); c.lineTo(x - 18 * s, y - 40 * s); c.moveTo(x, y - 32 * s); c.lineTo(x + 17 * s, y - 32 * s); c.lineTo(x + 17 * s, y - 50 * s); }; p(); c.strokeStyle = INK; c.lineWidth = 19 * s; c.stroke(); p(); c.strokeStyle = '#5da45a'; c.lineWidth = 13 * s; c.stroke(); p(); c.strokeStyle = '#86c878'; c.lineWidth = 3 * s; c.stroke(); c.fillStyle = '#ff8fb0'; c.beginPath(); c.arc(x, y - 65 * s, 5 * s, 0, TAU); c.fill(); }
function fence(c, x0, x1, y, col = '#a97445') { c.strokeStyle = INK; c.lineWidth = 3; c.lineJoin = 'round'; const n = Math.round((x1 - x0) / 46); for (const dy of [-30, -16]) { c.fillStyle = dk(col, 0.1); c.beginPath(); c.roundRect(x0, y + dy, x1 - x0, 7, 3); c.fill(); c.stroke(); } for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x - 6, y - 38); c.lineTo(x, y - 46); c.lineTo(x + 6, y - 38); c.lineTo(x + 6, y); c.closePath(); c.fillStyle = i & 1 ? col : lt(col, 0.1); c.fill(); c.stroke(); } }
function crystal(c, x, y, s, col, L) { shadow(c, x, y, 20 * s); c.lineJoin = 'round'; for (const [dx, h, w, l] of [[-10, 34, 8, -8], [9, 28, 7, 8], [0, 54, 10, 1]]) { c.beginPath(); c.moveTo(x + (dx - w) * s, y); c.lineTo(x + (dx - w + l) * s, y - h * 0.7 * s); c.lineTo(x + (dx + l) * s, y - h * s); c.lineTo(x + (dx + w + l) * s, y - h * 0.66 * s); c.lineTo(x + (dx + w) * s, y); c.closePath(); c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 3; c.fill(); c.stroke(); c.beginPath(); c.moveTo(x + (dx - w * 0.5) * s, y - 3); c.lineTo(x + (dx - w * 0.6 + l) * s, y - h * 0.68 * s); c.lineTo(x + (dx + l) * s, y - h * 0.95 * s); c.lineTo(x + dx * s, y - 3); c.closePath(); c.fillStyle = lt(col, 0.5); c.fill(); } L.push({ k: 'glow', x, y: y - 24 * s, s: 1.3 * s, c: col }); }
function mushroom(c, x, y, s, col, L) { shadow(c, x, y, 13 * s); c.strokeStyle = INK; c.lineWidth = 2.6; c.fillStyle = '#e9e2f5'; c.beginPath(); c.roundRect(x - 4 * s, y - 16 * s, 8 * s, 16 * s, 3); c.fill(); c.stroke(); c.fillStyle = col; c.beginPath(); c.ellipse(x, y - 15 * s, 16 * s, 12 * s, 0, Math.PI, TAU); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; for (const [a, b] of [[-7, -20], [3, -22], [8, -18]]) { c.beginPath(); c.arc(x + a * s, y + b * s, 1.9 * s, 0, TAU); c.fill(); } L.push({ k: 'glow', x, y: y - 16 * s, s: 0.8 * s, c: col }); }

/* ── the board ── */
function board(c, key, t0, t1, R) {
  const slab = key === 'colosseum' || key === 'stone' || key === 'lava', depth = slab ? 20 : 10, soft = !slab;
  const F = { colosseum: '#c9b48f', stone: '#9d9b90', lava: '#3a2c2a', forest: '#6fa84a', moon: '#35584a', duel: '#a8743f', desert: '#c2925a', snow: '#c3d6ea' }[key] || '#8a7a60', m = slab ? 16 : 9;
  c.fillStyle = 'rgba(20,12,24,.22)'; c.beginPath(); c.roundRect(-BX - m - 6, -BY - m + 14, BX * 2 + m * 2 + 12, BY * 2 + m * 2 + depth + 8, 22); c.fill();
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = slab ? 5 : 3.5; c.fillStyle = dk(F, 0.32); c.beginPath(); c.roundRect(-BX - m, -BY - m + depth, BX * 2 + m * 2, BY * 2 + m * 2, 14); c.fill(); c.stroke();
  c.fillStyle = F; c.beginPath(); c.roundRect(-BX - m, -BY - m, BX * 2 + m * 2, BY * 2 + m * 2, 14); c.fill(); c.stroke();
  if (slab) { c.strokeStyle = lt(F, 0.3); c.lineWidth = 2.5; c.beginPath(); c.roundRect(-BX - m + 4, -BY - m + 4, BX * 2 + m * 2 - 8, BY * 2 + m * 2 - 8, 11); c.stroke(); c.strokeStyle = dk(F, 0.35); c.lineWidth = 2; for (let i = 0; i <= COLS; i += 1) { const x = -BX + i * TW + 20; c.beginPath(); c.moveTo(x, BY + m); c.lineTo(x, BY + m + depth - 2); c.stroke(); } }
  c.save(); c.beginPath(); c.roundRect(-BX, -BY, BX * 2, BY * 2, slab ? 5 : 8); c.clip(); c.fillStyle = slab ? dk(F, 0.35) : t0; c.fillRect(-BX, -BY, BX * 2, BY * 2);
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const x = -BX + i * TW, y = -BY + j * TH, b = (i + j) & 1 ? t1 : t0, col = R() < 0.5 ? lt(b, R() * 0.07) : dk(b, R() * 0.045);
    if (slab) {
      c.fillStyle = dk(col, 0.26); c.beginPath(); c.roundRect(x + 1.5, y + 1.5, TW - 3, TH - 3, 5); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x + 1.5, y + 1.5, TW - 3, TH - 6.5, 5); c.fill(); c.strokeStyle = lt(col, 0.4); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 6, y + 3.4); c.lineTo(x + TW - 7, y + 3.4); c.stroke();
      if (R() < 0.13) { c.strokeStyle = dk(col, 0.3); c.lineWidth = 1.7; let px = x + 8 + R() * 18, py = y + 6; c.beginPath(); c.moveTo(px, py); for (let q = 0; q < 4; q++) { px += R() * 14 - 2; py += 5 + R() * 5; c.lineTo(Math.min(px, x + TW - 6), Math.min(py, y + TH - 8)); } c.stroke(); }
      if (R() < 0.16) { c.fillStyle = key === 'lava' ? 'rgba(255,120,40,.35)' : 'rgba(120,160,90,.32)'; for (let q = 0; q < 4; q++) { c.beginPath(); c.ellipse(x + 6 + R() * 12, y + TH - 9 - R() * 6, 3 + R() * 5, 2 + R() * 2, 0, 0, TAU); c.fill(); } }
    } else { c.fillStyle = col; c.fillRect(x, y, TW + 0.5, TH + 0.5); }
  }
  if (soft) {
    const gr = key === 'forest' || key === 'moon', n = gr ? 210 : 150;
    for (let i = 0; i < n; i++) { const x = (R() - 0.5) * BX * 2, y = (R() - 0.5) * BY * 2; if (gr) { if (i % 9 === 0) flower(c, x, y, 1, ['#ffffff', '#ffb3c8', '#ffe07a', '#c9b3ff'][i % 4]); else tuft(c, x, y, 0.75, i & 1 ? dk(t1, 0.18) : lt(t0, 0.2)); } else { c.fillStyle = i % 3 ? dk(t1, 0.12) : lt(t0, 0.35); c.globalAlpha = 0.6; c.beginPath(); c.ellipse(x, y, 1.5 + R() * 3, 1 + R() * 1.6, 0, 0, TAU); c.fill(); c.globalAlpha = 1; } }
    if (!gr) for (let i = 0; i < 26; i++) { const x = (R() - 0.5) * BX * 2, y = (R() - 0.5) * BY * 2, w = 30 + R() * 50; c.strokeStyle = key === 'snow' ? 'rgba(130,160,200,.28)' : 'rgba(120,70,30,.2)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - 7, x + w, y + 2); c.stroke(); }
    c.strokeStyle = 'rgba(30,20,10,.07)'; c.lineWidth = 1.4; for (let i = 1; i < COLS; i++) { c.beginPath(); c.moveTo(-BX + i * TW, -BY); c.lineTo(-BX + i * TW, BY); c.stroke(); } for (let j = 1; j < ROWS; j++) { c.beginPath(); c.moveTo(-BX, -BY + j * TH); c.lineTo(BX, -BY + j * TH); c.stroke(); }
  }
  if (key === 'colosseum' || key === 'duel') { c.strokeStyle = key === 'duel' ? 'rgba(255,240,210,.5)' : 'rgba(150,110,60,.32)'; c.lineWidth = 5; c.beginPath(); c.ellipse(0, 0, TW * 2.5, TH * 2.5, 0, 0, TAU); c.stroke(); c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 0, TW * 2.25, TH * 2.25, 0, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, -BY); c.lineTo(0, -TH * 2.5); c.moveTo(0, TH * 2.5); c.lineTo(0, BY); c.stroke(); }
  const g = c.createLinearGradient(0, -BY, 0, BY); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(30,10,30,.1)'); c.fillStyle = g; c.fillRect(-BX, -BY, BX * 2, BY * 2); c.restore();
}
/** scatter props on the ground around the board (never on it) */
function around(R, n, minGap, put, pad = 34) {
  const got = []; let guard = 0; n = Math.round(n * 1.3);
  while (got.length < n && guard++ < n * 40) { const x = AREA.x0 + R() * AREA.w, y = AREA.y0 + 60 + R() * (AREA.h - 60); if (Math.abs(x) < BX + pad && y > -BY - pad && y < BY + pad + 34) continue; if (x > SCREEN.x - 60 && x < SCREEN.x + SCREEN.w + 60 && y < -BY - 8) continue; if (got.some((g) => Math.hypot(g[0] - x, (g[1] - y) * 1.3) < minGap)) continue; got.push([x, y]); }
  got.sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => put(x, y, i));
}
function meadow(c, base, R, n = 90) { c.fillStyle = base; c.fillRect(AREA.x0, AREA.y0, AREA.w, AREA.h); for (let i = 0; i < n; i++) { c.globalAlpha = 0.35; c.fillStyle = i & 1 ? lt(base, 0.14) : dk(base, 0.1); c.beginPath(); c.ellipse(AREA.x0 + R() * AREA.w, AREA.y0 + R() * AREA.h, 50 + R() * 130, 20 + R() * 46, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; }

/** seats full of spectators around the arena floor */
function stands(c, R, L) {
  const IN = { x: -BX - 240, y: -BY - 92, w: BX * 2 + 480, h: BY * 2 + 92 + 150 }, step = 50; c.fillStyle = '#7d6a58'; c.fillRect(AREA.x0, AREA.y0, AREA.w, AREA.h);
  const tier = (k) => { c.beginPath(); c.roundRect(IN.x - k * step, IN.y - 64 - k * step, IN.w + 2 * k * step, IN.h + 64 + 2 * k * step, 120 + k * 40); };
  const shirts = ['#e0584f', '#5a8fe0', '#f0b84a', '#6fbf7a', '#b07ad6', '#e8e2d4', '#e38a4c', '#4fb3b0'], skin = ['#f7d3b0', '#e8b98c', '#c98f62', '#ffe2c6'], hair = ['#3a2a24', '#7a4a2c', '#d9a441', '#8b8b94', '#b0433a', '#4a3a66'];
  for (let k = 9; k >= 1; k--) {
    tier(k); c.fillStyle = k & 1 ? '#cdb791' : '#d9c49f'; c.fill(); c.strokeStyle = '#8f7a5c'; c.lineWidth = 3; c.stroke(); const x0 = IN.x - k * step + 60, x1 = IN.x + IN.w + k * step - 60, y0 = IN.y - 64 - k * step + 22, y1 = IN.y + IN.h + k * step - 14;
    const seat = (x, y, s) => { if (R() < 0.2) return; const col = shirts[Math.floor(R() * shirts.length)]; c.strokeStyle = 'rgba(50,34,28,.8)'; c.lineWidth = 2; c.fillStyle = col; c.beginPath(); c.roundRect(x - 9 * s, y, 18 * s, 15 * s, 6); c.fill(); c.stroke(); c.fillStyle = skin[Math.floor(R() * 4)]; c.beginPath(); c.arc(x, y - 5 * s, 7.6 * s, 0, TAU); c.fill(); c.stroke(); c.fillStyle = hair[Math.floor(R() * 6)]; c.beginPath(); c.arc(x, y - 6.5 * s, 7.6 * s, Math.PI * 0.98, TAU * 1.01); c.fill(); if (R() < 0.12) L.push({ k: 'cheer', x, y: y - 14 * s, c: col, p: R() * 9 }); };
    for (let x = x0; x < x1; x += 29) seat(x + R() * 6, y0 + R() * 4, 1); for (let x = x0; x < x1; x += 31) seat(x + R() * 6, y1 - 12 + R() * 4, 1);
    for (let y = y0 + 60; y < y1 - 50; y += 34) { seat(IN.x - k * step + 26, y + R() * 6, 1); seat(IN.x + IN.w + k * step - 26, y + R() * 6, 1); }
  }
  // inner wall: its north face is visible from here
  c.beginPath(); c.roundRect(IN.x, IN.y - 64, IN.w, IN.h + 64, 120); c.fillStyle = '#b79d78'; c.fill(); c.strokeStyle = INK; c.lineWidth = 5; c.stroke();
  c.save(); c.clip(); c.fillStyle = '#a58a66'; c.fillRect(IN.x, IN.y - 64, IN.w, 110); c.strokeStyle = 'rgba(80,56,36,.45)'; c.lineWidth = 2; for (let j = 0; j < 4; j++) { const y = IN.y - 40 + j * 24; c.beginPath(); c.moveTo(IN.x, y); c.lineTo(IN.x + IN.w, y); c.stroke(); for (let x = IN.x + (j & 1) * 28; x < IN.x + IN.w; x += 56) { c.beginPath(); c.moveTo(x, y - 24); c.lineTo(x, y); c.stroke(); } }
  for (const x of [-690, -540, -420, 420, 540, 690]) { c.fillStyle = '#4a372c'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 26, IN.y + 46); c.lineTo(x - 26, IN.y); c.arc(x, IN.y, 26, Math.PI, 0); c.lineTo(x + 26, IN.y + 46); c.fill(); c.stroke(); c.strokeStyle = '#8b6a4a'; c.lineWidth = 3; for (const q of [-13, 0, 13]) { c.beginPath(); c.moveTo(x + q, IN.y - 22); c.lineTo(x + q, IN.y + 46); c.stroke(); } }
  // sand floor
  c.fillStyle = '#e2c795'; c.beginPath(); c.roundRect(IN.x + 10, IN.y + 44, IN.w - 20, IN.h, 90); c.fill(); for (let i = 0; i < 260; i++) { c.fillStyle = i & 1 ? 'rgba(150,105,55,.3)' : 'rgba(255,245,220,.5)'; c.beginPath(); c.ellipse(IN.x + R() * IN.w, IN.y + 56 + R() * (IN.h - 60), 2 + R() * 5, 1 + R() * 2, 0, 0, TAU); c.fill(); } c.fillStyle = 'rgba(60,34,30,.2)'; c.fillRect(IN.x, IN.y + 44, IN.w, 16); c.restore();
  banner(L, -300, IN.y - 58, 84, 40, '#3f78d0'); banner(L, 300, IN.y - 58, 84, 40, '#cf4640'); banner(L, -790, IN.y - 44, 74, 34, '#3f78d0'); banner(L, 790, IN.y - 44, 74, 34, '#cf4640');
  for (const s of [-1, 1]) { column(c, s * (BX + 108), -BY + 24, 104, 38, '#e3d3b2'); column(c, s * (BX + 108), BY + 60, 104, 38, '#e3d3b2', s > 0); brazier(c, s * (BX + 60), -BY - 4, L); brazier(c, s * (BX + 60), BY + 52, L); }
}

const cache = new Map();
/** → { cv, scale, lights } */
export function paintGround(key) {
  if (!GROUNDS[key]) key = 'colosseum'; const hit = cache.get(key); if (hit) return hit;
  const S = 1.15, cv = document.createElement('canvas'); cv.width = AREA.w * S; cv.height = AREA.h * S; const c = cv.getContext('2d'); c.scale(S, S); c.translate(-AREA.x0, -AREA.y0);
  const g = GROUNDS[key], base = hex(g.grass), t0 = hex(g.tile[0]), t1 = hex(g.tile[1]), R = rng(7 + key.length * 131), L = [];
  if (key === 'colosseum') stands(c, R, L);
  else if (key === 'forest' || key === 'moon') {
    const n = key === 'moon', leaf = n ? ['#2f6656', '#3a5f7a', '#2a5a48'] : ['#5fae4a', '#7cc254', '#4d9b52', '#e79ab4']; meadow(c, base, R); around(R, 260, 14, (x, y, i) => (i % 5 === 0 ? flower(c, x, y, 1.3, ['#fff', '#ffb3c8', '#ffe07a', '#bda6ff'][i % 4]) : tuft(c, x, y, 1.1, i & 1 ? dk(base, 0.24) : lt(base, 0.25))), 14);
    around(R, n ? 44 : 50, 92, (x, y, i) => { const q = i % 5; if (q === 0) bush(c, x, y, 1.1, leaf[i % 3], R, n ? '#8fe3ff' : '#ff7a8a'); else if (q === 1) rock(c, x, y, 0.95, n ? '#59637e' : '#a7a59a', R); else if (q === 2) pine(c, x, y, 1.15, n ? '#27564c' : '#3f8a55'); else if (n && q === 3) mushroom(c, x, y, 1.3, ['#6fd6ff', '#c98bff'][i & 1], L); else tree(c, x, y, 1.05 + R() * 0.3, leaf[i % leaf.length], R); });
  } else if (key === 'duel') {
    meadow(c, base, R, 60); around(R, 150, 16, (x, y, i) => { c.fillStyle = i & 1 ? 'rgba(110,66,30,.35)' : 'rgba(255,232,190,.5)'; c.beginPath(); c.ellipse(x, y, 3 + R() * 6, 2 + R() * 2, 0, 0, TAU); c.fill(); }, 10); fence(c, -BX - 150, SCREEN.x - 30, -BY - 40); fence(c, SCREEN.x + SCREEN.w + 30, BX + 150, -BY - 40);
    around(R, 30, 130, (x, y, i) => (i % 3 === 0 ? tree(c, x, y, 1.1, ['#c9a24a', '#d98a45', '#a9b04e'][i % 3], R) : i % 3 === 1 ? rock(c, x, y, 1, '#b48a62', R) : bush(c, x, y, 1.1, '#a9a24e', R)), 150); for (const s of [-1, 1]) { brazier(c, s * (BX + 56), -BY + 6, L); brazier(c, s * (BX + 56), BY + 40, L); banner(L, s * 400, -BY - 118, 76, 38, s < 0 ? '#3f78d0' : '#cf4640'); }
    fence(c, -BX - 150, BX + 150, BY + 112);
  } else if (key === 'desert') {
    meadow(c, base, R, 70); for (let i = 0; i < 34; i++) { const x = AREA.x0 + R() * AREA.w, y = AREA.y0 + R() * AREA.h, w = 90 + R() * 150; c.strokeStyle = 'rgba(150,100,50,.3)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - 24, x + w, y); c.stroke(); }
    around(R, 40, 110, (x, y, i) => { const q = i % 5; if (q === 0) column(c, x, y, 70 + R() * 40, 34, '#e0bf8c', i & 1); else if (q < 3) cactus(c, x, y, 0.95 + R() * 0.3); else if (q === 3) rock(c, x, y, 1.05, '#c98f5e', R); else tuft(c, x, y, 1.6, '#9a8a3e'); });
  } else if (key === 'snow') {
    meadow(c, base, R, 70); around(R, 46, 96, (x, y, i) => { const q = i % 4; if (q === 0) rock(c, x, y, 1, '#b9cbe0', R); else if (q === 1 && i % 8 === 1) crystal(c, x, y, 1, '#8fdcff', L); else pine(c, x, y, 1.1 + R() * 0.3, '#3f7d74', 1); });
  } else if (key === 'lava') {
    meadow(c, base, R, 70); const cr = (w, col, a) => { c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = a; c.lineCap = c.lineJoin = 'round'; const Q = rng(99); for (let i = 0; i < 26; i++) { let x = AREA.x0 + Q() * AREA.w, y = AREA.y0 + Q() * AREA.h, an = Q() * TAU; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 7; j++) { an += Q() - 0.5; x += Math.cos(an) * 46; y += Math.sin(an) * 30; c.lineTo(x, y); } c.stroke(); } c.globalAlpha = 1; };
    cr(20, '#1f1412', 0.8); cr(11, '#ff5a1a', 1); cr(5, '#ffc24a', 1);
    around(R, 9, 260, (x, y) => { c.fillStyle = '#1f1412'; c.beginPath(); c.ellipse(x, y, 92, 46, 0, 0, TAU); c.fill(); c.fillStyle = '#ff5a1a'; c.beginPath(); c.ellipse(x, y + 2, 80, 37, 0, 0, TAU); c.fill(); c.fillStyle = '#ffb23a'; c.beginPath(); c.ellipse(x - 12, y - 2, 48, 19, 0, 0, TAU); c.fill(); L.push({ k: 'glow', x, y, s: 4, c: '#ff6a1a' }, { k: 'lava', x, y, p: R() * 9 }); }, 110);
    around(R, 30, 110, (x, y, i) => (i % 3 === 0 ? crystal(c, x, y, 1.05, '#ff7a3c', L) : rock(c, x, y, 1.2, i & 1 ? '#54403c' : '#6a504a', R)), 40);
  } else {
    meadow(c, base, R); around(R, 200, 16, (x, y, i) => tuft(c, x, y, 1.05, i & 1 ? dk(base, 0.24) : lt(base, 0.22)), 14); around(R, 40, 112, (x, y, i) => { const q = i % 5; if (q === 0) column(c, x, y, 88 + R() * 30, 36, '#cfcdc2', i % 2); else if (q === 1) lantern(c, x, y, L, 1.15); else if (q === 2) rock(c, x, y, 1, '#a9a79c', R); else if (q === 3) bush(c, x, y, 1.15, '#74a868', R, '#fff'); else tree(c, x, y, 1.1, '#e79ab4', R); });
  }
  board(c, key, t0, t1, R);
  // the stand of the terminal
  const s = SCREEN; shadow(c, 0, s.y + s.h + 14, s.w * 0.5, 12, 0.3); c.strokeStyle = INK; c.lineWidth = 4; c.lineJoin = 'round'; for (const q of [-1, 1]) { c.fillStyle = '#5d4c44'; c.beginPath(); c.roundRect(q * 130 - 9, s.y + s.h - 6, 18, 24, 4); c.fill(); c.stroke(); } c.fillStyle = '#6b5548'; c.beginPath(); c.roundRect(s.x - 13, s.y - 13, s.w + 26, s.h + 26, 16); c.fill(); c.stroke(); c.strokeStyle = '#d97757'; c.lineWidth = 3; c.beginPath(); c.roundRect(s.x - 6, s.y - 6, s.w + 12, s.h + 12, 10); c.stroke();
  const out = { cv, scale: S, lights: L, key, night: key === 'moon' ? 0.3 : key === 'lava' ? 0.16 : 0 }; cache.set(key, out); if (cache.size > 3) cache.delete(cache.keys().next().value); return out;
}
