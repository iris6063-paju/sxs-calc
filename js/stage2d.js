// 2D battle stage: painted arena seen from slightly above, figures drawn in several poses (art2d.js), skill effects (fx2d.js)
// and the replay player.
import { MOB, PET } from './engine.js';
import { EL } from './sprites.js';
import { ST_SHORT, stOrder } from './status.js';
import { clockEv, seedClock, upcoming } from './order.js';
import { TW, TH, SQ, PAL, FX, ACT, recipeFor, hitSpark, glow, kit } from './fx2d.js';
import { paintGround, waveBanner, AREA, SCREEN, BX, BY } from './bg2d.js';
import { figureFor } from './art2d.js';

const SANS = '"Pretendard","Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif', TAU = Math.PI * 2;
const fmt = (n) => Math.round(n).toLocaleString('ko-KR'), cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, eo = (k) => 1 - Math.pow(1 - cl(k), 3);
const off = (m) => ((m.sz || 1) % 2 ? 0 : 0.5), wx = (gy) => (gy - 10) * TW, wy = (gx) => (gx - 10) * TH;
const TEAM = [['#4d9bff', '#1c4f9e', '#cfe4ff'], ['#ff6658', '#9c2a22', '#ffd6cf']];
const CTRL = ['stun', 'freeze', 'immob', 'frenzy', 'taunt'];
const CALM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// figures that float above the ground
const HOVER = new Set('m3224 m3231 m3249 m3250 m3274 m3302 m3437 m3440 m3458 m3611 m3613 m3617 m3631 m3638 m3639 m3640 m3662 m3664 m3668 m3706 p1605'.split(' '));
const LAST = { attack: 0.5, skill: 0.6, hit: 0.3, guard: 0.34, dodge: 0.32 }; // seconds an action lasts
/** drawn height of a unit in world pixels */
function bodyH(m, mob) { if (m.kind === 'hero') return 100; if (m.kind === 'pet') return 64; if (m.kind === 'summon') return 70; if (m.sz > 1) return m.sz * 62; const t = mob ? mob.ty : 0; return t === 2 ? 126 : t === 1 ? 94 : 76; }

