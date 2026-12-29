// Builds js/mobkits.js: the real numbers of ordinary monsters' skills and passives (game data).
// Usage: node tools/build_mobkits.mjs <dir with odyssey_data.json, mirage_data.json, duel.json> [out-file]
//   The files are purrwikimania.com's simulator data (/assets/odyssey/data.json, /assets/mirage/data.json,
//   /assets/duel.json; only parsed as data, see CREDITS.md). Monster skills do not change with the skill's rank there.
//
//   MOB_REAL[monster id][skill name] = [coefficient per hit (×ATK), cooldown, ready at battle start (0/1)]
//   MOB_FXR[skill id] = { cd, open, c?, fx? }  skills without direct damage (tools/mobskills.mjs): cooldown, the
//     coefficient of what they set off (counter, trap, burst) and the sizes that replace the estimates
//   MOB_PVR[passive id] = { ... }              passives (tools/passives.mjs): coefficients and sizes
// Monsters missing from the files keep the assumed coefficients (engine MOB_HIT).
import fs from 'node:fs';
import path from 'node:path';
import { MOB_SKILL } from './mobskills.mjs';

const [, , DIR, OUT = 'js/mobkits.js'] = process.argv;
const J = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const O = J('odyssey_data.json'), M = J('mirage_data.json'), D = J('duel.json');
const MON = { ...M.monsters, ...O.monsters }, ST = { ...D.statuses, ...M.statuses, ...O.statuses }, TR = { ...D.trig, ...M.trig, ...O.trig };
const { ALL_MOBS } = await import('../js/engine.js');
const r5 = (x) => +x.toFixed(5), pc = (x) => r5(x / 100);
const row = (s) => (s.r && s.r['1']) || {};
const prop = (id, k) => { const p = ST[id] && ST[id].props && ST[id].props['1'] && ST[id].props['1'][k]; if (!p) throw new Error(`status ${id}: no ${k}`); return pc(p.v); };
const trig = (id, k = 'SkillAttack1') => { const t = TR[id], v = t && t.r && t.r['1'] && t.r['1'][k]; if (!(v > 0)) throw new Error(`trigger ${id}: no ${k}`); return pc(v); };

const byMon = {}, SK = {};
for (const m of Object.values(MON)) { byMon[m.monster] = byMon[m.monster] || m; for (const s of m.skills) SK[s.id] = s; }

/* damage skills */
const REAL = {}, miss = [];
for (const mob of ALL_MOBS) {
  if (mob.kit) continue;
  const id = mob.k.split('|')[0], src = byMon[id];
  if (!src) { miss.push(mob.k); continue; }
  const o = (REAL[id] = REAL[id] || {});
  mob.sk.forEach((s, i) => {
    if (!s.tg || o[s.en]) return;
    // the same skill under a newer name keeps its place in the list
    const q = src.skills.find((x) => x.name === s.en) || (src.skills.length === mob.sk.length && !mob.sk.some((x) => x.en === src.skills[i].name) ? src.skills[i] : null);
    if (!q) return; // our stand-in 「Attack」 of a monster without a damage skill
    const hits = (q.ec.hits || []).filter((h) => /^SkillAttack[12]$/.test(h.prop) && row(q)[h.prop] > 0), n = s.hits || 1;
    let c;
    if (hits.length) {
      const total = hits.reduce((a, h) => a + row(q)[h.prop], 0);
      // more hits than the text says = one hit per cell of a path: each enemy takes one
      c = hits.length > n ? total / hits.length : total / n;
    } else {
      // a trap / pool: the coefficient of the skill its ground status sets off
      const g = (q.ec.hits || []).map((h) => h.summon && h.summon.gridStatuses && h.summon.gridStatuses[0]).find(Boolean);
      const t = g && ST[g] && ((ST[g].moveNear && ST[g].moveNear.skills[0]) || (ST[g].onEnd && ST[g].onEnd[0]));
      // a pull whose DMG has no coefficient in the data deals none (as the Mecha's Void Singularity)
      c = t ? trig(t.skill) * 100 : 0; if (!t) miss.push(`${mob.k} ${s.en} (no coefficient: no DMG)`);
    }
    o[s.en] = [pc(c), Math.round(row(q).CD || 0), q.ec.resetCdAtStart ? 1 : 0];
  });
}

