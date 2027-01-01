// The arena's order bar: who it shows next is who acts next, and it changes when a turn is advanced or delayed:
// node tools/test_order.mjs
import { prepare, simulate, heroBase, ALL_MOBS } from '../js/engine.js';
import { SKILLS, CLASSES } from '../js/gamedata.js';
import { PETS } from '../js/gamedata2.js';
import { clockEv, seedClock, upcoming } from '../js/order.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const L = 130, b = heroBase(L), skillsOf = (k) => SKILLS.filter((s) => s.cls === k && s.kind !== 'none').map((s) => ({ id: s.id, rank: 8 }));
let uid = 0;
const hero = (cls, skills, o = {}) => ({ kind: 'hero', uid: 'h' + uid++, name: cls, cls, level: L, atk: b.atk * 3, def: b.def * 5, hp: b.hp * 25, spd: b.spd * 3, skills, charms: [], ...o });
/** the fight read event by event, as the arena does */
function watch(P, r, each) {
  const U = P.units.map((u) => ({ i: u.id, alive: !u.out, hidden: !!u.out, tn: 0, nx: null, iv: 0, shift: 0 })); let cur = null; seedClock(U, r.events);
  for (const e of r.events) {
    const before = e.e === 'turn' || e.e === 'bar' ? upcoming(U, null, 9) : null;
    clockEv(U, e);
    if (e.e === 'turn') { cur = U[e.u]; cur.tn++; } else if (e.e === 'die') { U[e.u].alive = false; if (P.units[e.u].sum) U[e.u].hidden = true; } else if (e.e === 'spawn') { U[e.u].alive = true; U[e.u].hidden = false; }
    each(e, before, U, cur);
  }
}
// 1) every turn is taken by the unit the bar showed first: classes, adult Fantomons, summons, monsters, bosses
{
  let turns = 0, wrong = 0, bars = 0, early = 0, fights = 0, spawns = 0, first = null;
  const check = (P, seed) => { const r = simulate(P, seed, true); let clk = false; fights++; watch(P, r, (e, was) => { if (e.e === 'clk') clk = true; if (e.e === 'spawn') spawns++; if (e.e === 'bar') { bars++; if (!clk) early++; } if (e.e === 'turn') { turns++; if (!was.length || was[0][0].i !== e.u) { wrong++; first = first || `seed ${seed} turn ${turns}: ${P.units[e.u].name}, shown ${was.length ? P.units[was[0][0].i].name : 'nobody'}`; } } }); };
  const C = CLASSES.map((c) => c.key), pets = PETS.map((p) => p.id);
  for (let k = 0; k < C.length * 6; k++) {
    const at = (i) => { const c = C[(k * 3 + i * 5) % C.length], s = skillsOf(c), o = k % (s.length || 1); return hero(c, [...s.slice(o), ...s.slice(0, o)].slice(0, 4), { spd: b.spd * (1 + ((k + i * 3) % 5)), pet: { id: pets[(k * 4 + i) % pets.length], rank: 34, adult: true, atk: b.atk * 2, def: b.def * 2, hp: b.hp * 3, spd: b.spd * 1.2 } }); };
    check(prepare({ mode: 'pvp', roundCap: 20, teams: [[at(0), at(1), at(2)], [at(3), at(4), at(5)]] }), 100 + k);
    const m = ALL_MOBS[(k * 37) % ALL_MOBS.length], m2 = ALL_MOBS[(k * 53 + 7) % ALL_MOBS.length];
    check(prepare({ mode: 'pve', roundCap: 15, teams: [[at(6), at(7)], [{ kind: 'mob', uid: 'a', key: m.k, level: L, count: 2 }, { kind: 'mob', uid: 'b', key: m2.k, level: L, count: 1 }]] }), 500 + k);
  }
  ok(turns > 3000 && !wrong, `${turns} turns of ${fights} fights (${spawns} units joined, ${bars} turns moved): ${wrong} not by the unit shown first${first ? ' · ' + first : ''}`);
  ok(bars > 50 && !early, `no turn is moved before the clock starts (${early})`);
}
// 2) Formation Breaker: the 20% shows at the cast, not before, and the order changes by it
{
  let casts = 0, adv = 0, moved = 0, same = 0, kept = 0, gone = 0, self = 0;
  for (let s = 1; s <= 60; s++) {
    const P = prepare({ mode: 'pvp', roundCap: 12, pvpBalance: false, teams: [[hero('Huimiezhe', [{ id: 10092, rank: 8 }], { cell: [10, 9], atk: 1 }), hero('Zhanshi', [{ id: 10008, rank: 8 }], { cell: [9, 9], atk: 1, spd: b.spd * 2.9 })], [hero('Zhanshi', [], { cell: [10, 11], spd: b.spd * 3.2 }), hero('Zhanshi', [], { cell: [9, 11], spd: b.spd * 2.7 })]] });
    const r = simulate(P, s, true); let own = [0, 0, 0, 0];
    watch(P, r, (e, was, U, cur) => {
      if (e.e === 'turn') { if (Math.abs(U[e.u].shift) > 1e-9) kept++; own[e.u] = 0; }
      if (e.e === 'cast' && e.i === 10092) casts++;
      if (e.e !== 'bar') return;
      adv++; own[e.t] += e.v; if (e.t === cur.i) self++; if (Math.abs(U[e.t].shift - own[e.t]) > 1e-9 || e.v !== -0.2) gone++;
      const ids = (L2) => L2.map(([u, k]) => u.i + ':' + k).join(' '), now = upcoming(U, null, 9); if (ids(was) === ids(now)) same++; else { moved++; const at = (L2) => L2.findIndex(([u]) => u.i === e.t); if (at(now) > at(was)) gone++; }
    });
  }
  ok(casts > 100 && Math.abs(adv / (casts * 2) - 0.5) < 0.08, `${casts} casts on two characters, ${adv} turns moved (${(100 * adv / (casts * 2)).toFixed(0)}% of them, the game says 50%)`);
  ok(self > 20, `the caster's own turn too (${self}×)`); ok(moved > adv * 0.3 && !gone, `the order on the bar changed ${moved}× at that moment, never backwards; ${same}× the 20% passed nobody`); ok(!kept, 'the mark goes when the unit acts');
}
console.log(bad ? `${bad} FAILED` : 'all order tests passed'); process.exit(bad ? 1 : 0);
