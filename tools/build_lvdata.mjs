// Builds js/lvdata.js: the values that follow a character's sub-rank family and level.
// Usage: node tools/build_lvdata.mjs <dir> [out-file]
//   <dir> holds purrwikimania.com's assets/rankbases.json, assets/curves.json and the /combat/skills page (skills.html).
// Inputs are only parsed as data (see CREDITS.md).
//
//   RBL     the bases a flat stat is divided by, per rank family (rankbases.json `rows[cid][level]`): the game reads them
//           at the character's shown level (level + Season Level), so 숙련 III at Lv116 uses the Expert table's row 116
//           (Crit 31,431), not its Lv100 value (8,927). Columns: mastery, affinity, crit (= Crit RES / Block / Accuracy /
//           healing), Effect Hit, PlayerSkill / ProSkillDmgReduceScale, physical mastery.
//   SR_CID  sub-rank → rank family (the family whose row at the sub-rank's level cap equals RANK_BASE).
//   LPID    level-curve id per value group and sub-rank (skills page `lpidOf`).
//   CRV     the level curves used by Charms, Techniques and materialized Fantomons (js/petmat.js), per curve id and key, over the levels that family reaches.
//   CHLM    per Charm and key: [value group, multipliers for ranks 1–34] (skills page `lmult` / `lgroup`).
import fs from 'node:fs';
import path from 'node:path';
import { RANK_BASE } from './rankbases.mjs';

const [, , DIR, OUT = 'js/lvdata.js'] = process.argv;
const J = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const dec = (s) => String(s).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x27;|&#39;/g, "'");
const rb = J('rankbases.json'), curves = J('curves.json');
const html = fs.readFileSync(path.join(DIR, 'skills.html'), 'utf8');
const sd = JSON.parse(/<script[^>]*id="skilldata"[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]);
const gd2 = fs.readFileSync(path.join(path.dirname(OUT), 'gamedata2.js'), 'utf8');
const gd1 = fs.readFileSync(path.join(path.dirname(OUT), 'gamedata.js'), 'utf8');
const log = (...a) => console.log(...a);

/* ── rank families ── */
const C = rb.cols, ci = (k) => C.indexOf(k);
const SUBS = Object.keys(RANK_BASE);
const SR_CID = {};
for (const sr of SUBS) {
  const v = RANK_BASE[sr], L = v[4];
  const cid = Object.keys(rb.rows).find((c) => { const r = rb.rows[c][L]; return r && r[ci('BaseElementMaster')] === v[0] && r[ci('BaseCritRatePercentValue')] === v[2] && r[ci('BaseEffectRate')] === v[3]; });
  if (!cid) throw new Error('no family for ' + sr);
  SR_CID[sr] = +cid;
}
// the columns the engine needs, and checks that the rest repeat them (the stat-conversion page: one column per group)
const SAME = [['BaseElementResistance', 'BaseElementMaster'], ['BaseKongFuResistance', 'BaseKongFuMaster'], ['BaseCritAvoidPercentValue', 'BaseCritRatePercentValue'],
  ['BaseBlockPercentValue', 'BaseCritRatePercentValue'], ['BaseBlockAvoidPercentValue', 'BaseCritRatePercentValue'], ['BaseElementReduce', 'BaseElementAdd'],
  ['BaseEffectDodge', 'BaseEffectRate'], ['BaseCureAdd', 'BaseCritRatePercentValue'], ['BaseBeCureAdd', 'BaseCritRatePercentValue']];
const COLS = ['BaseElementMaster', 'BaseElementAdd', 'BaseCritRatePercentValue', 'BaseEffectRate', 'PlayerSkillDmgReduceScale', 'ProSkillDmgReduceScale', 'BaseKongFuMaster'];
const capOf = (sr) => RANK_BASE[sr][4];
const prevCap = (sr) => { const i = SUBS.indexOf(sr); return i > 0 ? capOf(SUBS[i - 1]) : 0; };
const famLo = {}; for (const sr of SUBS) { const c = SR_CID[sr]; famLo[c] = Math.min(famLo[c] ?? 1e9, prevCap(sr) + 1); }
const RBL = {};
for (const [cid, rows] of Object.entries(rb.rows)) {
  if (famLo[cid] == null) continue;
  const lvs = Object.keys(rows).map(Number), hi = Math.max(...lvs), lo = famLo[cid];
  const o = { s: lo };
  for (const k of COLS) o[k] = [];
  for (let L = lo; L <= hi; L++) {
    const r = rows[L]; if (!r) throw new Error(`family ${cid} has no row ${L}`);
    for (const [a, b] of SAME) if (r[ci(a)] !== r[ci(b)]) log(`family ${cid} Lv${L}: ${a} ${r[ci(a)]} ≠ ${b} ${r[ci(b)]}`);
    COLS.forEach((k) => o[k].push(r[ci(k)]));
  }
  // drop the physical column where it repeats mastery, and constant sdr columns
  if (o.BaseKongFuMaster.every((x, i) => x === o.BaseElementMaster[i])) delete o.BaseKongFuMaster;
  for (const k of ['PlayerSkillDmgReduceScale', 'ProSkillDmgReduceScale']) if (o[k].every((x) => x === o[k][0])) o[k] = o[k][0];
  RBL[cid] = o;
  log(`family ${cid}: Lv${lo}-${hi}${o.BaseKongFuMaster ? ' (own physical base)' : ''}`);
}

