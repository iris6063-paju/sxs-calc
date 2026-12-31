// Starting-cell search: which cell of our box each character should start from. No DOM here; the page hands in `evalFn`
// (a worker pool), the test a plain function.
//
// Alone: every cell gets a few fights, the best ones more, and more again; the runs of a cell add up over the rounds. A
// party: whole formations compete (the best cell of one depends on where the others stand), see below. The best ones
// and the placement it started from then fight on fresh seeds, and the highest win rate of those is the answer: a cell
// that was only lucky in the search does not win.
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

/** is placement b clearly better than a, beyond the noise of the runs? 'win' | 'dmg' (nobody wins, but more damage is done) | null */
export function better(a, b) {
  const d = b.win - a.win, se = Math.sqrt((a.win * (1 - a.win)) / a.n + (b.win * (1 - b.win)) / b.n);
  if (d > Math.max(0.01, 2 * se)) return 'win';
  if (Math.max(a.win, b.win) >= 0.01) return null;
  const least = Math.max(0.02, 0.5 / Math.sqrt(Math.min(a.n, b.n)));
  return (a.boss > 0 && b.boss != null ? b.boss / a.boss - 1 > least : a.hpB - b.hpB > least) ? 'dmg' : null;
}

/** what the fights so far say about a formation, fought or not: formations with characters on nearby cells, or standing
 *  alike to one another, do alike (a Gaussian process; `spread` = how much formations differ, `noise(e)` = the variance of
 *  an entry's rate). → (cells of a formation) => its expected value */
function trend(list, value, noise, spread) {
  const N = list.length, P = list.map((e) => [...e.p.values()]), H = P[0].length, mean = list.reduce((s, e) => s + value(e) / noise(e), 0) / list.reduce((s, e) => s + 1 / noise(e), 0);
  const pairs = (H * (H - 1)) / 2, a = (spread * spread * 0.5) / H, b = (spread * spread * 0.5) / pairs, near = Array.from({ length: 1200 }, (_, d) => Math.exp(-d / 4.5));
  const alike = (p, q) => {
    let s = 0; for (let i = 0; i < H; i++) { const dx = p[i][0] - q[i][0], dy = p[i][1] - q[i][1]; s += a * near[dx * dx + dy * dy]; for (let j = i + 1; j < H; j++) { const ex = dx - p[j][0] + q[j][0], ey = dy - p[j][1] + q[j][1]; s += b * near[ex * ex + ey * ey]; } }
    return s;
  };
  const L = []; for (let i = 0; i < N; i++) {
    const row = new Float64Array(i + 1); for (let j = 0; j <= i; j++) { let s = alike(P[i], P[j]) + (i === j ? noise(list[i]) + 1e-7 : 0); const o = L[j] || row; for (let k = 0; k < j; k++) s -= row[k] * o[k]; row[j] = i === j ? Math.sqrt(s) : s / o[j]; }
    L.push(row);
  }
  const w = list.map((e) => value(e) - mean); for (let i = 0; i < N; i++) { for (let k = 0; k < i; k++) w[i] -= L[i][k] * w[k]; w[i] /= L[i][i]; } for (let i = N - 1; i >= 0; i--) { for (let k = i + 1; k < N; k++) w[i] -= L[k][i] * w[k]; w[i] /= L[i][i]; }
  return (cells) => { let s = mean; for (let i = 0; i < N; i++) s += w[i] * alike(cells, P[i]); return s; };
}
/** a party's search: formations at the start, fights for a new one / for a promising one / for the best cells of a character when only damage counts, leaders kept, children a round, share of children drawn at random */
const PARTY = { first: 160, n0: 14, n1: 60, n2: 200, lead: 10, kids: 44, fresh: 0.12 };
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** evalFn(setup, runs, seed) → Promise<measure>; `lanes` = how many it runs at once; budgetMs / maxFights = when to stop.
 *  onStep({ done, cells: Map('x,y' → best score seen there), best: Map(uid → [x, y]) | null }) after every batch (done: 0–1);
 *  stop() → true ends the search. → null when stopped, else { from, to, before, after, kind, clear, full, tested }:
 *  `to` = Map(uid → [x, y]) of the highest win rate; kind = null (they already stand there) | 'win' | 'dmg' (nobody wins:
 *  the most damage); clear = the difference is larger than the noise of the runs */
