// Collision DMG (격돌), Laceration (열상), action delay and the turn clock: node tools/test_impact.mjs
import { heroBase, prepare, simulate, roster, ALL_MOBS, SK, okCell, fieldKind, PVP_BOX, DUEL_BOX, CELL_BOX, fpOf } from '../js/engine.js';
import { cellsFor, findCells, measure } from '../js/findcell.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const L = 130, b = heroBase(L), pick = (ty) => ALL_MOBS.find((m) => m.ty === ty && !m.st && /\|0$/.test(m.k)), small = pick(0), elite = pick(1), boss = pick(2);
const hero = (o = {}) => ({ kind: 'hero', uid: 'h' + (o.u || 0), name: '영웅', cls: 'Fashi', level: L, atk: b.atk * 0.5, def: b.def * 20, hp: b.hp * 900, spd: b.spd * 400, skills: [{ id: 10000, rank: 6 }], charms: [], cell: [8, 9], ...o });
const mob = (m, cell, o = {}) => ({ kind: 'mob', uid: 'm' + cell, key: m.k, level: L, count: 1, cell, ...o });
/** one fight where the hero stands still and its first technique carries `eff` */
const shot = (foes, eff, { seed = 1, cap = 1, h = {}, still = true, tune } = {}) => {
  const P = prepare({ mode: 'pve', roundCap: cap, teams: [[hero(h)], foes] }), u = P.units[0];
  if (eff) u.skills[0] = { ...u.skills[0], s: { ...u.skills[0].s, eff } }; if (still) { u.move = 0; u.moveAdd = 0; } if (tune) tune(P);
  const r = simulate(P, seed, true); return { P, r, ev: r.events, hits: r.events.filter((e) => e.e === 'hit' && e.x === '격돌'), kb: r.events.filter((e) => e.e === 'move' && e.kb) };
};
const kb = (o = {}) => [{ k: 'kb', n: 1, p: 1, ...o }];
const want = (P, id) => Math.floor(Math.min(0.1 * P.units[id].hpMax, 0.6 * P.units[0].atk));

