// Bakes the creature models into the 2D arena's sprites:  node tools/bake_sprites.mjs [ids]
// Serves the project, opens tools/bake_sprites.html in headless Edge (GPU) and stores what it posts in assets/sprites2d.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'assets', 'sprites2d');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png' };
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
let child;
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/done') { res.end('ok'); console.log('done'); setTimeout(() => { child && child.kill(); process.exit(0); }, 300); return; }
  if (u.pathname === '/save' && req.method === 'POST') {
    const name = path.basename(u.searchParams.get('name') || ''), bufs = [];
    if (!/^[\w.]+\.(webp|json)$/.test(name)) { res.writeHead(400).end(); return; }
    req.on('data', (b) => bufs.push(b)).on('end', () => {
      let buf = Buffer.concat(bufs);
      if (name === 'index.json') { const f = path.join(out, name), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; buf = JSON.stringify({ ...old, ...JSON.parse(buf) }); }
      fs.writeFileSync(path.join(out, name), buf); console.log(name, buf.length); res.end('ok');
    }); return;
  }
  const f = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${srv.address().port}/tools/bake_sprites.html${process.argv[2] ? '?ids=' + process.argv[2] : ''}`;
  child = spawn(EDGE, ['--headless=new', '--use-angle=d3d11', '--no-first-run', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'bake-')), url], { stdio: 'ignore' });
  setTimeout(() => { console.error('timeout'); child.kill(); process.exit(1); }, 240000);
});
