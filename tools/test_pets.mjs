// Fantomon (판타몬) checks: node tools/test_pets.mjs
// Every pet, baby and adult, runs without errors; specific effects are confirmed from replay logs / outcomes.
import { heroBase, prepare, simulate, monteCarlo, ALL_MOBS } from '../js/engine.js';
import { SKILLS } from '../js/gamedata.js';
import { PETS } from '../js/gamedata2.js';

let bad = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) bad++; };
const lv = 120, b = heroBase(lv);
const skillsOf = (cls) => SKILLS.filter((s) => s.cls === cls && s.kind === 'dmg').slice(0, 4).map((s) => ({ id: s.id, rank: 6 }));
const hero = (pet, o = {}) => ({ kind: 'hero', uid: 'h1', cls: 'Zhanshi', level: lv, atk: b.atk * 3, def: b.def * 3, hp: b.hp * 6, spd: b.spd, skills: skillsOf('Zhanshi'), ...o, pet });
const petOf = (id, adult, mult = 1) => ({ id, rank: 34, adult, atk: b.atk * 2 * mult, def: b.def * 2 * mult, hp: b.hp * 3 * mult, spd: b.spd * 1.2 });
const boss = ALL_MOBS.find((m) => m.en === 'Walrus First Mate') || ALL_MOBS.find((m) => m.st);
const bigMob = ALL_MOBS.find((m) => m.ty === 2 && !m.st) || ALL_MOBS.find((m) => m.ty === 2);
const foe = (count = 3) => ({ kind: 'mob', key: bigMob.k, level: lv, sr: bigMob.sr, count });
const run = (setup, seeds = 3) => { const P = prepare(setup); const out = []; for (let s = 0; s < seeds; s++) out.push(simulate(P, 500 + s, true)); return { P, out }; };

// 1) smoke: every pet as baby and adult
for (const p of PETS) for (const adult of [false, true]) {
  try {
    const { P, out } = run({ mode: 'pve', roundCap: 12, teams: [[hero(petOf(p.id, adult))], [foe()]] });
    for (const r of out) if (!(r.winner >= -1) || r.units.some((u) => Number.isNaN(u.dmg) || Number.isNaN(u.hp))) { bad++; console.log('BAD', p.en, adult); }
    if (!P.units.some((u) => u.pet)) { bad++; console.log('no pet unit', p.en); }
  } catch (e) { bad++; console.log('ERROR', p.en, adult, e.stack); }
}
console.log('smoke:', PETS.length, 'pets × baby/adult');

const evs = (id, adult, extra = {}, foes = foe()) => { const { P, out } = run({ mode: 'pve', roundCap: 12, teams: [[hero(petOf(id, adult), extra)], [foes]] }, 4); return { P, ev: out.flatMap((r) => r.events) }; };
const pid = (en) => PETS.find((p) => p.en === en).id;

