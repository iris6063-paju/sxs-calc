// The Claude-Code-style terminal screen that stands behind the arena (drawn on a canvas; used by the 2D and the 3D view).
const MONO = '"JetBrains Mono","D2Coding",Consolas,"Malgun Gothic",monospace';

/* ───────── terminal screen ───────── */
export class Terminal {
  constructor() {
    this.canvas = document.createElement('canvas'); this.canvas.width = 1024; this.canvas.height = 640;
    this.onDraw = null; // the 3D scene refreshes its texture here
    this.lines = []; this.status = null; this.big = null; this.dirty = true; this.spin = 0;
  }
  clear() { this.lines = []; this.dirty = true; }
  line(text, color = '#d8d4c8') { this.lines.push({ text, color }); if (this.lines.length > 60) this.lines.shift(); this.dirty = true; }
  setStatus(s) { this.status = s; this.dirty = true; }
  setBig(b) { this.big = b; this.dirty = true; }
  draw(t) {
    const sp = Math.floor(t * 8);
    if (!this.dirty && !(this.status && sp !== this.spin)) return;
    this.spin = sp; this.dirty = false;
    const c = this.canvas.getContext('2d'), W = 1024, H = 640;
    c.fillStyle = '#191817'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#242321'; c.fillRect(0, 0, W, 46);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(28 + i * 26, 23, 8, 0, 7); c.fill(); });
    c.font = `20px ${MONO}`; c.fillStyle = '#8f8b80'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText('claude — sxs-battle-sim', W / 2, 24); c.textAlign = 'left';
    // welcome box
    c.strokeStyle = '#d97757'; c.lineWidth = 2; c.beginPath(); c.roundRect(24, 62, this.big ? 600 : 976, 74, 10); c.stroke();
    c.font = `bold 26px ${MONO}`; c.fillStyle = '#d97757'; c.fillText('✻', 44, 100);
    c.fillStyle = '#f0eee6'; c.fillText('Claude Code', 80, 88);
    c.font = `19px ${MONO}`; c.fillStyle = '#9b978b'; c.fillText('소드 x 스태프 전투 시뮬레이터 · /simulate', 80, 116);
    // log
    const lh = 31, max = Math.floor((H - 168 - (this.status ? 40 : 0)) / lh);
    const show = this.lines.slice(-max);
    c.font = `22px ${MONO}`;
    show.forEach((l, i) => { c.fillStyle = l.color; c.fillText(l.text.length > (this.big ? 44 : 74) ? l.text.slice(0, this.big ? 43 : 73) + '…' : l.text, 30, 168 + i * lh); });
    if (this.status) {
      const g = ['·', '✢', '✳', '✶', '✻', '✽'][sp % 6];
      c.fillStyle = '#d97757'; c.font = `bold 24px ${MONO}`; c.fillText(g, 30, H - 30);
      c.font = `22px ${MONO}`; c.fillText(this.status, 62, H - 30);
    }
    if (this.big) {
      const x = 648, y = 62, w = 352, h = 300;
      c.fillStyle = '#22211f'; c.beginPath(); c.roundRect(x, y, w, h, 14); c.fill();
      c.strokeStyle = '#3a3835'; c.lineWidth = 2; c.stroke();
      c.textAlign = 'center';
      c.font = `22px ${MONO}`; c.fillStyle = '#9b978b'; c.fillText(this.big.label || '승리 확률', x + w / 2, y + 40);
      c.font = `bold 104px ${MONO}`; c.fillStyle = this.big.color || '#d97757'; c.fillText(this.big.text, x + w / 2, y + 128);
      c.fillStyle = '#34322f'; c.beginPath(); c.roundRect(x + 30, y + 196, w - 60, 16, 8); c.fill();
      c.fillStyle = this.big.color || '#d97757'; c.beginPath(); c.roundRect(x + 30, y + 196, Math.max(16, (w - 60) * (this.big.frac || 0)), 16, 8); c.fill();
      c.font = `20px ${MONO}`; c.fillStyle = '#d8d4c8'; c.fillText(this.big.sub || '', x + w / 2, y + 248);
      c.textAlign = 'left';
    }
    if (this.onDraw) this.onDraw();
  }
}