export async function findCells({ setup, evalFn, seed = 1, budgetMs = 30000, maxFights = 40000, onStep = () => {}, stop = () => false }) {
  const heroes = setup.teams[0].filter((u) => u.kind === 'hero').map((u) => u.uid), all = cellsFor(fieldKind(setup));
  if (!heroes.length || !setup.teams[1].length) throw new Error('캐릭터와 상대가 필요합니다');
  // everyone on an explicit cell, so moving one character does not reshuffle the automatic places of the others
  const cellsOf = (s) => { const m = new Map(); for (const u of roster(s)) if (u.team === 0 && u.kind === 'hero' && !u.pet && heroes.includes(u.ref)) m.set(u.ref, [u.x, u.y]); return m; };
  const from = cellsOf(setup), idOf = (p) => heroes.map((h) => key(p.get(h))).join(' ');
  const auto = cellsOf({ ...setup, teams: [setup.teams[0].map((u) => (u.kind === 'hero' ? { ...u, cell: undefined } : u)), setup.teams[1]] });
  const t0 = Date.now(), R = rng(seed), pool = new Map(), heat = new Map(); let sd = seed, tested = 0, planned = maxFights;
  const progress = () => Math.min(0.99, Math.max(tested / planned, (Date.now() - t0) / budgetMs));
  /** more fights for these placements, all on the same seeds; the fights of a placement add up */
  const fight = async (list, n) => {
    const s = (sd += 100003);
    await Promise.all(list.map(async (e) => {
      const m = await evalFn(placed(setup, e.p), n, s); if (stop()) return; if (!m) throw new Error('팀 구성이 올바르지 않습니다');
      e.m = merge(e.m, m); tested += m.n; const v = score(e.m, 0.3); for (const c of e.p.values()) heat.set(key(c), Math.max(heat.get(key(c)) ?? -1, v));
      onStep({ done: progress(), cells: heat, best: null });
    }));
    return !stop();
  };
  const add = (p) => { const id = idOf(p); if (pool.has(id) || new Set([...p.values()].map(key)).size < p.size) return null; const e = { p, m: null }; pool.set(id, e); return e; };
  const rank = (list, w) => [...list].sort((x, y) => score(y.m, w) - score(x.m, w));

  const start = add(from); if (!(await fight([start], 60))) return null;
  if (start.m.win === 1 && !(await fight([start], 540))) return null;
  if (start.m.win === 1) return { from, to: from, before: start.m, after: start.m, kind: null, clear: false, full: true, tested };
  /** fights that still fit in, at the speed so far */
  const left = () => Math.max(0, Math.min(maxFights - tested, (tested / Math.max(1, Date.now() - t0)) * (budgetMs - (Date.now() - t0))));
  const room = (share = 1) => tested < maxFights * 0.85 * share && Date.now() - t0 < budgetMs * 0.85 * share;

  if (heroes.length === 1) {
    // alone: every cell, then the leaders again and again
    const uid = heroes[0]; for (const c of all) add(new Map([[uid, c]]));
    const steps = [[30, all.length, 0.3], [150, 20, 0.3], [700, 6, 0.05]], cost = steps.reduce((s, [n, k]) => s + n * Math.min(k, all.length), 0) + 4500; planned = Math.min(maxFights, cost);
    for (const [n, keep, w] of steps) {
      const list = pool.size && [...pool.values()].every((e) => e.m) ? rank(pool.values(), w).slice(0, keep) : [...pool.values()];
      if (n !== 30 && !room()) break;
      if (!(await fight(list, n))) return null;
    }
  } else {
    // a party: whole formations compete, in two or three separate groups so that one good family does not crowd out the
    // rest: one starts from where they stand (or the automatic places), the others from the best random formations. Each
    // group goes through every cell for each character of its best formation, then its leaders get more fights and
    // children (one character moved, two swapped, places taken over from another leader); then all groups together
    const pick = (l) => l[Math.floor(R() * l.length)], near = (c) => all.filter((x) => { const d = Math.abs(x[0] - c[0]) + Math.abs(x[1] - c[1]); return d && d <= 2; });
    const random = () => { const o = new Map(), used = new Set(); for (const h of heroes) { let c; do c = pick(all); while (used.has(key(c))); used.add(key(c)); o.set(h, c); } return o; };
    const child = (p, q) => {
      const o = new Map(p), h = pick(heroes), r = R();
      if (r < 0.4) o.set(h, pick(all)); else if (r < 0.65) o.set(h, pick(near(o.get(h))) || o.get(h));
      else if (r < 0.82) { const g = pick(heroes); o.set(h, p.get(g)); o.set(g, p.get(h)); } else for (const g of heroes) if (R() < 0.5) o.set(g, q.get(g));
      return o;
    };
    add(auto); const first = PARTY.first; for (let i = 0; pool.size < first && i < first * 4; i++) add(i % 3 ? random() : child(i % 2 ? auto : from, from));
    if (!(await fight([...pool.values()].filter((e) => e !== start), PARTY.n0))) return null;
    const firsts = [...pool.values()].filter((e) => e !== start).map((e) => ({ m: e.m }));
    const early = rank([...pool.values()].filter((e) => e !== start), 0.3).slice(0, PARTY.lead * 3); if (!(await fight(early, PARTY.n1))) return null;
    // nobody wins (a boss): formations differ by a few percent of damage, so one group that is gone through more precisely
    const hurt = Math.max(start.m.win, ...early.map((e) => e.m.win)) < 0.01, own = [...new Set([start, pool.get(idOf(auto))])]; if (!(await fight(own, 150))) return null;
    const known = rank(own, 0.1), far = (e, f) => heroes.filter((h) => key(e.p.get(h)) !== key(f.p.get(h))).length;
    const bases = [known[0]]; for (const e of rank(early, 0.1)) if (bases.length < (hurt ? 1 : all.length > 40 ? 2 : 3) && bases.every((x) => far(x, e) === heroes.length)) bases.push(e);
    /** the leaders of a group (a Set of entries) breed until this share of the budget is used */
    const breed = async (group, share) => {
      while (room(share)) {
        const lead = rank([...group].filter((e) => e.m.n >= PARTY.n1), 0.1).slice(0, PARTY.lead); if (!lead.length) return true;
        const kids = []; for (let i = 0; kids.length < PARTY.kids && i < PARTY.kids * 6; i++) { const a = Math.floor(R() * R() * lead.length), e = add(R() < PARTY.fresh ? random() : child(lead[a].p, pick(lead).p)); if (e) { kids.push(e); group.add(e); } }
        if (!kids.length && lead.every((e) => e.m.n > 2000)) return true;
        if (kids.length && !(await fight(kids, PARTY.n0))) return false;
        const bar = score(lead[lead.length - 1].m, 0.3), good = rank(kids, 0.3).filter((e) => score(e.m, 0.3) > bar - 0.05).slice(0, PARTY.kids / 4);
        if (good.length && !(await fight(good, PARTY.n1))) return false;
        const again = rank([...lead, ...good], 0.1).slice(0, PARTY.lead).filter((e) => e.m.n < 1500); if (again.length && !(await fight(again, PARTY.n1))) return false;
      }
      return true;
    };
    /** every cell for each character in turn, the others staying: the best formation met on the way */
    const sweep = async (base, group) => {
      for (const uid of heroes) {
        if (!room()) break; const line = []; for (const c of all) { const p = new Map(base.p).set(uid, c), e = add(p) || pool.get(idOf(p)); if (e) { line.push(e); group.add(e); } }
        if (!(await fight(line.filter((e) => !e.m), PARTY.n0))) return null;
        const good = rank(line, 0.3).slice(0, PARTY.lead); if (!(await fight(good.filter((e) => e.m.n < PARTY.n1), PARTY.n1))) return null;
        let best = rank([...new Set([base, ...good])], 0.1).slice(0, 4);
        if (hurt) { if (!(await fight(best.filter((e) => e.m.n < 800), PARTY.n2))) return null; best = rank(best, 0.05); }
        base = best[0];
      }
      return base;
    };
    for (const [b, first] of bases.entries()) {
      let base = first; const group = new Set([base]);
      for (let i = 0; i < (hurt ? 3 : 1); i++) { const next = await sweep(base, group); if (!next) return null; if (next === base) break; base = next; }
      if (!(await breed(group, ((hurt ? 0.75 : 0.45) * (b + 1)) / bases.length))) return null;
    }
    if (hurt) { if (!(await breed(new Set(pool.values()), 1))) return null; }
    else {
      // the groups together: all the fights so far show which cells and distances do well, and that picks the next
      // formations to try; then a knock-out among the most promising ones
      const v0 = firsts.map((e) => e.m.win), mu = v0.reduce((x, y) => x + y, 0) / v0.length, luck = v0.reduce((x, w) => x + (w * (1 - w)) / (PARTY.n0 - 1), 0) / v0.length;
      const spread = Math.min(0.25, Math.max(0.025, Math.sqrt(Math.max(0, v0.reduce((x, y) => x + (y - mu) ** 2, 0) / Math.max(1, v0.length - 1) - luck)))), value = (e) => score(e.m, 0.1), noise = (e) => (e.m.win * (1 - e.m.win) + 0.02) / e.m.n;
      const fit = () => { const f = trend([...pool.values()].filter((e) => e.m).sort((x, y) => y.m.n - x.m.n || value(y) - value(x)).slice(0, 500), value, noise, spread); for (const e of pool.values()) if (e.m) e.v = f([...e.p.values()]); return f; };
      const tops = (k) => [...pool.values()].filter((e) => e.m).sort((x, y) => y.v - x.v).slice(0, k);
      while (room(0.8)) {
        const f = fit(), lead = tops(PARTY.lead), seen = new Set(), ideas = [];
        for (let i = 0; i < 700; i++) {
          const p = R() < 0.15 ? random() : child(lead[Math.floor(R() * R() * lead.length)].p, pick(lead).p), id = idOf(p); if (seen.has(id) || pool.has(id) || new Set([...p.values()].map(key)).size < p.size) continue;
          seen.add(id); ideas.push([f([...p.values()]) + 0.3 * spread * Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R()), p]);
        }
        const kids = ideas.sort((x, y) => y[0] - x[0]).slice(0, 40).map(([, p]) => add(p)); if (!(await fight(kids, 30)) || !(await fight(lead, PARTY.n1))) return null;
        if (!kids.length && lead.every((e) => e.m.n > 2000)) break;
      }
      const each = left() * 0.55; for (const [k, share] of [[24, 0.33], [12, 0.33], [6, 0.34]]) { fit(); if (!(await fight(tops(k), Math.min(1000, Math.max(20, Math.round((each * share) / k)))))) return null; }
      fit(); for (const e of pool.values()) e.top = e.v;
    }
  }
  // the last word: the leaders on fresh seeds, the same for every placement, together with where they stand now
  const cautious = (e) => (e.top != null ? e.top : score(e.m) - (Math.sqrt(e.m.win * (1 - e.m.win)) + 0.006 * (1 - e.m.hpB)) / Math.sqrt(e.m.n)), // minus the noise: of the wins, and of the damage (about 30% a fight)
    top = [...pool.values()].filter((e) => e !== start && e.m).sort((x, y) => cautious(y) - cautious(x)), last = [];
  const final = [start, ...top.slice(0, heroes.length === 1 ? 2 : 4)].map((e) => { const x = { p: e.p, m: null }; last.push(x); return x; });
  if (!(await fight(final, Math.max(200, Math.min(1500, Math.round(left() / final.length)))))) return null;
  const to = rank(last, 0.02)[0], before = last[0].m, after = to.m;
  onStep({ done: 1, cells: null, best: to.p });
  return { from, to: to.p, before, after, kind: to === last[0] ? null : Math.max(before.win, after.win) >= 0.01 ? 'win' : 'dmg', clear: to !== last[0] && better(before, after) != null, full: false, tested };
}
