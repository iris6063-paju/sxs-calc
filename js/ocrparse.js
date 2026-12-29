// Reading the game's stats screen out of recognised words. Pure functions (no DOM) so tools/test_ocr.mjs can run them.
//   prep()  : any capture (light or dark panel, busy backdrop) → dark text on white
//   parse() : words with boxes → [{ key, v, plus, check, … }]

export const ELS = [['wind', '바람', 'Wind'], ['water', '물', 'Water'], ['fire', '불', 'Fire'], ['light', '빛', 'Light'], ['dark', '어둠', 'Dark']];

// kind: flat = plain number, pct = percent, pair = percent with a "+number" behind it
export const STATS = [
  { key: 'level', ko: '레벨', kind: 'level', al: ['레벨', 'Lv', 'Level'] },
  { key: 'atk', ko: '공격', kind: 'flat', al: ['공격', '공격력', 'ATK', 'Attack'] },
  { key: 'def', ko: '방어', kind: 'flat', al: ['방어', '방어력', 'DEF', 'Defense'] },
  { key: 'hp', ko: '생명', kind: 'flat', al: ['생명', '생명력', '최대 생명', '최대 생명력', 'HP', 'Max HP', 'Health'] },
  { key: 'spd', ko: '속도', kind: 'flat', al: ['속도', 'SPD', 'Speed'] },
  { key: 'critRate', ko: '치명타율', kind: 'pair', al: ['치명타율', '치명타 확률', 'Crit Rate', 'Critical Rate'] },
  { key: 'critDmg', ko: '치명타 대미지', kind: 'pair', al: ['치명타 대미지', '치명타 피해', 'Crit DMG', 'Critical Damage', 'Crit Damage'] },
  { key: 'critRes', ko: '치명타 저항', kind: 'pair', al: ['치명타 저항', 'Crit RES', 'Critical Resistance', 'Crit Resistance'] },
  { key: 'blockRate', ko: '막기율', kind: 'pair', al: ['막기율', '막기 확률', 'Block Rate'] },
  { key: 'blockEff', ko: '막기 대미지 저항', kind: 'pair', al: ['막기 대미지 저항', 'Block DMG RES', 'Block Damage Resistance', 'Block Effect'] },
  { key: 'acc', ko: '명중', kind: 'pair', al: ['명중', '명중률', 'Accuracy', 'Hit Rate'] },
  { key: 'dmgBoost', ko: '대미지 보너스', kind: 'pct', al: ['대미지 보너스', 'DMG Bonus', 'Damage Bonus', 'DMG Boost'] },
  { key: 'dmgRes', ko: '대미지 저항', kind: 'pct', al: ['대미지 저항', 'DMG RES', 'Damage Resistance'] },
  { key: 'healBoost', ko: '치유 보너스', kind: 'pct', al: ['치유 보너스', 'Healing Bonus', 'Heal Bonus'] },
  { key: 'pvpAdd', ko: '캐릭터 대미지 증가', kind: 'pct', al: ['캐릭터 대미지 증가', '유저 대미지 증가', 'PvP 대미지 보너스', 'PvP DMG Bonus', 'PvP Damage Bonus'] },
  { key: 'pvpRes', ko: '유저 대미지 저항', kind: 'pct', al: ['유저 대미지 저항', '캐릭터 대미지 저항', 'PvP 대미지 저항', 'PvP DMG RES', 'PvP Damage Resistance'] },
  { key: 'pveAdd', ko: '몬스터 대미지 증가', kind: 'pct', al: ['몬스터 대미지 증가', 'PvE 대미지 보너스', 'PvE DMG Bonus', 'PvE Damage Bonus'] },
  { key: 'pveRes', ko: '몬스터 대미지 저항', kind: 'pct', al: ['몬스터 대미지 저항', 'PvE 대미지 저항', 'PvE DMG RES', 'PvE Damage Resistance'] },
  { key: 'effHitV', ko: '효과 적중', kind: 'flat', al: ['효과 적중', 'Effect Hit', 'Effect Hit Rate'] },
  { key: 'effResV', ko: '효과 저항', kind: 'flat', al: ['효과 저항', 'Effect RES', 'Effect Resistance'] },
  { key: 'mastery', ko: '원소 마스터리', kind: 'flat', al: ['원소 마스터리', 'Elemental Mastery'] },
  { key: 'res', ko: '원소 저항', kind: 'flat', al: ['원소 저항', 'Elemental RES', 'Elemental Resistance'] },
  { key: 'phyMastery', ko: '물리 마스터리', kind: 'flat', al: ['물리 마스터리', 'Physical Mastery'] },
  { key: 'phyRes', ko: '물리 저항', kind: 'flat', al: ['물리 저항', 'Physical RES', 'Physical Resistance'] },
  ...ELS.map(([e, ko]) => ({ key: 'aff_' + e, ko: ko + ' 원소 친화', kind: 'flat', el: 1, al: [] })),
  ...ELS.map(([e, ko]) => ({ key: 'aeg_' + e, ko: ko + ' 원소 가호', kind: 'flat', el: 1, al: [] })),
];
export const STAT = new Map(STATS.map((s) => [s.key, s]));