/* ── level curves for Charms and Techniques ── */
const CHARM_IDS = new Set(JSON.parse(/export const CHARMS = (\[.*?\]);\n/s.exec(gd2)[1]).map((c) => c.id));
const CHLM = {}, need = {}; // need[g] = Set(curve keys)
const want = (g, k) => (need[g] = need[g] || new Set()).add(k);
for (const m of html.matchAll(/<article class="skill" id="skill-(\d+)"([^>]*)>/g)) {
  const id = +m[1]; if (!CHARM_IDS.has(id)) continue;
  const ds = /data-skill="([^"]*)"/.exec(m[2]); if (!ds) continue;
  const d = JSON.parse(dec(ds[1])); const keys = Object.keys((d.lmult || {})['1'] || {}); if (!keys.length) continue;
  const o = {};
  for (const k of keys) {
    const g = d.lgroup[k], ck = (d.lkey || {})[k] || k.replace(/^ST:/, '');
    o[k] = [g, ck, d.ranks.map((r) => +(((d.lmult[r] || {})[k] || 0)).toFixed(6))];
    want(g, ck);
  }
  CHLM[id] = o;
}
// the Techniques' fixed DMG / heal / shield parts follow SkillFixedAttack1 of their group (gamedata FLAT / FLAT2)
const FLATG = [...new Set([...Object.keys(JSON.parse(/export const FLAT = (\{.*?\});/.exec(gd1)[1])), ...Object.keys(JSON.parse(/export const FLAT2 = (\{.*?\});/.exec(gd2)[1]))])];
for (const g of FLATG) want(g, 'SkillFixedAttack1');
// a materialized Fantomon's fixed stats follow its group's MaxHp / Attack / Defence / Speed curves (js/petmat.js)
const pm = path.join(path.dirname(OUT), 'petmat.js');
if (fs.existsSync(pm)) {
  const src = fs.readFileSync(pm, 'utf8'), keys = JSON.parse(/PET_MAT_KEYS = (\[.*?\]);/.exec(src)[1]), pets = JSON.parse(/PET_MAT = (\{.*\});/.exec(src)[1]);
  for (const p of Object.values(pets)) for (const k of keys) want(p.g, k);
  const sf = /PET_SUPF = (\{.*\});/.exec(src);
  if (sf) for (const o of Object.values(JSON.parse(sf[1]))) for (const [k, v] of Object.entries(o)) want(v.g, k);
}
const LPID = {}, CRV = {};
for (const [g, keys] of Object.entries(need)) {
  const lp = sd.lpidOf[g]; if (!lp) { log('no curve ids for group', g); continue; }
  LPID[g] = SUBS.map((sr) => lp[sr] || 0);
  // each curve id: the levels its sub-ranks reach (from the first sub-rank's floor to its family's last base row)
  const span = {};
  for (const sr of SUBS) { const id = lp[sr]; if (!id) continue; const fam = RBL[SR_CID[sr]]; const hi = fam.s + fam.BaseElementMaster.length - 1; const s = span[id] || [1e9, 0]; span[id] = [Math.min(s[0], prevCap(sr) + 1), Math.max(s[1], hi)]; }
  for (const [id, [lo, hi]] of Object.entries(span)) {
    const cv = curves[id]; if (!cv) { log('missing curve', id); continue; }
    const top = Math.max(...Object.keys(cv).map(Number));
    const e = (CRV[id] = CRV[id] || { s: lo, sh: [], k: {} });
    for (const k of keys) {
      if (e.k[k]) continue;
      const out = []; let last = 0;
      for (let L = lo; L <= Math.min(hi, top); L++) { const r = cv[L]; const v = r && r[k] != null ? r[k] : last; out.push(v); last = v; }
      if (!out.some((x) => x)) continue;
      // most keys of one curve are the same shape times a constant: keep each shape once (within 0.2%)
      const im = out.reduce((b, x, i) => (Math.abs(x) > Math.abs(out[b]) ? i : b), 0);
      let si = e.sh.findIndex((w) => w.length === out.length && w[im] && out.every((x, i) => Math.abs((w[i] * out[im]) / w[im] - x) <= Math.max(1, Math.abs(x) * 0.002)));
      if (si < 0) { e.sh.push(out); si = e.sh.length - 1; }
      e.k[k] = [si, +(out[im] / e.sh[si][im]).toPrecision(7)];
    }
  }
}

const body = `// generated by tools/build_lvdata.mjs — bases and level curves by sub-rank family (purrwikimania.com data)
export const SR_CID = ${JSON.stringify(SR_CID)};
export const RBL = ${JSON.stringify(RBL)};
export const LPID = ${JSON.stringify(LPID)};
export const CRV = ${JSON.stringify(CRV)};
export const CHLM = ${JSON.stringify(CHLM)};
`;
fs.writeFileSync(OUT, body);
log('wrote', OUT, (body.length / 1024).toFixed(1) + ' KB', 'charms', Object.keys(CHLM).length, 'curves', Object.keys(CRV).length);
