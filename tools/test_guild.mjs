// 길드 토벌: United We Stand (each challenger takes 99% less DMG for their first 3 turns) and the boss-damage figure
// node tools/test_guild.mjs
import { heroBase, replay, monteCarlo, bossTaken } from '../js/engine.js';
import { ENC } from '../js/gamedata2.js';
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const gc = ENC.find((m) => m.id === 'conquest').groups[0], N = 73, f = gc.fights[N - 1];
const boss = (uws) => ({ kind: 'mob', uid: 'b', key: f[1], count: 1, level: f[3], sr: f[4], fix: gc.st[N - 1][0], uws });
const b = heroBase(124), hero = (uid, cls, skills, o = {}) => ({ kind: 'hero', uid, name: uid, cls, level: 124, rank: 'Gold3', atk: 421000, def: 311000, hp: b.hp * 500, spd: 250000, critRate: 40, critDmg: 90, skills: skills.map((id) => ({ id, rank: 16 })), charms: [], ...o });
const setup = (heroes, uws) => ({ mode: 'pve', roundCap: 10, mobCoef: 1, teams: [heroes, [boss(uws)]] });
const mage = hero('mage', 'Huimiezhe', [10036, 10001, 10037, 10098]), dom = hero('dom', 'Zhangkongzhe', [10097]);

ok(gc.uws === 1, 'the preset turns the effect on for every floor');
{ // the same fights with and without the effect, hit by hit
  const inR = [], out = [], onBoss = [], ends = new Set();
  for (let s = 1; s <= 40; s++) {
    const A = replay(setup([mage], 1), s), B = replay(setup([mage], 0), s), id = A.meta.findIndex((m) => m.kind === 'mob'), me = A.meta.findIndex((m) => m.kind === 'hero');
    const cut = (r) => r.events.filter((e) => !(e.e === 'st' && e.k === 'dmgRed' && e.t === me)), x = cut(A), y = cut(B);
    let t = 0; for (const e of A.events) { if (e.e === 'turn' && e.u === me) t++; if (e.e === 'st' && e.t === me && e.k === 'dmgRed' && !e.on) ends.add(t); }
    t = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i].e !== y[i].e || x[i].t !== y[i].t) break;
      if (x[i].e === 'turn' && x[i].u === me) t++;
      if (x[i].e === 'hit' && x[i].t === me && y[i].d > 1e4) (t < 3 ? inR : t > 3 ? out : []).push(x[i].d / y[i].d);
      if (x[i].e === 'hit' && x[i].t === id) onBoss.push(x[i].d / y[i].d);
    }
  }
  ok(inR.length > 50 && inR.every((r) => Math.abs(r - 0.01) < 0.0003), `the boss's hits land at 1% before the character's 3rd turn (${inR.length} hits, ${Math.min(...inR).toFixed(4)}–${Math.max(...inR).toFixed(4)})`);
  ok(out.length > 50 && out.every((r) => r === 1), `after it, in full (${out.length} hits)`);
  ok([...ends].join() === '3', `the effect ends with the character's own turn ${[...ends].join()}`);
  ok(onBoss.length > 200 && onBoss.every((r) => r === 1), `the boss itself takes full DMG from the first turn (${onBoss.length} hits)`);
}
{ const r = replay(setup([mage, dom], 1), 3), on = r.events.filter((e) => e.e === 'st' && e.k === 'dmgRed' && e.on).map((e) => r.meta[e.t].kind);
  ok(on.length === 2 && on.every((k) => k === 'hero'), `each character has it (${on.length} of 2), the boss does not`); }
{ // the boss figure leaves the clone out; the party total holds it twice
  const run = (h) => { const r = monteCarlo(setup(h, 1), 40), sum = (p, k) => r.meta.reduce((v, m, i) => v + (p(m) ? r.units[i][k] : 0), 0) / r.n; return { boss: bossTaken(r), total: sum((m) => m.team === 0, 'dmg'), clone: sum((m) => m.clone, 'taken') }; };
  const a = run([mage]), c = run([dom, mage]);
  ok(Math.abs(a.boss - a.total) <= 1e-6 * a.total, `no clone: boss ${(a.boss / 1e6).toFixed(1)}M = party total`);
  ok(c.clone > 0 && Math.abs(c.total - c.boss - c.clone) <= 1e-6 * c.total, `with a clone: total ${(c.total / 1e6).toFixed(1)}M = boss ${(c.boss / 1e6).toFixed(1)}M + clone ${(c.clone / 1e6).toFixed(1)}M`);
  const mob = monteCarlo({ mode: 'pve', roundCap: 10, teams: [[mage], [{ kind: 'mob', uid: 'm', key: '3206|0', count: 2, level: 13 }]] }, 5);
  ok(bossTaken(mob) === null, 'no boss, no figure');
}
console.log(bad ? `${bad} FAILED` : 'all guild conquest tests passed'); process.exit(bad ? 1 : 0);