export function createStage2D(canvas, term) {
  const cx = canvas.getContext('2d'), F = new FX();
  let units = [], play = null, speed = 1, paused = false, running = false, tAll = 0, animT = 0, last = 0, ground = paintGround('colosseum');
  let W = 0, H = 0, D = 1, turnU = null;
  const cam = { x: 0, y: -60, s: 0.6, user: null }, nums = [], labels = [], tiles = [], traps = new Map(), motes = [];
  let hype = 0; // the spectators: rises with critical hits and falls of a unit

  /* ── units ── */
  function makeUnit(m, i, all) {
    const mob = m.kind === 'mob' ? MOB.get(m.key) : null, pet = m.kind === 'pet' ? PET.get(m.petId) : null, sz = m.sz || 1;
    const u = { m, i, mob, pet, sz, hp: m.hpMax, sh: 0, alive: !m.out, hidden: !!m.out, sts: new Map(), tn: 0, gx: m.x, gy: m.y, h: bodyH(m, mob), w: sz * TW * 0.42, hit: 0, hx: 0, lastHit: -9, bigHit: false, an: { st: 'idle', t0: 0 }, face: m.team ? -1 : 1, tw: null, fall: 0, born: 1, seed: i * 1.7, hpV: m.hpMax, lx: 1, ly: 0, nx: null, iv: 0, shift: 0, shiftT: 0, pi: -1, pp: -1, pt: -9 };
    const o = m.clone && all ? all[m.owner] : null; u.spr = figureFor(m, { mob, pet, owner: o, from: o && o.kind === 'mob' ? { mob: MOB.get(o.key) } : {} });
    place(u, m.x, m.y); return u;
  }
  /** the figure of a unit; its height is corrected once the picture is known (a boar is lower than a wolf of the same size) */
  const sprOf = (u) => { if (!u.hk && u.spr.ready()) { u.hk = 1; u.h *= u.spr.m.k; } return u.spr; };
  const cellX = (u, gy) => wx(gy + off(u.m)), cellY = (u, gx) => wy(gx + off(u.m)) + TH * (u.sz > 1 ? u.sz * 0.3 : 0.26);
  function place(u, gx, gy) { u.gx = gx; u.gy = gy; u.x = cellX(u, gy); u.y = cellY(u, gx); u.z = 0; }
  function setRoster(meta) { units = meta.map((m, i) => makeUnit(m, i, meta)); for (const u of units) sprOf(u); traps.clear(); clearFx(); turnU = null; cam.user = null; }
  const uname = (m) => (m.kind === 'mob' ? `${m.name}${m.nth != null && m.dup ? '#' + (m.nth + 1) : ''}` : m.name);
  const setAnim = (u, st, sup) => { u.an = { st, t0: animT, sup }; };
  function moodOf(u) {
    if (!u.alive) return 'down'; if (CTRL.some((k) => u.sts.has(k))) return 'panic'; if (animT - u.lastHit < 0.6) return u.bigHit ? 'panic' : 'hit';
    if (u.an.st === 'skill') return 'cast'; if (u.an.st === 'attack') return 'focus'; return u.hp / u.m.hpMax < 0.3 ? 'angry' : 'base';
  }
  function applySt(u, ev) { const m = u.sts, e = m.get(ev.k); if (ev.on) { if (e) { if (!ev.u) e.c++; e.n = ev.n || 0; e.d = ev.d || 0; e.at = u.tn; e.b = ev.b; } else m.set(ev.k, { c: 1, n: ev.n || 0, d: ev.d || 0, at: u.tn, b: ev.b }); } else if (e && --e.c <= 0) m.delete(ev.k); }
  /** not in the middle of its own attack or cast */
  const calmPose = (u) => (u.an.st !== 'attack' && u.an.st !== 'skill') || animT - u.an.t0 > LAST[u.an.st];
  const faceTo = (u, x) => { if (Math.abs(x - u.x) > 6) u.face = x > u.x ? 1 : -1; };
  /** everybody who is standing still looks at the nearest living enemy */
  function faceFoes(only) { for (const u of only ? [only] : units) { if (!u.alive || u.hidden || u.tw) continue; let b = null, bd = 1e9; for (const f of units) if (f.alive && !f.hidden && f.m.team !== u.m.team) { const d = Math.abs(f.x - u.x) + Math.abs(f.y - u.y); if (d < bd) { bd = d; b = f; } } if (b) faceTo(u, b.x); } }
  function trapEv(ev) { if (ev.on) traps.set(ev.id, { x: wx(ev.y), y: wy(ev.x), burn: ev.burn, web: ev.web, ph: ev.id * 1.3 }); else traps.delete(ev.id); }

  /* ── floating texts ── */
  function popNum(text, col, u, o = {}) {
    let up = 0; for (const n of nums) if (n.u === u && n.t < 0.5) up = Math.max(up, n.up + (n.big ? 30 : 23)); if (up > 150) up = Math.random() * 60;
    nums.push({ text, col, rim: o.rim || '#2a1710', x: u.x + (Math.random() - 0.5) * 16, y: u.y - u.h * 0.72, up, t: 0, big: o.big, small: o.small, u }); if (nums.length > 48) nums.shift();
  }
  function popLabel(text, col, u) { labels.push({ text, col, x: u.x, y: u.y - u.h - 34, t: 0 }); if (labels.length > 5) labels.shift(); }

  /* ── casting ── */
  function ctxOf(u, tg, ev) {
    const P = PAL[ev.el] || PAL.none, first = tg[0] || null, self = ev.sh === 'A' || ev.sh === 'Q' || ev.sh === 'B', ar = Math.min(6, ev.ar || 0);
    const aim = ev.sh === 'T' || ev.sh === 'TQ' ? { x: wx(ev.ay), y: wy(ev.ax) + TH * 0.2 } : self ? { x: u.x, y: u.y } : tg.length ? { x: tg.reduce((s, t) => s + t.x, 0) / tg.length, y: tg.reduce((s, t) => s + t.y, 0) / tg.length } : { x: u.x + u.face * 90, y: u.y };
    const from = { x: u.x + u.face * u.w * 0.7, y: u.y - u.h * 0.45 }, e = first && !self ? { x: first.x, y: first.y - first.h * 0.45 } : { x: aim.x, y: aim.y - 30 };
    return { F, u, tg, first, P, from, to: aim, r: ev.sh === 'S' || ev.sh === 'B' ? 40 : (ar + 0.5) * TW, dir: first && !self ? Math.atan2(e.y - from.y, e.x - from.x) : u.face > 0 ? 0 : Math.PI, el: ev.el };
  }
  function markTiles(ev, u, tg, col) {
    const add = (gx, gy) => { if (tiles.length < 160) tiles.push({ x: wx(gy) - TW / 2, y: wy(gx) - TH / 2, c: col, t: 0 }); }, ar = ev.ar || 0;
    if (ev.sup) { for (const t of tg.slice(0, 10)) add(t.gx, t.gy); return; }
    if ((ev.sh === 'T' || ev.sh === 'TQ' || ev.sh === 'Q' || ev.sh === 'A') && ar < 9) { const bx = ev.sh === 'T' || ev.sh === 'TQ' ? ev.ax : u.gx, by = ev.sh === 'T' || ev.sh === 'TQ' ? ev.ay : u.gy, R = Math.ceil(ar); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const d = ev.sh === 'T' || ev.sh === 'A' ? Math.abs(i) + Math.abs(j) : Math.max(Math.abs(i), Math.abs(j)); if (d <= ar && (d || ar < 1 || ev.sh[0] === 'T')) add(bx + i, by + j); } return; }
    for (const t of tg.slice(0, 12)) for (let i = 0; i < t.sz; i++) for (let j = 0; j < t.sz; j++) add(t.gx - Math.floor((t.sz - 1) / 2) + i, t.gy - Math.floor((t.sz - 1) / 2) + j);
  }

  /* ── replay events ── */
  function flushCast() {
    const p = play; if (!p || !p.cur) return; const c = p.cur; p.cur = null;
    if (!c.sup && !c.n) term.line('  ⎿ 빗나감', '#8f8b80');
    else if (!c.sup) { const b = []; if (c.crit) b.push(`치명타 ${c.crit}`); if (c.block) b.push(`막기 ${c.block}`); if (c.miss) b.push(`빗나감 ${c.miss}`); term.line(`  ⎿ −${fmt(c.dmg)}${c.n > 1 ? ` (${c.n}타)` : ''}${b.length ? ' · ' + b.join(' · ') : ''}`, c.team ? '#ff9c8f' : '#9cc4ff'); }
    if (c.ex) for (const [n, x] of Object.entries(c.ex)) term.line(`  ⎿ ${n} −${fmt(x.d)}${x.n > 1 ? ` (${x.n}회)` : ''}`, x.t ? '#ff9c8f' : '#9cc4ff');
    if (c.ctr) term.line(`  ↩ 반격 ${c.ctrN.size ? [...c.ctrN].join(', ') + ' ' : ''}−${fmt(c.ctr)}${c.ctrH > 1 ? ` (${c.ctrH}회)` : ''}`, c.team ? '#9cc4ff' : '#ff9c8f');
  }
  function doEvent(ev) {
    const p = play; clockEv(units, ev);
    switch (ev.e) {
      case 'turn': { const had = p.cur; flushCast(); const u = units[ev.u]; u.tn++; turnU = u; faceFoes(); if (ev.r !== p.round) { p.round = ev.r; p.hooks.onRound && p.hooks.onRound(ev.r); } return had ? 0.2 : 0.08; }
      case 'move': {
        const u = units[ev.u], x0 = u.x, y0 = u.y; u.gx = ev.x; u.gy = ev.y; const x1 = cellX(u, ev.y), y1 = cellY(u, ev.x), cells = Math.hypot((x1 - x0) / TW, (y1 - y0) / TH);
        const forced = ev.pull || ev.kb; const walk = !ev.leap && !forced && !ev.dash; u.tw = { x0, y0, x1, y1, k: 0, d: ev.dash ? 0.17 : ev.kb ? 0.16 : ev.pull ? 0.36 : ev.leap ? 0.34 : Math.min(0.62, 0.17 + cells * 0.095), hop: ev.leap ? 78 + cells * 8 : walk ? 9 : 4, n: walk ? Math.max(1, Math.round(cells)) : 1, how: ev.leap ? 'leap' : ev.dash ? 'dash' : forced ? 'push' : 'walk', blur: ev.dash || ev.leap, tilt: forced ? -0.14 : ev.dash ? 0.1 : 0.035 };
        if (!forced && !ev.retreat) faceTo(u, x1); if (!forced) { setAnim(u, 'move'); kit.puffs(F, x0, y0, ev.dash || ev.leap ? 26 : 15, ['#fff', '#f3e6cf', '#e4d2b4', '#8a7358'], ev.dash || ev.leap ? 7 : 4); }
        if (ev.leap) F.at(0.28, () => { kit.ring(F, x1, y1, 58, PAL.earth, { w: 12, d: 0.35 }); kit.puffs(F, x1, y1, 30, ['#fff', '#f3e6cf', '#e4d2b4', '#8a7358'], 7); F.bump(3); });
        if (ev.pull) {
          // dragged in: the rope of the caster that stands at the pull's centre, dust along the way; the last one is waited for
          const by = p.cur && units[p.cur.src], P = (p.cur && PAL[p.cur.el]) || PAL.none;
          if (by && by !== u && by.gx === ev.px && by.gy === ev.py) kit.tether(F, by, u, P, u.tw.d);
          for (let q = 0; q < 3; q++) kit.puffs(F, lerp(x0, x1, q / 3), lerp(y0, y1, q / 3), 13, ['#fff', '#f3e6cf', '#e4d2b4', '#8a7358'], 3, q * 0.09);
          popNum('끌려옴', '#d3ecff', u, { small: 1, rim: '#1d4a66' });
          let j = p.i; while (j < p.ev.length && !(p.ev[j].e === 'move' && p.ev[j].pull) && p.ev[j].e !== 'turn' && p.ev[j].e !== 'end' && !(p.ev[j].e === 'cast' && !p.ev[j].x)) j++;
          return p.ev[j] && p.ev[j].e === 'move' && p.ev[j].pull ? 0.06 : 0.42;
        }
        return ev.leap ? 0.32 : walk ? Math.max(0.25, u.tw.d - 0.04) : 0.25;
      }
      case 'cast': {
        if (ev.x) { const u = units[ev.u], tg = ev.tg.map((i) => units[i]).filter((t) => t && !t.hidden); if (!tg.length) return 0.02; popLabel(ev.n, (EL[ev.el] || EL.none).c, tg[0]); const X = ctxOf(tg[0], tg, ev), [act, o] = recipeFor(ev, false); ACT[act](X, o); return p.burst > 10 ? 0.05 : 0.12; } // 열상 · 격돌, on the unit that takes it
        flushCast(); const u = units[ev.u], tg = ev.tg.map((i) => units[i]).filter((t) => t && !t.hidden), first = tg[0] || null, col = (EL[ev.el] || EL.none).c;
        popLabel(ev.n, col, u); p.cur = { dmg: 0, n: 0, crit: 0, block: 0, miss: 0, team: u.m.team, sup: ev.sup, el: ev.el, src: ev.u, ctr: 0, ctrH: 0, ctrN: new Set() };
        term.line(`R${p.round} ${uname(u.m)} ▸ ${ev.n}${first ? ' → ' + uname(first.m) + (tg.length > 1 ? ` 외 ${tg.length - 1}` : '') : ''}`, '#e8e4d8');
        if (first && !ev.sup && first !== u) faceTo(u, first.x);
        const X = ctxOf(u, tg, ev), far = first ? Math.hypot((first.x - u.x) / TW, (first.y - u.y) / TH) - (first.sz + u.sz) / 2 > 0.65 : false, [act, o] = recipeFor(ev, far, ev.i);
        if (!ev.pet) { const big = ev.sup || !['slash', 'cross', 'thrust', 'claw', 'bite', 'punch', 'phantom', 'smash', 'whirl', 'scythe', 'drain', 'eclipse', 'bladewave'].includes(act); setAnim(u, big ? 'skill' : 'attack', ev.sup); const L = Math.hypot(X.to.x - u.x, X.to.y - u.y) || 1; u.lx = first && first !== u ? (first.x - u.x) / (Math.hypot(first.x - u.x, first.y - u.y) || 1) : u.face; u.ly = first && first !== u ? (first.y - u.y) / (Math.hypot(first.x - u.x, first.y - u.y) || 1) : 0; if (L < 1) u.ly = 0; }
        if (ev.sup || ev.sh !== 'S') markTiles(ev, u, tg, (X.P || PAL.none)[2]);
        F.quality = speed >= 4 ? 0.45 : units.length > 26 ? 0.6 : 1; let w = 0.12; const wind = ev.pet ? 0 : 0.1;
        if (wind) F.at(wind, () => ACT[act](X, o)); else w = ACT[act](X, o);
        return wind ? wind + (ev.sup ? 0.36 : HITT[act] || 0.18) : Math.min(0.42, w);
      }
      case 'hit': {
        const t = units[ev.t], a = units[ev.a], c0 = p.cur, back = c0 && a && !ev.x && a.m.team !== c0.team, c = back || ev.x ? null : c0; if (ev.x && c0 && a) { const q = (c0.ex = c0.ex || {})[ev.x] || (c0.ex[ev.x] = { n: 0, d: 0, t: a.m.team }); q.n++; q.d += ev.d; } else if (ev.x && a) term.line(`  ⎿ ${ev.x} −${fmt(ev.d)}`, a.m.team ? '#ff9c8f' : '#9cc4ff'); t.hp = ev.hp; t.sh = ev.sh;
        if (ev.k === 3) { popNum('빗나감', '#e8edf2', t, { small: 1, rim: '#4a5058' }); if (c) c.miss++; if (calmPose(t)) setAnim(t, 'dodge'); } else if (ev.k === 5) { popNum('면역', '#a9ecff', t, { small: 1, rim: '#1d4a66' }); if (c) c.miss++; }
        else {
          t.lastHit = animT; t.bigHit = ev.d > t.m.hpMax * 0.12; if (ev.d > 0) { t.hit = 1; t.hx = a && a !== t ? Math.sign(t.x - a.x) || t.face * -1 : -t.face; if (back || calmPose(t)) setAnim(t, ev.k === 2 ? 'guard' : 'hit'); }
          const P = PAL[ev.el] || PAL.phy, crit = ev.k === 1; hitSpark(F, t.x + (Math.random() - 0.5) * t.w, t.y - t.h * (0.35 + Math.random() * 0.3), ev.el || 'phy', crit, ev.k === 2);
          popNum((ev.k === 2 ? '🛡' : '') + fmt(ev.d) + (crit ? '!' : ''), ev.k === 2 ? '#d5dde6' : ev.k === 4 ? '#dcb8ff' : crit && (!NUMC[ev.el] || NUMC[ev.el] === '#ffffff') ? '#ffcf2e' : NUMC[ev.el] || '#fff', t, { big: crit || back, rim: ev.k === 2 ? '#46505c' : crit ? '#7a1c08' : P[3] }); if (crit || t.bigHit) { F.bump(t.bigHit ? 6 : 3); hype = Math.min(1, hype + (t.bigHit ? 0.35 : 0.12)); }
          if (back) { c0.ctr += ev.d; c0.ctrH++; } else if (c) { c.dmg += ev.d; c.n++; if (crit) c.crit++; if (ev.k === 2) c.block++; }
        }
        p.hooks.onHp && p.hooks.onHp(); return p.burst > 10 ? 0.03 : 0.075;
      }
      case 'ctr': {
        const u = units[ev.u], t = units[ev.t]; if (!u || !t || !u.alive) return 0;
        const ck = `${uname(u.m)}「${ev.n}」`, again = p.cur && p.cur.ctrN.has(ck); // one per hit of a multi-hit skill: named once, then quick
        if (p.cur) p.cur.ctrN.add(ck); else term.line(`  ↩ ${uname(u.m)}「${ev.n}」 → ${uname(t.m)}`, '#ffcf8a'); if (!again) popLabel(`↩ ${ev.n}`, '#ffb347', u);
        if (!u.m.pet) { faceTo(u, t.x); setAnim(u, 'attack'); const L = Math.hypot(t.x - u.x, t.y - u.y) || 1; u.lx = (t.x - u.x) / L; u.ly = (t.y - u.y) / L; } const far = Math.abs(t.x - u.x) > TW * 1.7 || Math.abs(t.y - u.y) > TH * 1.7; ACT[far ? 'phantomblade' : 'slash'](ctxOf(u, [t], { el: 'light', sh: 'S' }), { P: PAL.gold, n: again ? 1 : 2 }); return again ? 0.08 : 0.24;
      }
      case 'heal': { const t = units[ev.t]; t.hp = ev.hp; popNum('+' + fmt(ev.v), '#8dffab', t, { rim: '#125a30' }); if (!p.cur || !p.cur.sup) kit.healFx(F, t, PAL.none); p.hooks.onHp && p.hooks.onHp(); return 0.07; }
      case 'shield': { const t = units[ev.t]; t.sh = ev.sh; popNum('실드 +' + fmt(ev.v), '#cfeaff', t, { small: 1, rim: '#1f4a78' }); return 0.07; }
      case 'st': { const t = units[ev.t], had = t.sts.has(ev.k); applySt(t, ev); if (ev.on && !had && !ev.b && ev.k !== 'shield' && ST_SHORT[ev.k] && CTRL.includes(ev.k)) popNum(ST_SHORT[ev.k], '#ffe1a0', t, { small: 1, rim: '#7a3a08' }); return 0; }
      case 'spawn': { const u = units[ev.u]; spawnState(u, ev); u.born = 0; const word = ev.sum ? '소환' : '실체화', P = ev.sum ? PAL.dark : PAL.gold; kit.gcircle(F, u.x, u.y, 60 + u.w, P, { d: 0.8 }); kit.pillar(F, u.x, u.y, 44 + u.w * 0.5, P, { d: 0.5, h: 260 }); kit.puffs(F, u.x, u.y - 18, 40, ['#fff', '#fff', P[1], P[2]], 9, 0.08); popLabel(`${u.m.name} ${word}!`, P[2], u); term.line(`  ✦ ${u.m.name} ${word}`, '#ffd24a'); return ev.sum ? 0.24 : 0.34; }
      case 'trap': { trapEv(ev); if (ev.on && !ev.burn) kit.ring(F, wx(ev.y), wy(ev.x), 40, ev.web ? PAL.steel : PAL.fire, { w: 9, d: 0.35 }); return ev.on && !ev.burn ? 0.08 : 0; }
      case 'die': {
        const u = units[ev.u]; if (u.m.sum) { u.alive = false; u.hidden = true; kit.puffs(F, u.x, u.y - u.h * 0.4, 40, ['#fff', '#f2ecff', '#cfc6ff', '#5a4a80'], 9); term.line(`  ○ ${u.m.name} ${ev.fade ? '소멸' : '쓰러짐'}`, '#8f8b80'); return 0.14; }
        u.alive = false; u.fall = 0.001; u.sts.clear(); hype = 1; term.line(`  ✝ ${uname(u.m)} 쓰러짐`, '#8f8b80'); kit.impact(F, u.x, u.y - u.h * 0.5, 50 + u.w, PAL.gold, 0, 10); F.bump(u.sz > 1 ? 10 : 5); F.at(0.34, () => { kit.puffs(F, u.x, u.y, 32 + u.w * 0.6, ['#fff', '#f3ede6', '#cfc6bd', '#6a6058'], 10); kit.burstParts(F, u.x, u.y - u.h * 0.3, 10, PAL.gold, { sh: 'star', up: 60, s0: 4, s1: 8 }); }); return u.sz > 1 ? 0.5 : 0.24;
      }
      case 'bar': { const t = units[ev.t]; if (t.hidden) return 0; t.shiftT = 1.4; popNum(`행동 ${Math.round(Math.abs(ev.v) * 100)}% ${ev.v > 0 ? '지연' : '앞당김'}`, ev.v > 0 ? '#ffe1a0' : '#c9f7a0', t, { small: 1, rim: ev.v > 0 ? '#7a3a08' : '#2c5a14' }); let j = p.i; while (j < p.ev.length && !['bar', 'turn', 'cast'].includes(p.ev[j].e)) j++; return p.ev[j] && p.ev[j].e === 'bar' ? 0.08 : 0.4; } // long enough to see the order change
      case 'skip': popNum('행동 불가', '#a9dcff', units[ev.u], { small: 1, rim: '#23405e' }); return 0.24;
      case 'end': flushCast(); turnU = null; if (ev.w >= 0) { for (const u of units) if (u.alive && !u.hidden && u.m.team === ev.w) u.cheer = 1; hype = 1; if (!CALM) for (let i = 0; i < 90; i++) F.part({ delay: Math.random() * 0.9, x: cam.x + (Math.random() - 0.5) * W / cam.s, y: cam.y - H / 2 / cam.s - 10, vx: (Math.random() - 0.5) * 70, vy: 130 + Math.random() * 150, drag: 0.35, d: 2.6, s: 7, s1: 6, sh: 'leaf', hold: 1, col: [TEAM[ev.w][0], TEAM[ev.w][2], '#ffe27a', '#ffffff'][i % 4] }); } return 0.3;
      default: return 0;
    }
  }
  const NUMC = { phy: '#ffffff', fire: '#ffb25e', water: '#8fd4ff', wind: '#8ff0bf', light: '#ffec7d', dark: '#dba6ff', chaos: '#ff9fdc', none: '#ffffff' };
  // seconds from the start of an effect until its hits land
  const HITT = { slash: 0.12, smash: 0.13, orb: 0.26, meteor: 0.38, fireball: 0.3, starburst: 0.24, implode: 0.28, hand: 0.26, stars: 0.24, startrail: 0.28, arrows: 0.22, eclipse: 0.2, vortex: 0.2, blast: 0.08, burn: 0.08 };
  function spawnState(u, ev) { if (ev.hp) u.m.hpMax = ev.hp; place(u, ev.x, ev.y); u.alive = true; u.hidden = false; u.hp = u.hpV = u.m.hpMax; u.sh = 0; u.sts.clear(); u.fall = 0; u.born = 1; u.tw = null; }

  function startReplay(events, meta, hooks = {}) {
    const names = {}; meta.forEach((m) => { if (m.kind === 'mob') names[m.name] = (names[m.name] || 0) + 1; }); meta.forEach((m) => { m.dup = m.kind === 'mob' && names[m.name] > 1; });
    setRoster(meta); seedClock(units, events); const starts = []; events.forEach((e, i) => { if (e.e === 'turn') starts.push(i); });
    play = { ev: events, i: 0, wait: 0.8, round: 0, cur: null, hooks, burst: 0, done: false, starts, stopAt: null }; paused = false;
  }
  function stepReplay(dt) {
    const p = play; if (!p || p.done || paused) return; p.wait -= dt * speed; let guard = 0;
    while (p.wait <= 0 && p.i < p.ev.length && guard++ < 40) {
      if (p.stopAt != null && p.i >= p.stopAt) { p.stopAt = null; paused = true; p.hooks.onPause && p.hooks.onPause(); break; }
      const ev = p.ev[p.i++]; if (ev.e === 'cast') { let n = 0; for (let j = p.i; j < p.ev.length && ['hit', 'st', 'die', 'move', 'ctr'].includes(p.ev[j].e); j++) if (p.ev[j].e === 'hit') n++; p.burst = n; }
      p.wait += doEvent(ev); p.hooks.onEvent && p.hooks.onEvent(p.i); if (ev.e === 'end') { p.done = true; p.hooks.onEnd && p.hooks.onEnd(ev); break; }
    }
  }
  function applySilent(ev, p) {
    clockEv(units, ev);
    switch (ev.e) {
      case 'turn': turnU = units[ev.u]; turnU.tn++; p.round = ev.r; break; case 'move': { const u = units[ev.u], x0 = u.x; place(u, ev.x, ev.y); if (!ev.pull && !ev.kb && !ev.retreat && Math.abs(u.x - x0) > 6) u.face = u.x > x0 ? 1 : -1; break; }
      case 'cast': { const u = units[ev.u], t = units[ev.tg[0]]; if (t && !ev.sup && t !== u) faceTo(u, t.x); break; }
      case 'hit': units[ev.t].hp = ev.hp; units[ev.t].sh = ev.sh; break; case 'heal': units[ev.t].hp = ev.hp; break; case 'shield': units[ev.t].sh = ev.sh; break; case 'st': applySt(units[ev.t], ev); break; case 'spawn': spawnState(units[ev.u], ev); break; case 'trap': trapEv(ev); break;
      case 'die': { const u = units[ev.u]; u.alive = false; if (u.m.sum) u.hidden = true; else u.fall = 1; u.sts.clear(); break; } case 'end': turnU = null; break;
    }
  }
  function clearFx() { F.clear(); nums.length = labels.length = tiles.length = 0; for (const u of units) { u.an = { st: 'idle', t0: animT }; u.hit = 0; u.tw = null; u.z = 0; } }
  function seek(i) {
    const p = play; if (!p) return; i = Math.max(0, Math.min(p.ev.length, i | 0));
    for (const u of units) { const m = u.m; place(u, m.x, m.y); u.hp = m.hpMax; u.sh = 0; u.alive = !m.out; u.hidden = !!m.out; u.fall = 0; u.born = 1; u.cheer = 0; u.sts.clear(); u.tn = 0; u.nx = null; u.iv = u.shift = u.shiftT = 0; u.face = m.team ? -1 : 1; }
    clearFx(); traps.clear(); p.round = 0; p.cur = null; p.stopAt = null; turnU = null; ordAt.clear(); seedClock(units, p.ev); for (let j = 0; j < i; j++) applySilent(p.ev[j], p); for (const u of units) u.hpV = u.hp; if (i) faceFoes();
    const was = p.done; p.i = i; p.wait = 0.12; p.done = i >= p.ev.length; p.hooks.onRound && p.round && p.hooks.onRound(p.round); p.hooks.onSeek && p.hooks.onSeek(i); p.hooks.onEvent && p.hooks.onEvent(i);
    if (p.done && !was) { const l = p.ev[p.ev.length - 1]; if (l && l.e === 'end') p.hooks.onEnd && p.hooks.onEnd(l); }
  }
  function stepAction(dir) {
    const p = play; if (!p) return; if (dir < 0) { let s = 0; for (const x of p.starts) { if (x < p.i) s = x; else break; } paused = true; seek(s); p.hooks.onPause && p.hooks.onPause(); return; }
    if (p.done) return; const next = p.starts.find((x) => x > p.i); p.stopAt = next != null ? next : null; paused = false; p.hooks.onResume && p.hooks.onResume();
  }

  /* ── camera: keeps every living unit in view, or shows the terminal while the simulation runs ── */
  const PADT = () => (!play ? 46 : W < 560 ? 92 : 88), PADB = 50;
  function fit() {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    if (term.status) { x0 = -330; x1 = 330; y0 = SCREEN.y - 14; y1 = -BY + 150; }
    else { for (const u of units) if (!u.hidden && (u.alive || !play)) { const tx = u.tw ? u.tw.x1 : u.x, ty = u.tw ? u.tw.y1 : u.y; x0 = Math.min(x0, tx - u.w - 60); x1 = Math.max(x1, tx + u.w + 60); y0 = Math.min(y0, ty - u.h - 50); y1 = Math.max(y1, ty + 34); } if (x0 > x1) { x0 = -BX; x1 = BX; y0 = -BY; y1 = BY; } }
    const minW = W < 560 ? 500 : play ? 700 : 880; if (x1 - x0 < minW) { const m = (x0 + x1) / 2; x0 = m - minW / 2; x1 = m + minW / 2; }
    const aw = Math.max(80, W - 24), ah = Math.max(80, H - PADT() - PADB), s = Math.min(1.7, aw / (x1 - x0), ah / (y1 - y0));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - (PADT() - PADB) / 2 / s, s };
  }
  function moveCam(dt) {
    const c = cam.user || fit(), k = 1 - Math.exp(-dt * (cam.user ? 14 : 3.2)); cam.x = lerp(cam.x, c.x, k); cam.y = lerp(cam.y, c.y, k); cam.s = Math.exp(lerp(Math.log(cam.s), Math.log(c.s), k));
    const hw = W / 2 / cam.s, hh = H / 2 / cam.s; cam.x = Math.max(AREA.x0 + hw, Math.min(AREA.x0 + AREA.w - hw, cam.x)); cam.y = Math.max(AREA.y0 + hh, Math.min(AREA.y0 + AREA.h - hh, cam.y)); if (hw * 2 > AREA.w) cam.x = 0; if (hh * 2 > AREA.h) cam.y = AREA.y0 + AREA.h / 2;
  }
  let snap = true;
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; D = Math.min(2, window.devicePixelRatio || 1); if (w === W && h === H && canvas.width === Math.round(w * D)) return; W = w; H = h; canvas.width = Math.round(w * D); canvas.height = Math.round(h * D); snap = true; }
  new ResizeObserver(resize).observe(canvas); resize();

  /* ── drawing ── */
  function flame(x, y, s, ph) { const f = Math.sin(tAll * 11 + ph) * 0.1 + Math.sin(tAll * 23 + ph * 2) * 0.06; glow(cx, x, y - 8 * s, 62 * s * (1 + f), '#ff9a3a', 0.55); for (const [k, col] of [[1, '#ff6a1f'], [0.66, '#ffb23a'], [0.34, '#fff2b0']]) { cx.fillStyle = col; cx.beginPath(); cx.moveTo(x - 13 * s * k, y); cx.bezierCurveTo(x - 16 * s * k, y - 16 * s * k, x - 5 * s * k, y - 20 * s * k, x + Math.sin(tAll * 9 + ph) * 4 * s, y - 38 * s * k * (1 + f)); cx.bezierCurveTo(x + 6 * s * k, y - 20 * s * k, x + 17 * s * k, y - 14 * s * k, x + 13 * s * k, y); cx.closePath(); cx.fill(); } }
  /** which picture a unit shows right now, and how it is moved, tilted and squeezed */
  function poseOf(u, s) {
    const el = animT - u.an.t0, st = LAST[u.an.st] && el > LAST[u.an.st] ? 'idle' : u.an.st, f = u.face, hero = s.lies, P = { p: 'idle', ox: 0, oy: (u.sz > 1 ? u.sz * TW * 0.12 : 0) - u.z, rot: 0, sx: 1, sy: 1, sk: 0, al: 1, st, el };
    if (u.fall > 0) { // thrown back, then a character sits down and a monster fades away
      const k = eo(u.fall), q = cl(u.fall * 2.2); P.p = hero && u.fall > 0.42 ? 'down' : 'hit'; P.oy -= Math.sin(Math.PI * q) * 24; P.ox = -f * 20 * eo(q);
      if (hero) { P.rot = u.fall > 0.42 ? 0 : -f * 0.3 * q; P.al = 1 - 0.22 * cl((u.fall - 0.7) / 0.3); if (u.fall > 0.42) P.sy = 1 - 0.12 * Math.sin(Math.PI * cl((u.fall - 0.42) / 0.3)); } else { P.rot = -f * 0.85 * k; P.sy = 1 - 0.1 * k; P.al = u.fall < 0.6 ? 1 : 1 - ((u.fall - 0.6) / 0.4) * 0.66; }
      return P;
    }
    const frozen = u.sts.has('freeze'), stun = u.sts.has('stun'), b = CALM ? 0 : Math.sin(tAll * 2.7 + u.seed);
    if (!frozen && HOVER.has(s.id)) P.oy -= 8 + b * 4;
    if (u.tw) {
      const w = u.tw, q = Math.sin(Math.PI * ((w.k * w.n) % 1));
      if (w.how === 'walk') { P.p = Math.floor(w.k * w.n * 2) % 2 ? 'pass' : 'step'; P.rot = w.tilt * f * Math.sin(w.k * TAU * w.n * 0.5); P.sk = -f * 0.05; } else { P.p = w.how === 'push' ? 'hit' : w.how === 'dash' ? 'strike' : w.k < 0.16 || w.k > 0.86 ? 'wind' : 'step'; P.rot = w.tilt * f; }
      P.sy = 0.97 + 0.05 * q; P.sx = 1.02 - 0.03 * q;
    } else if (st === 'attack') {
      if (el < 0.1) { const q = el / 0.1; P.p = 'wind'; P.ox = -u.lx * 11 * q; P.oy -= u.ly * 6 * q; P.rot = -0.06 * f * q; P.sy = 1 - 0.05 * q; P.sx = 1 + 0.04 * q; } else { const q = el < 0.36 ? eo((el - 0.1) / 0.08) : 1 - eo((el - 0.36) / 0.14), w = el < 0.36 ? lerp(-11, 38, q) : 38 * q; P.p = el < 0.43 ? 'strike' : 'idle'; P.ox = u.lx * w; P.oy += u.ly * w * 0.6; P.rot = f * 0.05 * q; P.sx = 1 + 0.07 * (el < 0.2 ? 1 - (el - 0.1) * 10 : 0); P.smear = el < 0.2 ? 1 - (el - 0.1) * 10 : 0; }
    } else if (st === 'skill') {
      const k = el / 0.6; if (hero) P.p = el < 0.07 ? 'wind' : 'cast'; else P.p = el < 0.2 || u.an.sup ? (el < 0.5 ? 'wind' : 'idle') : el < 0.5 ? 'strike' : 'idle';
      if (k < 0.16) { const q = k / 0.16; P.sy = 1 - 0.09 * q; P.sx = 1 + 0.07 * q; } else { const q = Math.sin(Math.PI * cl((k - 0.16) / 0.84)); P.oy -= 15 * q; P.sy = 1 + 0.06 * q; P.sx = 1 - 0.03 * q; P.rot = -0.035 * f * q; P.aura = q; }
    } else if (st === 'hit') { const k = 1 - cl(el / 0.3); P.p = 'hit'; P.ox = u.hx * 14 * k + Math.sin(el * 70) * 3 * k; P.rot = u.hx * 0.08 * k; P.sy = 1 - 0.05 * k; } else if (st === 'guard') { const k = 1 - cl(el / 0.34); P.p = 'wind'; P.ox = u.hx * 8 * k + Math.sin(el * 80) * 1.6 * k; P.sy = 1 - 0.07 * k; P.sx = 1 + 0.05 * k; } else if (st === 'dodge') { const q = Math.sin(Math.PI * cl(el / 0.32)); P.p = 'step'; P.ox = -f * 30 * q; P.sk = f * 0.22 * q; P.smear = q * 0.8; } else if (!frozen) { // breathing, cheering
      P.sy = 1 + b * 0.018; P.sx = 1 - b * 0.012; P.sk = (CALM ? 0 : Math.sin(tAll * 1.35 + u.seed * 2)) * 0.022; if (stun) P.rot = Math.sin(tAll * 3 + u.seed) * 0.06;
      if (u.cheer && !CALM) { const j = Math.abs(Math.sin(tAll * 5 + u.seed)); P.oy -= j * 20; P.sy *= 1 + 0.05 * j; P.p = hero ? 'cast' : j > 0.45 ? 'step' : 'idle'; }
    }
    if (u.born < 1) { const k = u.born; P.sy *= 0.3 + 0.7 * eo(k); P.sx *= 1.3 - 0.3 * eo(k); P.al = cl(k * 3); }
    if (u.sts.has('stealth')) P.al *= 0.45; if (u.m.clone) P.al *= 0.82; return P;
  }
  function drawUnitBody(u) {
    const s = sprOf(u); if (!s.ready()) return; const P = poseOf(u, s), i = s.pose(P.p), T = TEAM[u.m.team], frozen = u.sts.has('freeze'), rich = units.length < 30;
    if (i !== u.pi) { u.pp = u.pi; u.pi = i; u.pt = animT; if (u.tw && u.tw.how === 'walk' && P.p === 'step' && rich && !CALM) F.part({ x: u.x - u.face * 8, y: u.y, vx: -u.face * 30, vy: -14, drag: 4, d: 0.34, s: 5, s1: 9, sh: 'puff', col: 'rgba(240,226,200,.75)', a: 0.7, ground: 1 }); }
    const pt = Math.max(0, animT - u.pt), pop = CALM || u.pp < 0 ? 0 : Math.exp(-pt * 15) * Math.sin(pt * 42 + 0.9) * 0.055, sc = u.h / s.m.H, dir = (u.face > 0) !== s.right ? -1 : 1;
    const D0 = (j, col, a, dx = 0, dy = 0) => { if (a <= 0.01) return; cx.save(); cx.globalAlpha = a; cx.translate(u.x + P.ox + dx, u.y + P.oy + dy); cx.rotate(P.rot); if (P.sk) cx.transform(1, 0, P.sk, 1, 0, 0); cx.scale(dir * P.sx * (1 + pop) * sc, P.sy * (1 - pop) * sc); s.draw(cx, j, col); cx.restore(); };
    if (u.tw && u.tw.blur) for (let q = 1; q < 4; q++) { const k = u.tw.k - q * 0.13; if (k < 0) continue; const e = k * k * (3 - 2 * k), px = lerp(u.tw.x0, u.tw.x1, e), py = lerp(u.tw.y0, u.tw.y1, e) - Math.sin(Math.PI * k) * u.tw.hop; D0(i, T[0], 0.34 - q * 0.08, px - u.x, py - (u.y - u.z)); }
    if (P.smear > 0.02 && rich) for (const q of [1, 2]) D0(i, T[2], P.smear * (0.42 - q * 0.13), -(P.st === 'dodge' ? P.ox * 0.45 : u.lx * 17) * q, -(P.st === 'dodge' ? 0 : u.ly * 10) * q);
    if (P.aura && u.alive) { const q = P.aura; cx.save(); cx.globalCompositeOperation = 'lighter'; for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) D0(i, T[2], 0.22 * q, a, b); cx.restore(); }
    if (pt < 0.06 && u.pp >= 0 && rich && !CALM) D0(u.pp, null, P.al * 0.55 * (1 - pt / 0.06)); // the last pose lingers for a moment
    D0(i, u.fall > 0.55 ? 'gray' : null, P.al); if (u.m.clone) D0(i, '#7fc4ff', 0.3);
    if (P.aura) D0(i, '#ffffff', 0.26 * P.aura); if (u.hit > 0) D0(i, '#ffffff', 0.85 * u.hit * u.hit * P.al); if (frozen) D0(i, '#7fd6ff', 0.5); else if (u.sts.has('stun')) D0(i, '#ffe27a', 0.12); if (u.sts.has('frenzy') || u.sts.has('taunt')) D0(i, '#ff3a2a', 0.1 + 0.08 * Math.sin(tAll * 9));
  }
  /** effects that stay while a status lasts */
  function drawStatus(u) {
    if (!u.alive || !u.sts.size) return; const x = u.x, y = u.y - u.z, t = tAll + u.seed, w = u.w, h = u.h;
    if (u.sh > 0 || u.sts.has('shield')) { cx.save(); cx.globalAlpha = 0.3 + 0.06 * Math.sin(t * 3); const g = cx.createRadialGradient(x, y - h * 0.45, h * 0.3, x, y - h * 0.45, h * 0.66); g.addColorStop(0, 'rgba(160,215,255,0)'); g.addColorStop(0.75, 'rgba(120,195,255,.55)'); g.addColorStop(1, 'rgba(225,245,255,1)'); cx.fillStyle = g; cx.beginPath(); cx.ellipse(x, y - h * 0.45, Math.max(w * 1.25, h * 0.52), h * 0.62, 0, 0, TAU); cx.fill(); cx.restore(); }
    if (u.sts.has('freeze')) { cx.save(); cx.globalAlpha = 0.8; for (const [d, q] of [[-0.8, 0.45], [0.75, 0.55], [-0.2, 0.3], [0.35, 0.26]]) { cx.beginPath(); const bx = x + d * w * 1.25, bw = 9 + w * 0.12, bh = h * q; cx.moveTo(bx - bw, y + 6); cx.lineTo(bx - bw * 0.6 + d * 6, y - bh * 0.6); cx.lineTo(bx + d * 10, y - bh); cx.lineTo(bx + bw * 0.7 + d * 6, y - bh * 0.5); cx.lineTo(bx + bw, y + 6); cx.closePath(); cx.fillStyle = '#a9e6ff'; cx.strokeStyle = '#2c79c0'; cx.lineWidth = 2.4; cx.stroke(); cx.fill(); } cx.restore(); }
    if (u.sts.has('stun')) for (let i = 0; i < 3; i++) { const a = t * 4 + (i / 3) * TAU, px = x + Math.cos(a) * 24, py = y - h - 2 + Math.sin(a) * 8; kit.starPath(cx, px, py, 7, 3, 5, a); cx.fillStyle = '#ffe14a'; cx.strokeStyle = '#8a5a08'; cx.lineWidth = 2; cx.stroke(); cx.fill(); }
    if (u.sts.has('immob')) { cx.strokeStyle = '#5a4a3a'; for (const [lw, col] of [[7, '#3a2c22'], [3.6, '#c9b48c']]) { cx.lineWidth = lw; cx.strokeStyle = col; for (const d of [0.14, 0.3]) { cx.beginPath(); cx.ellipse(x, y - h * d, w * 1.05, w * 0.36, Math.sin(d * 30) * 0.12, 0, Math.PI); cx.stroke(); } } }
    if (u.sts.has('taunt') || u.sts.has('frenzy')) { const s = 1 + 0.14 * Math.sin(t * 9), px = x + w * 0.8, py = y - h + 6; cx.save(); cx.translate(px, py); cx.scale(s, s); cx.lineCap = 'round'; for (const [lw, col] of [[6.5, '#5a0c08'], [3.4, '#ff5a48']]) { cx.lineWidth = lw; cx.strokeStyle = col; for (let i = 0; i < 4; i++) { cx.save(); cx.rotate((i * Math.PI) / 2); cx.beginPath(); cx.moveTo(3, 9); cx.quadraticCurveTo(3, 3, 9, 3); cx.stroke(); cx.restore(); } } cx.restore(); }
    if (u.sts.has('swords')) for (let i = 0; i < 3; i++) { const a = t * 2.2 + (i / 3) * TAU, px = x + Math.cos(a) * (w + 16), py = y - h * 0.5 + Math.sin(a) * 11; glow(cx, px, py, 18, '#ffd62e', 0.6); kit.starPath(cx, px, py, 17, 3.4, 2, Math.PI / 2); cx.fillStyle = '#fff7bd'; cx.strokeStyle = '#b87a0c'; cx.lineWidth = 1.8; cx.stroke(); cx.fill(); }
    if (!paused && Math.random() < 0.09 * speed) { const k = [...u.sts.keys()][Math.floor(Math.random() * u.sts.size)], e = u.sts.get(k), S = { dot: ['puff', '#ff8a3a', -80], wither: ['puff', '#8f3cf5', -60], cold: ['star', '#c4f0ff', 30], wet: ['bubble', '#7cc8ff', -40], hot: ['plus', '#8dffab', -60], blind: ['puff', '#3a2c50', -30], lacer: ['spark', '#6ff0b8', 60] }[k] || (e && e.b && k !== 'shield' && k !== 'swords' && Math.random() < 0.35 ? ['up', '#ffd86a', -60] : null); if (S) F.part({ x: x + (Math.random() - 0.5) * w * 2, y: y - Math.random() * h * 0.7, vy: S[2], d: 0.7, s: S[0] === 'star' ? 6 : 5, s1: 1, sh: S[0], col: S[1], rim: S[0] === 'plus' || S[0] === 'up' ? '#3a2a14' : null, rot: 0 }); }
  }
  function drawBar(u, q) {
    if (!u.alive || u.hidden) return; // a crowd stays readable: an untouched monster shows no bar
    if (u.m.kind !== 'hero' && u.sz < 2 && !(u.mob && u.mob.ty) && u.hp >= u.m.hpMax && !(u.sh > 0) && !u.sts.size && u !== turnU) return;
    const f = cl(u.hp / u.m.hpMax), g = cl(u.hpV / u.m.hpMax), sh = cl(u.sh / u.m.hpMax), w = Math.max(u.m.kind === 'hero' ? 58 : u.mob && u.mob.ty ? 56 : 42, u.sz > 1 ? u.sz * 44 : 0) * q, h = (u.sz > 1 ? 11 : u.m.kind === 'hero' ? 8 : 6) * q, x = u.x - w / 2, y = u.y - u.z - u.h - 12 * q, T = TEAM[u.m.team];
    cx.fillStyle = 'rgba(24,14,14,.92)'; cx.beginPath(); cx.roundRect(x - 2 * q, y - 2 * q, w + 4 * q, h + 4 * q, h * 0.6); cx.fill(); if (g > f) { cx.fillStyle = '#ffe7a0'; cx.beginPath(); cx.roundRect(x, y, w * g, h, h * 0.4); cx.fill(); }
    if (f > 0) { cx.fillStyle = f < 0.3 ? '#ffb02e' : T[0]; cx.beginPath(); cx.roundRect(x, y, Math.max(h * 0.5, w * f), h, h * 0.4); cx.fill(); cx.fillStyle = 'rgba(255,255,255,.38)'; cx.fillRect(x + 2 * q, y + 1.2 * q, Math.max(0, w * f - 4 * q), h * 0.26); } if (sh > 0) { cx.fillStyle = 'rgba(232,246,255,.95)'; cx.beginPath(); cx.roundRect(x, y + h * 0.62, Math.max(3, w * sh), h * 0.38, 1.5); cx.fill(); }
    // who it is: the number of the map and the unit list, and a character's name
    const own = u.m.pet || u.m.sum, named = u.m.kind === 'hero' && !own;
    if (u.m.tag) { const r = (named ? 9 : 7) * q, bx = x - r + 1 * q, by = y + h / 2; cx.fillStyle = 'rgba(24,14,14,.92)'; cx.beginPath(); cx.arc(bx, by, r + 1.6 * q, 0, TAU); cx.fill(); cx.fillStyle = own ? '#ffe9a8' : T[0]; cx.beginPath(); cx.arc(bx, by, r, 0, TAU); cx.fill(); cx.fillStyle = own ? '#4a3a10' : '#fff'; cx.font = `800 ${r * (u.m.tag > 9 ? 1.15 : 1.45)}px ${SANS}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(u.m.tag, bx, by + 0.6 * q); }
    if (named) { const nm = [...u.m.name], t = nm.length > 8 ? nm.slice(0, 7).join('') + '…' : u.m.name; cx.font = `800 ${11.5 * q}px ${SANS}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round'; cx.lineWidth = 3.4 * q; cx.strokeStyle = 'rgba(24,14,14,.9)'; cx.strokeText(t, u.x, y - 9 * q); cx.fillStyle = u.m.team ? '#ffd9d4' : '#dcebff'; cx.fillText(t, u.x, y - 9 * q); }
    if (u.sts.size) {
      const list = [...u.sts].sort((a, b) => stOrder(a) - stOrder(b)), chips = list.slice(0, 2).map(([k, e]) => ({ t: (ST_SHORT[k] || k) + (e.n > 1 ? '×' + e.n : ''), bg: stOrder([k, e]) === 0 ? '#c2410c' : stOrder([k, e]) === 1 ? '#9b2c2c' : k === 'shield' ? '#35608c' : '#2f7a46' })); if (list.length > 2) chips.push({ t: '+' + (list.length - 2), bg: '#4a4640' });
      cx.font = `800 ${11 * q}px ${SANS}`; cx.textBaseline = 'middle'; cx.textAlign = 'left'; const ws = chips.map((c) => cx.measureText(c.t).width + 8 * q), tot = ws.reduce((a, b) => a + b, 0) + 2 * q * (chips.length - 1); let px = u.x - tot / 2; const py = y - (named ? 31 : 18) * q; chips.forEach((c, i) => { cx.fillStyle = c.bg; cx.beginPath(); cx.roundRect(px, py, ws[i], 14 * q, 4 * q); cx.fill(); cx.fillStyle = '#fff'; cx.fillText(c.t, px + 4 * q, py + 7.6 * q); px += ws[i] + 2 * q; });
    }
  }
  const ordAt = new Map(); let ordT = 0; // where each portrait of the order bar is drawn: it slides when the order changes
  /** the order bar at the top, like the game's battle screen; a delayed or advanced turn carries the amount */
  function drawOrder() {
    const p = play; if (!p || p.done || !units.length) { ordAt.clear(); return; } const small = W < 560, L = upcoming(units, turnU, W < 340 ? 5 : small ? 6 : 9); if (!L.length) { ordAt.clear(); return; }
    const s = small ? 25 : 31, gap = 7, w = L.length * (s + gap) + 14, y = small ? 47 : 48, x0 = small ? Math.max(8, Math.min((W - w) / 2, W - 138 - w)) : (W - w) / 2 /* a phone: clear of the win rate */, dt = Math.min(0.1, tAll - ordT), ease = CALM ? 1 : 1 - Math.exp(-dt * 7 * Math.max(1, speed * 0.75)); ordT = tAll;
    cx.fillStyle = 'rgba(28,20,20,.62)'; cx.beginPath(); cx.roundRect(x0, y - 4, w, s + 8, (s + 8) / 2); cx.fill();
    const keep = new Set(), fresh = !ordAt.size, items = L.map(([u, k, first], i) => {
      const key = u.i + ':' + k, to = x0 + 10 + i * (s + gap) + s / 2; keep.add(key); let o = ordAt.get(key); if (!o) ordAt.set(key, (o = { x: fresh ? to : to + 16, a: fresh ? 1 : 0 }));
      o.x = Math.abs(to - o.x) < 0.3 ? to : lerp(o.x, to, ease); o.a = Math.min(1, o.a + (CALM ? 1 : dt * 5)); if (i) { cx.fillStyle = 'rgba(255,255,255,.55)'; const c = to - s / 2; cx.beginPath(); cx.moveTo(c - 5, y + s / 2 - 3.4); cx.lineTo(c - 1.4, y + s / 2); cx.lineTo(c - 5, y + s / 2 + 3.4); cx.fill(); }
      return { u, o, i, sh: first ? u.shift : 0 };
    });
    for (const k of ordAt.keys()) if (!keep.has(k)) ordAt.delete(k);
    for (const u of units) if (u.shiftT > 0) u.shiftT = Math.max(0, u.shiftT - dt);
    for (const { u, o, i, sh } of items.sort((a, b) => (a.sh ? 1 : 0) - (b.sh ? 1 : 0))) {
      const sp = sprOf(u), T = TEAM[u.m.team], on = sh && u.shiftT > 0 ? u.shiftT / 1.4 : 0, c = o.x, cy = y + s / 2 - Math.sin(Math.PI * on) * 5, r = i ? s / 2 - 1 + on * 3 : s / 2 + 3, col = sh > 0 ? '#ffb347' : '#8dff7a'; cx.globalAlpha = o.a;
      if (on) glow(cx, c, cy, r * 2.1, col, 0.8 * on);
      cx.fillStyle = i ? T[1] : T[0]; cx.beginPath(); cx.arc(c, cy, r + 2, 0, TAU); cx.fill(); cx.fillStyle = T[2]; cx.beginPath(); cx.arc(c, cy, r, 0, TAU); cx.fill(); if (sp.ready()) cx.drawImage(sp.portrait(), c - r, cy - r, r * 2, r * 2);
      if (!i || sh) { cx.strokeStyle = i ? col : '#ffe27a'; cx.lineWidth = 2.4; cx.beginPath(); cx.arc(c, cy, r + 2, 0, TAU); cx.stroke(); }
      if (Math.abs(sh) > 0.004) { const t = (sh < 0 ? '◀' : '▶') + Math.round(Math.abs(sh) * 100) + '%', f = small ? 9 : 10.5; cx.font = `800 ${f}px ${SANS}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const tw = cx.measureText(t).width + 7, ty = y + s + 3; cx.fillStyle = sh > 0 ? '#8a4208' : '#1f6b2a'; cx.beginPath(); cx.roundRect(c - tw / 2, ty - f * 0.7, tw, f * 1.4, f * 0.6); cx.fill(); cx.fillStyle = '#fff'; cx.fillText(t, c, ty + 0.5); }
    }
    cx.globalAlpha = 1;
  }
  let puffCv = null; // soft blot of a cloud's shadow
  function sky() { // cloud shadows drift over open grounds, now and then birds cross
    const k = ground.key; if (CALM || k === 'lava') return; if (!puffCv) { puffCv = document.createElement('canvas'); puffCv.width = puffCv.height = 128; const c = puffCv.getContext('2d'), g = c.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, 'rgba(24,22,60,1)'); g.addColorStop(0.6, 'rgba(24,22,60,.75)'); g.addColorStop(1, 'rgba(24,22,60,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    cx.globalAlpha = k === 'colosseum' ? 0.07 : 0.1; for (let i = 0; i < 4; i++) { const span = AREA.w + 1100, x = AREA.x0 - 550 + ((tAll * (16 + i * 3) + i * 977) % span), y = AREA.y0 + 260 + i * 430 + Math.sin(i * 7) * 90; for (const [dx, dy, w, h] of [[0, 0, 620, 250], [190, -50, 430, 200], [-210, 30, 400, 170]]) cx.drawImage(puffCv, x + dx - w / 2, y + dy - h / 2, w, h); } cx.globalAlpha = 1;
  }
  function birds() {
    const k = ground.key; if (CALM || k === 'lava' || k === 'moon') return; const T = tAll % 19, L = Math.floor(tAll / 19); if (T > 9) return; const left = L % 2, y0 = AREA.y0 + 420 + ((L * 373) % 900);
    for (let i = 0; i < 4; i++) { const q = T / 9, x = (left ? 1 - q : q) * (AREA.w + 300) + AREA.x0 - 150 + (left ? 1 : -1) * i * 34, y = y0 - q * 160 + Math.abs(i - 1) * 24 + Math.sin(tAll * 2 + i) * 6, f = Math.sin(tAll * 13 + i * 1.3) * 7; cx.fillStyle = 'rgba(20,14,30,.13)'; cx.beginPath(); cx.ellipse(x, y + 150, 10, 4, 0, 0, TAU); cx.fill(); cx.lineCap = 'round'; for (const [lw, col] of [[6, '#3a2c34'], [3, '#ffffff']]) { cx.strokeStyle = col; cx.lineWidth = lw; cx.beginPath(); cx.moveTo(x - 11, y - f); cx.quadraticCurveTo(x - 4, y - f * 0.2 - 3, x, y); cx.quadraticCurveTo(x + 4, y - f * 0.2 - 3, x + 11, y - f); cx.stroke(); } }
  }
  function ambience(dt) {
    const k = ground.key, want = CALM ? 0 : k === 'colosseum' || k === 'duel' || k === 'desert' ? 14 : 34; while (motes.length < want) motes.push({ x: AREA.x0 + Math.random() * AREA.w, y: AREA.y0 + Math.random() * AREA.h, p: Math.random() * 9, s: 0.6 + Math.random() }); if (motes.length > want) motes.length = want;
    for (const m of motes) { const vy = k === 'snow' ? 46 : k === 'lava' ? -34 : k === 'moon' ? -5 : 15; m.y += vy * m.s * dt; m.x += Math.sin(tAll * 0.9 + m.p) * 16 * dt + (k === 'forest' || k === 'stone' ? 13 * dt : 0); if (m.y > AREA.y0 + AREA.h) m.y = AREA.y0; if (m.y < AREA.y0) m.y = AREA.y0 + AREA.h; if (m.x > AREA.x0 + AREA.w) m.x = AREA.x0;
      if (k === 'moon') glow(cx, m.x, m.y, 13, '#d8ff8a', 0.35 + 0.35 * Math.sin(tAll * 2.4 + m.p)); else if (k === 'lava') glow(cx, m.x, m.y, 8 * m.s, '#ff8a3a', 0.8); else if (k === 'snow') { cx.fillStyle = 'rgba(255,255,255,.9)'; cx.beginPath(); cx.arc(m.x, m.y, 2.6 * m.s, 0, TAU); cx.fill(); } else if (k === 'forest' || k === 'stone') { cx.save(); cx.translate(m.x, m.y); cx.rotate(tAll * 1.4 + m.p); cx.fillStyle = 'rgba(255,190,210,.85)'; cx.beginPath(); cx.ellipse(0, 0, 5, 2.6, 0, 0, TAU); cx.fill(); cx.restore(); } else { cx.fillStyle = 'rgba(255,240,205,.35)'; cx.beginPath(); cx.arc(m.x, m.y, 2 * m.s, 0, TAU); cx.fill(); } }
  }
  function frame(dt) {
    const a = paused ? 0 : dt * speed; tAll += dt; animT += a; stepReplay(dt); F.update(a);
    for (const u of units) {
      if (u.tw) { const w = u.tw; w.k = Math.min(1, w.k + a / w.d); const e = w.k * w.k * (3 - 2 * w.k); u.x = lerp(w.x0, w.x1, e); u.y = lerp(w.y0, w.y1, e); u.z = Math.sin(Math.PI * ((w.k * w.n) % 1)) * w.hop; if (w.k >= 1) { u.tw = null; u.z = 0; if (u.an.st === 'move') setAnim(u, 'idle'); faceFoes(u); } }
      if (u.hit > 0) u.hit = Math.max(0, u.hit - a / 0.22); if (u.fall > 0 && u.fall < 1) u.fall = Math.min(1, u.fall + a / 0.6); if (u.born < 1) u.born = Math.min(1, u.born + a / 0.35); u.hpV = u.hpV > u.hp ? Math.max(u.hp, u.hpV - u.m.hpMax * a * 0.9) : u.hp;
    }
    if (snap && W) { const c = cam.user || fit(); Object.assign(cam, { x: c.x, y: c.y, s: c.s }); snap = false; } moveCam(dt); if (!W) return;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; const k = cam.s * D, sk = CALM ? 0 : F.shake * 0.8, qx = (Math.random() - 0.5) * sk, qy = (Math.random() - 0.5) * sk;
    cx.setTransform(k, 0, 0, k, (W / 2 - cam.x * cam.s + qx) * D, (H / 2 - cam.y * cam.s + qy) * D);
    // only the visible part of the ground picture
    { const vx = cam.x - W / 2 / cam.s - 12, vy = cam.y - H / 2 / cam.s - 12, vw = W / cam.s + 24, vh = H / cam.s + 24, G = ground.scale; cx.fillStyle = '#2a2320'; cx.fillRect(vx, vy, vw, vh); const x0 = Math.max(AREA.x0, vx), y0 = Math.max(AREA.y0, vy), x1 = Math.min(AREA.x0 + AREA.w, vx + vw), y1 = Math.min(AREA.y0 + AREA.h, vy + vh); cx.imageSmoothingQuality = 'low'; /* 'high' shrinks the whole 7-megapixel ground anew in every frame */ if (x1 > x0 && y1 > y0) cx.drawImage(ground.cv, (x0 - AREA.x0) * G, (y0 - AREA.y0) * G, (x1 - x0) * G, (y1 - y0) * G, x0, y0, x1 - x0, y1 - y0); cx.imageSmoothingQuality = 'high'; }
    term.draw(tAll); cx.drawImage(term.canvas, SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h);
    for (const l of ground.lights) { if (l.k === 'fire') flame(l.x, l.y, l.s, l.x); else if (l.k === 'glow') glow(cx, l.x, l.y, 40 * l.s, l.c, 0.42 + 0.12 * Math.sin(tAll * 2.2 + l.x)); else if (l.k === 'lava') { const q = (tAll * 0.6 + l.p) % 1; cx.fillStyle = '#ffd98a'; cx.beginPath(); cx.arc(l.x + Math.sin(l.p) * 40, l.y + Math.cos(l.p) * 12, 7 * Math.sin(Math.PI * q), 0, TAU); cx.fill(); } else if (l.k === 'banner') waveBanner(cx, l, CALM ? 0 : tAll); else if (l.k === 'cheer') { const j = Math.max(0, Math.sin(tAll * (5 + hype * 6) + l.p)) * (0.6 + hype * 1.5); cx.strokeStyle = l.c; cx.lineWidth = 4; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(l.x - 6, l.y + 5); cx.lineTo(l.x - 9, l.y - 6 * j); cx.moveTo(l.x + 6, l.y + 5); cx.lineTo(l.x + 9, l.y - 6 * j); cx.stroke(); } }
    sky(); ambience(dt); hype = Math.max(0, hype - dt * 0.45);
    if (ground.night || F.dimV > 0.01) { cx.fillStyle = ground.key === 'lava' ? `rgba(30,6,10,${ground.night * 0.6 + F.dimV * 0.42})` : `rgba(12,12,44,${ground.night * 0.6 + F.dimV * 0.42})`; cx.fillRect(AREA.x0, AREA.y0, AREA.w, AREA.h); }
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i]; t.t += a; if (t.t > 0.6) { tiles.splice(i, 1); continue; } const q = t.t < 0.12 ? t.t / 0.12 : 1 - (t.t - 0.12) / 0.48; cx.globalAlpha = 0.36 * q; cx.fillStyle = t.c; cx.fillRect(t.x + 2, t.y + 2, TW - 4, TH - 4); cx.globalAlpha = 0.9 * q; cx.strokeStyle = t.c; cx.lineWidth = 2.4; cx.strokeRect(t.x + 3, t.y + 3, TW - 6, TH - 6); cx.globalAlpha = 1; }
    for (const t of traps.values()) if (t.burn) { cx.globalAlpha = 0.5 + 0.12 * Math.sin(tAll * 6 + t.ph); cx.fillStyle = '#ff6a1f'; cx.beginPath(); cx.roundRect(t.x - TW / 2 + 3, t.y - TH / 2 + 3, TW - 6, TH - 6, 8); cx.fill(); cx.globalAlpha = 1; flame(t.x - 13, t.y + 6, 0.52, t.ph); flame(t.x + 12, t.y + 13, 0.46, t.ph + 2); } else if (t.web) { cx.strokeStyle = 'rgba(240,246,255,.9)'; cx.lineWidth = 1.8; for (let i = 0; i < 8; i++) { const q = (i / 8) * TAU; cx.beginPath(); cx.moveTo(t.x, t.y); cx.lineTo(t.x + Math.cos(q) * 30, t.y + Math.sin(q) * 22); cx.stroke(); } for (const r of [0.35, 0.65, 0.95]) { cx.beginPath(); for (let i = 0; i <= 8; i++) { const q = (i / 8) * TAU; cx.lineTo(t.x + Math.cos(q) * 28 * r, t.y + Math.sin(q) * 21 * r); } cx.stroke(); } }
    F.draw(cx, 'g');
    // footing: shadow, team ring, gold arrow of the acting unit
    const L = units.filter((u) => !u.hidden).sort((p, q) => (p.alive === q.alive ? p.y - q.y : p.alive ? 1 : -1));
    for (const u of L) { const T = TEAM[u.m.team], rx = u.sz > 1 ? u.sz * TW * 0.46 : u.m.kind === 'pet' || u.m.sum ? 20 : 26, z = 1 - Math.min(0.4, u.z / 200); if (u.alive) { cx.beginPath(); cx.ellipse(u.x, u.y, rx + 3, (rx + 3) * 0.5, 0, 0, TAU); cx.fillStyle = T[0] + '55'; cx.fill(); cx.strokeStyle = T[1]; cx.lineWidth = 4.4; cx.stroke(); cx.strokeStyle = u === turnU ? '#ffe27a' : T[0]; cx.lineWidth = 2.4; cx.stroke(); } cx.fillStyle = 'rgba(20,10,24,.34)'; cx.beginPath(); cx.ellipse(u.x, u.y, rx * 0.92 * z, rx * 0.4 * z, 0, 0, TAU); cx.fill(); if (u === turnU && u.alive) { const r = rx + 11 + Math.sin(tAll * 7) * 2; cx.strokeStyle = 'rgba(255,226,122,.85)'; cx.lineWidth = 3; cx.setLineDash([12, 9]); cx.lineDashOffset = -tAll * 34; cx.beginPath(); cx.ellipse(u.x, u.y, r, r * 0.5, 0, 0, TAU); cx.stroke(); cx.setLineDash([]); } }
    const mines = [...traps.values()].filter((t) => !t.burn && !t.web); let mi = 0; mines.sort((p, q) => p.y - q.y); const mine = (t) => { const y = t.y - 12 + Math.sin(tAll * 4 + t.ph) * 4; glow(cx, t.x, y, 34, '#ff7a1f', 0.7); cx.fillStyle = '#ff8a3c'; cx.strokeStyle = '#8c2410'; cx.lineWidth = 2.6; cx.beginPath(); cx.arc(t.x, y, 11, 0, TAU); cx.fill(); cx.stroke(); cx.fillStyle = '#ffe08a'; cx.beginPath(); cx.arc(t.x - 3, y - 3, 5, 0, TAU); cx.fill(); cx.fillStyle = '#5a1a10'; cx.fillRect(t.x - 5, y - 1, 3, 4); cx.fillRect(t.x + 2, y - 1, 3, 4); };
    for (const u of L) { while (mi < mines.length && mines[mi].y < u.y) mine(mines[mi++]); drawUnitBody(u); drawStatus(u); } while (mi < mines.length) mine(mines[mi++]);
    F.draw(cx, 'a'); birds();
    const q = Math.max(1, Math.min(1.75, 0.95 / cam.s)); for (const u of L) drawBar(u, q);
    cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
    for (let i = labels.length - 1; i >= 0; i--) { const n = labels[i]; n.t += a; if (n.t > 1) { labels.splice(i, 1); continue; } const s = q * (n.t < 0.12 ? 0.6 + (n.t / 0.12) * 0.4 : 1); cx.globalAlpha = n.t < 0.75 ? 1 : (1 - n.t) / 0.25; cx.font = `800 ${16 * s}px ${SANS}`; const w = cx.measureText(n.text).width + 24 * s, y = n.y - 8 * q - n.t * 8; cx.fillStyle = 'rgba(26,18,20,.88)'; cx.strokeStyle = n.col; cx.lineWidth = 2.2 * s; cx.beginPath(); cx.roundRect(n.x - w / 2, y - 14 * s, w, 27 * s, 8 * s); cx.fill(); cx.stroke(); cx.fillStyle = '#fff'; cx.fillText(n.text, n.x, y + 0.5 * s); cx.globalAlpha = 1; }
    for (let i = nums.length - 1; i >= 0; i--) { const n = nums[i]; n.t += a; if (n.t > 0.95) { nums.splice(i, 1); continue; } const pop = n.t < 0.1 ? 0.5 + (n.t / 0.1) * 0.85 : n.t < 0.2 ? 1.35 - ((n.t - 0.1) / 0.1) * 0.35 : 1, fs = (n.small ? 17 : n.big ? 34 : 25) * q * pop, y = n.y - n.up * q - eo(n.t / 0.5) * 26; cx.globalAlpha = n.t < 0.68 ? 1 : (0.95 - n.t) / 0.27; cx.font = `900 ${fs}px ${SANS}`; cx.lineWidth = fs * 0.27; cx.strokeStyle = n.rim; cx.strokeText(n.text, n.x, y); if (n.big) { cx.lineWidth = fs * 0.1; cx.strokeStyle = '#fff'; cx.strokeText(n.text, n.x, y); } cx.fillStyle = n.col; cx.fillText(n.text, n.x, y); cx.globalAlpha = 1; }
    cx.setTransform(D, 0, 0, D, 0, 0); if (!frame.v || frame.vw !== W || frame.vh !== H) { frame.vw = W; frame.vh = H; frame.v = cx.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.45, W / 2, H * 0.52, Math.hypot(W, H) * 0.6); frame.v.addColorStop(0, 'rgba(20,8,24,0)'); frame.v.addColorStop(1, 'rgba(20,8,24,.42)'); } cx.fillStyle = frame.v; cx.fillRect(0, 0, W, H); drawOrder();
  }
  function tick(now) { if (!running) return; requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; try { frame(dt); } catch (e) { if (!tick.err) { tick.err = 1; console.error(e); } } }
  function wake() { if (document.hidden) running = false; else if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }
  document.addEventListener('visibilitychange', wake); wake();

  /* drag to look around */
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, on: false }; });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && Math.hypot(dx, dy) < 5) return; if (!drag.on) { drag.on = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ } } cam.user = { x: drag.cx - dx / cam.s, y: drag.cy - dy / cam.s, s: (cam.user || cam).s }; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });

  return {
    term, setRoster, setGround(key) { ground = paintGround(key); motes.length = 0; },
    play: startReplay, stop() { play = null; turnU = null; clearFx(); }, setSpeed(v) { speed = v; }, setPaused(v) { paused = v; }, isPaused: () => paused, isPlaying: () => !!(play && !play.done), skip() { if (!play || play.done) return; seek(play.ev.length); }, seek, stepAction,
    pos: () => (play ? { i: play.i, n: play.ev.length, round: play.round, done: play.done } : null),
    live: () => units.map((u) => ({ m: u.m, mood: moodOf(u), hp: u.hp, sh: u.sh, alive: u.alive, hidden: u.hidden, x: u.gx, y: u.gy, sts: [...u.sts].sort((a, b) => stOrder(a) - stOrder(b)).map(([k, e]) => ({ k, n: e.n, b: e.b, left: e.d ? Math.max(1, e.at + e.d - u.tn) : 0 })) })),
    teamHp() { const o = [[0, 0], [0, 0]]; for (const u of units) { if (u.m.pet) continue; o[u.m.team][0] += Math.max(0, u.hp); o[u.m.team][1] += u.m.hpMax; } return o; },
    resetView() { cam.user = null; }, zoom(f) { const c = cam.user || { x: cam.x, y: cam.y, s: cam.s }; cam.user = { x: c.x, y: c.y, s: Math.max(0.25, Math.min(3.2, c.s / f)) }; },
    /** test hook: run one effect by hand, advance without the clock */
    debug: { F, units: () => units, step: (dt) => frame(dt), cam },
  };
}
