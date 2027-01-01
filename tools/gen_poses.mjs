// Draws the pose sheets of the 2D arena with the image tool of GPT (Codex CLI, `codex login` needed) from the words in art2d_list.mjs.
//   node tools/gen_poses.mjs [--only hero,mob,pet,sum | --sheets id,id] [--jobs 6] [--force] [--list]
// Output: art_src/poses/<sheet>.png (transparent, 1536×1024, not published) + sheets.json (which figure is in which row).
// Then: python tools/cut_poses.py  → assets/poses/<id>.webp + index.json
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEROES, MOBS, PETS, SUMS } from './art2d_list.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'art_src', 'poses');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1] === undefined || process.argv[i + 1].startsWith('--') ? true : process.argv[i + 1]; };
const JOBS = +arg('jobs', 6), FORCE = !!arg('force', false), ONLY = String(arg('only', 'hero,mob,pet,sum')).split(','), PICK = arg('sheets', '') ? String(arg('sheets', '')).split(',') : null;
const GEN = path.join(os.homedir(), '.codex', 'generated_images');

const HEAD = 'Use your image generation tool (not SVG, not code) to draw ONE image, landscape 1536x1024, transparent background. Do nothing else, do not copy or open files, and answer with the word done.\n\n';
const INK = 'thick clean uniform near-black ink outline around every shape (about 5 px), flat cel colours with exactly one soft shade tone, no gradients, no texture, no glow, no bloom, muted slightly desaturated palette, simple bold readable shapes like a cutout puppet of a modern flat 2D mobile RPG';
const RULES = 'Every pose lies fully inside its own cell with clear empty space on all sides and never touches a neighbour. No text, no numbers, no grid lines, no frames, no ground shadow, no magic effects, no slash trails, no motion lines.';

const hero = (who) => `${HEAD}THE IMAGE: a battle sprite sheet of ONE character in 8 key poses, strict grid of 4 columns x 2 rows, same scale in every cell, feet on one base line per row. ${RULES}

ART STYLE: ${INK}. Cute chibi proportions: a very large rounded head (about 42 percent of the height), slim short torso, thin arms, slim legs in chunky boots, simple small hands. Big simple anime eyes, tiny mouth, no nose, hair in a few large pointed clumps. 3/4 view turned to the RIGHT of the picture in every pose.

CHARACTER: ${who}. The same face, hair, clothes and equipment in all 8 poses.

POSES, top row from left to right: 1 idle battle stance, relaxed, weapon lowered; 2 walking in mid-stride, legs wide apart, body leaning a little forward; 3 walking in the passing position, legs close together with one knee lifted; 4 attack wind-up, weapon pulled far back, body twisted and leaning back. Bottom row from left to right: 5 attack strike, deep lunge to the right, weapon swung or thrust fully forward, mouth open; 6 casting, both feet planted, weapon raised high above the head, free hand stretched forward, determined eyes; 7 hit, thrown backward to the left, eyes squeezed shut, one foot off the ground; 8 defeated, sitting slumped on the ground, head down, weapon lying beside.`;

const LETTER = ['A', 'B', 'C'];
const mob = (list) => `${HEAD}THE IMAGE: a battle sprite sheet with ${list.length === 1 ? 'ONE creature in 5 key poses: 3 poses in the top row and 2 poses in the bottom row' : `${list.length === 2 ? 'TWO' : 'THREE'} different creatures. Strict grid of 5 columns x ${list.length} rows: each row shows one creature in 5 key poses`}, same scale for all poses of one creature, feet on one base line per row. ${RULES}

ART STYLE: ${INK}. Cute but cheeky monsters: big head, compact body, short limbs, clear silhouette. 3/4 view turned to the LEFT of the picture in every pose.

${list.map((w, i) => `${list.length === 1 ? 'CREATURE' : `ROW ${i + 1}, CREATURE ${LETTER[i]}`}: ${w}.`).join('\n')}

POSES from left to right${list.length === 1 ? ' (top row 1 to 3, bottom row 4 and 5)' : ' in every row'}: 1 idle, calm stance; 2 moving, in mid-step (or gliding / hopping if it has no legs); 3 attack wind-up, pulled back and crouching, ready to spring; 4 attack strike, stretched forward to the left with its weapon, claws, horns or mouth; 5 hit, thrown backward to the right, eyes squeezed shut or dazed.`;

const sheets = [];
if (ONLY.includes('hero')) for (const [k, w] of Object.entries(HEROES)) sheets.push({ id: 'hero_' + k, rows: ['hero_' + k], n: 8, kind: 'h', prompt: hero(w) });
const group = (ids, words, per, pre, name) => { for (let i = 0; i < ids.length; i += per) { const g = ids.slice(i, i + per); sheets.push({ id: `${name}_${g[0]}`, rows: g.map((x) => pre + x), n: 5, kind: per === 1 ? 'b' : per === 2 ? 'e' : 's', prompt: mob(g.map(words)) }); } };
if (ONLY.includes('mob')) for (const [sz, per] of [['s', 3], ['e', 2], ['b', 1]]) group(Object.keys(MOBS).filter((k) => MOBS[k][0] === sz), (k) => MOBS[k][1], per, 'm', 'mob');
if (ONLY.includes('pet')) group(Object.keys(PETS), (k) => PETS[k], 3, 'p', 'pet');
if (ONLY.includes('sum')) group(Object.keys(SUMS), (k) => SUMS[k], 3, 's', 'sum');

fs.mkdirSync(OUT, { recursive: true });
const mapF = path.join(OUT, 'sheets.json'), map = fs.existsSync(mapF) ? JSON.parse(fs.readFileSync(mapF, 'utf8')) : {};
for (const s of sheets) map[s.id] = { rows: s.rows, n: s.n, kind: s.kind };
fs.writeFileSync(mapF, JSON.stringify(map, null, 1));
if (arg('list', false)) { console.log(sheets.length, sheets.map((s) => s.id).join(' ')); process.exit(0); }

const draw = (s) => new Promise((res) => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'sxs-pose-')); let log = '';
  const child = spawn('codex', ['exec', '-s', 'read-only', '--skip-git-repo-check', '-C', work, '-'], { shell: true, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; }); child.stdin.end(s.prompt);
  const kill = setTimeout(() => child.kill(), 420000);
  child.on('close', () => {
    clearTimeout(kill); fs.rmSync(work, { recursive: true, force: true }); const m = /session id:\s*([0-9a-f-]{36})/i.exec(log), dir = m && path.join(GEN, m[1]);
    const png = dir && fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] : null;
    if (png) { fs.copyFileSync(png, path.join(OUT, s.id + '.png')); res(''); } else res(/limit|quota|429/i.test(log) ? 'LIMIT ' + log.slice(-300) : 'no picture: ' + log.slice(-300));
  });
});
const todo = sheets.filter((s) => (!PICK || PICK.includes(s.id)) && (FORCE || PICK || !fs.existsSync(path.join(OUT, s.id + '.png'))));
console.log(`${todo.length} sheets to draw (${sheets.length} in all)`); let stop = false, done = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (todo.length && !stop) {
    const s = todo.shift(); let e = await draw(s); if (e && !e.startsWith('LIMIT')) e = await draw(s); done++;
    console.log(`${e ? '✗' : '✓'} ${s.id} (${done}, ${Math.round((Date.now() - t0) / 1000)} s)${e ? ' ' + e.replace(/\s+/g, ' ') : ''}`); if (e.startsWith('LIMIT')) stop = true;
  }
}));
if (stop) console.log('stopped: usage limit. Run the same command again later; finished sheets are kept.');