/* ---------- text distance: Hangul is compared letter by letter (치명티 ≈ 치명타) ---------- */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const jamoC = new Map();
export function jamo(s) {
  let r = jamoC.get(s); if (r != null) return r; r = '';
  for (const ch of s.normalize('NFC').toUpperCase()) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) { r += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)]; if (c % 28) r += JONG[c % 28]; }
    else if (/[A-Z0-9ㄱ-ㅎㅏ-ㅣ]/.test(ch)) r += ch;
  }
  jamoC.set(s, r); return r;
}
export function sim(a, b) {
  a = jamo(a); b = jamo(b); const n = a.length, m = b.length; if (!n || !m) return 0; if (a === b) return 1;
  let p = Array.from({ length: m + 1 }, (_, i) => i);
  for (let i = 1; i <= n; i++) { const q = [i]; for (let j = 1; j <= m; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return 1 - p[m] / Math.max(n, m);
}
const NAMED = STATS.filter((s) => s.al.length);
/** best stat for a label → { key, s (0..1), m (lead over the runner-up) } */
export function matchLabel(t) {
  let b = null, bs = 0, ss = 0;
  for (const st of NAMED) { let s = 0; for (const a of st.al) s = Math.max(s, sim(t, a)); if (s > bs) { ss = bs; bs = s; b = st; } else if (s > ss) ss = s; }
  return b && { key: b.key, s: bs, m: bs - ss };
}

/* ---------- numbers ---------- */
const UNIT = { K: 1e3, M: 1e6, B: 1e9, '만': 1e4, '억': 1e8 };
/** misread letters inside a number: 1O.5 → 10.5, l2 → 12 */
const fixDigits = (t) => t.replace(/[oOQ](?=[\d.,%KMB]|$)/g, (c, i, s) => (/[\d.,]/.test(s[i - 1] || '') || /\d/.test(s[i + 1] || '') ? '0' : c)).replace(/[lI|](?=[\d.,])/g, '1').replace(/(?<=[\d.,])[lI|]/g, '1');
export function isNum(t) { t = fixDigits(t); if (!/\d/.test(t)) return false; const rest = t.replace(/[\d.,%+＋()\-:\s/]/g, '').replace(/[KMB만억]/gi, ''); return rest.length === 0; }
const isUnit = (t) => /^[%KMB만억]$/i.test(t);
/** "1.62M" → 1620000, "13,8K" → 13800, "5,230" → 5230; odd = the shape needed guessing */
function toNumber(d, unit) {
  let odd = false; d = d.replace(/[.,]+$/, ''); const u = unit ? UNIT[unit.toUpperCase()] || UNIT[unit] : 0;
  const groups = d.split(/[.,]/), last = groups[groups.length - 1], sep = d.match(/[.,](?=[^.,]*$)/);
  let v;
  if (!sep) v = +d;
  else if (groups.length > 2) { const dec = sep[0] === '.' && last.length !== 3; v = dec ? +(groups.slice(0, -1).join('') + '.' + last) : +groups.join(''); if (!dec && last.length !== 3) odd = true; }
  else if (unit) v = +(groups[0] + '.' + last); // 13.8K, 47.35%
  else if (last.length === 3 && groups[0].length <= 3) { v = +(groups[0] + last); if (sep[0] === '.') odd = true; } // thousands
  else { v = +(groups[0] + '.' + last); if (sep[0] === ',') odd = true; }
  if (u) v = Math.round(v * u);
  return { v, odd };
}
/** every number in a value cell */
export function numbers(text) {
  const out = []; text = fixDigits(text.replace(/＋/g, '+').replace(/\s+([%KMB만억])/gi, '$1'));
  for (const m of text.matchAll(/([+]?)\s*(\d[\d.,]*)\s*(%|[KMB만억])?/gi)) { const r = toNumber(m[2], m[3]); if (Number.isFinite(r.v)) out.push({ plus: !!m[1], unit: (m[3] || '').toUpperCase(), raw: m[2], v: r.v, odd: r.odd }); }
  return out;
}
/** a percent whose sign was read as digits: 33.196 → 33.1, 8.0596 → 8.05, 5096 → 50 */
function unSign(n) { const m = n.raw.match(/^(\d{1,3}(?:\.\d{1,2})?|\d{1,3}\.)(96|9\/6|98|99|95)$/); return m && m[1].length ? parseFloat(m[1]) : null; }

/** value cell → { v, plus, check[] } for a stat of the given kind, or null */
export function readValue(kind, text) {
  const ns = numbers(text), check = []; if (!ns.length) return null;
  if (kind === 'level') { const n = ns[0]; return n.v >= 1 && n.v <= 999 && !n.unit ? { v: Math.round(n.v), plus: null, check } : null; }
  if (kind === 'flat') {
    const n = ns.find((x) => x.unit !== '%') || ns[0]; if (n.unit === '%') check.push('%가 붙어 있음'); if (n.odd) check.push('자릿수 확인');
    if (ns.length > 1) check.push('숫자가 여러 개');
    return { v: n.v, plus: null, check, short: !!UNIT[n.unit] };
  }
  let v = null, plus = null, rest = ns.slice(), i = rest.findIndex((x) => x.unit === '%');
  if (i >= 0) { v = rest[i].v; if (rest[i].odd) check.push('소수점 확인'); rest.splice(i, 1); }
  else {
    i = rest.findIndex((x) => !x.plus); const n = rest[i];
    if (n) {
      const u = n.unit ? null : unSign(n);
      if (u != null && (kind === 'pct' || rest.length > 1 || u <= 200)) { v = u; check.push('% 기호 확인'); rest.splice(i, 1); }
      else if (kind === 'pct' || (!n.unit && n.v < 300)) { v = n.v; check.push('% 기호 확인'); rest.splice(i, 1); }
    }
  }
  if (kind === 'pair') { const n = rest.find((x) => x.plus) || rest.find((x) => x.unit !== '%'); if (n) { plus = n.v; if (n.odd) check.push('+ 수치 확인'); if (!n.plus) check.push('+ 수치 확인'); } }
  if (v == null && plus == null) return null;
  if (v != null && v > 1000) check.push('값이 너무 큼');
  return { v, plus, check, short: rest.some((x) => UNIT[x.unit]) };
}

const digits = (t) => numbers(t).map((n) => n.raw.replace(/\D/g, '') + (n.unit === '%' ? '' : n.unit)).join('+');
const dots = (t) => (t.match(/\d\.\d/g) || []).length;
/** settle a first reading with a second, digits-only one: equal → trusted, a lost dot → the one that has it, else flagged */
export function settle(it, text2) {
  const kind = STAT.get(it.key).kind, r2 = readValue(kind, text2), name = it.check.filter((x) => x === '이름 확인' || x === '한 번만 읽힘' || x === '같은 이름이 여러 줄'), twice = '두 번 다르게 읽힘';
  if (!r2) { if (!it.check.length) it.check.push('흐린 글자'); return it; }
  const take = () => { it.v = r2.v; it.plus = r2.plus; it.short = r2.short; };
  // the digits-only pass tends to drop a trailing K or M: 12.3 confirms 12.3K
  const eq = (a, b) => (a ?? null) === (b ?? null) || (a > 0 && b > 0 && it.short && [1e3, 1e6].some((k) => Math.abs(a / b / k - 1) < 1e-9));
  if (eq(it.v, r2.v) && eq(it.plus, r2.plus)) { if (!r2.check.length || !it.check.length) it.check = name; return it; }
  if (digits(it.text) === digits(text2) && dots(it.text) !== dots(text2)) { if (dots(text2) > dots(it.text)) take(); it.check = [...name, '소수점 확인']; return it; }
  if (it.check.length > name.length && !r2.check.length) { take(); it.check = [...name, twice]; } else if (!it.check.includes(twice)) it.check.push(twice);
  return it;
}

/* ---------- words → rows ---------- */
const box = (ws) => ({ x0: Math.min(...ws.map((w) => w.x0)), y0: Math.min(...ws.map((w) => w.y0)), x1: Math.max(...ws.map((w) => w.x1)), y1: Math.max(...ws.map((w) => w.y1)) });
/** group words that share a baseline, whatever order the recogniser returned them in */
export function toLines(words) {
  const ws = words.filter((w) => w.t.trim() && w.y1 > w.y0).sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)), out = [];
  for (const w of ws) {
    const cy = (w.y0 + w.y1) / 2, h = w.y1 - w.y0; let best = null, bd = 1e9;
    for (const l of out) { const d = Math.abs(l.cy - cy), lim = 0.5 * Math.min(Math.max(l.h, h), 1.6 * Math.min(l.h, h)); if (d < lim && d < bd) { bd = d; best = l; } }
    if (best) { best.w.push(w); best.cy += (cy - best.cy) / best.w.length; best.h += (h - best.h) / best.w.length; } else out.push({ cy, h, w: [w] });
  }
  for (const l of out) l.w.sort((a, b) => a.x0 - b.x0);
  return out.sort((a, b) => a.cy - b.cy);
}
/** what a run of label words means; junk in front (icons read as letters) may be dropped at a price */
function readLabel(ws0) {
  if (ws0.some((w) => sim(w.t.replace(/[^가-힣]/g, ''), '클래스') >= 0.7)) return null; // 「클래스 레벨 Lv.229」 is not the character's level
  // the recogniser likes to see Latin letters in 대미지: "CHO|X|", "CHOIX]"
  const ws = ws0.map((w) => ({ ...w, t: w.t.replace(/[CLEG]HO[|Il1\]]{0,2}X[|Il1\]]/gi, '대미지') }));
  let b = null;
  for (let i = Math.max(0, ws.length - 5); i < ws.length; i++) {
    const part = ws.slice(i), txt = part.map((w) => w.t).join(''); if (!jamo(txt)) continue;
    let cost = 0, junk = false; for (const w of ws.slice(0, i)) { const j = jamo(w.t).length; cost += j === 0 ? 0 : j <= 2 ? 0.04 : 0.2; if (j > 1) junk = true; }
    const last = part[part.length - 1].t, pre = part.slice(0, -1).map((w) => w.t).join('');
    // "바람 원소 친화" / "불 원소 가호" (the game's 종합 tab), "바람 친화력", also written without a space
    for (const [fam, kos] of [['aff_', ['친화', '친화력', 'Affinity']], ['aeg_', ['가호', 'Aegis']]]) for (const ko of kos) {
      let s = sim(last, ko), p = pre; if (s < 0.7 && !pre && last.length > ko.length) { const c = sim(last.slice(-ko.length), ko); if (c >= 0.7) { s = c; p = last.slice(0, -ko.length); } }
      if (s < 0.7 || part.length > 3) continue; p = p.replace(/원소$/, '');
      let el = null, es = 0, e2 = 0; for (const [e, k, en] of ELS) { const q = Math.max(sim(p, k), sim(p, en)); if (q > es) { e2 = es; es = q; el = e; } else if (q > e2) e2 = q; }
      const sure = es === 1, ok = sure || (es >= 0.6 && es - e2 >= 0.25), sc = s - cost + (ok ? 0.05 : -0.02);
      if (!b || sc > b.sc) b = { sc, fam, el: ok ? el : null, sure, s, m: 1, junk, ws: part };
    }
    const m = matchLabel(txt); if (m) { const need = jamo(txt).length <= 6 ? 0.8 : 0.7, sc = m.s - cost; if (m.s >= need && (!b || sc > b.sc)) b = { sc, key: m.key, s: m.s, m: m.m, junk, ws: part }; }
  }
  return b && b.sc > 0.5 ? b : null;
}

