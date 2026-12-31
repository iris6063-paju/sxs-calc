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
// 2b) always the highest win rate: a small gain is taken too, the present place only stays when it is the highest
{
  const flat = (best) => async (s, n) => M(String(at(s, 'a')) === best ? 0.51 : 0.5, { n });
  const up = await findCells({ setup: setup([hero('a', [10, 9])]), evalFn: flat('6,5'), seed: 3 }); ok(up.kind === 'win' && String(up.to.get('a')) === '6,5' && !up.clear && up.after.win > up.before.win, `50% → 51% is taken (${up.to.get('a')}), marked as a small difference`);
  const stay = await findCells({ setup: setup([hero('a', [6, 5])]), evalFn: flat('6,5'), seed: 3 }); ok(stay.kind === null && String(stay.to.get('a')) === '6,5' && !stay.full, 'already on the best cell: it stays there and is reported');
  // two who only win together, from corners a one-at-a-time search cannot leave
  const both = async (s, n) => { const near = (u, c) => Math.abs(at(s, u)[0] - c[0]) + Math.abs(at(s, u)[1] - c[1]), d = near('a', [5, 4]) + near('b', [15, 8]); return M(d <= 6 ? 0.9 - d * 0.05 : 0.3, { n, hpB: Math.min(1, 0.2 + d * 0.03) }); };
  const duo = await findCells({ setup: setup([hero('a', [15, 8]), hero('b', [5, 4])]), evalFn: both, seed: 9 }); ok(duo.after.win >= 0.85, `a pair that must change places: ${Math.round(duo.after.win * 100)}% (${[...duo.to.values()].join(' / ')}; best 90%)`);
  const dead = await findCells({ setup: setup([hero('a', [10, 9])]), evalFn: async (s, n) => M(0, { n, hpA: 0, hpB: String(at(s, 'a')) === '7,7' ? 0.4 : 0.8 }), seed: 3 }); ok(dead.kind === 'dmg' && String(dead.to.get('a')) === '7,7', 'nobody wins: the cell that takes the most HP off the enemy');
}
// 2c) out of fights or time at any point (a slow phone): still an answer, never an error, never two on one cell
{
  const near = async (s, n) => { const w = Math.max(0, 0.8 - 0.05 * s.teams[0].reduce((t, u) => t + Math.abs(u.cell[0] - 6) + Math.abs(u.cell[1] - 4), 0) / 2); return { n, win: w, hpA: 0.3, hpB: 1 - w, boss: null, rounds: 5 }; };
  const three = setup([hero('a', [10, 9]), hero('b', [9, 9]), hero('c', [9, 8])]); let bad = 0, runs = 0;
  for (const o of [{ budgetMs: 0 }, ...Array.from({ length: 40 }, (_, i) => ({ maxFights: 60 + i * 700 }))]) for (const s of [three, setup([hero('a', [10, 9])])]) {
    runs++; try { const r = await findCells({ setup: s, evalFn: near, seed: runs, ...o }); if (!r || !(r.after.win >= r.before.win) || new Set([...r.to.values()].map(String)).size !== s.teams[0].length) bad++; } catch (e) { bad++; console.log(String(e.stack).slice(0, 200)); }
  }
  ok(!bad, `cut short at ${runs} different points: always an answer`);
}
// 3) when a move counts as clearly better
{
  ok(better(M(0.3), M(0.4)) === 'win' && better(M(0.3), M(0.32)) === null && better(M(0.4), M(0.3)) === null, 'win rate: +10%p counts, +2%p of 600 fights is noise');
  ok(better(M(0, { hpB: 0.4 }), M(0, { hpB: 0.2 })) === 'dmg' && better(M(0, { hpB: 0.4 }), M(0, { hpB: 0.395 })) === null, 'no wins at all: the enemy HP left decides');
  ok(better(M(0, { boss: 60e6, hpB: 0.99 }), M(0, { boss: 80e6, hpB: 0.985 })) === 'dmg' && better(M(0, { boss: 80e6 }), M(0, { boss: 80.5e6 })) === null, 'a boss that does not die: its damage decides');
  ok(better(M(0.5, { hpB: 0.4 }), M(0.5, { hpB: 0.1 })) === null && score(M(0.5)) > score(M(0.45, { hpB: 0 })), 'equal win rates are not a reason to move, and wins come before damage');
}
// 4) with the real engine: the reported rates hold on other seeds, the moved setup is otherwise the same
{
  const evalFn = async (s, n, seed) => measure(monteCarlo(s, n, seed));
  const s = setup([hero('a', [10, 9])], 6), r = await findCells({ setup: s, evalFn, seed: 11, maxFights: 9000 });
  const again = measure(monteCarlo(placed(s, r.to), 400, 987654)), from = measure(monteCarlo(s, 400, 987654));
  ok(Math.abs(again.win - r.after.win) < 0.1 && Math.abs(from.win - r.before.win) < 0.1, `rates hold on other seeds: ${(100 * r.before.win).toFixed(0)}% → ${(100 * r.after.win).toFixed(0)}% (${r.kind}), again ${(100 * from.win).toFixed(0)}% → ${(100 * again.win).toFixed(0)}%`);
  ok(r.kind === 'win' && again.win > from.win + 0.5, `a cell that matters is found: from ${r.from.get('a')} to ${r.to.get('a')}`);
  const m = placed(s, r.to); ok(JSON.stringify({ ...m.teams[0][0], cell: 0 }) === JSON.stringify({ ...s.teams[0][0], cell: 0 }) && m.teams[1] === s.teams[1] && String(s.teams[0][0].cell) === '10,9', 'only our cell changes; the setup handed in is left alone');
  const full = await findCells({ setup: setup([hero('a', [10, 9], { atk: b.atk * 1e3, hp: b.hp * 1e3 })], 1), evalFn }); ok(full.full && !full.kind, 'a fight already always won is left alone');
}
// 5) the numbers units go by: 1, 2, 3 … on each side, a Fantomon has its owner's
{
  const r = roster({ ...setup([hero('a', [10, 9], { skills: [{ id: 10036, rank: 6 }] }), hero('b', [9, 9], { skills: [{ id: 10000, rank: 6 }], pet: { id: 1610, rank: 10 } })], 3) }), mine = r.filter((u) => !u.team && !u.pet), foes = r.filter((u) => u.team && !u.pet), pets = r.filter((u) => u.pet);
  ok(mine.map((u) => u.tag + u.ref).sort().join() === '1a,2b' && mine[0].ref === 'b' && foes.map((u) => u.tag).join() === '1,2,3' && pets.every((p) => p.tag === r[p.owner].tag), `numbers in the order of the cards: ours ${mine.map((u) => u.ref + u.tag)}, theirs ${foes.map((u) => u.tag)}, ${pets.length} Fantomon as its owner`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all starting-cell tests passed');
process.exit(bad ? 1 : 0);
