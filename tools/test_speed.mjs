// Turn rate: interval = 100000 / √(SPD × the rank's multiplier). The multiplier goes by rank, not by level.
// node tools/test_speed.mjs
import { heroBase, prepare, simulate, speedScale } from '../js/engine.js';
import { ENC } from '../js/gamedata2.js';
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const hero = (o) => ({ kind: 'hero', name: 'H', cls: 'Zhanshi', ...heroBase(o.level), hp: 1e15, atk: 1, spd: 100000, skills: [{ id: 10008, rank: 3 }], ...o });
const gc = ENC.find((m) => m.id === 'conquest').groups[0], floor = (n) => { const f = gc.fights[n - 1]; return { kind: 'mob', key: f[1], count: 1, level: f[3], sr: f[4], fix: gc.st[n - 1][0], uws: 1 }; };
const setup = (heroes, foes, mode = 'pve') => ({ mode, roundCap: 60, pvpBalance: false, teams: [heroes, foes] });
const rates = (s) => { const P = prepare(s); const r = simulate(P, 7, true), n = P.units.map(() => 0); for (const e of r.events) if (e.e === 'turn') n[e.u]++; return { P, n }; };
const scales = (s) => prepare(s).units.map((u) => u.spdS);

ok(['Norank', 'Silver', 'Gold', 'Saint'].every((r) => speedScale(r) === 1) && speedScale('Legend') === 10 && speedScale('Angel') === 150 && speedScale('Godtouched2') === 1500 && speedScale('Demigod3') === 1500, 'multipliers: 1 up to 마스터, 패러곤 10, 세인트 150, 에테리얼 이상 1500');
{ // the reported fight: 길드 토벌 73층 (아크 I, Lv202) against a Lv124 아크 III party, which never got a turn
  const boss = { ...floor(73), uws: 0 }, h = hero({ level: 124, rank: 'Gold3', spd: 274000, hp: 1e15 }), { P, n } = rates(setup([h], [boss]));
  const b = P.units.findIndex((u) => u.kind === 'mob'), a = P.units.findIndex((u) => u.kind === 'hero'), want = Math.sqrt(P.units[b].spd / 274000);
  ok(P.units[b].level === 202 && P.units[b].spdS === 1, `73층 보스 Lv${P.units[b].level} ${P.units[b].rk}: ×${P.units[b].spdS}`);
  ok(Math.abs(n[b] / n[a] - want) < 0.05, `turns ${n[b]} : ${n[a]} = ${(n[b] / n[a]).toFixed(3)} (√ of the SPD ratio ${want.toFixed(3)})`);
}
ok(scales(setup([hero({ level: 280, rank: 'Gold3' })], [hero({ level: 130, rank: 'Gold3' })], 'pvp')).join() === '1,1', '아크 III at Season Level 280 against Lv130: no extra turns');
ok(scales(setup([hero({ level: 130, rank: 'Gold3' })], [hero({ level: 170, rank: 'Legend1' })], 'pvp')).join() === '1,10', '아크 against 패러곤: ×1 and ×10 (√10 = 3.16 turns to one)');
{ // no rank set: the same rank as the monsters, as the setting says
  const i = gc.fights.findIndex((f) => /^Angel/.test(f[4])) + 1, s = i > 0 ? scales(setup([hero({ level: 124 })], [floor(i)])) : [];
  ok(i > 0 && s.join() === '150,150', `no rank set against a 세인트 boss (${i}층): the same multiplier`);
}
ok(scales(setup([hero({ level: 200 })], [hero({ level: 200, rank: 'Gold3' })], 'pvp')).join() === '1,1', 'PvP, no rank set beside a ranked one: the same multiplier');
ok(scales(setup([hero({ level: 200 })], [hero({ level: 130 })], 'pvp')).join() === '150,1', 'PvP, no ranks at all: from the level');
{ const P = prepare(setup([hero({ level: 170, rank: 'Legend1', pet: { id: 1609, rank: 10, adult: true, atk: 1000, def: 1000, hp: 1000, spd: 1000 } })], [floor(73)])), p = P.units.find((u) => u.kind === 'pet');
  ok(p && p.spdS === 10, 'a Fantomon goes by its owner'); }
console.log(bad ? `${bad} FAILED` : 'all turn-rate tests passed'); process.exit(bad ? 1 : 0);