/** @param words [{t,x0,y0,x1,y1,c}] @returns { items, rest } — rest: rows with a number whose name was not recognised */
export function parse(words) {
  const lines = toLines(words), items = [], rest = [], loose = [];
  const icons = (l) => l.w.filter((w) => /(^|[^A-Za-z])L[vVyY]([^A-Za-z]|$)/.test(w.t)).length > 1; // the skill icons of the profile screen, each with its own "Lv.124"
  const push = (lab, lws, nws, line) => {
    if (lab && lab.key === 'level' && line && icons(line)) return;
    const text = nws.map((w) => w.t).join(' '), lt = lws.map((w) => w.t).join(' '), conf = Math.min(...nws.map((w) => w.c ?? 100)), it = { label: lt, text, box: box([...lws, ...nws]), nbox: box(nws), conf, check: [] };
    if (!lab) { if (jamo(lt).length >= 3 && /[가-힣A-Za-z]{2}/.test(lt)) rest.push(it); return; }
    it.fam = lab.fam; it.el = lab.el; it.key = lab.key || (lab.el ? lab.fam + lab.el : null); it.box = box([...lab.ws, ...nws]);
    if (lab.junk || (lab.fam ? !lab.sure : lab.s < 0.86 || (lab.s < 1 && lab.m < 0.12))) it.check.push('이름 확인');
    const r = readValue(it.key ? STAT.get(it.key).kind : 'flat', text); if (!r) { if (it.key !== 'level') rest.push(it); return; }
    it.v = r.v; it.plus = r.plus; it.short = r.short; it.check.push(...r.check); if (conf < 60 && !it.check.length) it.check.push('흐린 글자'); items.push(it);
  };
  lines.forEach((l, li) => {
    let lab = [], num = [];
    const flush = () => { if (num.length && lab.length) push(readLabel(lab), lab, num, l); else if (lab.length) loose.push({ li, ws: lab }); else if (num.length) loose.push({ li, num }); lab = []; num = []; };
    for (const w of l.w) {
      const t = w.t, glued = t.match(/^(Lv\.?|레벨|[가-힣]{2,}|[A-Za-z]{2,})[.:]?(\d[\d.,]*[%KMB]?)$/i); // "Lv.280", "공격829"
      if (glued && !isNum(t)) { if (num.length) flush(); const cut = w.x0 + (w.x1 - w.x0) * (glued[1].length / t.length); lab.push({ ...w, t: glued[1], x1: cut }); num.push({ ...w, t: glued[2], x0: cut }); }
      else if (isNum(t) || (num.length && isUnit(t))) num.push(w);
      else { if (num.length) flush(); lab.push(w); }
    }
    flush();
  });
  // names in one row, their numbers in the row under it (the main character screen)
  for (const g of loose.filter((x) => x.ws)) {
    const names = []; for (let i = 0; i < g.ws.length;) { let hit = null; for (let n = Math.min(3, g.ws.length - i); n > 0 && !hit; n--) { const part = g.ws.slice(i, i + n), m = matchLabel(part.map((w) => w.t).join('')); if (m && m.s >= 0.85) hit = { part, m, n }; } if (hit) { names.push(hit); i += hit.n; } else i++; }
    for (const nm of names) {
      const b = box(nm.part), h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2; let best = null, bd = 1e9;
      for (const o of loose) if (o.num) { // split a row of numbers into cells by the gaps between them
        const cells = []; for (const w of o.num) { const c = cells[cells.length - 1]; if (c && w.x0 - c[c.length - 1].x1 < 1.2 * (w.y1 - w.y0)) c.push(w); else cells.push([w]); }
        for (const c of cells) { const q = box(c), dy = q.y0 - b.y1, dx = Math.abs((q.x0 + q.x1) / 2 - cx); if (dy > -0.3 * h && dy < 2.6 * h && dx < Math.max(b.x1 - b.x0, q.x1 - q.x0) * 0.9 && dx + dy < bd) { bd = dx + dy; best = c; } }
      }
      if (best) push({ key: nm.m.key, s: nm.m.s, m: nm.m.m, ws: nm.part }, nm.part, best);
    }
  }
  // element rows whose one-syllable name was lost: the list always runs 바람 · 물 · 불 · 빛 · 어둠
  for (const fam of ['aff_', 'aeg_']) {
    const rows = items.filter((i) => i.fam === fam).sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0), idx = (e) => ELS.findIndex((x) => x[0] === e);
    const votes = {}; rows.forEach((r, i) => { if (r.el) { const o = idx(r.el) - i; votes[o] = (votes[o] || 0) + (r.check.includes('이름 확인') ? 1 : 2); } });
    const off = Object.keys(votes).length ? +Object.entries(votes).sort((a, b) => b[1] - a[1])[0][0] : rows.length === 5 ? 0 : null;
    if (off == null) continue;
    rows.forEach((r, i) => { const e = ELS[i + off]; if (!e) return; if (r.el === e[0]) { if (votes[off] >= 6) r.check = r.check.filter((c) => c !== '이름 확인'); return; } if (r.el && !r.check.includes('이름 확인')) return; r.el = e[0]; r.key = fam + e[0]; if (rows.length === 5 && votes[off] >= 8) r.check = r.check.filter((c) => c !== '이름 확인'); /* four of five named, in order: the fifth is certain */ else if (!r.check.includes('이름 확인')) r.check.push('이름 확인'); });
  }
  const done = []; for (const it of items) (it.key ? done : rest).push(it);
  // the 종합 tab has no "+ number" at all; where some rows have one, a row without it may have lost it
  const pairs = done.filter((i) => STAT.get(i.key).kind === 'pair'); if (pairs.some((i) => i.plus != null)) for (const i of pairs) if (i.plus == null) i.check.push('+ 수치 확인');
  // one capture naming the same stat in several rows with different values is a list of something else (a level-up preview)
  for (const it of done) if (done.some((o) => o.key === it.key && (o.v !== it.v || (o.plus ?? null) !== (it.plus ?? null)))) it.check.push('같은 이름이 여러 줄');
  return { items: merge([done]), rest };
}
/** the same stat seen twice (overlapping captures, second pass): keep the surest one, flag a disagreement */
export function merge(lists) {
  const by = new Map();
  for (const it of lists.flat()) {
    const o = by.get(it.key); if (!o) { by.set(it.key, it); continue; }
    const same = o.v === it.v && (o.plus ?? null) === (it.plus ?? null), a = (o.cut ? 9 : 0) - (it.cut ? 9 : 0) || o.check.length - it.check.length || (it.conf - o.conf) / 100, win = a > 0 ? it : o;
    const lose = win === o ? it : o, sure = lose.cut || (!win.check.length && lose.check.length); // a doubtful reading does not cast doubt on a clean one
    if (!same && !sure && !win.check.includes('두 번 다르게 읽힘')) win.check = [...win.check, '두 번 다르게 읽힘']; by.set(it.key, win);
  }
  const ord = new Map(STATS.map((s, i) => [s.key, i])); return [...by.values()].sort((a, b) => ord.get(a.key) - ord.get(b.key));
}

