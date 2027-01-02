// Skill movement + unit size checks: node tools/test_moves.mjs
import { heroBase, prepare, simulate, monteCarlo, roster, ALL_MOBS, fpOf } from '../js/engine.js';
import { SKILLS } from '../js/gamedata.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const lv = 60, b = heroBase(lv);
const sk = (id) => SKILLS.find((s) => s.id === id);
const hero = (cls, ids, o = {}) => ({ kind: 'hero', uid: 'h' + Math.random(), cls, level: lv, atk: b.atk * 5, def: b.def * 5, hp: b.hp * 40, spd: b.spd * 3, skills: ids.map((id) => ({ id, rank: 6 })), ...o });
// a hero at a monster's own level (a hero far below it never gets a turn)
const heroAt = (L, cls, ids, o = {}) => { const bb = heroBase(L); return hero(cls, ids, { level: L, atk: bb.atk * 5, def: bb.def * 5, hp: bb.hp * 40, spd: bb.spd * 3, ...o }); };
const boss = ALL_MOBS.find((m) => m.ty === 2 && !m.st && /\|0$/.test(m.k));
const small = ALL_MOBS.find((m) => m.ty === 0 && /\|0$/.test(m.k));
const byName = (en) => ALL_MOBS.find((m) => m.en === en && /\|3$/.test(m.k));
const griffin = byName('Storm Griffin'), orochi = byName('Yamata no Orochi');
const mob = (m, extra = {}) => ({ kind: 'mob', uid: 'm' + Math.random(), key: m.k, level: m.lv || lv, sr: m.sr, count: 1, fix: m.st, ...extra });
// the hits one cast of a hero lands on one unit
const castHits = (r, heroId, tid, name) => { const i = r.events.findIndex((e) => e.e === 'cast' && e.u === heroId && (!name || e.n === name)); const o = []; for (let j = i + 1; j < r.events.length && r.events[j].e !== 'cast' && r.events[j].e !== 'turn'; j++) if (r.events[j].e === 'hit' && r.events[j].t === tid && r.events[j].k !== 3) o.push(r.events[j].d); return o; };

