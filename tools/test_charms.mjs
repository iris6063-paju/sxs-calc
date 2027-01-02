// Charms modelled from their game hooks (2026-11-21): node tools/test_charms.mjs
import { heroBase, prepare, simulate, ALL_MOBS, skillNumbers, flatBase, SK, charmFixed, statBases, subOfLevel } from '../js/engine.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const L = 130, b = heroBase(L), small = ALL_MOBS.find((m) => m.ty === 0 && /\|0$/.test(m.k));
const hero = (o = {}) => ({ kind: 'hero', uid: 'h' + Math.random(), name: '영웅', cls: 'Modaoshi', level: L, atk: b.atk * 3, def: b.def * 20, hp: b.hp * 300, spd: b.spd * 3, skills: [{ id: 10000, rank: 6 }], charms: [], cell: [10, 9], ...o });
const foe = (o = {}) => ({ kind: 'mob', uid: 'm', key: small.k, level: L, count: 3, cell: [10, 14], ...o });
const many = (teams, n = 12, cap = 10, mode = 'pve') => { const out = []; for (let s = 1; s <= n; s++) { const P = prepare({ mode, roundCap: cap, teams }); out.push({ P, r: simulate(P, s, true) }); } return out; };
const label = (runs, name) => runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'cast' && e.n === name).length, 0);