/** The 「캐릭터 속성」 window has two tabs: 종합 (the totals) and 세부 (the same stats split by where they come from).
 *  @param lum (box) → brightness of the plate under a word; the open tab is the light one
 *  @returns '종합' | '세부' | null (not that window, or the tabs are out of the picture) */
export function openTab(words, lum) {
  const find = (n) => words.filter((w) => sim(w.t.replace(/[^가-힣]/g, ''), n) >= 0.8);
  for (const a of find('종합')) for (const b of find('세부')) {
    const h = Math.max(a.y1 - a.y0, b.y1 - b.y0); if (Math.abs((a.y0 + a.y1) - (b.y0 + b.y1)) / 2 > h || b.x0 < a.x1) continue;
    const d = lum(a) - lum(b); if (Math.abs(d) > 50) return d > 0 ? '종합' : '세부';
  }
  return null;
}
/** without the tabs in sight: three or more stats standing in several rows with different values are a list by source */
export const bySource = (items) => items.filter((i) => i.check.includes('같은 이름이 여러 줄')).length >= 3;

/** a Charm's or skill's own card (「치명타율 24%+25.4K」, 출처, 육성): its numbers belong to the card, not to the character */
export function isCard(words, items) {
  const own = items.filter((i) => i.key !== 'level'), has = (n) => words.some((w) => sim(w.t.replace(/[^가-힣]/g, ''), n) >= 0.8);
  return own.length <= 3 && (has('출처') || has('육성') || own.some((i) => i.plus != null));
}