// 1) footprints (game data: Hieromon 4×4 / 5×5) and placement
{
  const H6 = ['Storm Griffin', 'Flamoenix', 'Yoldra', 'Yamata no Orochi', 'Primordial Loong', 'Galactic Mecha'].map(byName);
  const want = [4, 4, 4, 5, 5, 5];
  ok(H6.every((m, i) => m && m.sz === want[i]), `Hieromon bodies ${H6.map((m) => m && `${m.en} ${m.sz}×${m.sz}`).join(', ')}`);
  const meta = roster({ mode: 'pve', teams: [[hero('Zhanshi', [10000])], [mob(boss), mob(orochi), mob(griffin), mob(small, { count: 6 })]] });
  const bossM = meta.find((u) => u.key === boss.k), oM = meta.find((u) => u.key === orochi.k), gM = meta.find((u) => u.key === griffin.k);
  ok(bossM.sz === 3 && fpOf(bossM).length === 9 && oM.sz === 5 && gM.sz === 4 && fpOf(oM).length === 25 && fpOf(gM).length === 16, `boss 3×3 (${boss.en}), Orochi 5×5, Griffin 4×4`);
  const cells = new Map(); let overlap = 0, wrongSide = 0, off = 0;
  for (const u of meta) if (!u.out) for (const [dx, dy] of fpOf(u)) { const x = u.x + dx, y = u.y + dy, k = y * 21 + x; if (cells.has(k)) overlap++; cells.set(k, u.id); if (u.team === 1 && y < 11) wrongSide++; if (x < 0 || x > 20 || y < 0 || y > 19) off++; }
  ok(!overlap && !wrongSide && !off, `no overlapping cells, all on their side and the board (${cells.size} cells)`);
}
// 2) "Large targets may take multiple hits": one hit per game hit config that touches the body.
//    Water Assault is 4 rows of 3 cells (−25% per repeat): a 3×3 boss in front takes 3 hits, a 5×5 Hieromon 4.
{
  const s = sk(10003);
  ok(s && s.multi && s.rep && s.rep.d === 0.25 && s.parts && s.parts.length === 4, 'Water Assault: multi, 25% repeat decay, 4 row configs');
  // (another ready skill after it: Water Assault is not the turn's last cast, so the caster walks the least instead of keeping away)
  const P = prepare({ mode: 'pve', roundCap: 3, teams: [[hero('Fashi', [10003, 10008], { cell: [10, 9], spd: b.spd * 50 })], [mob(boss, { cell: [10, 11] })]] }); // acts first; Slash brings it next to the boss, Water Assault follows
  const WA = s.ko;
  const r = simulate(P, 7, true), hits = castHits(r, P.units.findIndex((u) => u.kind === 'hero'), P.units.findIndex((u) => u.key === boss.k), WA);
  ok(hits.length === 3, `Water Assault hits a 3×3 boss ${hits.length}× (rows it touches), damages ${hits.join(' / ')}`);
  const P5 = prepare({ mode: 'pve', roundCap: 3, teams: [[heroAt(orochi.lv, 'Fashi', [10003, 10000], { cell: [10, 9] })], [mob(orochi, { cell: [10, 13] })]] });
  const r5 = simulate(P5, 7, true), h5 = castHits(r5, P5.units.findIndex((u) => u.kind === 'hero'), P5.units.findIndex((u) => u.key === orochi.k), WA);
  ok(h5.length >= 1 && h5.length <= 4, `Water Assault hits a 5×5 Hieromon ${h5.length}× (one per row it touches, never 12 cells), ${h5.join(' / ')}`);
  const sd = sk(10106);
  if (sd && sd.parts) {
    const PD = prepare({ mode: 'pve', roundCap: 3, teams: [[heroAt(orochi.lv, sd.cls, [10106], { cell: [10, 9] })], [mob(orochi, { cell: [10, 13] })]] });
    const rd = simulate(PD, 7, true), hd = castHits(rd, PD.units.findIndex((u) => u.kind === 'hero'), PD.units.findIndex((u) => u.key === orochi.k));
    ok(hd.length >= 1 && hd.length <= 2, `Dawnburst (inner 2 grids + outer ring) hits a 5×5 Hieromon ${hd.length}× (at most 2)`);
  }
  const pS = prepare({ mode: 'pve', roundCap: 3, teams: [[hero('Fashi', [10003], { cell: [10, 9] })], [mob(small, { cell: [10, 11] })]] });
  const rs = simulate(pS, 7, true), sid = pS.units.findIndex((u) => u.key === small.k), hid = pS.units.findIndex((u) => u.kind === 'hero');
  const i2 = rs.events.findIndex((e) => e.e === 'cast' && e.u === hid); let n2 = 0; for (let j = i2 + 1; j < rs.events.length && rs.events[j].e !== 'cast' && rs.events[j].e !== 'turn'; j++) if (rs.events[j].e === 'hit' && rs.events[j].t === sid) n2++;
  ok(n2 === 1, `the same cast hits a 1-cell mob once (${n2})`);
}
// 3) dash: Flash Dash moves the caster along the line after the strike
{
  const P = prepare({ mode: 'pve', roundCap: 3, teams: [[hero('Doushi', [10016], { cell: [10, 7] })], [mob(small, { cell: [10, 11] })]] });
  const r = simulate(P, 3, true), hid = P.units.findIndex((u) => u.kind === 'hero');
  ok(r.events.some((e) => e.e === 'move' && e.u === hid && e.dash), 'Flash Dash produces a dash move');
}
// 4) knockback: Forceful Charge pushes 1-cell enemies to the side; a large boss stands firm
{
  const P = prepare({ mode: 'pve', roundCap: 4, teams: [[hero('Doushi', [10073], { cell: [10, 8] })], [mob(small, { count: 3, cell: [10, 11] })]] });
  const r = simulate(P, 5, true);
  ok(r.events.some((e) => e.e === 'move' && e.kb && P.units[e.u].team === 1), 'Forceful Charge knocks enemies back');
  const P2 = prepare({ mode: 'pve', roundCap: 4, teams: [[hero('Doushi', [10073], { cell: [10, 8] })], [mob(boss, { cell: [10, 11] })]] });
  const r2 = simulate(P2, 5, true), bid = P2.units.findIndex((u) => u.key === boss.k);
  ok(!r2.events.some((e) => e.e === 'move' && e.kb && e.u === bid), 'a 3×3 boss is not knocked back');
}
// 5) "Prioritizes large targets": Heavy Impact picks the boss over a closer small mob
{
  const P = prepare({ mode: 'pve', roundCap: 8, teams: [[hero('Zhanshi', [10009], { cell: [10, 9] })], [mob(small, { cell: [10, 11] }), mob(boss, { cell: [12, 11] })]] });
  const r = simulate(P, 9, true), hid = P.units.findIndex((u) => u.kind === 'hero'), bid = P.units.findIndex((u) => u.key === boss.k);
  const c = r.events.find((e) => e.e === 'cast' && e.u === hid);
  ok(c && c.tg[0] === bid, `Heavy Impact targets the large unit first (target ${c && c.tg[0]}, boss ${bid})`);
}
// 6) Monte Carlo still runs with large units and movement
{
  const res = monteCarlo({ mode: 'pve', roundCap: 8, teams: [[hero('Doushi', [10016, 10073]), hero('Fashi', [10003, 10000])], [mob(boss), mob(small, { count: 4 })]] }, 120);
  ok(res.n === 120 && !res.invalid, `Monte Carlo with a 3×3 boss: win ${(res.wins[0] / res.n * 100).toFixed(1)}%`);
}
// 7) the game's keep-away AI: a ranged skill's last cast of the turn is made from the edge of its range
{
  const s = sk(10000);
  ok(s && s.kd === 1 && !sk(10009).kd, 'Water Shot keeps its distance (game data RangeType Far), Heavy Impact does not');
  const P = prepare({ mode: 'pve', roundCap: 3, teams: [[hero('Fashi', [10000], { cell: [10, 5], spd: b.spd * 3 })], [mob(small, { cell: [10, 12] })]] });
  const r = simulate(P, 2, true), pos = { 0: [10, 5], 1: [10, 12] }, dists = [];
  for (const e of r.events) { if (e.e === 'move') pos[e.u] = [e.x, e.y]; if (e.e === 'cast' && e.u === 0) dists.push(Math.abs(pos[0][0] - pos[1][0]) + Math.abs(pos[0][1] - pos[1][1])); }
  ok(dists.length >= 2 && dists.every((d) => d === s.tg.r), `a mage casts Water Shot from the edge of its range (distances ${dists.join(', ')}, range ${s.tg.r})`);
}
// battle-start casts the game's AI plans like a turn (duel.json startCast "ai"): 싸움 걸기 walks up to the knight's
// movement first, so a monster starting 7 grids away is taunted before the battle and its first turn hits the knight;
// 광검진 (startCast "self") is cast where the Guardian stands
{
  const small = ALL_MOBS.find((m) => m.ty === 0 && /\|0$/.test(m.k));
  const run = (ids, cls) => { const P = prepare({ mode: 'pve', roundCap: 2, teams: [[hero(cls, ids, { name: '기사', cell: [10, 6], spd: b.spd })], [{ kind: 'mob', uid: 'x', key: small.k, level: lv, count: 1, cell: [10, 13] }]] }); const r = simulate(P, 1, true); const ft = r.events.findIndex((e) => e.e === 'turn'); return { P, ev: r.events, pre: r.events.slice(0, ft) }; };
  const { P, ev, pre } = run([10049], 'Huwei'), mi = P.units.findIndex((u) => u.kind === 'mob');
  const mt = ev.findIndex((e) => e.e === 'turn' && e.u === mi), nx = ev.findIndex((e, i) => i > mt && e.e === 'turn');
  const hits = ev.slice(mt, nx < 0 ? undefined : nx).filter((e) => e.e === 'hit' && e.a === mi);
  ok(pre.some((e) => e.e === 'move' && e.u === 0) && pre.some((e) => e.e === 'st' && e.k === 'taunt' && e.on && e.t === mi) && hits.length > 0 && hits.every((e) => e.t === 0), `싸움 걸기: walks before the battle, taunts a monster 7 grids away, its first turn hits the knight (${hits.length} hits)`);
  const g = run([10083], 'Shouhuzhe');
  ok(g.pre.some((e) => e.e === 'cast') && !g.pre.some((e) => e.e === 'move'), '광검진: cast before the battle where the Guardian stands');
}
// Taunt: a taunted unit must aim at its taunter, but its area still covers everyone else. 물안개 올가미 (all enemies within 5
// grids, pulled around the caster) cast under 싸움 걸기: hits and drags in all of them, and the caster has closed in first
const d2 = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]);
{
  const thread = (taunter) => {
    const st = { mode: 'pvp', roundCap: 6, pvpBalance: false, teams: [
      [hero('Dunjiashi', [10017], { name: '올가미', cell: [10, 8] }), hero('Dunjiashi', [], { cell: [8, 6] })],
      [hero('Huwei', taunter ? [10049] : [], { name: '기사', cell: [10, 11], spd: b.spd * 4, effHit: 500 }), hero('Huwei', [], { cell: [8, 11] }), hero('Huwei', [], { cell: [12, 11] })]] };
    const P = prepare(st), me = P.units.findIndex((u) => u.name === '올가미'), kn = P.units.findIndex((u) => u.name === '기사'), o = { casts: 0, missed: 0, others: 0, pulls: 0, closer: 1, late: 1, far: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const ev = simulate(P, seed, true).events, pos = P.units.map((u) => [u.x, u.y]), alive = new Set(P.units.filter((u) => !u.pet && !u.out).map((u) => u.id)); let tn = false;
      for (let i = 0; i < ev.length; i++) {
        const e = ev[i]; if (e.e === 'move') pos[e.u] = [e.x, e.y]; if (e.e === 'die') alive.delete(e.u); if (e.e === 'st' && e.t === me && e.k === 'taunt') tn = !!e.on;
        if (e.e !== 'cast' || e.i !== 10017 || tn !== taunter) continue;
        const c = pos[me], foes = [...alive].filter((k) => P.units[k].team === 1 && d2(pos[k], c) <= 5), was = new Map(foes.map((k) => [k, pos[k]]));
        o.casts++; o.missed += foes.filter((k) => !e.tg.includes(k)).length; o.others += e.tg.filter((k) => k !== kn).length; if (d2(pos[kn], c) > 1) o.far++;
        let hitN = 0; for (let j = i + 1; j < ev.length && ev[j].e !== 'turn' && ev[j].e !== 'cast'; j++) { if (ev[j].e === 'hit' && ev[j].a === me) hitN++; if (ev[j].e === 'move' && ev[j].pull) { o.pulls++; if (hitN < e.tg.length) o.late = 0; if (d2([ev[j].x, ev[j].y], c) >= d2(was.get(ev[j].u), c)) o.closer = 0; } }
      }
    }
    return o;
  };
  const a = thread(true), n = thread(false);
  ok(a.casts > 5 && a.others > 0 && a.missed === 0 && a.pulls > 0, `물안개 올가미 while taunted: catches every enemy within 5 grids, not only the taunter (${a.casts} casts, ${a.others} others hit, ${a.pulls} pulled, ${a.missed} missed)`);
  ok(a.far === 0, `a taunted character closes in on its taunter before it casts (${a.far} casts from afar)`);
  ok(n.casts > 5 && n.missed === 0 && n.pulls > 0 && a.closer && n.closer && a.late && n.late, `not taunted: the same area (${n.casts} casts, ${n.pulls} pulled); the damage lands first and every pull ends closer to the caster`);
}
// a taunted monster's area attack also strikes the knight's companion standing in it
{
  const area = ALL_MOBS.find((m) => m.ty === 0 && m.sk.some((s) => s.tg && s.tg.t === 'A' && s.tg.r >= 4 && !s.kind));
  const P = prepare({ mode: 'pve', roundCap: 6, teams: [[hero('Huwei', [10049], { name: '기사', cell: [10, 8], effHit: 500 }), hero('Huwei', [], { cell: [9, 8] })], [mob(area, { level: lv, cell: [10, 11] })]] }), mi = P.units.findIndex((u) => u.kind === 'mob');
  let casts = 0, both = 0;
  for (let seed = 1; seed <= 12; seed++) { let tn = false; for (const e of simulate(P, seed, true).events) { if (e.e === 'st' && e.t === mi && e.k === 'taunt') tn = !!e.on; if (tn && e.e === 'cast' && e.u === mi && e.sh === 'A' && e.ar >= 4) { casts++; if (e.tg.length === 2) both++; } } }
  ok(casts > 0 && both === casts, `${area && area.en} while taunted: its wide attack reaches both heroes (${both}/${casts} casts)`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all movement / size tests passed');
process.exit(bad ? 1 : 0);