// Repelling Wind (Archmage): an enemy stepping within 2 grids is struck and knocked back
{
  const runs = many([[hero({ skills: [], charms: [{ id: 10566, rank: 6 }] })], [foe()]]);
  const n = label(runs, '저항의 바람');
  const kb = runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'move' && e.kb).length, 0);
  ok(n > 0 && kb > 0, `Repelling Wind fires (${n}×) and knocks back (${kb}×)`);
}
// Gale Shield: when its shield breaks, Wind DMG and a knockback on the enemies next to it; Chaos Aura: 25% extra Wind
// DMG with a 60% base chance to knock back (game data: skills 10870 and 10850)
{
  const runs = many([[hero({ skills: [], hp: b.hp * 20, def: b.def, charms: [{ id: 10513, rank: 6 }] })], [foe({ level: L + 10, cell: [10, 12] })]], 16);
  const n = label(runs, '윈드 실드'), per = runs.map(({ r }) => r.events.filter((e) => e.e === 'cast' && e.n === '윈드 실드').length);
  let hits = 0, kb = 0; for (const { r } of runs) { const i = r.events.findIndex((e) => e.e === 'cast' && e.n === '윈드 실드'); if (i < 0) continue; for (let j = i + 1; j < r.events.length && !['turn', 'end'].includes(r.events[j].e); j++) { const e = r.events[j]; if (e.e === 'hit' && e.a === 0 && e.el === 'wind') hits++; if (e.e === 'move' && e.kb) kb++; } }
  ok(n > 0 && Math.max(...per) === 1 && hits > 0 && kb > 0, `Gale Shield bursts once when it breaks (${n} of 16 fights, ${hits} hits, ${kb} pushed)`);
  const au = many([[hero({ skills: [{ id: 10008, rank: 6 }], atk: 1, charms: [{ id: 10512, rank: 6 }] })], [foe({ count: 1, cell: [10, 11] })]], 24);
  const pushed = au.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'move' && e.kb && e.u !== 0).length, 0);
  ok(pushed > 0, `Chaos Aura knocks back (${pushed}×)`);
}
// Frost Guard (Archmage): a turn with no technique → Icebound DMG RES, a heal when the next turn starts
{
  const runs = many([[hero({ skills: [], charms: [{ id: 10605, rank: 6 }] })], [foe({ level: L + 5 })]]);
  const red = runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'st' && e.k === 'dmgRed' && e.on && e.t === 0).length, 0);
  const heals = runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'heal' && e.a === 0 && e.t === 0).length, 0);
  ok(red > 0 && heals > 0, `Frost Guard: Icebound ${red}×, heals ${heals}×`);
}
// Soul Impact + Soulbond Restoration: a fading summon hits around it and heals its caster
{
  const runs = many([[hero({ skills: [{ id: 10019, rank: 6 }], charms: [{ id: 10530, rank: 6 }, { id: 10600, rank: 6 }], hp: b.hp * 40 })], [foe({ count: 4, level: L + 8 })]], 8, 14);
  ok(label(runs, '소울 임팩트') > 0, `Soul Impact when a summon goes (${label(runs, '소울 임팩트')}×)`);
}
// Resurrection: an allied adventurer is revived once
{
  const weak = hero({ uid: 'w', name: '약함', hp: b.hp * 0.5, def: b.def, skills: [], cell: [10, 9] });
  const runs = many([[weak, hero({ uid: 'r', name: '부활', skills: [], hp: b.hp * 400, charms: [{ id: 10531, rank: 6 }], cell: [12, 8] })], [foe({ count: 5, level: L + 10 })]], 10, 12);
  ok(label(runs, '리바이벌') > 0, `Resurrection revives (${label(runs, '리바이벌')}×, at most once a fight)`);
  ok(runs.every(({ r }) => r.events.filter((e) => e.e === 'cast' && e.n === '리바이벌').length <= 1), 'once per battle');
}
// Shadow Vengeance: the first lethal hit leaves 1 HP and Shadow Form
{
  const runs = many([[hero({ skills: [], hp: b.hp * 1.5, def: b.def, charms: [{ id: 10586, rank: 6 }] })], [foe({ count: 5, level: L + 10 })]], 10, 12);
  ok(label(runs, '섀도우 형태') > 0, `Shadow Vengeance saves once (${label(runs, '섀도우 형태')}×)`);
}
// Rejuvenating Elixir: an ally dropping under 50% drinks a potion
{
  const weak = hero({ uid: 'w', name: '약함', hp: b.hp * 3, def: b.def, skills: [], cell: [10, 9] });
  const runs = many([[weak, hero({ uid: 'e', name: '약사', skills: [], hp: b.hp * 400, charms: [{ id: 10632, rank: 6 }], cell: [12, 8] })], [foe({ count: 5, level: L + 8 })]], 10, 12);
  ok(label(runs, '재생의 영약') > 0, `Rejuvenating Elixir heals (${label(runs, '재생의 영약')}×)`);
}
// Flaming Heel: moving deals Fire DMG next to the mover
{
  const runs = many([[hero({ cls: 'Zhanshi', skills: [{ id: 10008, rank: 6 }], charms: [{ id: 10622, rank: 6 }] })], [foe()]]);
  ok(label(runs, '불꽃 발걸음') > 0, `Flaming Heel after a move (${label(runs, '불꽃 발걸음')}×)`);
}
// Overload Protection: a shield per 15% max HP lost within a turn
{
  const runs = many([[hero({ skills: [], hp: b.hp, def: b.def, charms: [{ id: 10573, rank: 6 }] })], [foe({ count: 6, level: L + 8 })]], 8, 10);
  const sh = runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'shield' && e.t === 0).length, 0);
  ok(sh > 0, `Overload Protection shields (${sh}×)`);
}
// Flaming Path: burning ground around the caster at turn start
{
  const runs = many([[hero({ skills: [], charms: [{ id: 10561, rank: 6 }] })], [foe()]]);
  const tiles = runs.reduce((a, { r }) => a + r.events.filter((e) => e.e === 'trap' && e.on && e.burn).length, 0);
  ok(tiles > 0, `Flaming Path lays burning ground (${tiles} tiles)`);
}
// Oath of Vigil: the guardian takes part of the guarded ally's DMG
{
  const guarded = hero({ uid: 'g', name: '보호받음', hp: b.hp * 50, def: b.def, skills: [], cell: [10, 9] });
  const runs = many([[guarded, hero({ uid: 'v', name: '수호', skills: [], hp: b.hp * 400, charms: [{ id: 10580, rank: 6 }], cell: [12, 8] })], [foe({ count: 5, level: L + 5 })]], 6, 8);
  const shared = runs.reduce((a, { P, r }) => a + r.events.filter((e) => e.e === 'hit' && e.t === 1 && P.units[e.a].kind === 'mob').length, 0);
  ok(shared > 0, `Vigil: the guardian takes hits meant for the guarded (${shared} hits)`);
}
// a hero without charms is unaffected
{
  const P = prepare({ mode: 'pve', teams: [[hero()], [foe()]] }); const r = simulate(P, 1, true);
  ok(r.winner >= 0, 'plain fight still runs');
}
// unique effects ("해당 효과는 유일합니다"): the same status from two casters stays one; different skills' statuses of one kind stand side by side
{
  const H = (uid, name, cls, skills, charms, cell, o = {}) => ({ kind: 'hero', uid, name, cls, level: L, atk: b.atk * 3, def: b.def * 5, hp: b.hp * 50, spd: b.spd * 3, skills: skills.map((id) => ({ id, rank: 6 })), charms: charms.map((id) => ({ id, rank: 6 })), cell, ...o });
  const foeH = [H('f1', '상대', 'Huwei', [10000], [], [10, 15])];
  // Iron Fortress on two Paladins: each ally gets one DEF buff at battle start (the second replaces the first)
  const P1 = prepare({ mode: 'pvp', roundCap: 2, teams: [[H('p1', '성기A', 'Dunjiashi', [10000], [10571], [9, 9]), H('p2', '성기B', 'Dunjiashi', [10000], [10571], [11, 9]), H('t', '대상', 'Huwei', [10000], [], [10, 9])], foeH] });
  const e1 = simulate(P1, 1, true).events, t1 = e1.findIndex((e) => e.e === 'turn');
  const fresh = [0, 1, 2].map((id) => e1.slice(0, t1).filter((e) => e.e === 'st' && e.t === id && e.k === 'defUp' && e.on && !e.u).length);
  ok(fresh.every((n) => n === 1), `Iron Fortress ×2: one DEF buff on each ally (${fresh.join(', ')})`);
  // Sanctified Soul (unique, allies) after an ally's own Magic Armor: both DMG reductions stay
  const P2 = prepare({ mode: 'pvp', roundCap: 2, teams: [[H('s', '장막', 'Xianzhe', [10108], [], [9, 9], { spd: b.spd * 2 }), H('m', '갑옷', 'Fashi', [10102], [], [10, 9])], foeH] });
  const e2 = simulate(P2, 3, true).events, sTurn = e2.findIndex((e) => e.e === 'turn' && e.u === 0), next = e2.findIndex((e, i) => i > sTurn && e.e === 'turn');
  const onArmor = e2.slice(sTurn, next < 0 ? undefined : next).filter((e) => e.e === 'st' && e.t === 1 && e.k === 'dmgRed' && e.on);
  ok(onArmor.length > 0 && onArmor.every((e) => !e.u), `Sanctified Soul next to Magic Armor: added beside it, not replacing it (${onArmor.map((e) => (e.u ? 'replaced' : 'added')).join(', ')})`);
}
// Rating stats from charms (mastery, affinity, Effect Hit) follow the level curve of the hero's sub-rank family at its
// level (charmFixed: the game's rank multiplier × curve). 숙련 III (Silver3, cap Lv100) at Lv103 reads the Expert
// family's curve at 103, 아크 I (Gold1) at Lv103 the Champion family's; Effect Hit is that number over the Effect base
{
  const unit = (level, rank, charms) => prepare({ mode: 'pvp', roundCap: 5, teams: [[hero({ level, rank, skills: [{ id: 10034, rank: 6 }, { id: 10038, rank: 6 }], charms, cell: [10, 6] })], [hero({ level, rank, cell: [10, 14] })]] }).units[0];
  const near = (a, b, m = 1) => Math.abs(a - b) <= m;
  for (const [lv, rk] of [[100, 'Silver3'], [103, 'Silver3'], [103, 'Gold1'], [95, 'Silver3']]) {
    const none = unit(lv, rk, []);
    const m = unit(lv, rk, [{ id: 10604, rank: 10 }]).mastery - none.mastery, mW = charmFixed(10604, 'ElementMaster', 10, rk, lv);
    const e = unit(lv, rk, [{ id: 10559, rank: 10 }]).effHit - none.effHit, eW = charmFixed(10559, 'EffectRate', 10, rk, lv) / statBases(lv, rk).eff;
    const a = unit(lv, rk, [{ id: 10520, rank: 10 }]).affEl.fire - (none.affEl.fire || 0), aW = charmFixed(10520, 'FireDamageAdd', 10, rk, lv);
    ok(mW > 0 && near(m, mW) && near(e, eW, 1e-9) && near(a, aW, 1e-6), `${rk} Lv${lv}: 쾌속 영창 mastery +${m} (curve ${Math.round(mW)}), 통찰 Effect Hit +${(e * 100).toFixed(2)}%, 불타는 심장 fire affinity +${Math.round(a)}`);
  }
  const ch = [{ id: 10604, rank: 10 }, { id: 10602, rank: 11 }, { id: 10559, rank: 10 }, { id: 10520, rank: 10 }];
  const at103 = unit(103, 'Silver3', ch), g103 = unit(103, 'Gold1', ch);
  ok(g103.mastery > at103.mastery, `아크 I Lv103 reads its own family's larger curve (${g103.mastery} > ${at103.mastery})`);
  ok(at103.mastery / at103.bMas < 1.5 && g103.mastery / g103.bMas < 1.5, `charm mastery stays a sane share of the rank base (${(at103.mastery / at103.bMas).toFixed(2)}, ${(g103.mastery / g103.bMas).toFixed(2)})`);
}
// Erosion from game data (2026-11-28): each source ticks with its own trigger skill (duel.json statuses → trig), one
// status per caster and source whose duration grows on a re-application, no ticks once the caster is down
{
  const near = (a, b, m) => Math.abs(a - b) <= m;
  const db = skillNumbers(10081, 12, 104), mb = skillNumbers(10064, 16, 104);
  ok(near(db.dc, 0.1137, 1e-6) && near(db.df, 0.468 * flatBase(2, 104), 1), `Dark Bullet r12 Erosion: 11.37% + 0.468 × fixed (${(db.dc * 100).toFixed(2)}%, ${Math.round(db.df)})`);
  ok(near(mb.dc, 0.1638, 1e-6) && near(mb.df, 0.8305 * flatBase(3, 104), 1), `Mana Blast r16 Erosion: 16.38% + 0.8305 × fixed (${(mb.dc * 100).toFixed(2)}%, ${Math.round(mb.df)})`);
  const sage = (o = {}) => ({ kind: 'hero', uid: 'e' + Math.random(), name: '비술', cls: 'Mishushi', level: 104, atk: 124000, def: 137000, hp: 728000, spd: 116000, skills: [{ id: 10081, rank: 12 }, { id: 10064, rank: 16 }], charms: [{ id: 10565, rank: 16 }, { id: 10585, rank: 17 }], cell: [10, 8], ...o });
  const tank = (o = {}) => ({ kind: 'hero', uid: 't' + Math.random(), name: '표적', cls: 'Dunjiashi', level: 104, atk: 1000, def: 137000, hp: 40000000, spd: 90000, skills: [], cell: [10, 11], ...o });
  const u0 = prepare({ mode: 'pvp', roundCap: 5, teams: [[sage()], [tank()]] }).units[0];
  // the fixed part is the hero's sub-rank family curve (no rank set: the level's own sub-rank), as the game's curve gives it
  const sb = subOfLevel(104);
  ok(near(u0.ch.inflicts[0].e.coef, 0.5061, 1e-6) && near(u0.ch.inflicts[0].e.flat, 2.56575 * flatBase(2, 104, sb), 1) && near(u0.ch.inflicts[0].e.flat, charmFixed(10565, 'SkillFixedAttack1', 16, sb, 104), 2), `Shadow Erosion r16: 50.61% + 2.56575 × fixed (game skill 11360)`);
  ok(near(u0.ch.erodeTwice.coef, 0.6327, 1e-6) && near(u0.ch.erodeTwice.flat, 3.61584 * flatBase(3, 104, sb), 1) && near(u0.ch.erodeTwice.flat, charmFixed(10585, 'SkillFixedAttack1', 17, sb, 104), 2), `Linked Misfortune r17: 63.27% + 3.61584 × fixed (game skill 12540)`);
  const runs = many([[sage()], [tank()]], 6, 12, 'pvp');
  let ticks = 0, dup = 0, longer = 0;
  const srcs = new Set();
  for (const { P, r } of runs) {
    let seen = new Set();
    for (const e of r.events) {
      if (e.e === 'turn') seen = new Set();
      if (e.e === 'cast' && e.n.startsWith('침식(')) { ticks++; srcs.add(e.n); const k = e.u + e.n + e.tg[0]; if (seen.has(k)) dup++; seen.add(k); }
      if (e.e === 'st' && e.k === 'dot' && e.u && e.d > 3) longer++;
    }
  }
  ok(ticks > 0 && srcs.size >= 3, `Erosion ticks under their sources' names (${[...srcs].join(', ')}; ${ticks} ticks)`);
  ok(dup === 0, `one Erosion per caster and source: never two ticks of one source in a turn (${dup})`);
  ok(longer > 0, `re-inflicting adds to the duration (${longer} refreshes past 3 turns)`);
  // the caster down: its Erosion stops (forbidOnApplicatorDie)
  const frail = many([[sage({ hp: 200000, def: 20000 })], [tank({ atk: 900000, spd: 60000, skills: [{ id: 10049, rank: 10 }] })]], 8, 12, 'pvp');
  let after = 0, died = 0;
  for (const { r } of frail) { let dead = false; for (const e of r.events) { if (e.e === 'die' && e.u === 0) { dead = true; died++; } if (dead && e.e === 'cast' && e.u === 0 && e.n.startsWith('침식(')) after++; } }
  ok(died > 0 && after === 0, `no Erosion ticks after the caster falls (${died} falls, ${after} ticks after)`);
}
// Terminate Shadow: "triggers all Erosion stacks immediately" — every Erosion on the target fires at once (3× each,
// assumed); the card has a translated description and marks the count as an assumption
{
  const ts = SK.get(10078);
  ok(!!ts.desc && /침식/.test(ts.desc) && ts.sp.k === 'erode' && ts.sp.est === 1 && /가정/.test(ts.note || ''), 'Terminate Shadow: translated description, trigger count marked as assumed');
  const sage = { kind: 'hero', uid: 'ts', name: '종결', cls: 'Mishushi', level: 104, atk: 124000, def: 137000, hp: 728000, spd: 116000, skills: [{ id: 10081, rank: 12 }, { id: 10078, rank: 11 }], charms: [{ id: 10565, rank: 16 }], cell: [10, 8] };
  const tank = { kind: 'hero', uid: 'tt', name: '표적', cls: 'Dunjiashi', level: 104, atk: 1000, def: 137000, hp: 40000000, spd: 90000, skills: [], cell: [10, 11] };
  let casts = 0, fired = 0, odd = 0;
  for (const { r } of many([[sage], [tank]], 6, 10, 'pvp')) {
    for (let i = 0; i < r.events.length; i++) {
      const e = r.events[i]; if (!(e.e === 'cast' && e.u === 0 && e.n === '터미네이트 섀도')) continue;
      casts++; const per = new Map();
      for (let j = i + 1; j < r.events.length; j++) { const x = r.events[j]; if (x.e === 'turn' || (x.e === 'cast' && !(x.u === 0 && x.n.startsWith('침식(')))) break; if (x.e === 'cast') { fired++; per.set(x.n, (per.get(x.n) || 0) + 1); } }
      for (const n of per.values()) if (n % 3) odd++;
    }
  }
  ok(casts > 0 && fired > 0 && odd === 0, `Terminate Shadow triggers the target's Erosion at once, 3× per Erosion (${casts} casts, ${fired} triggered ticks)`);
}
// Shadow Form: "combat skill cooldowns reduced by 2 turns" — Terminate Shadow (CD 2) is ready on the next turn
{
  const sage = { kind: 'hero', uid: 'sv', name: '그림자', cls: 'Mishushi', level: 104, atk: 124000, def: 30000, hp: 300000, spd: 116000, skills: [{ id: 10078, rank: 10 }], charms: [{ id: 10586, rank: 14 }], cell: [10, 9] };
  const brute = { kind: 'hero', uid: 'br', name: '강타', cls: 'Kuangzhanshi', level: 104, atk: 400000, def: 137000, hp: 40000000, spd: 60000, skills: [{ id: 10011, rank: 10 }], cell: [10, 11] };
  let shadowN = 0, readyN = 0;
  for (const { r } of many([[sage], [brute]], 12, 12, 'pvp')) {
    const i = r.events.findIndex((e) => e.e === 'cast' && e.u === 0 && e.n === '섀도우 형태'); if (i < 0) continue;
    shadowN++;
    const t = r.events.findIndex((e, j) => j > i && e.e === 'turn' && e.u === 0); if (t < 0) continue;
    const end = r.events.findIndex((e, j) => j > t && e.e === 'turn');
    if (r.events.slice(t, end < 0 ? undefined : end).some((e) => e.e === 'cast' && e.u === 0 && e.n === '터미네이트 섀도')) readyN++;
  }
  ok(shadowN > 0 && readyN === shadowN, `Shadow Form: Terminate Shadow cast on the next turn every time (${readyN}/${shadowN})`);
}
// Reflective Armor: under a shield, every technique hit taken comes back as a Light counter skill (trig 11480). DMG taken × % +
// fixed is the base of a normal hit, so the attacker's DEF and skill-DMG reduction cut it: never the raw percentage
{
  const duel = (o = {}) => {
    const st = { mode: 'pvp', roundCap: 6, pvpBalance: false, teams: [
      [hero({ name: '반사', def: b.def * 2, hp: b.hp * 60, skills: [], charms: [{ id: 10567, rank: 19 }, ...(o.bare ? [] : [{ id: 10513, rank: 20 }])], cell: [10, 9] })],
      [hero({ name: '공격', def: b.def * (o.def || 2), hp: b.hp * 400, critRes: 90, skills: [{ id: o.skill || 10000, rank: 6 }], cell: [10, 11] })]] };
    const P = prepare(st), D = P.units.find((u) => u.name === '반사'), A = P.units.find((u) => u.name === '공격'), di = P.units.indexOf(D), ai = P.units.indexOf(A), out = { n: 0, sum: 0, inc: 0, bad: 0, worst: 0, hits: 0, per: 0, plain: 0 };
    for (let s = 1; s <= 10; s++) {
      const ev = simulate(P, s, true).events; let inCast = 0, sh = false, cur = 0;
      for (let i = 0; i < ev.length; i++) {
        const e = ev[i]; if (e.e === 'shield' && e.t === di) cur = e.sh; if (e.e === 'cast') { inCast = 0; sh = cur > 0; }
        if (e.e !== 'hit' || e.t !== di || e.a !== ai || e.k === 3) continue;
        cur = e.sh; if (sh) out.hits++;
        if (!ev[i + 1] || ev[i + 1].e !== 'ctr') continue;
        const back = ev[i + 2], want = (e.d * D.ch.reflect + D.ch.reflectF) / (A.psdr || 1) / (A.prosdr || 1) * (D.atk / (D.atk + A.def));
        inCast++; out.per = Math.max(out.per, inCast); out.n++; out.sum += back.d; out.inc += e.d; if (back.k === 0) { out.plain++; out.worst = Math.max(out.worst, Math.abs(back.d / want - 1)); } // neither blocked nor a crit if (back.t !== ai || back.el !== 'light') out.bad++;
      }
    }
    return out;
  };
  const one = duel(), thick = duel({ def: 20 }), many5 = duel({ skill: 10001 }), bare = duel({ bare: 1 });
  ok(one.plain > 5 && !one.bad && one.worst < 0.01, `Reflective Armor: each reflection is (taken × 269.4% + fixed) through the attacker's DEF and skill-DMG reduction (${one.plain}×, off by ${(one.worst * 100).toFixed(2)}%)`);
  ok(thick.n > 5 && thick.sum / thick.n < 0.5 * one.sum / one.n, `Reflective Armor: 10× DEF on the attacker cuts it (${Math.round(one.sum / one.n)} → ${Math.round(thick.sum / thick.n)})`);
  ok(many5.per > 1 && many5.n === many5.hits, `Reflective Armor: one reflection per hit of a multi-hit skill (${many5.n} for ${many5.hits} hits under a shield, up to ${many5.per} in one cast)`);
  ok(bare.n === 0, 'Reflective Armor: nothing without a shield');
}
// Rebound: "each time a technique hit is blocked" (confirmed by the user) — one counter per blocked hit, not one per skill.
// Counter Blade stays at one counter per skill
{
  const run = (charm, blockRate, skill = 10001) => {
    const st = { mode: 'pvp', roundCap: 6, pvpBalance: false, teams: [
      [hero({ name: '방어', def: b.def * 2, hp: b.hp * 400, blockRate, critRes: 90, skills: [], charms: [{ id: charm, rank: 20 }], cell: [10, 9] })],
      [hero({ name: '공격', def: b.def * 2, hp: b.hp * 400, skills: [{ id: skill, rank: 6 }], cell: [10, 11] })]] };
    const P = prepare(st), di = P.units.findIndex((u) => u.name === '방어'), ai = P.units.findIndex((u) => u.name === '공격'), o = { hits: 0, blocked: 0, ctr: 0, max: 0, astray: 0 };
    for (let s = 1; s <= 12; s++) {
      const ev = simulate(P, s, true).events; let n = 0, last = null;
      for (let i = 0; i < ev.length; i++) {
        const e = ev[i]; if (e.e === 'cast') n = 0;
        if (e.e === 'hit' && e.t === di && e.a === ai) { o.hits++; if (e.k === 2) o.blocked++; last = e; }
        if (e.e === 'ctr' && e.u === di) { o.ctr++; n++; o.max = Math.max(o.max, n); if (charm === 10541 && last.k !== 2) o.astray++; if (ev[i + 1].e !== 'hit' || ev[i + 1].t !== ai) o.astray++; }
      }
    }
    return o;
  };
  const r = run(10541, 60), none = run(10541, 0), blade = run(10537, 0, 10011); // 2 hits from the next cell
  ok(r.blocked > 20 && r.blocked < r.hits && r.ctr === r.blocked && r.max > 1 && !r.astray, `Rebound: one counter per blocked hit (${r.ctr} counters, ${r.blocked} of ${r.hits} hits blocked, up to ${r.max} in one skill)`);
  ok(none.hits > 20 && none.ctr === none.blocked, `Rebound: hits that are not blocked get no counter (${none.ctr} counters, ${none.blocked} of ${none.hits} blocked)`);
  ok(blade.ctr > 5 && blade.hits > blade.ctr && blade.max === 1, `Counter Blade: still at most one counter per skill (${blade.ctr}× for ${blade.hits} hits)`);
}
console.log(bad ? `FAILURES: ${bad}` : 'all charm tests passed');
process.exit(bad ? 1 : 0);
