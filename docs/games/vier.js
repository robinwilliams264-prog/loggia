import { VIER_MODES, dropRow, canPull } from '../shared/vier.js';
import { Stage, coin, shout, fx, rr, h, COLORS, Sparks } from '../ui.js';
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
  arm(on) { this.pulling = on; this.jb?.classList.toggle('on', on); this.status(on ? 'Tipp auf eine Spalte, in der unten deine Münze liegt' : 'Du bist dran, tipp auf eine Spalte'); }
  info(deadline) {
    this.pulling = false; this.jb = null;
    if (this.m.joker) { this.jb = h('button', { class: 'big joker', disabled: !this.jokers[this.seat] || this.turn !== this.seat, onclick: () => this.arm(!this.pulling) }, this.jokers[this.seat] ? 'Joker: Münze ziehen' : 'Joker verbraucht'); this.controls(this.jb); }
    this.setTurn(this.turn); this.setTimer(deadline);
    this.status(this.turn < 0 ? '' : this.turn === this.seat ? 'Du bist dran, tipp auf eine Spalte' : `${this.names[this.turn]} ist dran`);
  }
  play(c) {
    if (this.turn !== this.seat || this.sent) return;
    if (this.pulling) {
      if (!canPull(this.board, this.m, c, this.seat)) { this.status('Unten liegt dort nicht deine Münze'); return; }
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
    c.fillStyle = '#272230'; c.fillRect(2, top - 2, 356, bh + 4);
    this.t += dt;
    for (const d of this.drops) {
      d.v += 2600 * dt; d.y += d.v * dt;
      const end = Y(d.r);
      if (d.y > end) { d.y = end; if (d.hits) fx('bounce', d.hits > 1 ? 0.13 : 0.4); if (!d.hits++) { fx('drop'); this.sp.add((d.c + 0.5) * s, end + s * 0.4, 5, ['#fff', '#cfe0db'], 50, { r: 1.8, life: 0.35 }); } d.v *= -0.32; if (d.hits > 3) d.done = true; }
    }
    this.drops = this.drops.filter((d) => !d.done);
    const me = this.colors[this.seat];
    if (this.guess) { /* eigene Münze fällt schon */ } else if (this.hover !== null && this.turn === this.seat) {
      c.fillStyle = 'rgba(255,255,255,.12)'; rr(c, this.hover * s, 0, s, top + bh, 10); c.fill();
      coin(c, (this.hover + 0.5) * s, s * 0.55, s * 0.42, me);
    } else if (this.turn >= 0) coin(c, 180, s * 0.55 + Math.sin(this.t * 3) * 3, s * 0.42, this.colors[this.turn]);
    this.board.forEach((p, i) => {
      if (p < 0) return;
      const x = i % m.cols, r = Math.floor(i / m.cols), d = this.drops.find((q) => q.c === x && q.r === r);
      const win = this.line?.some(([a, b]) => a === x && b === r);
      c.globalAlpha = this.line && !win ? 0.55 : 1; coin(c, (x + 0.5) * s, d ? d.y : Y(r), s * 0.405, this.colors[p]); c.globalAlpha = 1;
    });
    this.crate(c, bh, Y);
    const ring = (a, b, col) => { c.strokeStyle = col; c.lineWidth = s * 0.075; c.beginPath(); c.arc((a + 0.5) * s, Y(b), s * 0.44, 0, 7); c.stroke(); };
    this.sp.draw(c, dt);
    if (this.line && this.drops.length === 0 && Math.random() < dt * 14) { const [a, b] = this.line[Math.floor(Math.random() * this.line.length)]; this.sp.add((a + 0.5) * s, Y(b), 4, ['#ffd977', '#fff'], 80); }
    if (this.last && !this.line && !this.drops.length) ring(this.last[0], this.last[1], '#fff');
    if (this.line && !this.drops.length) { this.won = (this.won || 0) + dt; this.line.forEach(([a, b], i) => { if (this.won > i * 0.12) ring(a, b, i === this.line.length - 1 ? '#fff' : '#1a87ec'); }); shout(c, `${this.m.need || this.line.length} in Reihe!`, 180, top + bh / 2, this.won - 0.5 < 0 ? 9 : this.won - 0.5, 1.4, 'feuer', 50); }
  }
  // Dunkles Brett mit Löchern vor den Münzen; einmal gemalt, dann wiederverwendet
  crate(c, bh, Y) {
    const { s, m, top } = this;
    this.stage.layer('brett', (q) => {
      const R = s * 0.425, holes = () => { for (let i = 0; i < m.cols * m.rows; i++) { const x = ((i % m.cols) + 0.5) * s, y = Y(Math.floor(i / m.cols)); q.moveTo(x + R, y); q.arc(x, y, R, 0, Math.PI * 2); } };
      q.fillStyle = '#3b3449'; q.beginPath(); q.rect(0, top - 5, 360, bh + 10); holes(); q.fill('evenodd');
      for (let i = 0; i < m.cols * m.rows; i++) { const x = ((i % m.cols) + 0.5) * s, y = Y(Math.floor(i / m.cols)); q.strokeStyle = '#1b1722'; q.lineWidth = 2.4; q.beginPath(); q.arc(x, y, R - 0.6, Math.PI * 1.02, Math.PI * 1.98); q.stroke(); q.strokeStyle = 'rgba(255,255,255,.1)'; q.lineWidth = 1.4; q.beginPath(); q.arc(x, y, R + 0.6, 0.15, Math.PI - 0.15); q.stroke(); }
    });
  }
  destroy() { clearTimeout(this.gt); removeEventListener('keydown', this.key); this.stage.destroy(); }
}
