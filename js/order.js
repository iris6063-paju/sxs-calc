/* The turn clock as a recorded fight stands, for the order bar at the top of the arena. Each unit keeps
 *   nx    = its next turn on the battle's clock        iv = its interval
 *   shift = how far delays (+) and advances (−) have moved that turn since its last one, as a part of the interval
 * The engine writes 'clk' events ([unit, next turn, interval]) and puts the new time on every 'bar' and 'spawn' event, so
 * the bar changes at the moment of a delay or an advance, as in the game, and not before the skill is used. */
export function clockEv(units, ev) {
  if (ev.e === 'turn') { const u = units[ev.u]; if (u.nx != null) u.nx += u.iv; u.shift = 0; } // its 'clk' follows with the exact value
  else if (ev.e === 'clk') for (const [i, n, v] of ev.c) { units[i].nx = n; units[i].iv = v; }
  else if (ev.e === 'bar') { const u = units[ev.t]; if (ev.n > 0) { u.nx = ev.n; u.shift += ev.v; } }
  else if (ev.e === 'spawn') { const u = units[ev.u]; u.nx = ev.n; u.iv = ev.iv; u.shift = 0; }
}
/** before the first turn the bar already shows who opens */
export function seedClock(units, events) { const e = events.find((x) => x.e === 'clk'); if (e) clockEv(units, e); }
/** the next n turns: [unit, which of its turns (tn = the ones it has had), whether it is the first of them] */
export function upcoming(units, cur, n) {
  const L = []; if (cur && cur.alive) L.push([cur, cur.tn, false]);
  const up = units.filter((u) => u.alive && !u.hidden && u.nx != null && u.iv > 0).map((u) => ({ u, t: u.nx, k: 0 }));
  while (up.length && L.length < n) { let b = up[0]; for (const x of up) if (x.t < b.t) b = x; b.k++; L.push([b.u, b.u.tn + b.k, b.k === 1]); b.t += b.u.iv; }
  return L;
}