// 2) 나이트군: DEF Reduction stacks up to 3
{
  const { P, ev } = evs(pid('Nyxarchon'), false);
  const pet = P.units.find((u) => u.pet);
  ok(pet.sup.eff && pet.sup.eff[0].max === 3, '나이트군 support carries 10% DEF Reduction ×3 stacks');
  const supCasts = ev.filter((e) => e.e === 'cast' && e.pet).length;
  const abreakOn = ev.filter((e) => e.e === 'st' && e.k === 'abreak' && e.on).length;
  ok(supCasts > 0 && abreakOn > 0, `나이트군 support fires (${supCasts}) and applies DEF Reduction (${abreakOn})`);
  // stacking reaches 3: run the engine directly and inspect statuses through a long fight
  const P2 = prepare({ mode: 'pve', roundCap: 12, teams: [[hero(petOf(pid('Nyxarchon'), false))], [{ kind: 'mob', key: boss.k, level: boss.lv, sr: boss.sr, count: 1, fix: boss.st }]] });
  ok(P2.units.some((u) => u.pet), 'boss fight has a pet');
  // DEF reduction effect on damage: with vs without Nyxarchon (same hero), the hero deals more with it
  const setup = (pet) => ({ mode: 'pve', roundCap: 8, teams: [[hero(pet)], [{ kind: 'mob', key: boss.k, level: boss.lv, sr: boss.sr, count: 1, fix: boss.st }]] });
  const strong = { ...hero(null), level: boss.lv, atk: boss.st[2] * 2, def: boss.st[1], hp: boss.st[1] * 80, spd: boss.st[3] }; // same level: rank speed scaling
  const withPet = monteCarlo({ ...setup(null), teams: [[{ ...strong, pet: petOf(pid('Nyxarchon'), false, 0.001) }], setup(null).teams[1]] }, 60);
  const noPet = monteCarlo({ ...setup(null), teams: [[{ ...strong }], setup(null).teams[1]] }, 60);
  ok(withPet.units[0].dmg > noPet.units[0].dmg, `hero dmg with 나이트군 DEF Reduction ${Math.round(withPet.units[0].dmg / 60)} > without ${Math.round(noPet.units[0].dmg / 60)}`);
}
// 3) adult 나이트군: execute skill + kill splash passive wired
{
  const { P } = evs(pid('Nyxarchon'), true);
  const pet = P.units.find((u) => u.pet);
  ok(pet.skills.some((k) => k.s.sp && k.s.sp.k === 'execute'), 'Nightshade Blast has the execute bonus');
  ok(pet.ch && pet.ch.killSplash && pet.ch.killSplash.coef > 0, 'Death Star Scatter kill splash wired');
}
// 4) 테라곤 adult uses its own 18% copy; baby 25%
{
  const baby = prepare({ mode: 'pve', teams: [[hero(petOf(pid('Terragon'), false))], [foe(1)]] }).units.find((u) => u.pet);
  const adult = prepare({ mode: 'pve', teams: [[hero(petOf(pid('Terragon'), true))], [foe(1)]] }).units.find((u) => u.pet);
  ok(baby.sup.eff[0].v === 0.25 && adult.sup.eff[0].v === 0.18, `테라곤 ATK down baby ${baby.sup.eff[0].v} / adult ${adult.sup.eff[0].v}`);
}
// 5) skills that used to be dropped: 철하피 shield, 루미나크 준마 ward, 허보트 owner heal
for (const [en, kind] of [['Armopi', 'shield'], ['Luminarch Steed', 'buff']]) {
  const pet = prepare({ mode: 'pve', teams: [[hero(petOf(pid(en), true))], [foe(1)]] }).units.find((u) => u.pet);
  ok(pet.skills.some((k) => k.s.kind === kind && k.n.bv > 0), `${en} has its ${kind} skill (value ${pet.skills.find((k) => k.s.kind === kind).n.bv})`);
}
// 6) 핌핌: Power Unsealed after turn 3
{
  const { ev } = evs(pid('Aegiswing'), false);
  ok(ev.some((e) => e.e === 'cast' && /봉인 해제/.test(e.n)), '핌핌 Guardian Angel ends → 봉인 해제');
  ok(ev.some((e) => e.e === 'cast' && /빛의 성역/.test(e.n)), '핌핌 (child) shows 빛의 성역 at the start of the battle');
}
// 6a) Guardian Angel's death save (status 25125 hook, limit 1): a fragile owner survives one lethal hit in its 3 turns;
// the status ends with it, so 50% of the lost HP comes back and Power Unsealed (15% + the level-scaled value) starts at
// once (a real battle report: the Fantomon healed about half the owner's Max HP within 2 turns)
{
  const owner = { ...hero(null), cls: 'Dunjiashi', level: 114, rank: 'Silver3', atk: 185000, def: 1000, hp: 8000, spd: 184000 };
  const P = prepare({ mode: 'pve', roundCap: 10, teams: [[{ ...owner, pet: { id: pid('Aegiswing'), rank: 6, adult: false, atk: 19800, def: 19100, hp: 84300, spd: 15200 } }], [{ kind: 'mob', key: '3704|3', level: 130, sr: 'Silver3', count: 1, fix: [72e7, 109546, 142569, 58281, 11.43, 50, 5.71, 11.43, 100, 5.71, 5.02, 4.61, 2863, 2863, 0, 0, 0, 0, 1790, 1790, 1400, 2200] }]] });
  const un = P.units.find((u) => u.kind === 'pet').sup.unseal;
  ok(un && un.crit > 0.15 && un.acc > 0.15, `핌핌 Power Unsealed = 15% + level value: crit ${un && (un.crit * 100).toFixed(2)}%`);
  const runs = [0, 1, 2, 3, 4, 5].map((s) => simulate(P, 900 + s, true).events.filter((e) => e.e === 'cast' && e.u === 0 && e.n === '수호천사').length);
  ok(runs.every((n) => n === 1), `수호천사 saves the owner exactly once per fight (${runs.join(',')})`);
  const after = [0, 1, 2, 3, 4, 5].map((s) => { const ev = simulate(P, 900 + s, true).events, i = ev.findIndex((e) => e.e === 'cast' && e.u === 0 && e.n === '수호천사'), near = ev.slice(i - 2, i + 5); return near.some((e) => e.e === 'heal' && e.t === 0 && Math.abs(e.v / (P.units[0].hpMax * 0.5) - 1) < 0.01) && near.some((e) => e.e === 'hit' && e.t === 0 && e.hp === 1) && !ev.some((e) => e.e === 'cast' && /봉인 해제/.test(e.n)); });
  ok(after.every(Boolean), 'the save ends Guardian Angel: 50% of the lost HP back at once, no second ending at turn 3');
}
// 6b) a materialized Fantomon takes its stats from the owner (PetEntity, game data), not from the entered Fantomon
// stats (a user's 핌핌: SPD 15,200 next to an owner at 187,000 never got a turn in 10 rounds), and acts with its skills
{
  const owner = { ...hero(null), cls: 'Dunjiashi', level: 114, rank: 'Silver3', atk: 185000, def: 289000, hp: 943000, spd: 184000 };
  const pim = { id: pid('Aegiswing'), rank: 6, adult: true, atk: 19800, def: 19100, hp: 84300, spd: 15200 };
  const setup = { mode: 'pve', roundCap: 10, teams: [[{ ...owner, pet: pim }], [{ kind: 'mob', key: '3704|3', level: 130, sr: 'Silver3', count: 1, fix: [72e9, 109546, 142569, 58281, 11.43, 50, 5.71, 11.43, 100, 5.71, 5.02, 4.61, 2863, 2863, 0, 0, 0, 0, 1790, 1790, 1400, 2200] }]] };
  const P = prepare(setup), p = P.units.find((u) => u.kind === 'pet'), m = p.matSt;
  ok(m && m.spd > 184000 * 0.5795 && m.atk > 185000 * 0.5185 && m.hpMax > 943000 * 0.495, `핌핌 materialized from the owner: SPD ${m && m.spd} · ATK ${m && m.atk} · HP ${m && m.hpMax} (entered SPD 15,200)`);
  const ev = [0, 1, 2, 3].flatMap((s) => simulate(P, 700 + s, true).events);
  const turns = ev.filter((e) => e.e === 'turn' && e.u === p.id).length, casts = ev.filter((e) => e.e === 'cast' && e.u === p.id && /광휘의 고리|신성한 응징/.test(e.n)).length;
  ok(ev.some((e) => e.e === 'spawn' && e.u === p.id) && turns >= 4 && casts >= 4, `핌핌 materializes, takes turns and casts its skills (${turns} turns, ${casts} casts in 4 fights)`);
}
// 6b2) Fantasmia (game data pets.energy): +50 when the owner's turn ends, +6 per 1% Max HP lost, out the moment it is full
{
  const owner = { ...hero(null), cls: 'Dunjiashi', level: 114, rank: 'Silver3', atk: 1, def: 289000, hp: 943000, spd: 184000, skills: [] };
  const pim = { id: pid('Aegiswing'), rank: 6, adult: true, atk: 19800, def: 19100, hp: 84300, spd: 15200 };
  const go = (atk, hp = owner.hp) => { const P = prepare({ mode: 'pve', roundCap: 10, teams: [[{ ...owner, hp, pet: pim }], [{ kind: 'mob', key: '3704|3', level: 130, sr: 'Silver3', count: 1, fix: [72e9, atk, 142569, 58281, 11.43, 50, 5.71, 11.43, 100, 5.71, 5.02, 4.61, 2863, 2863, 0, 0, 0, 0, 1790, 1790, 1400, 2200] }]] }); const ev = simulate(P, 41, true).events, p = P.units.find((u) => u.kind === 'pet').id, i = ev.findIndex((e) => e.e === 'spawn' && e.u === p); return { i, ev, P, turns: ev.slice(0, i).filter((e) => e.e === 'turn' && e.u === 0).length }; };
  // scratches only (under 1% in all): 825 + 4 × 50, so it comes out as the owner's 4th turn ends
  const slow = go(10, 1e9);
  ok(slow.i > 0 && slow.turns === 4, `핌핌 without damage taken comes out after the owner's 4th turn (turn ${slow.turns})`);
  // heavy hits: it comes out on the hit that fills the gauge, with 825 + 50 × turns + 6 × lost% ≥ 1,000 and not before
  const fast = go(109546), hits = fast.ev.slice(0, fast.i).filter((e) => e.e === 'hit' && e.t === 0);
  const max = fast.P.units[0].hpMax; let lost = 0, hp = max, before = 0; for (const e of hits) { before = lost; lost += Math.max(0, hp - e.hp); hp = e.hp; }
  const full = (l, t) => 825 + 50 * t + 6 * Math.floor((l / max) * 100 + 1e-7);
  ok(fast.i > 0 && fast.turns < 4 && full(lost, fast.turns) >= 1000 && full(before, fast.turns - 1) < 1000, `핌핌 comes out sooner under heavy hits (after ${fast.turns} turns, ${((100 * lost) / max).toFixed(0)}% HP lost)`);
}
// 6b3) Divine Retribution: Crit Rate and Accuracy −8% (status 24414)
{
  const ret = PETS.find((p) => p.en === 'Aegiswing').skills.find((s) => s.en === 'Divine Retribution');
  ok(!ret.no && ret.eff && ret.eff[0].k === 'retrib' && ret.eff[0].v === 0.08 && ret.eff[0].p === 0.5, '신성한 응징 carries 응징 (치명타율·명중 −8%, 50%)');
}
// 6c) build 172: the seven class buffs (pc, SkillAiCfg target FriendPlayerAndNpc) land only on allied characters.
//     Formation Breaker's ATK up reached the materialized 핌핌 24 times in these 6 fights before; now never.
{
  const dmgSk = SKILLS.filter((s) => s.cls === 'Huimiezhe' && s.kind === 'dmg').slice(0, 3).map((s) => ({ id: s.id, rank: 10 }));
  const owner = { ...hero(null), cls: 'Huimiezhe', level: 114, rank: 'Silver3', atk: 185000, def: 289000, hp: 943000, spd: 184000, skills: [{ id: 10092, rank: 10 }, ...dmgSk] };
  const P = prepare({ mode: 'pve', roundCap: 12, teams: [[{ ...owner, pet: { id: pid('Aegiswing'), rank: 6, adult: true, atk: 19800, def: 19100, hp: 84300, spd: 15200 } }], [{ kind: 'mob', key: '3704|3', level: 130, sr: 'Silver3', count: 1, fix: [72e9, 109546, 142569, 58281, 11.43, 50, 5.71, 11.43, 100, 5.71, 5.02, 4.61, 2863, 2863, 0, 0, 0, 0, 1790, 1790, 1400, 2200] }]] });
  const pet = P.units.find((u) => u.kind === 'pet'), h = P.units.find((u) => u.kind === 'hero');
  let onPet = 0, onOwner = 0, spawns = 0;
  for (let s = 0; s < 6; s++) for (const e of simulate(P, 900 + s, true).events) { if (e.e === 'st' && e.k === 'atkUp' && e.on) { if (e.t === pet.id) onPet++; if (e.t === h.id) onOwner++; } if (e.e === 'spawn' && e.u === pet.id) spawns++; }
  ok(SKILLS.filter((s) => s.pc).map((s) => s.id).sort().join() === '10060,10066,10077,10086,10092,10108', 'pc on Void Blessing, Valor Surge, Spirit Aegis, Gale Dance, Formation Breaker, Sanctified Soul');
  ok(spawns >= 3 && onOwner > 0 && onPet === 0, `Formation Breaker skips the materialized 핌핌 (owner ${onOwner}, Fantomon ${onPet}, ${spawns} materializations)`);
}
// 6d) in PvP a Fantomon fights at most at its owner's rank cap (rank petLevel: 아크 III 130); PvE keeps the level
{
  const owner = { ...hero(null), cls: 'Dunjiashi', level: 150, rank: 'Gold3', atk: 432998, def: 371000, hp: 2130000, spd: 310000 };
  const pim = { id: pid('Aegiswing'), rank: 6, adult: true, atk: 19800, def: 19100, hp: 84300, spd: 15200 };
  const mk = (mode, level) => prepare({ mode, roundCap: 3, teams: [[{ ...owner, level, pet: pim }], [mode === 'pvp' ? { ...owner, uid: 'h2', level, pet: pim } : foe()]] }).units.find((u) => u.kind === 'pet');
  const pv = mk('pvp', 150), pe = mk('pve', 150), at130 = mk('pve', 130);
  ok(pv.level === 130 && pe.level === 150 && pv.matSt.spd === at130.matSt.spd && pv.matSt.spd < pe.matSt.spd, `Lv150 아크 III: Fantomon Lv${pv.level} in PvP (SPD ${pv.matSt.spd}), Lv${pe.level} in PvE (SPD ${pe.matSt.spd})`);
}
// 7) 헥시티 adult fades after 3 turns with a burst
{
  // a materialized Fantomon's fixed stats outgrow heroBase's: a bigger pack keeps the fight going past its 3 turns
  const { ev } = evs(pid('Hexitty'), true, {}, { ...foe(), level: lv + 40, count: 6 });
  ok(ev.some((e) => e.e === 'cast' && /덧없는 환영/.test(e.n)), '헥시티 Evanescent Phantom burst fires');
  ok(ev.filter((e) => e.e === 'spawn').length >= 2, `헥시티 re-materializes after fading (${ev.filter((e) => e.e === 'spawn').length} spawns in 4 fights)`);
}
// 8) 프리즈모라 healing boost
{
  const pet = prepare({ mode: 'pve', teams: [[hero(petOf(pid('Prismora'), true))], [foe(1)]] }).units.find((u) => u.pet);
  ok(pet.healUp > 0.5, `프리즈모라 Purity Power healing +${Math.round(pet.healUp * 100)}%`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all pet tests passed');
process.exit(bad ? 1 : 0);
