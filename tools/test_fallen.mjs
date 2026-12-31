// No engine errors, and no unit acts after it has fallen: node tools/test_fallen.mjs
// (2026-12-31: a healer that fell to Laceration on its way to an ally stopped the whole simulation)
const E = await import(process.argv[2] || '../js/engine.js'); // another engine folder's engine.js can be given to compare
let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SK = [...E.SK.values()], CH = [...E.CHARM.values()], PET = [...E.PET.values()], CLS = [...new Set(SK.map((s) => s.cls).filter((c) => typeof c === 'string'))], L = 130, b = E.heroBase(L);
const errs = new Map(), acted = new Map();
/** runs one setup; notes errors, casts by fallen units, and how often a walk ended the walker / Shattering Ice struck */
function fight(setup, seed, seen) {
  let r; try { r = E.simulate(E.prepare(setup), seed, true); } catch (e) { const k = `${e.message} (${(e.stack.split('\n')[1] || '').trim().replace(/\(.*[\\/]/, '(')})`; errs.set(k, (errs.get(k) || 0) + 1); return; }
  const down = new Set(); let mover = null;
  for (const e of r.events) {
    if (e.e === 'die') { down.add(e.u); if (e.u === mover) seen.walk++; } else if (e.e === 'turn' || e.e === 'spawn') { down.delete(e.u); mover = null; }
    else if (e.e === 'move') mover = e.u;
    else if (e.e === 'cast') { if (!e.x && down.has(e.u)) acted.set(e.n, (acted.get(e.n) || 0) + 1); if (e.u === mover && !e.x) mover = null; if (e.n === '얼음 파편') seen.ice++; }
  }
}
const report = (name, n, seen) => { ok(!errs.size, `${name}: ${n} fights without an error${errs.size ? ' — ' + [...errs].map(([k, v]) => `${v}× ${k}`).join('; ') : ''}`); ok(!acted.size, `${name}: nobody acts after falling${acted.size ? ' — ' + [...acted].slice(0, 6).map(([k, v]) => `${k} ×${v}`).join(', ') : ''}`); errs.clear(); acted.clear(); return seen; };
const hero = (R, uid, skills, charms, o = {}) => ({ kind: 'hero', uid, name: uid, cls: CLS[Math.floor(R() * CLS.length)], level: L, rank: 'Gold3', atk: b.atk * (1 + R() * 3), def: b.def * (1 + R() * 2), hp: b.hp * (2 + R() * 12), spd: b.spd * (1 + R() * 2), critRate: 10 + R() * 30, effHit: R() * 80,
  skills: skills.map((id) => ({ id, rank: 1 + Math.floor(R() * 20) })), charms: charms.map((id) => ({ id, rank: 1 + Math.floor(R() * 20) })), pet: null, ...o });

// 1) healers and shielders who must walk to an ally while carrying Laceration
{
  const seen = { walk: 0, ice: 0 }, N = 1500;
  for (let q = 1; q <= N; q++) {
    const R = rng(q * 7919), low = { hp: b.hp * (1 + R() * 3) }, heal = [[10020, 10096], [10020, 10123], [10032, 10077], [10096, 10032]][q % 4];
    fight({ mode: 'pvp', roundCap: 30, pvpBalance: true, serverDays: 150, mobCoef: 1, teams: [[hero(R, 'a1', heal, [], low), hero(R, 'a2', heal, [], low), hero(R, 'a3', [10008], [], low)], [hero(R, 'b1', [10091, 10110], [10598]), hero(R, 'b2', [10114, 10091], [10598])]] }, q, seen);
  }
  report('walking healers', N, seen); ok(seen.walk > 50, `… and the walk itself ended the walker ${seen.walk} times`);
}
// 2) Shattering Ice strikes while the expiring statuses are being taken off
{
  const seen = { walk: 0, ice: 0 }, N = 1200, ice = CH.find((c) => c.ko === '얼음 파편'), water = SK.filter((s) => s.el === 'water' && s.kind === 'dmg').map((s) => s.id);
  ok(!!ice && water.length >= 4, 'the charm and water techniques are in the data');
  for (let q = 1; q <= N; q++) {
    const R = rng(q * 104729), some = (n) => { const o = []; while (o.length < n) { const x = water[Math.floor(R() * water.length)]; if (!o.includes(x)) o.push(x); } return o; };
    const guard = () => CH.filter((c) => c.id !== ice.id)[Math.floor(R() * (CH.length - 1))].id;
    fight({ mode: 'pvp', roundCap: 30, pvpBalance: true, serverDays: 150, mobCoef: 1, teams: [[hero(R, 'a1', some(3), [ice.id]), hero(R, 'a2', some(3), [ice.id])], [hero(R, 'b1', [SK[Math.floor(R() * SK.length)].id, 10032], [guard(), guard()]), hero(R, 'b2', [SK[Math.floor(R() * SK.length)].id, 10032], [guard(), guard()])]] }, q, seen);
  }
  report('Shattering Ice', N, seen); ok(seen.ice > 100, `… and it struck ${seen.ice} times`);
}
// 3) anything against anything: random techniques, charms, Fantomons and monsters
{
  const seen = { walk: 0, ice: 0 }, N = 2000;
  for (let q = 1; q <= N; q++) {
    const R = rng(q * 15485863), pick = (a) => a[Math.floor(R() * a.length)], some = (a, n) => { const o = []; while (o.length < n) { const x = pick(a).id; if (!o.includes(x)) o.push(x); } return o; };
    let n = 0; const team = (k) => Array.from({ length: k }, () => hero(R, 'h' + n++, some(SK, 4), some(CH, 4), { pet: R() < 0.7 ? { id: pick(PET).id, rank: 10, q: 3 } : null })), pvp = q % 2;
    const foes = pvp ? team(1 + Math.floor(R() * 4)) : Array.from({ length: 1 + Math.floor(R() * 3) }, (_, i) => ({ kind: 'mob', uid: 'm' + i, key: pick(E.ALL_MOBS).k, level: 60 + Math.floor(R() * 90), count: 1 + Math.floor(R() * 4) }));
    fight({ mode: pvp ? 'pvp' : 'pve', roundCap: 30, pvpBalance: R() < 0.7, serverDays: 150, mobCoef: 1, teams: [team(1 + Math.floor(R() * 4)), foes] }, q, seen);
  }
  report('random fights', N, seen);
}
console.log(bad ? `${bad} FAILED` : 'all fallen-unit tests passed'); process.exit(bad ? 1 : 0);
