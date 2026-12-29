// Monster skills without direct damage of their own (tools/mobskills.mjs): buffs, heals, shields, stances, ground
// effects, summons. Run: node tools/test_mobskills.mjs
import { prepare, simulate, heroBase, ALL_MOBS, mobHitCoef, mobReal, mobSkillCoef } from '../js/engine.js';
import { MOB_SKILL } from './mobskills.mjs';

let bad = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) bad++; };
const mobOf = (en) => ALL_MOBS.find((m) => m.en === en && (m.map || m.sr) && !m.fixed) || ALL_MOBS.find((m) => m.en === en);
/** a sturdy party (they rarely kill, so the monster gets many turns) against one monster; cells keep them in reach */
function fight(en, { level, n = 1, seed = 1, rounds = 12, est = true, heroes = 2, atk = 0.2, spd = 0.8, cells, mc = 1 } = {}) {
  const m = mobOf(en), L = level || m.lv || (m.map === 'fa4' ? 100 : m.map === 'fa3' ? 80 : 60), b = heroBase(L);
  const party = Array.from({ length: heroes }, (_, i) => ({ kind: 'hero', uid: 'h' + i, name: '캐릭터' + i, cls: 'Zhanshi', level: L, atk: b.atk * atk, def: b.def * 50, hp: b.hp * 5e4, spd: b.spd * spd, blockRate: 0, skills: [{ id: 10008, rank: 6 }], cell: cells ? cells[i] : undefined }));
  const P = prepare({ mode: 'pve', roundCap: rounds, pvEst: est, mobCoef: mc, teams: [party, [{ kind: 'mob', uid: 'm', key: m.k, level: L, sr: m.sr, count: n, cell: [10, 11] }]] });
  const r = simulate(P, seed, true);
  return { P, r, m, ev: r.events, mob: P.units.find((u) => u.kind === 'mob' && !u.sum), U: P.units };
}
const casts = (f, name) => f.ev.filter((e) => e.e === 'cast' && f.U[e.u].team === 1 && e.n === name).length;
const stOn = (f, k, pred = () => true) => f.ev.filter((e) => e.e === 'st' && e.on && e.k === k && pred(f.U[e.t])).length;

