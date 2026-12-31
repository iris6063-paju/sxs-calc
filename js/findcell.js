// Starting-cell search: which cell of our box each character should start from. No DOM here; the page hands in `evalFn`
// (a worker pool), the test a plain function.
//
// One character at a time (the others stay), every free cell gets a few fights, the best ones more, and more again; the
// runs of a cell add up over the rounds. The cell found is then compared with the placement it started from on fresh
// seeds, so a cell that was only lucky in the search is not reported as better.
import { cellBox, fieldKind, roster, bossTaken } from './engine.js';

/** what the search needs of a monteCarlo result */
export function measure(res) {
  if (!res || res.invalid || !res.n) return null;
  return { n: res.n, win: res.wins[0] / res.n, hpA: res.hpLeft[0] / res.n, hpB: res.hpLeft[1] / res.n, boss: bossTaken(res), rounds: res.rounds / res.n };
}
const merge = (a, b) => {
  if (!a) return b; const n = a.n + b.n, mix = (k) => (a[k] * a.n + b[k] * b.n) / n;
  return { n, win: mix('win'), hpA: mix('hpA'), hpB: mix('hpB'), boss: a.boss == null || b.boss == null ? null : mix('boss'), rounds: mix('rounds') };
};
/** win rate first; w weighs how far the fight got (enemy HP removed, and our HP left in the wins), which tells cells
 *  apart when the win rates are equal, above all when nothing wins or the boss is not meant to die */
export const score = (m, w = 0.02) => m.win + w * (1 - m.hpB + m.win * m.hpA);

/** every cell our side may start on: 13 × 7 against monsters, the game's 5 × 4 in PvP and 3 × 3 in a 1:1 duel */
export const cellsFor = (kind) => { const b = cellBox(kind), out = []; for (let x = b.x[0]; x <= b.x[1]; x++) for (let y = b.y[0][0]; y <= b.y[0][1]; y++) out.push([x, y]); return out; };
export const CELLS = cellsFor('pve');
const key = (c) => c[0] + ',' + c[1];

/** a setup with our characters on these cells: Map(uid → [x, y]) */
export const placed = (setup, cells) => ({ ...setup, teams: [setup.teams[0].map((u) => (cells.has(u.uid) ? { ...u, cell: cells.get(u.uid) } : u)), setup.teams[1]] });

/** is placement b better than a? 'win' | 'dmg' (nobody wins, but more damage is done) | null */
export function better(a, b) {
  const d = b.win - a.win, se = Math.sqrt((a.win * (1 - a.win)) / a.n + (b.win * (1 - b.win)) / b.n);
  if (d > Math.max(0.01, 2 * se)) return 'win';
  if (Math.max(a.win, b.win) >= 0.01) return null;
  const least = Math.max(0.02, 0.5 / Math.sqrt(Math.min(a.n, b.n)));
  return (a.boss > 0 && b.boss != null ? b.boss / a.boss - 1 > least : a.hpB - b.hpB > least) ? 'dmg' : null;
}

/** evalFn(setup, runs, seed) → Promise<measure>; `lanes` = how many it runs at once (only for the time estimate).
 *  onStep({ done, total, uid, cells: Map('x,y' → measure), best }) after every batch; stop() → true ends the search.
 *  → null when stopped, else { from, to, before, after, kind, tested, best: Map(uid → [x, y]) } */
export async function findCells({ setup, evalFn, lanes = 1, seed = 1, budgetMs = 30000, onStep = () => {}, stop = () => false }) {
  const heroes = setup.teams[0].filter((u) => u.kind === 'hero').map((u) => u.uid), all = cellsFor(fieldKind(setup));
  if (!heroes.length || !setup.teams[1].length) throw new Error('캐릭터와 상대가 필요합니다');
  // everyone on an explicit cell, so moving one character does not reshuffle the automatic places of the others
  const cellsOf = (s) => { const m = new Map(); for (const u of roster(s)) if (u.team === 0 && u.kind === 'hero' && !u.pet && heroes.includes(u.ref)) m.set(u.ref, [u.x, u.y]); return m; };
  const from = cellsOf(setup), solo = heroes.length === 1;
  const auto = cellsOf({ ...setup, teams: [setup.teams[0].map((u) => (u.kind === 'hero' ? { ...u, cell: undefined } : u)), setup.teams[1]] });
  const plan = solo ? [[24, Infinity], [80, 20], [400, 5]] : [[12, Infinity], [60, 12], [250, 4]], last = solo ? 600 : 400;

  const t0 = Date.now(), m0 = await evalFn(placed(setup, from), 60, seed); if (stop()) return null;
  if (!m0) throw new Error('팀 구성이 올바르지 않습니다');
  if (m0.win === 1) return { from, to: from, before: m0, after: m0, kind: null, full: true, tested: 0 };
  const fights = heroes.length * plan.reduce((s, [n, keep]) => s + n * Math.min(keep, all.length), 0) + 2 * last;
  const cut = Math.min(1, Math.max(0.35, budgetMs / Math.max(1, (((Date.now() - t0) / 60) * fights) / Math.max(1, lanes))));
  const runs = (n) => Math.max(8, Math.round(n * cut)), total = heroes.length * plan.reduce((s, [n, keep]) => s + runs(n) * Math.min(keep, all.length), 0) + 2 * runs(last);
  let done = 0, sd = seed, tested = 0, cur = new Map(from);

  // a party can also start from the automatic formation, when that already does better
  if (!solo && [...from].some(([id, c]) => key(auto.get(id)) !== key(c))) {
    const [a, b] = await Promise.all([from, auto].map((c) => evalFn(placed(setup, c), 120, seed + 1))); if (stop()) return null;
    if (score(b, 0.1) > score(a, 0.1)) cur = new Map(auto);
  }
  for (const uid of heroes) {
    const taken = new Set([...cur].filter(([id]) => id !== uid).map(([, c]) => key(c))), here = key(cur.get(uid)), got = new Map();
    let list = all.filter((c) => !taken.has(key(c)));
    for (const [k, [n, keep]] of plan.entries()) {
      if (k) { // the leaders go on, and the cell it stands on always does
        const w = k === 1 ? 0.3 : 0.05, rank = [...list].sort((a, b) => score(got.get(key(b)), w) - score(got.get(key(a)), w));
        list = rank.slice(0, keep); const stay = rank.find((c) => key(c) === here); if (stay && !list.includes(stay)) list.push(stay);
      }
      const s = (sd += 100003);
      await Promise.all(list.map(async (c) => {
        const m = await evalFn(placed(setup, new Map(cur).set(uid, c)), runs(n), s); if (stop() || !m) return;
        got.set(key(c), merge(got.get(key(c)), m)); done += runs(n); tested += m.n;
        onStep({ done: Math.min(done, total), total, uid, cells: got });
      }));
      if (stop()) return null;
    }
    const top = [...list].sort((a, b) => score(got.get(key(b))) - score(got.get(key(a))))[0];
    if (score(got.get(key(top))) > score(got.get(here) || got.get(key(top)))) cur.set(uid, top);
  }
  const same = [...from].every(([id, c]) => key(cur.get(id)) === key(c));
  const s = (sd += 100003), [before, after] = await Promise.all([from, cur].map((c) => evalFn(placed(setup, c), runs(last), s))); if (stop()) return null;
  tested += before.n + after.n; onStep({ done: total, total, uid: null, cells: null });
  return { from, to: cur, before, after, kind: same ? null : better(before, after), full: false, tested };
}
