// Stats read from screenshots: the parser behind js/ocr.js (numbers, names, layouts, votes, background removal).
//   node tools/test_ocr.mjs
import { numbers, readValue, matchLabel, parse, vote, merge, markCut, openTab, bySource, isCard, settle, prep, isNum, sim } from '../js/ocrparse.js';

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

// the Korean client's 「캐릭터 속성」 window, 종합 tab: its own names, totals without a "+ number"
{ const rows = [['명중', '43%', 'acc', 43], ['대미지 보너스', '35.7%', 'dmgBoost', 35.7], ['대미지 저항', '22.4%', 'dmgRes', 22.4], ['캐릭터 대미지 증가', '12.8%', 'pvpAdd', 12.8], ['유저 대미지 저항', '8%', 'pvpRes', 8], ['몬스터 대미지 증가', '22.1%', 'pveAdd', 22.1], ['몬스터 대미지 저항', '21.1%', 'pveRes', 21.1], ['원소 저항', '29.8K', 'res', 29800],
    ...['바람', '물', '불', '빛', '어둠'].flatMap((e, i) => [[e + ' 원소 친화', `7.${i}2K`, 'aff_' + ['wind', 'water', 'fire', 'light', 'dark'][i], 7020 + i * 100]]), ...['바람', '물', '불', '빛', 'OE'].map((e, i) => [e + ' 원소 가호', `6.${i}1K`, 'aeg_' + ['wind', 'water', 'fire', 'light', 'dark'][i], 6010 + i * 100])];
  const r = parse(rows.flatMap(([k, v], i) => row(i * 50, [0, k], [600, v])));
  eq('종합 tab: every row by its name in the client', Object.fromEntries(r.items.map((i) => [i.key, i.v])), Object.fromEntries(rows.map((x) => [x[2], x[3]]).sort((a, b) => r.items.findIndex((i) => i.key === a[0]) - r.items.findIndex((i) => i.key === b[0]))));
  eq('… none left over, none flagged, no + part', [r.rest.length, r.items.filter((i) => i.check.length).map((i) => i.key), r.items.every((i) => i.plus == null)], [0, [], true]); }
{ const r = parse([...row(0, [0, '치명타율'], [600, '14.3% +5,690']), ...row(50, [0, '명중'], [600, '19%'])]).items; eq('a missing + part among rows that have one is flagged', r.map((i) => i.check), [[], ['+ 수치 확인']]); }
{ const mk = (key, v, y, h, check = []) => ({ key, v, plus: null, conf: 90, check, nbox: { x0: 0, x1: 50, y0: y, y1: y + h } }), a = markCut([mk('atk', 1, 0, 30), mk('def', 2, 60, 30), mk('hp', 3, 120, 30), mk('spd', 4, 180, 30), mk('res', 29, 240, 18, ['이름 확인'])]);
  eq('a row cut by the edge of the list is marked', a.map((i) => !!i.cut), [false, false, false, false, true]);
  eq('a first row without a comma is not', markCut([mk('atk', 1, 0, 30), mk('def', 2, 60, 35), mk('hp', 3, 120, 35), mk('spd', 4, 180, 30), mk('res', 5, 240, 35), mk('acc', 6, 300, 35)]).some((i) => i.cut), false);
  eq('two rows of numbers are left alone', markCut([mk('atk', 1, 0, 30), mk('def', 2, 0, 30), mk('hp', 3, 0, 30), mk('spd', 4, 0, 30), mk('level', 5, 300, 30)]).some((i) => i.cut), false);
  eq('… and gives way to the whole row of the other capture', merge([a, [mk('res', 29800, 90, 30)]]).filter((i) => i.key === 'res').map((i) => [i.v, i.check]), [[29800, []]]); }

// the window's two tabs: the open one has the light plate; 세부 splits every stat by its source
{ const tabs = [...row(0, [200, '종합'], [600, '세부']), ...row(80, [0, '치명타율'], [600, '13.8%'])], lum = (open) => (b) => ((b.x0 < 400) === (open === '종합') ? 224 : 40);
  eq('open tab by its brightness', [openTab(tabs, lum('종합')), openTab(tabs, lum('세부')), openTab(tabs, () => 224), openTab(row(80, [0, '치명타율'], [600, '13.8%']), () => 224)], ['종합', '세부', null, null]);
  const src = (y, a, d, h) => [...row(y, [0, '공격'], [600, a]), ...row(y + 50, [0, '방어'], [600, d]), ...row(y + 100, [0, '생명'], [600, h])];
  eq('without the tabs, stats listed source by source are recognised', [bySource(parse([...src(0, '16.5K', '16.4K', '82.9K'), ...src(200, '18.4K', '13.7K', '71.4K')]).items), bySource(parse(src(0, '421K', '311K', '1.62M')).items)], [true, false]); }

{ const w = [...row(0, [0, '마력격류']), ...row(50, [500, 'Lv.124']), ...row(100, [0, '치명타율'], [600, '24%+25.4K']), ...row(200, [0, '출처'])], full = [...row(0, [0, '치명타율'], [600, '49%']), ...row(50, [0, '치명타 대미지'], [600, '97.3%']), ...row(100, [0, '명중'], [600, '43%']), ...row(150, [0, '공격'], [600, '421K'])];
  eq("a Charm's card is not the character", [isCard(w, parse(w).items), isCard(full, parse(full).items)], [true, false]); }
eq('levels of the skill icons are not the level', [got(row(0, [0, 'Lv.124'], [200, 'Lv.98'], [400, 'Lv.124'])), got([...row(0, [0, '파주시'], [300, '레벨'], [360, '130']), ...row(90, [0, 'Lv.124'], [200, 'Lv.98'])])], [{}, { level: 130 }]);
eq('class level is not the level', got([...row(0, [0, '클래스 레벨'], [200, 'Lv.229']), ...row(60, [0, '레벨'], [200, '124'])]), { level: 124 });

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