/** a row half hidden by the edge of the scrolling list: the first or last number, lower than every number between them */
export function markCut(items) {
  const h = (i) => i.nbox.y1 - i.nbox.y0, y = (i) => (i.nbox.y0 + i.nbox.y1) / 2, ys = items.map(y), lo = Math.min(...ys), hi = Math.max(...ys), edge = (i) => y(i) < lo + h(i) / 2 || y(i) > hi - h(i) / 2;
  const mid = items.filter((i) => !edge(i)); if (mid.length < 3) return items; // the main screen's two rows have nothing to compare with
  const min = Math.min(...mid.map(h)); // "9,874" stands taller than "13.8K": only the lowest counts
  for (const i of items) if (edge(i) && h(i) < 0.91 * min) { i.cut = true; i.check = ['잘린 줄']; }
  return items;
}

/** several readings of one capture: the value most of them agree on wins; a lone or contested one stays flagged */
export function vote(lists) {
  const by = new Map(), name = '이름 확인'; for (const l of lists) for (const it of l) { if (!by.has(it.key)) by.set(it.key, []); by.get(it.key).push(it); }
  const out = [];
  for (const c of by.values()) {
    const g = new Map(); for (const it of c) { const k = it.v + '/' + (it.plus ?? ''); if (!g.has(k)) g.set(k, []); g.get(k).push(it); }
    const q = (a) => Math.min(...a.map((i) => i.check.length)), rank = [...g.values()].sort((a, b) => b.length - a.length || q(a) - q(b) || Math.max(...b.map((i) => i.conf)) - Math.max(...a.map((i) => i.conf)));
    const tall = (i) => (i.box ? i.box.y1 - i.box.y0 : 0), w = rank[0].slice().sort((a, b) => tall(a) - tall(b))[0], named = rank[0].some((i) => !i.check.includes(name));
    let check = rank[0].slice().sort((a, b) => a.check.length - b.check.length)[0].check.filter((x) => x !== name); if (rank[0].length > 1) check = check.filter((x) => x !== '흐린 글자'); if (!named) check.unshift(name);
    if (rank.length > 1 && rank[1].length >= rank[0].length) check.push('두 번 다르게 읽힘'); else if (rank[0].length === 1 && lists.length > 1) check.push('한 번만 읽힘');
    out.push({ ...w, check });
  }
  const ord = new Map(STATS.map((s, i) => [s.key, i])); return out.sort((a, b) => ord.get(a.key) - ord.get(b.key));
}

