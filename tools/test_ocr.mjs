// Stats read from screenshots: the parser behind js/ocr.js (numbers, names, layouts, votes, background removal).
//   node tools/test_ocr.mjs
import { numbers, readValue, matchLabel, parse, vote, settle, prep, isNum, sim } from '../js/ocrparse.js';

let n = 0, bad = 0;
const eq = (name, a, b) => { n++; const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) { bad++; console.log(`✗ ${name}\n    got  ${x}\n    want ${y}`); } };
const vp = (r) => r && [r.v, r.plus];

// numbers as the client writes them
eq('plain / K / M', ['829', '1.04K', '41.9K', '1.62M', '5,230', '1,234,567'].map((t) => numbers(t)[0].v), [829, 1040, 41900, 1620000, 5230, 1234567]);
eq('comma read for a dot', numbers('13,8K')[0].v, 13800);
eq('dot read for a comma is flagged', [numbers('9.874')[0].v, numbers('9.874')[0].odd], [9874, true]);
eq('letters inside a number', ['1O.5%', 'l2.4%'].map((t) => numbers(t)[0].v), [10.5, 12.4]);
eq('isNum', ['41.9K', '+5,230', '30.5%', 'Lv', '공격', '3단계'].map(isNum), [true, true, true, false, false, false]);

// value cells
eq('pair', vp(readValue('pair', '30.5% +5,230')), [30.5, 5230]);
eq('pair, glued, K', vp(readValue('pair', '164.2%+12.3K')), [164.2, 12300]);
eq('pair, no plus part', vp(readValue('pair', '50%')), [50, null]);
eq('pair, only the number', vp(readValue('pair', '+9,150')), [null, 9150]);
{ const r = readValue('pair', '8.0596 +2,410'); eq('% read as 96', vp(r), [8.05, 2410]); eq('… and flagged', r.check.length > 0, true); }
eq('percent read as 33.196', readValue('pct', '33.196').v, 33.1);
eq('percent without a sign is flagged', readValue('pct', '21.8').check.length, 1);
eq('flat', vp(readValue('flat', '58.3K')), [58300, null]);
eq('level', [readValue('level', '286/300').v, readValue('level', '41.9K')], [286, null]);

// names, with misread letters
for (const [t, k] of [['공격', 'atk'], ['치명타율', 'critRate'], ['치명티 대미지', 'critDmg'], ['막기 대미지 저항', 'blockEff'], ['PVE 대미지 보너스', 'pveAdd'], ['PvP 대미지 저항', 'pvpRes'], ['대미지 저항', 'dmgRes'], ['원소 마스터리', 'mastery'], ['물리 저항', 'phyRes'], ['효과 적중', 'effHitV'], ['Crit DMG', 'critDmg'], ['Healing Bonus', 'healBoost']]) eq('name ' + t, matchLabel(t).key, k);
eq('unrelated text stays unknown', matchLabel('전투력 순위').s < 0.7, true);
eq('Hangul is compared by letter', sim('치명티율', '치명타율') > 0.88, true);

