// The Power rule of a floor (recommended Power against the character's) and the Power estimate: node tools/test_power.mjs
import { prepare, simulate, monteCarlo, heroBase, floorPower, floorFoes, powerGap, powerEst, MAP } from '../js/engine.js';
import { MAPS } from '../js/gamedata.js';

let bad = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) bad++; };
const near = (a, b, e = 0.001) => Math.abs(a - b) <= e;

// 1) the bands: x = (Power − recommended) / recommended, x -> 1 + v above 0 and 1 / (1 − v) under it, both ways
{
  const g = (p, r = 100, lv = 200) => powerGap(p, r, lv), at = (x) => g(100 * (1 + x));
  ok(near(at(0)[0], 1.2) && near(at(0)[1], 1.2), `equal Power: ×${at(0)[0].toFixed(3)} dealt, ×${at(0)[1].toFixed(3)} taken`);
  ok(near(at(-0.1)[0], 1 / (1 + 0.105)) && near(at(0.1)[0], 1.4), `10% short ×${at(-0.1)[0].toFixed(3)}, 10% over ×${at(0.1)[0].toFixed(3)}`);
  ok(near(at(-0.4)[0], 1 / (1 + 0.825)) && near(at(-0.4)[1], 1.7), `40% short: ×${at(-0.4)[0].toFixed(3)} dealt, ×${at(-0.4)[1].toFixed(3)} taken`);
  ok(near(at(-0.6)[0], 0.5) && near(at(5)[0], 2) && near(at(5)[1], 0.5), 'half or less of the Power: ×0.5 at worst; ×2 at best');
  let mono = true; for (let x = -0.9; x < 1.5; x += 0.01) if (at(x + 0.01)[0] < at(x)[0] - 1e-9 || at(x + 0.01)[1] > at(x)[1] + 1e-9) mono = false;
  ok(mono, 'more Power never deals less or takes more');
  ok(g(50, 100, 10).every((v) => v === 1) && g(0).every((v) => v === 1) && powerGap(5, 0).every((v) => v === 1), 'no rule up to Lv10, without a Power or without a recommended one');
}
// 2) every Fantasia Ascent floor has its recommended Power; it grows with the floors
{
  let n = 0, none = 0; const down = [];
  for (const m of MAPS) for (let f = 1; f <= m.floors.length; f++) { const p = floorPower(m.id, f); n++; if (!(p > 0)) none++; if (f > 1 && p < floorPower(m.id, f - 1)) down.push(m.id + ' ' + f); }
  ok(n === 585 && !none, `${n} floors carry a recommended Power (${none} missing)`);
  ok(down.join() === 'fa1 31,fa1 101', `it falls only where the game data does (${down.join(', ')})`);
  ok(floorPower('fa4', 115) === 11240000 || near(floorPower('fa4', 115) / 11.24e6, 1, 0.005), `Bonded Demon Tower 115: ${(floorPower('fa4', 115) / 1e6).toFixed(2)}M`);
}
// 3) the rule reaches the damage of both sides, the Fantomon goes by its owner, and other modes are untouched
{
  const L = MAP.get('fa4').floors[89][0], b = heroBase(Math.floor(L));
  const hero = (o = {}) => ({ kind: 'hero', uid: 'h', name: 'h', cls: 'Zhanshi', level: Math.floor(L), atk: b.atk, def: b.def * 5, hp: b.hp * 5e3, spd: b.spd, critRate: 0, blockRate: 0, skills: [{ id: 10008, rank: 6 }], cell: [10, 9], ...o });
  const foes = floorFoes('fa4', 90).slice(0, 1).map((u) => ({ kind: 'mob', uid: 'm', ...u, count: 1, cell: [10, 11] }));
  const run = (power, recPower, mode = 'pve') => {
    const P = prepare({ mode, roundCap: 6, recPower, teams: [[hero({ power })], foes] }), out = [0, 0], n = [0, 0];
    for (let s = 1; s <= 30; s++) for (const e of simulate(P, s, true).events) if (e.e === 'hit' && e.k === 0 && e.d > 0) { const t = P.units[e.a].team; out[t] += e.d; n[t]++; }
    return [out[0] / n[0], out[1] / n[1], P];
  };
  const base = run(6e6, 0), low = run(6e6, 1e7), hi = run(2e7, 1e7), g = powerGap(6e6, 1e7, Math.floor(L));
  // the average hit moves a little with the order of the fight, so within 6%
  ok(near(low[0] / base[0] / g[0], 1, 0.06) && near(low[1] / base[1] / g[1], 1, 0.06), `40% short: dealt ×${(low[0] / base[0]).toFixed(3)} (rule ${g[0].toFixed(3)}), taken ×${(low[1] / base[1]).toFixed(3)} (rule ${g[1].toFixed(3)})`);
  ok(hi[0] > base[0] * 1.8 && hi[1] < base[1] * 0.6, `twice the Power: dealt ×${(hi[0] / base[0]).toFixed(2)}, taken ×${(hi[1] / base[1]).toFixed(2)}`);
  ok(base[2].units.every((u) => !u.pg) && low[2].units[0].pg, 'a fight without a recommended Power has no rule');
  // a character whose rank is above the monsters' is not touched
  const P = prepare({ mode: 'pve', roundCap: 6, recPower: 1e7, teams: [[hero({ power: 6e6, rank: 'Legend1' })], foes] }), Q = prepare({ mode: 'pve', roundCap: 6, recPower: 0, teams: [[hero({ power: 6e6, rank: 'Legend1' })], foes] });
  const sum = (R) => simulate(R, 3, true).events.filter((e) => e.e === 'hit').map((e) => e.d).join();
  ok(sum(P) === sum(Q), 'rank above the monsters\': the rule does not apply');
}
// 4) the estimate: grows with the stats and the skills' ranks, and a typed Power replaces it
{
  const b = heroBase(120), h = { kind: 'hero', uid: 'h', cls: 'Zhanshi', level: 120, rank: 'Gold3', ...b, skills: [{ id: 10008, rank: 6 }], charms: [] };
  const p0 = powerEst(h), p1 = powerEst({ ...h, atk: h.atk * 2 }), p2 = powerEst({ ...h, skills: [{ id: 10008, rank: 12 }] }), p3 = powerEst({ ...h, critDmg: 200 });
  ok(p0 > 0 && near(p1 - p0, 2.5 * h.atk, 2) && p2 > p0 && p3 > p0, `estimate ${(p0 / 1e6).toFixed(2)}M; +ATK, skill ranks and Crit DMG raise it`);
  const u = (o) => prepare({ mode: 'pve', recPower: 1, teams: [[{ ...h, ...o }], floorFoes('fa4', 1).map((f, i) => ({ kind: 'mob', uid: 'm' + i, ...f }))] }).units[0].power;
  ok(u({}) === p0 && u({ power: 5250000 }) === 5250000 && u({ power: '' }) === p0, 'a typed Power replaces the estimate, an empty field does not');
}
console.log(bad ? `FAILURES: ${bad}` : 'all Power tests passed');
process.exit(bad ? 1 : 0);
