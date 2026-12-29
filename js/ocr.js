// 캡처로 능력치 입력: reads the game's stats screen from screenshots, inside this browser (nothing is uploaded).
// tesseract.js (vendor/tesseract, about 8 MB) is fetched only when the first picture is added.
import { prep, parse, vote, merge, settle, markCut, openTab, bySource, isCard, readValue, STATS, STAT } from './ocrparse.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V = new URL('../vendor/tesseract/', import.meta.url).href;

/* ---------- engine ---------- */
let workerP = null, onLoad = () => {};
function engine() {
  if (!workerP) workerP = (async () => {
    const T = (await import(V + 'tesseract.esm.min.js')).default;
    return T.createWorker(['kor', 'eng'], 1, { workerPath: V + 'worker.min.js', corePath: V + 'tesseract-core-simd-lstm.wasm.js', langPath: V + 'lang', gzip: true, workerBlobURL: false, logger: (m) => onLoad(m) });
  })().catch((e) => { workerP = null; throw e; });
  return workerP;
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const wordsOf = (d) => (d.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => ({ t: w.text, c: w.confidence, ...w.bbox })))));

/** the plate under a word: the most common shade in its box, letters being the lesser part */
function plate(g, b) {
  const x = Math.max(0, Math.round(b.x0) - 6), y = Math.max(0, Math.round(b.y0) - 6), d = g.getImageData(x, y, Math.round(b.x1 - b.x0) + 12, Math.round(b.y1 - b.y0) + 12).data, n = new Uint32Array(16);
  for (let p = 0; p < d.length; p += 4) n[(d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 12]++;
  return n.indexOf(Math.max(...n)) * 16 + 8;
}

/** one capture → { src (the scaled picture), items, rest, split (the 세부 tab) or card (a Charm's card): nothing is taken from those } */
export async function readShot(blob, say = () => {}) {
  const bmp = await createImageBitmap(blob); say('글자 인식 엔진을 준비하는 중… (처음 한 번만 약 8MB를 내려받습니다)', 0.05);
  onLoad = (m) => { if (/load|init/.test(m.status || '')) say(`글자 인식 엔진을 준비하는 중… ${Math.round((m.progress || 0) * 100)}%`, 0.05 + 0.25 * (m.progress || 0)); };
  const w = await engine(); onLoad = () => {};
  // letters should stand about 30 px tall: phone captures already do, small or wide ones are enlarged
  const tall = bmp.height > bmp.width, want = tall ? 1300 : 2500, k = Math.max(0.4, Math.min(3, bmp.width < want ? want / bmp.width : bmp.width > want * 1.3 ? (want * 1.3) / bmp.width : 1)), src = canvas(bmp.width * k, bmp.height * k), g = src.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, src.width, src.height); bmp.close();
  const im = g.getImageData(0, 0, src.width, src.height), clean = canvas(src.width, src.height); clean.getContext('2d').putImageData(new ImageData(prep(im.data, im.width, im.height), im.width, im.height), 0, 0);
  const lists = [], spare = [];
  for (const [i, psm] of ['11', '6', '4'].entries()) { // three ways of splitting the page into lines, then a vote
    say(`글자를 읽는 중… ${i + 1}/3`, 0.32 + i * 0.13);
    await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1', tessedit_char_whitelist: '' });
    const words = wordsOf((await w.recognize(clean, {}, { blocks: true })).data), r = parse(words), tab = openTab(words, (b) => plate(g, b));
    if (tab === '세부' || (!tab && bySource(r.items))) return { src, items: [], rest: [], split: true };
    if (!tab && isCard(words, r.items)) return { src, items: [], rest: [], card: true };
    lists.push(r.items); spare.push(...r.rest);
  }
  const items = vote(lists);
  // second look at every number on its own, with digits only; two equal readings are trusted
  await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789.,%+KMB/' });
  for (const [i, it] of items.entries()) {
    say(`숫자를 다시 확인하는 중… ${i + 1}/${items.length}`, 0.7 + (0.3 * i) / items.length);
    const b = it.nbox, h = b.y1 - b.y0, s = 46 / h, pad = 16, c = canvas((b.x1 - b.x0 + h * 0.5) * s + pad * 2, 46 + h * 0.4 * s + pad * 2), q = c.getContext('2d');
    q.fillStyle = '#fff'; q.fillRect(0, 0, c.width, c.height); q.imageSmoothingQuality = 'high'; q.drawImage(clean, b.x0 - h * 0.25, b.y0 - h * 0.2, b.x1 - b.x0 + h * 0.5, h * 1.4, pad, pad, c.width - pad * 2, c.height - pad * 2);
    settle(it, (await w.recognize(c)).data.text);
  }
  markCut(items);
  // rows with a number but no known name, once each, unless a recognised stat already covers the spot
  const rest = [], hit = (a, b) => Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) < 0.6 * Math.max(a.y1 - a.y0, b.y1 - b.y0) && a.x0 < b.x1 && b.x0 < a.x1;
  for (const r of spare.sort((a, b) => b.conf - a.conf)) if (r.conf >= 50 && /[가-힣]{2}|[A-Za-z]{3}/.test(r.label) && !items.some((it) => hit(it.nbox, r.nbox)) && !rest.some((o) => hit(o.nbox, r.nbox))) rest.push(r);
  rest.sort((a, b) => a.box.y0 - b.box.y0);
  return { src, items, rest };
}