// 1) the table reaches the data: every modelled skill sits on its monsters, and every monster still has a damaging skill
{
  const rows = Object.entries(MOB_SKILL);
  const onMobs = rows.filter(([id]) => ALL_MOBS.some((m) => m.sk.some((s) => s.id === +id)));
  ok(onMobs.length === rows.length, `all ${rows.length} table skills are on monsters (${onMobs.length})`);
  const noDmg = ALL_MOBS.filter((m) => !m.sk.some((s) => s.tg || s.h || s.kind === 'kit' || m.kit));
  ok(!noDmg.length, `every monster keeps a damaging skill${noDmg.length ? ': ' + noDmg.map((m) => m.k).join(', ') : ''}`);
  const fs = mobOf('Karasu Tengu').sk.find((s) => s.en === 'Flash Slash');
  ok(fs && fs.tg && fs.tg.t === 'Q' && fs.leap === 5 && fs.el === 'phy', 'Flash Slash (Karasu Tengu) is kept: leap 5, Physical around the landing cell');
}
// 2) self and ally buffs
{
  const f = fight('Beetle Samurai');
  const s = f.ev.find((e) => e.e === 'st' && e.on && e.k === 'defUp' && f.U[e.t].kind === 'mob');
  ok(casts(f, '방어 태세') > 0 && s && s.d === 2, 'Defensive Stance: DEF up on the caster for 2 turns');
  const g = fight('Rockwolf Sentinel', { n: 3 });
  const holders = new Set(g.ev.filter((e) => e.e === 'st' && e.on && e.k === 'atkUp' && g.U[e.t].kind === 'mob').map((e) => e.t));
  ok(casts(g, '고무') > 0 && holders.size >= 2, `Inspiration: ATK up on the allies within 2 (${holders.size} sentinels)`);
  const z = fight('Kamaitachi');
  ok(stOn(z, 'atkUp') && stOn(z, 'spdUp') && stOn(z, 'abreak'), 'Zephyr Blessing: ATK and SPD up, DEF down');
  const boon = fight('Dusty Treasure Hoarder', { rounds: 40 });
  const mx = Math.max(0, ...boon.ev.filter((e) => e.e === 'st' && e.k === 'boon').map((e) => e.n));
  ok(mx >= 2 && mx <= 10, `Underground Boon stacks (max ${mx}, cap 10)`);
}
// 3) heals, Hydration before the battle, shields that open the fight
{
  const f = fight('Gangi', { atk: 0.6 });
  ok(casts(f, '빠른 회복') > 0 && f.ev.some((e) => e.e === 'heal' && f.U[e.t].kind === 'mob' && e.v > 0), 'Quick Recovery heals the hurt caster');
  const h = fight('Horned Toad');
  const firstTurn = h.ev.findIndex((e) => e.e === 'turn'), pre = h.ev.findIndex((e) => e.e === 'cast' && e.n === '수분 보충');
  ok(pre >= 0 && pre < firstTurn, 'Hydration is cast once before the first turn');
  const n = fight('Nue');
  const sh = n.ev.find((e) => e.e === 'cast' && e.n === '고요한 혼'), firstMobTurn = n.ev.find((e) => e.e === 'turn' && n.U[e.u].kind === 'mob');
  ok(sh && n.ev.indexOf(sh) > n.ev.indexOf(firstMobTurn) && n.ev.indexOf(sh) < n.ev.findIndex((e, i) => i > n.ev.indexOf(firstMobTurn) && e.e === 'turn'), 'Calm Soul: ready on the first turn (cooldown reset at battle start)');
}
// 4) a defensive stance: immobile, Block Rate up, a counter on each blocked technique hit
{
  let blocks = 0, counters = 0, immob = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const f = fight('Shielded Sylvanwolf Warrior', { seed, cells: [[10, 9], [9, 9]] });
    const mi = f.mob.id; let castBy = null;
    immob += stOn(f, 'immob', (u) => u.id === mi);
    for (const e of f.ev) { if (e.e === 'cast') castBy = e.u; if (e.e === 'hit' && e.t === mi && e.k === 2) blocks++; if (e.e === 'hit' && e.a === mi && castBy != null && f.U[castBy].team === 0) counters++; }
  }
  ok(immob > 0 && blocks > 0 && counters > 0, `Shield Fortification: immobile, ${blocks} blocks, ${counters} counters`);
}
// 5) Taowu's Rage opens Earth's Shake; Swordlion's stances
{
  const f = fight('Taowu', { rounds: 20 });
  const mob = f.mob, esI = mob.skills.findIndex((k) => k.s.en === "Earth's Shake");
  const rageAt = f.ev.findIndex((e) => e.e === 'cast' && e.n === '격노');
  // Earth's Shake is Taowu's only square-area (Q) skill
  const quake = (from, to) => f.ev.slice(from, to).filter((e) => e.e === 'cast' && e.u === mob.id && e.sh === 'Q').length;
  ok(esI >= 0 && rageAt >= 0 && quake(0, rageAt) === 0 && quake(rageAt) > 0, `Taowu: Rage is cast, Earth's Shake waits for it (${quake(rageAt)} after)`);
  // a 3×3 body's front, square and reach are counted from its edge (game cells of Claw Swipe: [-1..1, 2]); counted from
  // the centre, the body covered its own front and the boss hardly attacked
  const atk = f.ev.filter((e) => e.e === 'cast' && e.u === mob.id && e.tg && e.tg.length && f.U[e.tg[0]].team === 0).length;
  ok(mob.sz === 3 && atk >= 40, `Taowu (3×3) reaches past its own body: ${atk} attacks in 20 rounds`);
  // "within a 2×1 grid area of the caster" is 2 wide, 1 deep (game cells [0..1, 2])
  const side = [['Inkape', 'Arm Lancer', 2], ['Horned Toad', 'Ram Rush', 2], ['Swordlion', 'Sword Control (Greatsword)', 3], ['Chaos Hound', 'Wild Claws', 3]].map(([en, n, w]) => ALL_MOBS.filter((m) => m.en === en).flatMap((m) => m.sk.filter((s) => s.en === n && s.tg.t === 'F')).every((s) => s.tg.w === w && s.tg.h === 1));
  ok(side.every(Boolean), 'A×B areas of the caster are A wide and B deep');
  const g = fight('Swordlion', { rounds: 24 });
  const sw = g.ev.filter((e) => e.e === 'cast' && /^자세 전환/.test(e.n)).map((e) => e.n);
  ok(sw.length >= 2 && sw[0].endsWith('대검') && sw[1].endsWith('쌍검'), `Swordlion: Stance Switch alternates (${sw.slice(0, 3).join(', ')})`);
}
// 6) summons: they spawn beside the caster, act, fade, and do not decide the battle
{
  const f = fight('Umibozu', { rounds: 20 });
  const sp = f.ev.filter((e) => e.e === 'spawn' && e.sum && f.U[e.u].team === 1);
  const acted = f.ev.some((e) => e.e === 'hit' && f.U[e.a].sum && f.U[e.a].team === 1 && e.d > 0);
  const faded = f.ev.some((e) => e.e === 'die' && f.U[e.u].sum && e.fade);
  ok(sp.length >= 2 && sp.every((e) => f.U[e.u].name === '물고기 병사') && acted && faded, `Fishling Summon: ${sp.length} Fishlings, they attack and fade`);
  const b = heroBase(80), P = prepare({ mode: 'pve', roundCap: 30, teams: [[{ kind: 'hero', uid: 'k', cls: 'Zhanshi', level: 80, atk: b.atk * 400, def: b.def * 50, hp: b.hp * 1e4, spd: b.spd * 2, skills: [{ id: 10008, rank: 6 }, { id: 10000, rank: 6 }], cell: [10, 9] }], [{ kind: 'mob', uid: 'u', key: mobOf('Umibozu').k, level: 80, count: 1, cell: [10, 11] }]] });
  let won = 0; for (let s = 1; s <= 10; s++) if (simulate(P, s, false).winner === 0) won++;
  ok(won === 10, 'killing the summoner wins with its Fishlings still standing');
  const g = fight('Nine-Tailed Fox', { rounds: 30, cells: [[10, 9], [11, 9]] });
  ok(casts(g, '여우 분신') === 2, `Kitsune Double: at most 2 casts a battle (${casts(g, '여우 분신')})`);
  let boom = 0; for (let seed = 1; seed <= 8; seed++) { const h = fight('Nine-Tailed Fox', { seed, rounds: 30, cells: [[10, 9], [11, 9]] }); boom += h.ev.filter((e) => e.e === 'cast' && e.n === '여우 분신 폭발' && e.tg.length).length; }
  ok(boom > 0, `Kitsune Double: clones burst on the enemies around them when they go (${boom})`);
}
// 7) a delayed bomb, a web, burning ground, Ghostly Seas
{
  const f = fight('Hot Spring Crab', { cells: [[10, 9], [11, 9]] });
  const put = f.ev.findIndex((e) => e.e === 'cast' && e.n === '심해 폭탄'), boom = f.ev.findIndex((e) => e.e === 'cast' && e.n === '심해 폭탄 폭발');
  const crabTurns = f.ev.slice(put, boom).filter((e) => e.e === 'turn' && f.U[e.u] === f.mob).length;
  ok(put >= 0 && boom > put && crabTurns === 1 && f.ev.some((e) => e.e === 'move' && e.u === f.mob.id && e.retreat), 'Deep Water Bomb: the crab backs off, the bomb bursts at the end of its next turn');
  let webHits = 0, imm = 0;
  for (let seed = 1; seed <= 6; seed++) { const w = fight('Waterflow Spider', { seed, cells: [[10, 9], [9, 9]] }); webHits += w.ev.filter((e) => e.e === 'cast' && e.n === '사냥꾼의 덫' && e.tg.length && e.pet).length; imm += stOn(w, 'immob', (u) => u.team === 0); }
  ok(webHits > 0, `Hunter's Trap: a web strikes the enemy on it (${webHits} times, ${imm} immobilized)`);
  const r = fight('Fire Rat', { cells: [[10, 9], [11, 9]] });
  ok(r.ev.some((e) => e.e === 'trap' && e.on && e.burn && e.team === 1) && r.ev.some((e) => e.e === 'cast' && e.n === '작열' && r.U[e.u].team === 1), 'Wildfire: burning cells around the rat, they burn the enemy');
  const s = fight('Walrus First Mate', { cells: [[10, 9], [11, 9]], atk: 0.05, spd: 1.6 });
  const seas = s.ev.filter((e) => e.e === 'cast' && e.n === '유령 바다');
  const anchored = s.ev.filter((e) => e.e === 'st' && e.on && e.k === 'immob' && s.U[e.t].team === 0 && e.d === 0).length;
  ok(seas.length > 0 && anchored > 0, `Perpetual Stillwater: ${seas.length} strikes at turn start, ${anchored} Ghost Anchors for that turn`);
}
// 8) estimates off: a skill with a real number (js/mobkits.js) stays, one that is only estimated leaves the monster
{
  const kit = (en, est) => fight(en, { est }).mob.skills.map((k) => k.s.en);
  ok(kit('Beetle Samurai', false).includes('Defensive Stance') && kit('Cyclopean Geocrusher', false).includes('Momentum Backlash'), 'estimates off: Defensive Stance and Momentum Backlash stay (the game data has their numbers)');
}
// 9) the game's own numbers: coefficient a hit, cooldown and opening cooldown from js/mobkits.js; the 「몹 스킬 계수」
//    setting scales them; the assumed 100% / 60% (mobHitCoef) stay for the few monsters the data does not have
{
  const sk = (en, name, mc) => fight(en, mc ? { mc } : {}).mob.skills.find((x) => x.s.en === name);
  let n = 0, off = 0, cdOff = 0; const skip = [];
  for (const m of ALL_MOBS) {
    if (m.kit || m.fixed) continue; const R = mobReal(m.k); if (!R) { if (!m.raid) skip.push(m.en); continue; }
    const P = prepare({ mode: 'pve', roundCap: 1, mobCoef: 1, pvEst: true, teams: [[{ kind: 'hero', uid: 'h', cls: 'Zhanshi', level: 60, atk: 1, def: 1, hp: 1, spd: 1, skills: [] }], [{ kind: 'mob', uid: 'm', key: m.k, level: m.lv || 60, sr: m.sr, count: 1 }]] });
    for (const k of P.units.find((u) => u.kind === 'mob' && !u.sum).skills) { const r = R[k.s.en]; if (!r) continue; n++; if (Math.abs(k.n.coef - r[0]) > 1e-9) off++; if (k.cd !== r[1] || k.init !== (r[2] || k.s.starter ? 0 : r[1] + 1)) cdOff++; }
  }
  ok(n > 300 && !off && !cdOff, `${n} skills carry the game's coefficient (${off} off), cooldown and opening cooldown (${cdOff} off)`);
  ok(skip.length <= 10, `monsters without game numbers: ${[...new Set(skip)].join(', ') || 'none'}`);
  const a = sk('Quadhorn Goat', 'Bash'), b2 = sk('Quadhorn Goat', 'Bash', 1.5), R = mobReal(mobOf('Quadhorn Goat').k);
  ok(R && R.Bash[0] < 0.6 && a.n.coef === R.Bash[0] && Math.abs(b2.n.coef - a.n.coef * 1.5) < 1e-9, `Quadhorn Goat Bash ${(100 * a.n.coef).toFixed(1)}% a hit, ×1.5 with the setting at 150%`);
  ok(mobHitCoef({ hits: 1 }, 1.5) === 1.5 && mobHitCoef({ hits: 5 }) === 0.4 && mobSkillCoef('none|0', { en: 'x', hits: 2 }) === 0.6, 'a monster the data lacks keeps the assumed coefficients');
  // the coefficients reach the damage: Bash against Stone Hammer on the same hero (both Physical, single target)
  const f = fight('Quadhorn Goat', { rounds: 40, heroes: 1, cells: [[10, 9]] });
  const per = { 1: [], 2: [] }, groups = []; let g = null;
  for (const e of f.ev) { if (e.e === 'cast') { g = f.U[e.u] === f.mob ? [] : null; if (g) groups.push(g); } else if (e.e === 'hit' && g && f.U[e.a] === f.mob) g.push(e); else if (e.e === 'turn') g = null; }
  for (const h of groups) if (per[h.length]) for (const e of h) if (e.k === 0 && e.d > 0) per[h.length].push(e.d);
  const avg = (x) => x.reduce((p, y) => p + y, 0) / x.length, r = avg(per[2]) / avg(per[1]), want = R.Bash[0] / R['Stone Hammer'][0];
  ok(per[1].length && per[2].length && Math.abs(r / want - 1) < 0.03, `Bash hits for ${(r * 100).toFixed(1)}% of Stone Hammer, ${(want * 100).toFixed(1)}% in the data (${per[2].length} / ${per[1].length} hits)`);
}
// 10) an ordinary monster casts every ready skill on its turn, in its own order (the source's simulator does the same)
{
  const f = fight('White Ape', { cells: [[10, 9], [11, 9]], rounds: 8 }); let best = 0, n = 0;
  for (const e of f.ev) { if (e.e === 'turn') n = 0; else if (e.e === 'cast' && f.U[e.u] === f.mob) best = Math.max(best, ++n); }
  ok(best === 2, `White Ape: up to ${best} skills in one turn`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all monster skill tests passed');
process.exit(bad ? 1 : 0);