/* ---------- picture → dark text on white ---------- */
/** @param d RGBA bytes @returns RGBA bytes. The local background is taken away, so white-on-black and black-on-white come out alike. */
export function prep(d, w, h, cell = 44) {
  const cw = Math.max(1, Math.ceil(w / cell)), ch = Math.max(1, Math.ceil(h / cell)), g = new Uint8Array(w * h), bg = new Float32Array(cw * ch), dev = new Float32Array(cw * ch), hist = new Uint32Array(256);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
  const each = (cx, cy, r, f) => { const x0 = Math.max(0, (cx - r) * cell), x1 = Math.min(w, (cx + 1 + r) * cell), y0 = Math.max(0, (cy - r) * cell), y1 = Math.min(h, (cy + 1 + r) * cell); let n = 0; hist.fill(0); for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { hist[f(g[y * w + x])]++; n++; } return n; };
  const at = (n, q) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= n * q) return v; } return 255; };
  // the background is the most common shade near the cell, not the mean: text and icons do not pull it
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { each(x, y, 0.5, (v) => v); let bv = 0, bs = -1; for (let v = 0; v < 256; v++) { let s = 0; for (let k = -6; k <= 6; k++) s += hist[v + k] || 0; if (s > bs) { bs = s; bv = v; } } bg[y * cw + x] = bv; }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const b = bg[y * cw + x], n = each(x, y, 0.5, (v) => Math.abs(v - b)); dev[y * cw + x] = Math.max(46, at(n, 0.985)); }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(ch - 1, Math.max(0, y / cell - 0.5)), y0 = Math.floor(fy), y1 = Math.min(ch - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(cw - 1, Math.max(0, x / cell - 0.5)), x0 = Math.floor(fx), x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0, i = y * w + x;
      const a = y0 * cw + x0, b = y0 * cw + x1, c = y1 * cw + x0, e = y1 * cw + x1, near = (ty < 0.5 ? y0 : y1) * cw + (tx < 0.5 ? x0 : x1);
      // blend smooth gradients, but keep hard panel edges hard
      const flat = Math.max(bg[a], bg[b], bg[c], bg[e]) - Math.min(bg[a], bg[b], bg[c], bg[e]) < 40;
      const mix = (m) => (m[a] * (1 - tx) + m[b] * tx) * (1 - ty) + (m[c] * (1 - tx) + m[e] * tx) * ty;
      const q = Math.abs(g[i] - (flat ? mix(bg) : bg[near])) / (flat ? mix(dev) : dev[near]), v = 255 - 255 * Math.min(1, Math.max(0, (q - 0.16) / 0.74)), p = i * 4;
      out[p] = out[p + 1] = out[p + 2] = v; out[p + 3] = 255;
    }
  }
  // rules between rows, panel edges and dark blobs of scenery: any unbroken stroke far longer than a letter
  const lim = Math.round(cell * 2.2), wipe = (n, m, idx) => { for (let a = 0; a < n; a++) { let s = -1; for (let b = 0; b <= m; b++) { const dark = b < m && out[idx(a, b)] < 246; if (dark) { if (s < 0) s = b; } else if (s >= 0) { if (b - s >= lim) for (let c = s; c < b; c++) mark[idx(a, c) >> 2] = 1; s = -1; } } } };
  const mark = new Uint8Array(w * h); wipe(h, w, (y, x) => (y * w + x) * 4); wipe(w, h, (x, y) => (y * w + x) * 4);
  for (let i = 0; i < mark.length; i++) if (mark[i]) out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = 255;
  return out;
}
