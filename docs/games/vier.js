import { VIER_MODES, dropRow, canPull } from '../shared/vier.js';
import { Stage, drawCap, fx, rr, lin, planks, grain, h, COLORS, Sparks } from '../ui.js';
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.m = VIER_MODES[x.mode]; this.s = 360 / this.m.cols; this.top = this.s + 30;
    this.stage = new Stage(x.box, 360, this.top + this.s * this.m.rows + 34);
    this.board = [...snap.board]; this.turn = snap.turn; this.last = snap.last; this.drops = []; this.hover = null; this.t = 0; this.jokers = snap.jokers || [0, 0]; this.sp = new Sparks();
    const col = (p) => Math.max(0, Math.min(this.m.cols - 1, Math.floor(p.x / this.s)));
    this.stage.ondown = this.stage.onmove = (p) => { if (this.turn === this.seat && !this.sent && (p.x || p.y)) { const q = col(p); if (q !== this.hover) fx('tick', q / this.m.cols); this.hover = q; } };
    this.stage.onup = (p) => this.play(col(p));
    this.stage.oncancel = () => { this.hover = null; };
    this.key = (e) => { const n = +e.key - 1; if (n >= 0 && n < this.m.cols) this.play(n); };
    addEventListener('keydown', this.key);
    this.info(snap.deadline);
  }
  arm(on) { this.pulling = on; this.jb?.classList.toggle('on', on); this.status(on ? 'Tipp auf eine Spalte, in der unten dein Korken liegt' : 'Du bist dran, tipp auf eine Spalte'); }
  info(deadline) {
    this.pulling = false; this.jb = null;
    if (this.m.joker) { this.jb = h('button', { class: 'big joker', disabled: !this.jokers[this.seat] || this.turn !== this.seat, onclick: () => this.arm(!this.pulling) }, this.jokers[this.seat] ? 'Joker: Korken ziehen' : 'Joker verbraucht'); this.controls(this.jb); }
    this.setTurn(this.turn); this.setTimer(deadline);
    this.status(this.turn < 0 ? '' : this.turn === this.seat ? 'Du bist dran, tipp auf eine Spalte' : `${this.names[this.turn]} ist dran`);
  }
  play(c) {
    if (this.turn !== this.seat || this.sent) return;
    if (this.pulling) {
      if (!canPull(this.board, this.m, c, this.seat)) { this.status('Unten liegt dort nicht dein Korken'); return; }
      this.sent = true; setTimeout(() => { this.sent = false; }, 1500); this.send({ k: 'pull', c }); return;
    }
    if (dropRow(this.board, this.m, c) < 0) { this.status('Die Spalte ist voll'); return; }
    const r = dropRow(this.board, this.m, c), i = r * this.m.cols + c; this.sent = true; this.hover = null;
    this.guess = { c, r }; this.board[i] = this.seat; this.last = [c, r]; this.drops.push({ c, r, y: -this.s, v: 0, hits: 0 }); fx('tap'); // fällt sofort, der Server bestätigt gleich
    clearTimeout(this.gt); this.gt = setTimeout(() => { this.sent = false; if (this.guess) { this.board[i] = -1; this.guess = null; this.last = null; this.drops = []; } }, 4000);
    this.send({ k: 'drop', c });
  }
  unguess() { if (!this.guess) return; const { c, r } = this.guess; this.board[r * this.m.cols + c] = -1; this.drops = this.drops.filter((q) => q.c !== c || q.r !== r); this.guess = null; }
  on(d) {
    if (d.k === 'pull') {
      this.sent = false; this.unguess(); this.board = [...d.board]; this.jokers = d.jokers; this.turn = d.turn; this.line = d.line; this.last = null; this.drops = [];
      for (let r = 0; r < this.m.rows; r++) if (this.board[r * this.m.cols + d.c] >= 0) this.drops.push({ c: d.c, r, y: this.top + (this.m.rows - 1.5 - r) * this.s, v: 0, hits: 0 });
      this.sp.add((d.c + 0.5) * this.s, this.top + this.m.rows * this.s, 22, [COLORS[this.colors[d.p]], '#fff'], 130); fx('power');
      this.info(d.deadline); if (d.turn >= 0) this.status(`${d.p === this.seat ? 'Du hast' : this.names[d.p] + ' hat'} den Joker gezogen`); return;
    }
    if (d.k !== 'drop') return;
    this.sent = false; this.hover = null; const own = this.guess && d.p === this.seat && d.c === this.guess.c && d.r === this.guess.r; if (own) this.guess = null; else this.unguess();
    this.board[d.r * this.m.cols + d.c] = d.p; this.last = [d.c, d.r]; this.turn = d.turn; this.line = d.line;
    if (!own) this.drops.push({ c: d.c, r: d.r, y: -this.s, v: 0, hits: 0 });
    this.info(d.deadline);
    if (d.auto) this.status('Zeit war um, der Stein ist zufällig gefallen');
  }
  frame(dt) {
    const { s, m, top } = this, c = this.stage.begin(), Y = (r) => top + (m.rows - 1 - r + 0.5) * s, bh = m.rows * s;
    c.fillStyle = lin(c, 0, top, 0, top + bh, '#171026', '#33254d'); rr(c, 4, top - 4, 352, bh + 6, 12); c.fill();
    this.t += dt;
    for (const d of this.drops) {
      d.v += 2600 * dt; d.y += d.v * dt;
      const end = Y(d.r);
      if (d.y > end) { d.y = end; if (d.hits) fx('bounce', d.hits > 1 ? 0.13 : 0.4); if (!d.hits++) { fx('drop'); this.sp.add((d.c + 0.5) * s, end + s * 0.4, 5, ['#fff', '#cfe0db'], 50, { r: 1.8, life: 0.35 }); } d.v *= -0.32; if (d.hits > 3) d.done = true; }
    }
    this.drops = this.drops.filter((d) => !d.done);
    const me = this.colors[this.seat];
    if (this.guess) { /* eigener Korken fällt schon */ } else if (this.hover !== null && this.turn === this.seat) {
      c.fillStyle = 'rgba(255,255,255,.12)'; rr(c, this.hover * s, 0, s, top + bh, 10); c.fill();
      drawCap(c, (this.hover + 0.5) * s, s * 0.55, s * 0.42, me, this.letters[this.seat]);
    } else if (this.turn >= 0) drawCap(c, 180, s * 0.55 + Math.sin(this.t * 3) * 3, s * 0.42, this.colors[this.turn], this.letters[this.turn]);
    this.board.forEach((p, i) => {
      if (p < 0) return;
      const x = i % m.cols, r = Math.floor(i / m.cols), d = this.drops.find((q) => q.c === x && q.r === r);
      const win = this.line?.some(([a, b]) => a === x && b === r);
      drawCap(c, (x + 0.5) * s, d ? d.y : Y(r), s * (win ? 0.44 + 0.03 * Math.sin(this.t * 9) : 0.43), this.colors[p], this.letters[p], ((i * 37) % 7) * 0.1 - 0.3);
      if (this.line && !win) { c.fillStyle = 'rgba(42,31,61,.5)'; c.beginPath(); c.arc((x + 0.5) * s, Y(r), s * 0.45, 0, 7); c.fill(); }
    });
    this.crate(c, bh, Y);
    this.sp.draw(c, dt);
    if (this.line && this.drops.length === 0 && Math.random() < dt * 14) { const [a, b] = this.line[Math.floor(Math.random() * this.line.length)]; this.sp.add((a + 0.5) * s, Y(b), 4, ['#ffd977', '#fff'], 80); }
    if (this.last && !this.line && !this.drops.length) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc((this.last[0] + 0.5) * s, Y(this.last[1]), s * 0.4, 0, 7); c.stroke(); }
  }
  // Holzkiste als Gitter vor den Korken; einmal gemalt, dann wiederverwendet
  crate(c, bh, Y) {
    const { s, m, top } = this;
    this.stage.layer('kiste', (q) => {
      q.save(); q.shadowColor = 'rgba(0,0,0,.6)'; q.shadowBlur = 18 * this.stage.k; q.shadowOffsetY = 10 * this.stage.k; q.fillStyle = '#7a4a2b';
      const shape = () => { q.beginPath(); q.roundRect(0, top - 10, 360, bh + 22, 14); for (let i = 0; i < m.cols * m.rows; i++) { const x = ((i % m.cols) + 0.5) * s, y = Y(Math.floor(i / m.cols)); q.moveTo(x + s * 0.395, y); q.arc(x, y, s * 0.395, 0, Math.PI * 2); } };
      for (const x of [16, 296]) { rr(q, x, top + bh + 6, 48, 24, 6); q.fill(); }
      shape(); q.fill('evenodd'); q.restore(); q.save(); shape(); q.clip('evenodd');
      q.save(); q.translate(0, top - 10); q.rotate(-Math.PI / 2); planks(q, -bh - 22, 0, bh + 22, 360, s / 2, '#c88a55', '#b97a47'); q.restore();
      grain(q, 0, top - 10, 360, bh + 22, 900, 'rgba(255,235,200,.14)', 'rgba(70,30,5,.2)', 2.6);
      q.fillStyle = lin(q, 0, top, 0, top + bh, 'rgba(255,240,210,.25)', 'rgba(60,20,0,.28)'); q.fillRect(0, top - 10, 360, bh + 22); q.restore();
      for (let i = 0; i < m.cols * m.rows; i++) { const x = ((i % m.cols) + 0.5) * s, y = Y(Math.floor(i / m.cols)); q.lineWidth = 3; q.strokeStyle = lin(q, x, y - s * 0.4, x, y + s * 0.4, 'rgba(60,25,5,.75)', 'rgba(255,235,200,.6)'); q.beginPath(); q.arc(x, y, s * 0.4, 0, 7); q.stroke(); }
      for (const x of [9, 351]) for (const y of [top, top + bh + 2]) { q.fillStyle = '#e7dccb'; q.beginPath(); q.arc(x, y, 2.6, 0, 7); q.fill(); }
    });
  }
  destroy() { clearTimeout(this.gt); removeEventListener('keydown', this.key); this.stage.destroy(); }
}