// 1) collision: 10% of the Max HP, at most 60% of the caster's ATK, on the pushed unit and on the enemy it runs into
{
  const free = shot([mob(small, [8, 12])], kb());
  ok(free.kb.length > 0 && !free.hits.length, `room behind it: pushed (${free.kb.length}×), no collision`);
  const two = shot([mob(small, [8, 12]), mob(small, [8, 13])], kb()), first = two.hits.slice(0, 2);
  ok(first.length === 2 && first[0].t !== first[1].t && first.every((e) => e.d === want(two.P, e.t) && e.k === 4), `a unit behind it: both take ${first.map((e) => e.d)}`);
  const wall = shot([mob(small, [8, 12])], kb({ n: 9 }));
  ok(wall.hits.length > 0 && wall.kb[0].y === 19 && wall.hits[0].d === want(wall.P, wall.hits[0].t), `the edge of the board: one hit of ${wall.hits[0] && wall.hits[0].d}`);
  const cap = shot([mob(small, [8, 12]), mob(small, [8, 13])], kb(), { h: { atk: 1 } });
  ok(cap.hits.length >= 2 && cap.hits[0].d === 1, 'capped by 60% of the ATK');
  const b3 = shot([mob(small, [8, 11]), mob(boss, [8, 13])], kb()), bid = b3.P.units.findIndex((u) => u.key === boss.k);
  ok(b3.hits.some((e) => e.t === bid) && !b3.kb.some((e) => e.u === bid), 'a boss in the way takes the collision and does not move');
  ok(two.r.units[0].col === two.hits.reduce((a, e) => a + e.d, 0) && two.r.units[0].dmg >= two.r.units[0].col, `the caster's total holds its collisions (${two.r.units[0].col})`);
}
// 2) which way: the longer axis, never on an exact diagonal; toward the caster; an Elite's 2×2 body moves as one
{
  const side = shot([mob(small, [9, 12])], kb()), dia = shot([mob(small, [10, 11])], kb());
  ok(side.kb[0] && side.kb[0].x === 9 && side.kb[0].y === 13, 'one across, three up: pushed up');
  ok(!dia.kb.length && !dia.hits.length, 'an exact diagonal: not pushed, no collision');
  const to = shot([mob(small, [8, 12])], kb({ to: 'c' })), near = shot([mob(small, [8, 11])], kb({ to: 'c', n: 2 }));
  ok(to.kb[0] && to.kb[0].y === 11, 'Raging Maelstrom: toward the caster'); ok(near.kb[0].y === 10 && near.hits.length > 0 && near.hits.every((e) => e.t === 1), 'stopped by the caster itself: the pushed unit alone takes the collision');
  const el = shot([mob(elite, [8, 12])], kb()), eid = el.P.units.findIndex((u) => u.key === elite.k), bo = shot([mob(boss, [8, 13])], kb());
  ok(el.P.units[eid].sz === 2 && el.kb[0] && el.kb[0].u === eid && el.kb[0].y === 13, `a 2×2 Elite (${elite.en}) is pushed`); ok(!bo.kb.length && !bo.hits.length, 'a boss is not');
  ok(SK.get(10099).eff.some((e) => e.k === 'kb' && e.to === 'c') && SK.get(10116).eff.some((e) => e.k === 'kb' && e.to === 'a'), 'Raging Maelstrom and Storm Rhapsody carry their direction');
}
// 3) Laceration: each infliction is a stack of its own, every stack strikes on a move, gone after the holder's turn
{
  const sure = (P) => { P.units[0].effHit = 30; }; // base chances land
  const run = (o, seed) => { const r = shot([mob(small, [8, 13])], null, { h: { spd: b.spd * 3, atk: b.atk * 0.02, ...o }, cap: 8, seed, still: false, tune: sure }); const i = r.ev.findIndex((e) => e.e === 'hit' && e.x === '열상'); if (i < 0) return null; const st = r.ev.slice(0, i).filter((e) => e.e === 'st' && e.k === 'lacer' && e.on).pop(); let n = 0; for (let j = i; j < r.ev.length && r.ev[j].x === '열상'; j++) n++; return { ...r, st, n, off: r.ev.slice(i).some((e) => e.e === 'st' && e.k === 'lacer' && !e.on) }; };
  const wind = SK.get(10001), got = [1, 2, 3, 4, 5, 6].map((s) => run({ cls: 'Fashi', skills: [{ id: 10001, rank: 6 }], charms: [{ id: 10598, rank: 10 }] }, s)).filter(Boolean);
  ok(got.length && got.every((g) => g.n === g.st.n && g.off) && Math.max(...got.map((g) => g.n)) >= wind.hits, `Cyclone Lament: ${got.map((g) => g.n)} strikes on the first move, one per stack (${wind.hits} hits a cast)`);
  ok(got.length > 0 && got.every((g) => g.r.units[0].lac > 0), `its damage is in the results (${got.map((g) => g.r.units[0].lac)})`);
  const none = run({ skills: [{ id: 10001, rank: 6 }] }, 1); ok(!none, 'without the Charm: none');
  const sp = shot([mob(small, [8, 11])], null, { h: { skills: [{ id: 10091, rank: 6 }] }, tune: sure, cap: 1 }), top = Math.max(0, ...sp.ev.filter((e) => e.e === 'st' && e.k === 'lacer' && e.on).map((e) => e.n));
  ok(SK.get(10091).effH === 1 && top >= 3, `Wind Blade Spiral rolls on each of its 3 hits (${top} stacks)`);
}
// 4) the turn clock: an action delay is a part of the interval, at most 80% per turn of the target; a slow of one turn
//    lengthens one wait; Formation Breaker also reaches its caster
{
  const turns = (eff, o = {}, foe = {}) => { const c = [0, 0]; let bars = 0; for (let s = 1; s <= 12; s++) { const P = prepare({ mode: 'pvp', roundCap: 40, pvpBalance: false, teams: [[hero({ spd: b.spd * 3, atk: 1, skills: [{ id: 10008, rank: 6 }], cell: [10, 9], ...o })], [hero({ u: 1, spd: b.spd * 3, atk: 1, skills: [], cell: [10, 11], ...foe })]] }); if (eff) P.units[0].skills[0] = { ...P.units[0].skills[0], s: { ...P.units[0].skills[0].s, eff } }; for (const e of simulate(P, s, true).events) { if (e.e === 'turn') c[e.u]++; if (e.e === 'bar') bars++; } } return { q: c[0] / c[1], bars }; };
  const near = (a, w) => Math.abs(a / w - 1) < 0.04, plain = turns([]), d20 = turns([{ k: 'delay', v: 0.2, p: 9 }]), d150 = turns([1, 2, 3].map(() => ({ k: 'delay', v: 0.5, p: 9 }))), s1 = turns([{ k: 'slow', v: 0.15, p: 9, t: 1 }]);
  ok(near(plain.q, 1), `equal SPD: ${plain.q.toFixed(2)} turns to one`); ok(near(d20.q, 1.2) && d20.bars > 0, `a 20% delay every turn: ${d20.q.toFixed(2)} (1.20)`);
  ok(near(d150.q, 1.8), `150% asked for: ${d150.q.toFixed(2)} (capped at 1.80)`); ok(near(s1.q, Math.sqrt(1 / 0.85)), `a one-turn 15% slow every turn: ${s1.q.toFixed(3)} (${Math.sqrt(1 / 0.85).toFixed(3)})`);
  const fb = turns(null, { skills: [{ id: 10092, rank: 6 }] }); ok(fb.bars > 0 && fb.q > 1.01, `Formation Breaker alone: ${fb.q.toFixed(3)} turns to one`);
  const raider = ALL_MOBS.find((m) => m.en === 'Frost Marauder' || m.sk.some((s) => s.en === 'Whirling Veil')); let n = 0;
  for (let s = 1; s <= 8; s++) { const P = prepare({ mode: 'pve', roundCap: 12, teams: [[hero({ spd: b.spd * 3, atk: 1, hp: 1e15 })], [mob(raider, [8, 12])]] }); n += simulate(P, s, true).events.filter((e) => e.e === 'bar' && e.t === 0 && e.v > 0).length; }
  ok(n > 0, `${raider.en}'s Whirling Veil delays the hero (${n}×)`);
}
// 5) PvP starting cells: 5 columns × 4 rows per side, 3 × 3 in a 1:1 duel, one empty row between them
{
  const all = cellsFor('pvp'); ok(all.length === 20 && cellsFor('duel').length === 9 && cellsFor('pve').length === 91, `cells to start on: PvP ${all.length}, 1:1 ${cellsFor('duel').length}, against monsters ${cellsFor('pve').length}`);
  const inBox = (u) => fpOf(u).every(([dx, dy]) => okCell([u.x + dx, u.y + dy], u.team, 'pvp'));
  const four = (c) => [0, 1, 2, 3].map((i) => hero({ u: c + i, cell: undefined })), m = roster({ mode: 'pvp', teams: [four(0), four(4)] }).filter((u) => !u.out);
  ok(m.length === 8 && m.every(inBox) && new Set(m.map((u) => u.x + ',' + u.y)).size === 8, 'four against four: everybody inside the box');
  const two = (a, b2) => ({ mode: 'pvp', teams: [[hero({ cell: a }), hero({ u: 2, cell: undefined })], [hero({ u: 1, cell: b2 }), hero({ u: 3, cell: undefined })]] }), who = (s, uid) => roster(s).find((u) => u.ref === uid);
  const far = roster(two([4, 3], [16, 17])), pve = roster({ mode: 'pve', teams: [[hero({ cell: [4, 3] })], [mob(small, [16, 17])]] });
  ok(far.every(inBox), 'a cell saved for a monster fight is not used in PvP'); ok(pve[0].x === 4 && pve[0].y === 3, 'and still is against monsters');
  const c0 = who(two([12, 6], [8, 14]), 'h0'), c1 = who(two([12, 6], [8, 14]), 'h1'); ok(c0.x === 12 && c0.y === 6 && c1.x === 8 && c1.y === 14, 'the corners of the box can be chosen');
  // 1:1: the box is 3 × 3, a cell outside it (fine in a party fight) falls back to the entry cell
  const d = (a, b2) => roster({ mode: 'pvp', teams: [[hero({ cell: a })], [hero({ u: 1, cell: b2 })]] }).map((u) => `${u.x},${u.y}`).join(' ');
  ok(fieldKind({ mode: 'pvp', teams: [[{}], [{}]] }) === 'duel' && fieldKind(two()) === 'pvp' && fieldKind({ mode: 'pve', teams: [[{}], [{}]] }) === 'pve', 'one against one is a duel, more is a party fight');
  ok(d(undefined, undefined) === '10,8 10,12' && d([12, 6], [8, 14]) === '10,8 10,12' && d([9, 7], [11, 13]) === '9,7 11,13', `1:1 entry cells ${d()}, corners ${d([9, 7], [11, 13])}`);
  ok(DUEL_BOX.y[1][0] - DUEL_BOX.y[0][1] === 2 && cellsFor('duel').every((c) => okCell(c, 0, 'pvp')), 'the 3×3 box lies inside the 5×4 one');
  ok(PVP_BOX.x[0] >= CELL_BOX.x[0] && PVP_BOX.y[1][0] - PVP_BOX.y[0][1] === 2, 'one empty row between the sides');
  const seen = new Set(), r = await findCells({ setup: { mode: 'pvp', teams: [[hero({ cell: undefined })], [hero({ u: 1, cell: undefined }), hero({ u: 2, cell: undefined })]] }, seed: 3, evalFn: async (s, n) => { const c = s.teams[0][0].cell; seen.add(String(c)); const w = c[0] === 12 && c[1] === 6 ? 0.8 : 0.3; return { n, win: w, hpA: 0.5, hpB: 1 - w, boss: null, rounds: 5 }; } });
  ok(seen.size === 20 && String(r.to.get('h0')) === '12,6' && !!measure, `the cell search stays inside it (${seen.size} cells tried)`);
  const s1 = new Set(); await findCells({ setup: { mode: 'pvp', teams: [[hero({ cell: undefined })], [hero({ u: 1, cell: undefined })]] }, seed: 3, evalFn: async (s, n) => { s1.add(String(s.teams[0][0].cell)); return { n, win: 0.3, hpA: 0.5, hpB: 0.7, boss: null, rounds: 5 }; } });
  ok(s1.size === 9, `and in a duel inside the 3×3 (${s1.size} cells tried)`);
}
console.log(bad ? `${bad} FAILED` : 'all impact tests passed'); process.exit(bad ? 1 : 0);
