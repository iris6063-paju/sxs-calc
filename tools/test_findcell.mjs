// Starting-cell search (js/findcell.js): node tools/test_findcell.mjs
import { CELLS, findCells, better, measure, score, placed } from '../js/findcell.js';
import { heroBase, monteCarlo, roster, ALL_MOBS } from '../js/engine.js';

let bad = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) bad++; };
const L = 60, b = heroBase(L), boar = ALL_MOBS.find((m) => m.en === 'Boar');
const hero = (uid, cell, o = {}) => ({ kind: 'hero', uid, name: uid, cls: 'Huimiezhe', level: L, atk: b.atk * 10, def: b.def * 3, hp: b.hp * 3, spd: b.spd, skills: [{ id: 10036, rank: 6 }], cell, ...o });
const setup = (heroes, count = 5) => ({ mode: 'pve', roundCap: 15, mobCoef: 1, pvEst: true, teams: [heroes, [{ kind: 'mob', uid: 'm', key: boar.k, level: L, count }]] });
const at = (s, uid) => s.teams[0].find((u) => u.uid === uid).cell;
const M = (win, o = {}) => ({ n: 600, win, hpA: 0.5, hpB: 0.5, boss: null, rounds: 5, ...o });

// 1) the cells: our whole box, and the engine puts a character exactly there
{
  let off = 0; for (const c of CELLS) { const u = roster(placed(setup([hero('a')]), new Map([['a', c]]))).find((x) => x.ref === 'a'); if (u.x !== c[0] || u.y !== c[1]) off++; }
  ok(CELLS.length === 91 && new Set(CELLS.map(String)).size === 91 && !off, `${CELLS.length} cells, every one can be stood on (${off} off)`);
}
// 2) a made-up fight with a known best cell: found alone and by two characters, without two of them on one cell
{
  const noise = (seed, c) => ((Math.sin(seed * 12.9898 + c[0] * 78.233 + c[1] * 37.719) * 43758.5453) % 1) * 0.1;
  const hill = (c, t) => Math.max(0, 0.9 - 0.12 * (Math.abs(c[0] - t[0]) + Math.abs(c[1] - t[1])));
  const evalSolo = async (s, n, seed) => { const c = at(s, 'a'), w = Math.min(1, Math.max(0, hill(c, [14, 5]) + noise(seed, c) / Math.sqrt(n / 24))); return M(w, { n, hpA: w, hpB: 1 - w }); };
  const r = await findCells({ setup: setup([hero('a', [4, 9])]), evalFn: evalSolo, seed: 5 });
  ok(r.kind === 'win' && String(r.to.get('a')) === '14,5', `alone: finds ${r.to.get('a')} (best 14,5), ${r.kind}`);
  let clash = 0;
  const evalTwo = async (s, n) => { const p = at(s, 'a'), q = at(s, 'b'); if (String(p) === String(q)) clash++; const w = (hill(p, [6, 4]) + hill(q, [6, 4])) / 2; return M(w, { n, hpA: w, hpB: 1 - w }); };
  const two = await findCells({ setup: setup([hero('a', [10, 9]), hero('b', [9, 9])]), evalFn: evalTwo, seed: 5 }), d = [...two.to.values()].map((c) => Math.abs(c[0] - 6) + Math.abs(c[1] - 4)).sort();
  ok(!clash && d[0] === 0 && d[1] === 1, `two characters with the same best cell: one on it, one beside it (${[...two.to.values()].join(' / ')}), never on one cell`);
  let seen = 0; const stopped = await findCells({ setup: setup([hero('a', [4, 9])]), evalFn: async (...a) => { seen++; return evalSolo(...a); }, stop: () => seen > 10 });
  ok(stopped === null && seen < 200, `stop() ends it without a result (${seen} batches asked for)`);
}
// 3) when a move counts as better
{
  ok(better(M(0.3), M(0.4)) === 'win' && better(M(0.3), M(0.32)) === null && better(M(0.4), M(0.3)) === null, 'win rate: +10%p counts, +2%p of 600 fights is noise');
  ok(better(M(0, { hpB: 0.4 }), M(0, { hpB: 0.2 })) === 'dmg' && better(M(0, { hpB: 0.4 }), M(0, { hpB: 0.395 })) === null, 'no wins at all: the enemy HP left decides');
  ok(better(M(0, { boss: 60e6, hpB: 0.99 }), M(0, { boss: 80e6, hpB: 0.985 })) === 'dmg' && better(M(0, { boss: 80e6 }), M(0, { boss: 80.5e6 })) === null, 'a boss that does not die: its damage decides');
  ok(better(M(0.5, { hpB: 0.4 }), M(0.5, { hpB: 0.1 })) === null && score(M(0.5)) > score(M(0.45, { hpB: 0 })), 'equal win rates are not a reason to move, and wins come before damage');
}
// 4) with the real engine: the reported rates hold on other seeds, the moved setup is otherwise the same
{
  const evalFn = async (s, n, seed) => measure(monteCarlo(s, n, seed));
  const s = setup([hero('a', [10, 9])], 6), r = await findCells({ setup: s, evalFn, seed: 11, budgetMs: 8000 });
  const again = measure(monteCarlo(placed(s, r.to), 400, 987654)), from = measure(monteCarlo(s, 400, 987654));
  ok(Math.abs(again.win - r.after.win) < 0.1 && Math.abs(from.win - r.before.win) < 0.1, `rates hold on other seeds: ${(100 * r.before.win).toFixed(0)}% → ${(100 * r.after.win).toFixed(0)}% (${r.kind}), again ${(100 * from.win).toFixed(0)}% → ${(100 * again.win).toFixed(0)}%`);
  ok(r.kind === 'win' && again.win > from.win + 0.5, `a cell that matters is found: from ${r.from.get('a')} to ${r.to.get('a')}`);
  const m = placed(s, r.to); ok(JSON.stringify({ ...m.teams[0][0], cell: 0 }) === JSON.stringify({ ...s.teams[0][0], cell: 0 }) && m.teams[1] === s.teams[1] && String(s.teams[0][0].cell) === '10,9', 'only our cell changes; the setup handed in is left alone');
  const full = await findCells({ setup: setup([hero('a', [10, 9], { atk: b.atk * 1e3, hp: b.hp * 1e3 })], 1), evalFn }); ok(full.full && !full.kind, 'a fight already always won is left alone');
}
console.log(bad ? `FAILURES: ${bad}` : 'all starting-cell tests passed');
process.exit(bad ? 1 : 0);
