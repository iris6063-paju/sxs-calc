// Pictures of the 2D arena: node tools/test_poses.mjs
// every class, monster, Fantomon and summon has its poses, and the boxes, foot points and head circles lie inside the picture
import fs from 'node:fs';
import { ALL_MOBS, PETS } from '../js/engine.js';
import { CLASSES } from '../js/gamedata.js';

let bad = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const dir = new URL('../assets/poses/', import.meta.url), idx = JSON.parse(fs.readFileSync(new URL('index.json', dir), 'utf8'));
/** width and height from the header of a WebP file with alpha */
function size(id) { const b = fs.readFileSync(new URL(id + '.webp', dir)); return b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 12, 16) === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : null; }
const art = fs.readFileSync(new URL('../js/art2d.js', import.meta.url), 'utf8'), sums = [...art.match(/SUM_ID = \{([^}]*)\}/)[1].matchAll(/'(s\d+)'/g)].map((m) => m[1]);
const want = [
  ['직업', CLASSES.map((c) => 'hero_' + c.key), 8], ['몹', [...new Set(ALL_MOBS.map((m) => 'm' + m.k.split('|')[0]))], 5],
  ['판타몬', PETS.map((p) => 'p' + p.id), 5], ['소환수', sums, 5]];
for (const [name, ids, n] of want) {
  const none = ids.filter((id) => !idx[id]), off = ids.filter((id) => idx[id] && (idx[id].f.length !== n || idx[id].hd.length !== n));
  ok(ids.length > 0 && !none.length, `${name} ${ids.length}종 모두 그림이 있다${none.length ? ' — 없음: ' + none.join(' ') : ''}`);
  ok(!off.length, `${name}마다 ${n}동작이다${off.length ? ' — 다름: ' + off.join(' ') : ''}`);
}
const all = Object.entries(idx), wrong = [], tiny = [], wide = [];
for (const [id, m] of all) {
  const s = size(id); if (!s || s[0] !== m.w || s[1] !== m.h) { wrong.push(id + ' size'); continue; }
  m.f.forEach(([x, y, w, h, fx, fy], i) => { if (x < 0 || y < 0 || x + w > m.w || y + h > m.h || fx < 0 || fx > w || fy < h * 0.5 || fy > h + 1) wrong.push(`${id}#${i}`); if (h < m.H * 0.35 || w < m.H * 0.25) tiny.push(`${id}#${i}`); });
  const mid = m.f.map((b) => b[2]).sort((a, b) => a - b)[m.f.length >> 1]; m.f.forEach((b, i) => { if (b[2] > mid * 1.8) wide.push(`${id}#${i}`); });
  m.f.forEach((a, i) => m.f.forEach((b, j) => { if (j > i && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) wrong.push(`${id}#${i}×${j}`); }));
}
ok(!wrong.length, `${all.length}장의 칸 · 발 위치가 그림 안에 있고 서로 겹치지 않는다${wrong.length ? ' — ' + wrong.slice(0, 12).join(' ') : ''}`);
ok(!tiny.length, `잘려 나간 듯 작은 동작이 없다${tiny.length ? ' — ' + tiny.join(' ') : ''}`);
ok(!wide.length, `한 동작에 두 마리가 든 듯 넓은 칸이 없다${wide.length ? ' — ' + wide.join(' ') : ''}`);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.webp')).map((f) => f.slice(0, -5)), extra = files.filter((f) => !idx[f]);
ok(!extra.length && files.length === all.length, `그림 파일과 목록이 일치한다 (${files.length}장)${extra.length ? ' — ' + extra.join(' ') : ''}`);
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