/* ---------- dialog ---------- */
let host = null, shots = [], rows = [], busy = 0, queue = Promise.resolve(), run = 0;
const OPTS = `<option value="">— 넣지 않음 —</option>` + STATS.map((s) => `<option value="${s.key}">${s.ko}</option>`).join('');
const say = (t, p) => { $('#ocrProg').hidden = !t; $('#ocrProg span').textContent = t || ''; $('#ocrProg i').style.width = Math.round((p || 0) * 100) + '%'; };

export function openOcr(h, uid) {
  if (!host) wire(); host = h; reset();
  $('#ocrHero').innerHTML = h.heroes().map((u) => `<option value="${u.uid}">${esc(u.name)}</option>`).join(''); $('#ocrHero').value = uid; $('#ocr').hidden = false; $('#ocrDrop').focus({ preventScroll: true });
}
function reset() { run++; shots = []; rows = []; busy = 0; queue = Promise.resolve(); say(''); render(); }
const close = () => { $('#ocr').hidden = true; run++; };

function wire() {
  $('#ocrClose').addEventListener('click', close);
  $('#ocr').addEventListener('click', (e) => { if (e.target.id === 'ocr') close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#ocr').hidden) close(); });
  $('#ocrFile').addEventListener('change', (e) => { add(e.target.files); e.target.value = ''; });
  const dz = $('#ocrDrop'), on = (v) => (e) => { e.preventDefault(); dz.classList.toggle('over', v); };
  dz.addEventListener('click', () => $('#ocrFile').click());
  const md = $('#ocr'); md.addEventListener('dragover', on(true)); md.addEventListener('dragleave', on(false)); md.addEventListener('drop', (e) => { on(false)(e); add(e.dataTransfer.files); });
  document.addEventListener('paste', (e) => { if ($('#ocr').hidden) return; const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } });
  $('#ocrRows').addEventListener('input', (e) => {
    const el = e.target.closest('[data-r]'); if (!el) return; const r = rows[+el.dataset.r], k = el.dataset.k;
    if (k === 'on') r.on = el.checked;
    else if (k === 'key') { r.key = el.value || null; r.on = !!r.key; const v = r.key ? readValue(STAT.get(r.key).kind, r.text) : null; if (v && r.free) { r.v = v.v; r.plus = v.plus; } r.check = []; render(); }
    else { r[k] = el.value === '' ? null : +el.value; r.on = !!r.key; r.check = []; const row = el.closest('.ocr-row'); row.classList.remove('warn'); $('.ocr-flag', row).textContent = '직접 고침'; $('[data-k="on"]', row).checked = r.on; }
    foot();
  });
  $('#ocrApply').addEventListener('click', apply);
}

function add(files) {
  const pics = [...files].filter((f) => /^image\//.test(f.type)); if (!pics.length) { host.toast('이미지 파일을 넣어 주세요'); return; }
  const id = run;
  for (const f of pics) {
    busy++;
    queue = queue.then(async () => {
      if (id !== run) return; const n = shots.length + 1;
      try {
        const s = await readShot(f, (t, p) => { if (id === run) say(`${n}번째 캡처 · ${t}`, p); }); if (id !== run) return;
        shots.push(s); collect(); if (!s.items.length && !s.split && !s.card) host.toast('능력치를 찾지 못했습니다. 능력치 화면이 크게 보이게 캡처해 주세요');
      } catch (e) { console.error(e); if (id === run) host.toast('캡처를 읽지 못했습니다: ' + (e.message || e).toString().slice(0, 60)); }
      if (id !== run) return; busy--; if (!busy) say(''); render();
    });
  }
  render();
}
/** all captures together; the same stat in two overlapping captures becomes one row */
function collect() {
  const old = new Map(rows.filter((r) => r.key).map((r) => [r.key, r]));
  const all = shots.map((s, i) => s.items.map((it) => ({ ...it, check: [...it.check], shot: i })));
  rows = merge(all).map((it) => { const o = old.get(it.key); return o && !o.check.length && it.check.length ? o : { ...it, on: !it.cut }; });
  shots.forEach((s, i) => { for (const r of s.rest) rows.push({ ...r, shot: i, key: null, on: false, free: true, v: null, plus: null, check: [] }); });
}

function render() {
  const el = $('#ocrRows'); $('#ocrDrop').classList.toggle('small', shots.length > 0 || busy > 0); $('#ocrDrop b').textContent = shots.length || busy ? '+ 캡처 더 넣기' : '캡처 이미지를 여기에 놓거나 눌러서 고르세요';
  const known = rows.filter((r) => !r.free), free = rows.filter((r) => r.free);
  const html = (r) => {
    const i = rows.indexOf(r), pair = r.key && STAT.get(r.key).kind === 'pair', pct = r.key && STAT.get(r.key).kind !== 'flat' && STAT.get(r.key).kind !== 'level', flag = r.check.join(' · ') || (r.short ? 'K·M 줄임 표기' : '');
    return `<div class="ocr-row${r.check.length ? ' warn' : ''}">
      <input type="checkbox" data-r="${i}" data-k="on" ${r.on ? 'checked' : ''} aria-label="이 값 넣기">
      <select data-r="${i}" data-k="key" aria-label="능력치">${OPTS.replace(`value="${r.key || ''}"`, `value="${r.key || ''}" selected`)}</select>
      <canvas data-crop="${i}" title="캡처에서 읽은 부분"></canvas>
      <span class="ocr-val"><input type="number" step="any" data-r="${i}" data-k="v" value="${r.v ?? ''}" aria-label="값">${pct ? '<b>%</b>' : ''}${pair ? `<b>+</b><input type="number" step="any" data-r="${i}" data-k="plus" value="${r.plus ?? ''}" aria-label="+ 수치">` : ''}</span>
      <span class="ocr-flag">${esc(flag)}</span></div>`;
  };
  const miss = shots.some((s) => !s.split && !s.card) ? STATS.filter((s) => !rows.some((r) => r.key === s.key)) : [];
  const pairs = known.filter((r) => r.key && STAT.get(r.key).kind === 'pair'), sum = pairs.length && pairs.every((r) => r.plus == null);
  const nth = (k) => shots.map((s, i) => (s[k] ? i + 1 : 0)).filter(Boolean), split = nth('split'), card = nth('card');
  el.innerHTML = (split.length ? `<div class="ocr-miss bad">${split.join(', ')}번째 캡처는 능력치가 출처별로 나뉜 화면(「세부」 탭 등)이라 넣지 않았습니다.${split.length === shots.length ? ' 「종합」 탭을 캡처해 주세요.' : ''}</div>` : '')
    + (card.length ? `<div class="ocr-miss bad">${card.join(', ')}번째 캡처는 비법·스킬 카드라 넣지 않았습니다. 비법과 스킬은 캐릭터 카드에서 고르면 효과가 자동으로 더해집니다.</div>` : '') + known.map(html).join('') + (sum ? '<div class="ocr-miss">「종합」 탭에는 + 수치가 없어, 넣으면 이 항목들의 + 칸은 비워집니다.</div>' : '') + (free.length ? `<details class="ocr-free"><summary>이름을 알아보지 못한 줄 ${free.length}개 · 쓰려면 능력치를 골라 주세요</summary>${free.map(html).join('')}</details>` : '')
    + (miss.length && !busy ? `<div class="ocr-miss">캡처에 없는 항목(지금 값 그대로 둡니다): ${miss.map((s) => s.ko).join(', ')}</div>` : '');
  for (const c of el.querySelectorAll('[data-crop]')) { // the piece of the capture the value came from
    const r = rows[+c.dataset.crop], s = shots[r.shot].src, b = r.box, pad = (b.y1 - b.y0) * 0.35, w = b.x1 - b.x0 + pad * 2, h = b.y1 - b.y0 + pad * 2, k = Math.min(2, 560 / w, 60 / h);
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(s, b.x0 - pad, b.y0 - pad, w, h, 0, 0, c.width, c.height);
  }
  foot();
}
function foot() {
  const n = rows.filter((r) => r.on && r.key).length, q = rows.filter((r) => r.on && r.key && r.check.length).length;
  $('#ocrApply').disabled = !n || busy > 0; $('#ocrApply').textContent = n ? `${n}개 넣기` : '넣기';
  $('#ocrSum').textContent = busy ? '' : rows.length ? (q ? `노란 줄 ${q}개는 그림과 숫자를 비교해 주세요.` : '두 번 읽은 값이 모두 같습니다.') : '';
}
function apply() {
  const base = {}, adv = {};
  for (const r of rows) {
    if (!r.on || !r.key) continue; const st = STAT.get(r.key);
    if (['level', 'atk', 'def', 'hp', 'spd'].includes(r.key)) { if (r.v != null) base[r.key] = r.v; } else { if (r.v != null) adv[r.key] = r.v; if (st.kind === 'pair') adv[r.key + 'V'] = r.plus ?? null; }
  }
  const n = rows.filter((r) => r.on && r.key).length; host.apply($('#ocrHero').value, { base, adv }); close(); host.toast(`캡처에서 ${n}개 능력치를 넣었습니다`);
}