/* skills without direct damage */
const KEY = { AttackScale: 'atkUp', DefenceScale: 'defUp', SpeedScale: 'spdUp', BlockPercent: 'blockUp', CritRatePercent: 'critUp', DodgePercent: 'dodgeUp', BlockAvoidPercent: 'accUp' };
const COEF = { 14042: 16170, 14187: 17630, 14133: 17080, 14380: 56010, 14462: 56760, 14082: 16530, 14128: 17010, 14343: 15610, 14264: 18460, 14873: 59820 }; // skill id → the trigger skill that deals its damage
const FXR = {};
for (const [id, [, , spec]] of Object.entries(MOB_SKILL)) {
  const q = SK[id]; if (!q) continue;
  const o = (FXR[id] = { cd: Math.round(row(q).CD || 0) }), fx = {};
  if (q.ec.resetCdAtStart) o.open = 1;
  if (COEF[id]) o.c = trig(COEF[id]);
  const sts = (q.ec.hits || []).flatMap((h) => h.on.map((x) => ST[x.status])).filter(Boolean);
  const st = [];
  for (const s of sts) {
    const p = (s.props && s.props['1']) || {};
    for (const [k, key] of Object.entries(KEY)) if (p[k]) st.push(p[k].v < 0 ? ['abreak', pc(-p[k].v)] : [key, pc(p[k].v)]);
    if (p.StatusDmgAddPer && s.stack) st.push(['boon', pc(p.StatusDmgAddPer.v), s.maxStack]);
    if (p.ShieldByTargetHp) { fx.v = pc(p.ShieldByTargetHp.v); fx.tv = 1; }
    if (p.ShieldByConvertedCurHp) fx.v = pc(p.ShieldByConvertedCurHp.v);
    if (s.dur > 0 && spec.t) fx.t = s.dur;
  }
  if (spec.k === 'voidShield') { const a = st.find(([k]) => k === 'atkUp'); if (a) fx.atk = a[1]; }
  else if (st.length && (spec.k === 'buff' || spec.k === 'heal' || spec.k === 'rage')) fx.st = [...(spec.st || []).filter(([k]) => k === 'immob' || k === 'blockCtr'), ...st];
  if (row(q).SkillCureByHp && spec.k === 'heal') fx.v = pc(row(q).SkillCureByHp);
  if (spec.k === 'hot') fx.v = trig(56180, 'SkillCureByHp');
  if (Object.keys(fx).length) o.fx = fx;
}

/* passives: field ← the trigger skill's coefficient or the status size in the data */
const PVR = {
  15014: { c: trig(17200) }, 15034: { c: trig(17940) }, 15048: { c: trig(18880) }, 15094: { c: trig(59090) }, 15123: { c: trig(62460) }, // counters
  15050: { c: trig(18950), rate: 0.25 }, 15054: { c: trig(56030) }, 15075: { c: trig(56840) }, 15117: { c: trig(62110) },
  15045: { v: trig(18860, 'SkillCureByHp') }, 15055: { v: trig(56140, 'SkillCureByHp') },
  15052: { v: prop(24131, 'AttackScale') },
  15057: { def: prop(24341, 'DefenceScale'), block: prop(24341, 'BlockPercent'), dmg: prop(24341, 'StatusDmgAddPer') },
  15077: { v: prop(24412, 'StatusIgnoreDefence') },
  15086: { v: -prop(24483, 'StatusDmgAddPer') },
  15097: { atk: prop(24556, 'AttackScale'), def: -prop(24556, 'DefenceScale'), dmg: 0 },
  15105: { v: prop(24499, 'StatusDmgReducePer') },
  15151: { stk: prop(24752, 'StatusDmgReducePer') }, // each stack: DMG dealt and DMG RES
};
{ const h = Object.values(MON).flatMap((m) => m.passives).find((p) => p.id === 15050).passive.find((x) => x.kind === 'hit'); PVR[15050].rate = r5(h.rate); }

fs.writeFileSync(OUT, `// generated by tools/build_mobkits.mjs — ordinary monsters' real skill and passive numbers (purrwikimania.com simulator data)
export const MOB_REAL = ${JSON.stringify(REAL)};
export const MOB_FXR = ${JSON.stringify(FXR)};
export const MOB_PVR = ${JSON.stringify(PVR)};
`);
console.log('monsters', Object.keys(REAL).length, 'skills', Object.values(REAL).reduce((a, o) => a + Object.keys(o).length, 0), 'support skills', Object.keys(FXR).length, 'passives', Object.keys(PVR).length);
console.log('not in the data:', miss.join(', ') || 'none');