// layouts: a row of text laid out with 10 px letters
const row = (y, ...cells) => cells.flatMap(([x, t]) => { let p = x; return t.split(' ').map((w) => { const r = { t: w, c: 95, x0: p, y0: y, x1: p + w.length * 20, y1: y + 24 }; p = r.x1 + 10; return r; }); });
const got = (w) => Object.fromEntries(parse(w).items.map((i) => [i.key, i.plus != null ? [i.v, i.plus] : i.v]));
eq('one column', got([...row(0, [0, '공격'], [600, '41.9K']), ...row(50, [0, '치명타 대미지'], [600, '164.2% +12.3K'])]), { atk: 41900, critDmg: [164.2, 12300] });
eq('two columns', got([...row(0, [0, '생명'], [300, '1.62M'], [500, '속도'], [900, '13.7K']), ...row(50, [0, '대미지 보너스'], [300, '47.35%'], [500, 'PvE 대미지 저항'], [900, '9.7%'])]), { hp: 1620000, spd: 13700, dmgBoost: 47.35, pveRes: 9.7 });
eq('names above numbers', got([...row(0, [0, '공격'], [200, '방어'], [400, '생명'], [600, '속도']), ...row(40, [0, '829'], [200, '612'], [390, '1.04K'], [600, '415'])]), { atk: 829, def: 612, hp: 1040, spd: 415 });
eq('level written together', got(row(0, [0, 'Lv.286'])), { level: 286 });
{ const names = ['바람', '물', '=', '빛', 'olF'], r = parse(names.flatMap((e, i) => row(i * 50, [0, e + ' 친화력'], [600, String(1000 + i)]))).items;
  eq('lost element names follow the order', r.map((i) => [i.key, i.v]), [['aff_wind', 1000], ['aff_water', 1001], ['aff_fire', 1002], ['aff_light', 1003], ['aff_dark', 1004]]);
  eq('… and are flagged', r.filter((i) => i.check.includes('이름 확인')).map((i) => i.key), ['aff_fire', 'aff_dark']); }
{ const r = parse(row(0, [0, '@ Pup 대미지 저항'], [600, '18.9%'])).items[0]; eq('dropped junk before a name is flagged', r ? r.check.includes('이름 확인') : true, true); }
eq('대미지 seen as Latin letters', got(row(0, [0, 'PvP CHO|X| 저항'], [600, '18.9%'])), { pvpRes: 18.9 });
{ const r = parse([...row(0, [0, '공격'], [600, '353']), ...row(50, [0, '공격'], [600, '391'])]).items; eq('a stat named in several rows is flagged', [r.length, r[0].check.includes('같은 이름이 여러 줄')], [1, true]); }
{ const r = parse(row(0, [0, '행운 수치'], [600, '77'])); eq('unknown rows are kept aside', [r.items.length, r.rest.length, r.rest[0].text], [0, 1, '77']); }

// several readings
const it = (v, plus = null, check = [], conf = 90) => ({ key: 'critRate', v, plus, check, conf, text: '' });
eq('majority wins', (({ v, check }) => [v, check])(vote([[it(30.5, 1)], [it(305, 1)], [it(30.5, 1)]])[0]), [30.5, []]);
eq('a tie is flagged', vote([[it(30.5)], [it(305)]])[0].check, ['두 번 다르게 읽힘']);
eq('seen once of three is flagged', vote([[it(30.5)], [], []])[0].check, ['한 번만 읽힘']);
eq('second look finds the lost dot', (({ v, check }) => [v, check])(settle({ ...it(305), text: '305%' }, '30.5%')), [30.5, ['소수점 확인']]);
eq('second look agrees', settle({ ...it(30.5, 5230, ['흐린 글자']), text: '30.5% +5,230' }, '30.5%+5,230').check, []);
eq('second look without the K still agrees', settle({ ...it(164.2, 12300), short: true, text: '164.2% +12.3K' }, '164.296+12.3').check, []);
eq('… but not the other way round', settle({ ...it(164.2, 12.3), short: false, text: '164.2% +12.3' }, '164.2% +12.3K').check.length, 1);
eq('second look disagrees', settle({ ...it(30.5, 5230), text: '30.5% +5,230' }, '38.5% +5,230').check, ['두 번 다르게 읽힘']);

// background removal: the same strokes on a dark and on a light panel come out as dark ink on white, and rules vanish
for (const [name, bg, ink] of [['dark panel', 34, 220], ['light panel', 228, 96], ['faint print', 226, 168]]) {
  const W = 400, H = 200, d = new Uint8ClampedArray(W * H * 4).fill(255), put = (x, y, v) => { const p = (y * W + x) * 4; d[p] = d[p + 1] = d[p + 2] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, bg);
  for (let y = 60; y < 90; y++) for (let x = 100; x < 104; x++) put(x, y, ink); for (let x = 10; x < 390; x++) { put(x, 130, ink); put(x, 131, ink); }
  const o = prep(d, W, H), at = (x, y) => o[(y * W + x) * 4]; eq(name, [at(102, 75) < 60, at(200, 40) > 240, at(200, 130) > 240], [true, true, true]);
}
console.log(bad ? `${bad} of ${n} checks failed` : `ocr: ${n} checks passed`); process.exit(bad ? 1 : 0);
