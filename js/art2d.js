// Unit pictures of the 2D arena (assets/sprites2d: baked by tools/bake_sprites.mjs and tools/hero2d.py).
// Pictures load on demand; a unit whose picture is missing falls back to the drawn sticker of sprites.js.
import { drawMob, drawPet, mobArtSlug, mobPalette, petArtSlug, petPalette } from './sprites.js';

const BASE = new URL('../assets/sprites2d/', import.meta.url);
const BOSS_RE = [[/Storm Griffin/i, 'boss_griffin'], [/Flamoenix|Phoenix/i, 'boss_phoenix'], [/Yamata no Orochi/i, 'boss_orochi'], [/Primordial Loong/i, 'boss_loong'], [/Galactic Mecha/i, 'boss_mecha'], [/Yoldra/i, 'boss_yoldra'], [/Chaos Tyrant/i, 'boss_tyrant']];
const SUM_HUE = { golem: 32, plant: 104, wolf: 14, frog: 188, relic: 44, doll: 268 };
/** class → SD design (the same grouping as assets/sheets/manifest.json) is passed in by the stage */
let index = null; const imgs = new Map(), sprites = new Map();
export const loadIndex = () => fetch(new URL('index.json', BASE)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((j) => { index = j; });
function img(id) { let e = imgs.get(id); if (!e) { e = new Image(); e.decoding = 'async'; e.src = new URL(id + '.webp', BASE).href; imgs.set(id, e); } return e.complete && e.naturalWidth ? e : null; }
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* head circle [x, y, r] as a share of the picture (portraits of the turn order bar) */
const HEAD = { hero_warrior: [0.52, 0.28, 0.25], hero_mage: [0.51, 0.35, 0.25], hero_knight: [0.54, 0.28, 0.25], hero_duelist: [0.6, 0.37, 0.24], hero_sorcerer: [0.54, 0.32, 0.25], hero_sage: [0.43, 0.29, 0.25] };
/* heroes whose picture already looks to the right */
const RIGHT = new Set(['hero_duelist']);

/** picture + foot point of one unit; variants (white flash, gray, frozen) are painted once and kept */
class Sprite {
  constructor(key, id, tint, fallback) { this.key = key; this.id = id; this.tint = tint; this.fallback = fallback; this.base = null; this.v = {}; this.right = RIGHT.has(id); }
  ready() {
    if (this.base) return true;
    const m = this.id && index && index[this.id];
    if (index && !m) { const c = cvs(256, 256); this.fallback(c.getContext('2d'), 256, 256); this.set(c, 128, 246); this.soft = 1; return true; } // art atlas may still be loading: see refresh()
    if (!m) return false; const im = img(this.id); if (!im) return false;
    const c = cvs(m.w, m.h), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    if (this.tint) { x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.34; x.fillStyle = this.tint; x.fillRect(0, 0, m.w, m.h); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0); }
    this.set(c, m.fx, m.fy); return true;
  }
  set(c, fx, fy) { this.base = c; this.w = c.width; this.h = c.height; this.fx = fx; this.fy = fy; this.v = {}; }
  refresh() { if (this.soft) { this.base = null; this.soft = 0; } }
  /** flat silhouette in one colour ('#fff'), or 'gray' */
  variant(col) {
    let c = this.v[col]; if (c) return c; c = cvs(this.w, this.h); const x = c.getContext('2d'); x.drawImage(this.base, 0, 0);
    if (col === 'gray') { x.globalCompositeOperation = 'saturation'; x.fillStyle = '#777'; x.fillRect(0, 0, this.w, this.h); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#8d8a92'; x.fillRect(0, 0, this.w, this.h); x.globalCompositeOperation = 'destination-in'; x.drawImage(this.base, 0, 0); } else { x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, this.w, this.h); }
    this.v[col] = c; return c;
  }
  /** round portrait */
  portrait() {
    if (this.v.por) return this.v.por; const c = cvs(96, 96), x = c.getContext('2d'), h = HEAD[this.id];
    x.beginPath(); x.arc(48, 48, 48, 0, 7); x.clip(); x.imageSmoothingQuality = 'high';
    if (h) { const s = h[2] * this.h * 2; x.drawImage(this.base, h[0] * this.w - s / 2, h[1] * this.h - s / 2, s, s, 0, 0, 96, 96); } else { const s = Math.max(this.w * 0.78, this.h * 0.62); x.drawImage(this.base, this.fx - s / 2, this.h * 0.32 - s / 2, s, s, 0, 0, 96, 96); }
    this.v.por = c; return c;
  }
}
/** m: roster entry; info: { design, mob, pet } → shared Sprite */
export function spriteFor(m, info) {
  let key, id = null, tint = null, fb = () => {};
  if (m.kind === 'hero') { id = info.design ? 'hero_' + info.design : null; key = id || 'hero?'; fb = (c, w, h) => drawMob(c, w, h, { en: 'hero', ty: 0, art: 'knight', hue: 210 }); }
  else if (m.kind === 'pet' && info.pet) { const p = info.pet; id = 'mob_' + petArtSlug(p); tint = petPalette(p)[1]; key = 'pet' + m.petId; fb = (c, w, h) => drawPet(c, w, h, p); }
  else {
    const md = m.kind === 'summon' ? { ty: 0, en: m.name, art: m.art, hue: SUM_HUE[m.art] != null ? SUM_HUE[m.art] : 200 } : info.mob || { ty: 0, en: m.name };
    const b = BOSS_RE.find(([re]) => re.test(md.en)); id = b ? b[1] : 'mob_' + mobArtSlug(md); tint = b ? null : mobPalette(md)[1]; key = m.kind === 'summon' ? 'sum' + m.art : 'm' + m.key; fb = (c, w, h) => drawMob(c, w, h, md);
  }
  let s = sprites.get(key); if (!s) { s = new Sprite(key, id, tint, fb); sprites.set(key, s); }
  if (id) img(id); return s;
}
export function refreshFallbacks() { for (const s of sprites.values()) s.refresh(); }
