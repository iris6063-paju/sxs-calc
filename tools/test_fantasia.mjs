// 환상계단: every floor's monsters (levels, rank, stats) and that each floor can be fought
// node tools/test_fantasia.mjs
import { MAPS } from '../js/gamedata.js';
import { ALL_MOBS, floorFoes, mobStats, mapOf, MOB, heroBase, prepare, monteCarlo } from '../js/engine.js';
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
{ // the same skill (name + icon) covers the same area on every map: Landmine once hit only the chosen grid here, though the
  // game says "in 1 grid of the target grid". Flash Cut (X shape) and Fireball (two versions in the game) do differ
  const by = {}; for (const m of ALL_MOBS) for (const k of m.sk || []) if (k.tg && /^TQ?$/.test(k.tg.t)) (by[k.en + k.ic] ||= new Set()).add(JSON.stringify(k.tg));
  const off = Object.keys(by).filter((k) => by[k].size > 1 && !/^(Flash Cut|Fireball)/.test(k)), mine = MOB.get('3277|0').sk.find((k) => k.en === 'Landmine');
  ok(!off.length && mine.tg.ar === 1, `placed skills cover the same area everywhere${off.length ? ': ' + off.join(', ') : ''}`);
  const b = heroBase(60), P = (x) => monteCarlo({ mode: 'pve', roundCap: 1, teams: [[{ kind: 'hero', uid: 'h', name: 'h', cls: 'Fashi', level: 60, atk: 1, def: b.def, hp: 1e9, spd: mobStats('3277|0', 60).spd * 0.99, skills: [], cell: [10, x] }], [{ kind: 'mob', uid: 'm', key: '3277|0', level: 60, count: 1, cell: [10, 13] }]] }, 5, 3).units[0].taken;
  ok(P(4) > 0 && P(3) === 0, `번개 정령 reaches 9 cells in its first turn: 4 steps, 4 cells, 1 beside the mine (${P(4) > 0}, ${P(3) === 0})`);
}
{ // every monster can be reached and beaten: a hero far too strong for the floor clears all of them
  let won = 0, err = 0;
  for (const m of MAPS) for (let i = 1; i <= m.floors.length; i++) {
    const lv = Math.floor(m.floors[i - 1][0]), h = heroBase(lv), foes = floorFoes(m.id, i).map(mob);
    try { const r = monteCarlo({ mode: 'pve', roundCap: 15, teams: [[{ kind: 'hero', uid: 'h', name: 'h', cls: 'Fashi', level: lv, atk: h.atk * 3000, def: h.def * 3000, hp: h.hp * 3000, spd: h.spd * 3, skills: [10036, 10001].map((id) => ({ id, rank: 3 })), charms: [] }], foes] }, 2); if (r.wins[0] === 2) won++; else console.log('not cleared', m.id, i, r.wins, r.timeouts); if (r.n !== 2 || !Number.isFinite(r.units[0].dmg)) err++; } catch (e) { err++; console.log(m.id, i, e.message); }
  }
  ok(!err && won === n, `an overwhelming hero clears ${won} of ${n} floors, ${err} errors`);
}
// bodies from the game data: normal monsters one cell, elites 2×2, bosses 3×3 (Hieromon carry their own size)
{
  const sz = (key) => prepare({ mode: 'pve', teams: [[{ kind: 'hero', uid: 'h', name: 'h', cls: 'Fashi', level: 40, atk: 1e4, def: 1e4, hp: 1e5, spd: 1e4, skills: [], charms: [] }], [{ kind: 'mob', uid: 'm', key, level: 60, count: 1 }]] }).units[1].sz;
  const got = [[], [], []];
  for (const m of ALL_MOBS) if (m.map && !m.sz && !m.raid && got[m.ty].length < 25) got[m.ty].push(sz(m.k));
  ok(got.every((a, i) => a.length && a.every((s) => s === i + 1)), `bodies: normal 1×1, elite 2×2, boss 3×3 (${got.map((a) => a.length).join(' / ')} checked)`);
}
console.log(bad ? `${bad} FAILED` : 'all 환상계단 tests passed'); process.exit(bad ? 1 : 0);
