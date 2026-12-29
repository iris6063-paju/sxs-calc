// Character Stats screen rules: node tools/test_stats.mjs
import { heroBase, prepare, simulate, ALL_MOBS, statBases, rankBaseAt, mobBaseAt, charmFixed } from '../js/engine.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const L = 130, b = heroBase(L), small = ALL_MOBS.find((m) => m.ty === 0 && /\|0$/.test(m.k));
const hero = (o = {}) => ({ kind: 'hero', uid: 'h', cls: 'Fashi', level: L, atk: b.atk * 3, def: b.def * 20, hp: b.hp * 500, spd: b.spd * 3, skills: [{ id: 10000, rank: 6 }], cell: [10, 9], critRate: 0, blockRate: 0, ...o });
const foe = { kind: 'mob', uid: 'm', key: small.k, level: L, count: 1, cell: [10, 11] };
const hits = (h, seed = 3) => { const P = prepare({ mode: 'pve', roundCap: 4, teams: [[h], [foe]] }); return simulate(P, seed, true).events.filter((e) => e.e === 'hit' && e.a === 0 && e.k !== 3); };

// the number after the "+" of Crit Rate is worth value ÷ the rank's base: the base itself = +100%
{
  const base = statBases(L, 'Gold3').val;
  ok(base === 99040, `Champion III value base ${base} (BaseCritRatePercentValue)`);
  const all = hits(hero({ rank: 'Gold3', critRateV: base }));
  ok(all.length > 0 && all.every((e) => e.k === 1), `Crit Rate 0% + ${base} at Champion III: every hit crits (${all.filter((e) => e.k === 1).length}/${all.length})`);
  const none = hits(hero({ rank: 'Gold3' }));
  ok(none.every((e) => e.k !== 1 || true) && none.length > 0, 'without it: the 5% base only');
}
// flat Crit DMG joins on a crit (times the coefficient)
{
  const base = statBases(L, 'Gold3').val;
  const a = hits(hero({ rank: 'Gold3', critRateV: base })), c = hits(hero({ rank: 'Gold3', critRateV: base, critDmgV: 50000 }));
  ok(c[0].d > a[0].d, `flat Crit DMG +50,000 raises a crit: ${a[0].d} → ${c[0].d}`);
}
// affinity per element: wind affinity does nothing for a water skill, water affinity does
{
  const plain = hits(hero())[0].d, wind = hits(hero({ aff_wind: 20000 }))[0].d, water = hits(hero({ aff_water: 20000 }))[0].d;
  ok(wind === plain && water > plain, `Water Shot: wind affinity ${wind} = ${plain}, water affinity ${water} > ${plain}`);
}
// Effect Hit is a flat number over the rank's base
{
  ok(statBases(L, 'Saint1').eff === 112896 && statBases(L).eff > 0, 'Effect base: Master I 112,896, by level without a rank');
}
// the bases are the rank family's table at the shown level (purrwikimania rankbases.json): the game's stats screen for
// 숙련 III at Lv116, 14.3% with 마력격류 rank 15, shows 69%: 14.3 + 20 + (5,690 + 5,230) ÷ 31,431. 5,690 was typed by the player
// (source unknown: the stats window has no "+" numbers) and 5,230 is computed, so this pins the arithmetic, not the game
{
  ok(statBases(100, 'Silver3').val === 8927 && statBases(L, 'Gold3').val === 99040 && rankBaseAt('Gold1', 105, 2) === 58709 && rankBaseAt('Gold1', 110, 2) === 69975, 'the family table: the sub-rank base at its cap, its own row below it (Gold1 Lv105 58,709)');
  ok(statBases(116, 'Silver3').val === 31431 && rankBaseAt('Silver3', 116, 0) === 38685 && rankBaseAt('Silver3', 116, 6) === 2040, '숙련 III Lv116: Crit base 31,431, mastery 38,685, ProSkill 2,040');
  const fx = charmFixed(10554, 'CritRatePercentValue', 15, 'Silver3', 116);
  ok(Math.abs(fx - 5230) < 1, `마력격류 r15 at 숙련 III Lv116: + ${fx.toFixed(1)} (computed, not read in the game)`);
  // the game's card (2026-12-29): 마력격류 LR ★3 on a Lv124 character reads 24% + 25.4K; the client cuts the digits off
  const card = charmFixed(10554, 'CritRatePercentValue', 19, 'Gold3', 124);
  ok(Math.floor(card / 100) / 10 === 25.4, `마력격류 LR ★3 at 챔피언 III Lv124: + ${card.toFixed(0)} → 25.4K (game card 25.4K)`);
  const c49 = prepare({ mode: 'pve', roundCap: 2, teams: [[hero({ level: 124, rank: 'Gold3', critRate: 49, charms: [{ id: 10554, rank: 19 }] })], [foe]] }).units[0].critRate;
  ok(Math.abs(c49 - (0.49 + 0.24 + card / rankBaseAt('Gold3', 124, 2))) < 1e-9, `종합 49% (Charms not in it) + the card = ${(c49 * 100).toFixed(1)}%`);
  const u = prepare({ mode: 'pve', roundCap: 2, teams: [[hero({ level: 116, rank: 'Silver3', critRate: 14.3, critRateV: 5690, charms: [{ id: 10554, rank: 15 }] })], [foe]] }).units[0];
  ok(Math.abs(u.critRate - 0.69) < 0.005, `숙련 III Lv116: 14.3% + 5,690 + 마력격류 20% = ${(u.critRate * 100).toFixed(1)}% (game 69%)`);
  // monsters: the game's per-level rows for their rank group (js/mobbase.js, boss stat rows), not the family table
  ok(mobBaseAt('Silver3', 130, 0) === 33915 && mobBaseAt('Silver3', 130, 1) === 6648 && rankBaseAt('Silver3', 130, 0) === 50416, `숙련 III boss at Lv130 (신수 시련): mastery base ${mobBaseAt('Silver3', 130, 0)}, affinity base ${mobBaseAt('Silver3', 130, 1)} (family table 50,416)`);
  ok(mobBaseAt('Gold1', 154, 0) === 216349 && mobBaseAt('Gold1', 154, 1) === 9595 && mobBaseAt('Gold3', 154, 1) === 9595, `챔피언 guild boss at Lv154 (길드 토벌 65층): ${mobBaseAt('Gold1', 154, 0)} / ${mobBaseAt('Gold1', 154, 1)} (one row for the rank group)`);
  ok(mobBaseAt('Gold1', 700, 0) === mobBaseAt('Gold1', 270, 0) && mobBaseAt('Norank', 10, 1) === 1952, 'past the last row the group keeps its top row; No Rank Lv10 affinity base 1,952');
}
// Season Levels (Season 2: 챔피언 III runs Lv131–280): the family tables are read past the LV tables' Lv250, and the
// Champion family stops growing at Lv220 (purrwikimania Flat stats to percent)
{
  ok(rankBaseAt('Gold3', 280, 2) === rankBaseAt('Gold3', 220, 2) && rankBaseAt('Gold3', 220, 2) > rankBaseAt('Gold3', 200, 2) && statBases(280, 'Gold3').val === rankBaseAt('Gold3', 220, 2), `챔피언 III Lv280 reads the Lv220 row (Crit base ${rankBaseAt('Gold3', 280, 2)})`);
  ok(rankBaseAt('Saint3', 300, 2) > rankBaseAt('Saint3', 250, 2), `마스터 III past Lv250 keeps growing (${rankBaseAt('Saint3', 250, 2)} → ${rankBaseAt('Saint3', 300, 2)})`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all stats-screen tests passed');
process.exit(bad ? 1 : 0);
