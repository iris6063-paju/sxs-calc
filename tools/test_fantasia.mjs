// 환상계단: every floor's monsters (levels, rank, stats) and that each floor can be fought
// node tools/test_fantasia.mjs
import { MAPS } from '../js/gamedata.js';
import { floorFoes, mobStats, mapOf, MOB, heroBase, prepare, monteCarlo, floorPower } from '../js/engine.js';
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const n = MAPS.reduce((v, m) => v + m.floors.length, 0), mob = (u) => ({ kind: 'mob', uid: u.key + u.level, ...u });
ok(n === 585, `${n} floors`);
{ // floors with monsters one level under the floor (enemy data: 35 floors, 56 entries)
  const mix = MAPS.map((m) => m.floors.filter((f, i) => new Set(floorFoes(m.id, i + 1).map((u) => u.level)).size > 1).length);
  ok(mix.join() === '3,8,10,14', `mixed-level floors ${mix.join(' + ')}`);
  const f = floorFoes('fa1', 71).map((u) => `${u.key}x${u.count}@${u.level}`).join(' ');
  ok(f === '3206|0x2@38.1 3206|0x7@37.1 3218|0x6@37.1', `달안개 숲 71층: ${f}`);
}
{ // nobody lost: the same head count as the enemy data's rows
  const off = MAPS.flatMap((m) => m.floors.filter((f, i) => f.reduce((v, x, k) => v + (k && k % 2 === 0 ? x : 0), 0) !== floorFoes(m.id, i + 1).reduce((v, u) => v + u.count, 0)));
  ok(!off.length, 'every floor keeps its head count');
}
{ // stats as the game's own formula gives them (level rows blended, × the monster's multiplier, truncated)
  const u = floorFoes('fa2', 9)[1], s = mobStats(u.key, u.level, u.sr);
  ok(u.level === 41.6 && Math.abs(s.hp - 9063) <= 2, `수수께끼 심연 9층 Lv${u.level} HP ${s.hp} (game 9,063)`);
}
{ // 올빼미 stands on two maps: the floor's own rank counts
  const a = floorFoes('fa1', 71).find((u) => u.key === '3218|0'), b = floorFoes('fa2', 4).find((u) => u.key === '3218|0'), o = MOB.get('3218|0');
  ok(mapOf(o, a.sr).sr === 'Blackiron1' && mapOf(o, b.sr).sr === 'Bronze1', '올빼미: 견습 I on 달안개 숲, 정예 I on 수수께끼 심연');
  const P = prepare({ mode: 'pve', roundCap: 15, teams: [[{ kind: 'hero', uid: 'h', name: 'h', cls: 'Fashi', level: 40, atk: 1e4, def: 1e4, hp: 1e5, spd: 1e4, skills: [{ id: 10036, rank: 3 }], charms: [] }], [mob({ ...b, count: 1 })]] });
  ok(P.units.find((u) => u.key === '3218|0').rk === 'Bronze', 'and in the fight');
}
{ // every monster can be reached and beaten: a hero far too strong for the floor clears all of them
  let won = 0, err = 0;
  for (const m of MAPS) for (let i = 1; i <= m.floors.length; i++) {
    const lv = Math.floor(m.floors[i - 1][0]), h = heroBase(lv), foes = floorFoes(m.id, i).map(mob);
    try { const r = monteCarlo({ mode: 'pve', roundCap: 15, teams: [[{ kind: 'hero', uid: 'h', name: 'h', cls: 'Fashi', level: lv, atk: h.atk * 3000, def: h.def * 3000, hp: h.hp * 3000, spd: h.spd * 3, skills: [10036, 10001].map((id) => ({ id, rank: 3 })), charms: [] }], foes] }, 2); if (r.wins[0] === 2) won++; else console.log('not cleared', m.id, i, r.wins, r.timeouts); if (r.n !== 2 || !Number.isFinite(r.units[0].dmg)) err++; } catch (e) { err++; console.log(m.id, i, e.message); }
  }
  ok(!err && won === n, `an overwhelming hero clears ${won} of ${n} floors, ${err} errors`);
}
// the recommended Power is shown beside each floor; it does not change the damage
{
  let n = 0, none = 0; const down = [];
  for (const m of MAPS) for (let f = 1; f <= m.floors.length; f++) { const p = floorPower(m.id, f); n++; if (!(p > 0)) none++; if (f > 1 && p < floorPower(m.id, f - 1)) down.push(m.id + ' ' + f); }
  ok(n === 585 && !none && down.join() === 'fa1 31,fa1 101', `${n} floors carry a recommended Power; it falls only where the game data does (${down.join(', ')})`);
}
console.log(bad ? `${bad} FAILED` : 'all 환상계단 tests passed'); process.exit(bad ? 1 : 0);
