import { moves, count, flips, put } from '../shared/reversi.js';
import { Stage, stamp, fx, h, COLORS, Sparks } from '../ui.js';
const S = 45, at = (i) => [((i % 8) + 0.5) * S, (Math.floor(i / 8) + 0.5) * S];
// Glänzender schwarzer oder weißer Stein
const stone = (c, x, y, r, col) => stamp(c, 'r' + col + r, x, y, r * 2.5, r * 2.5, (q) => {
  const f = COLORS[col], b = col === 'sSchwarz'; q.fillStyle = 'rgba(0,0,0,.3)'; q.beginPath(); q.arc(r * 0.06, r * 0.13, r, 0, 7); q.fill();
  const g = q.createRadialGradient(-r * 0.35, -r * 0.5, r * 0.05, 0, 0, r); g.addColorStop(0, b ? '#50535f' : '#fff'); g.addColorStop(b ? 0.5 : 0.65, f); g.addColorStop(1, b ? '#05060a' : '#c4c4c0'); q.fillStyle = g; q.beginPath(); q.arc(0, 0, r, 0, 7); q.fill();
  q.strokeStyle = b ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.9)'; q.lineWidth = r * 0.09; q.beginPath(); q.arc(0, 0, r * 0.84, 3.5, 5.4); q.stroke();
});
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, 360, 360); this.t = 0; this.sp = new Sparks(); this.anim = {}; this.sel = -1; this.hov = -1; this.apply(snap);
    // Der Finger rastet auf das nächste erlaubte Feld ein, wenn es höchstens gut ein halbes Feld entfernt ist
    const hit = (p) => { let b = -1, bd = S * 0.95; for (const i of this.can) { const [a, e] = at(i), d = Math.hypot(p.x - a, p.y - e); if (d < bd) { bd = d; b = i; } } return b; };
    this.stage.ondown = (p) => { this.down = p.id; this.stage.onmove(p); };
    this.stage.onmove = (p) => { if (this.down !== p.id || !this.mine()) return; const i = hit(p); if (i !== this.hov) { this.hov = i; if (i >= 0) fx('tick', 0.5); } };
    this.stage.oncancel = () => { this.down = null; this.hov = -1; };
    this.stage.onup = (p) => {
      if (this.down !== p.id) return;
      this.down = null; this.hov = -1; const i = hit(p); if (!this.mine()) return;
      if (i < 0) { fx('oops', 0.13); this.status('Dort schließt du nichts ein. Tipp auf einen hellen Punkt.'); return; }
      if (i === this.sel) { this.go(); return; } // zweiter Tipp auf dasselbe Feld bestätigt auch
      this.sel = i; fx('tap'); this.bar();
    };
  }
  mine() { return this.turn === this.seat && !this.sent; }
  col(p) { return this.colors[p]; }
  // Unten: wer dran ist, rechts der blaue Knopf
  bar() {
    const b = this.black, nm = this.turn < 0 ? '' : `${this.turn === this.seat ? 'Du bist' : this.names[this.turn] + ' ist'} dran: ${this.turn === b ? 'Schwarz' : 'Weiß'}`;
    this.controls(h('div', { class: 'bestaetigen' }, h('span', {}, nm), h('button', { class: 'big', disabled: !this.mine() || this.sel < 0, onclick: () => this.go() }, 'Bestätigen')));
  }
  go() {
    const i = this.sel; if (!this.mine() || i < 0) return;
    this.sel = -1; this.sent = true; clearTimeout(this.gt); this.gt = setTimeout(() => { this.sent = false; if (this.guess) { this.board = this.guess.old; this.guess = null; this.zahl(); } this.bar(); }, 4000); this.send({ k: 'put', i });
    const old = this.board; this.board = [...old]; this.guess = { i, old }; const f = put(this.board, this.seat, i); this.last = i; this.zahl(); this.bar(); this.turnAll({ i, p: this.seat, flips: f }, old); // sofort umdrehen, der Server bestätigt gleich
  }
  zahl() { const n = count(this.board), dot = (p) => h('i', { style: `--q:${COLORS[this.col(p)]}` }); this.setMid(h('span', {}, n[0], dot(0)), 'VS', h('span', {}, dot(1), n[1])); }
  apply(d) {
    this.board = d.board; this.turn = d.turn; this.black = d.black ?? 0; this.last = d.last ?? null; this.sel = -1; this.can = d.turn >= 0 ? moves(d.board, d.turn) : [];
    this.zahl(); this.setTurn(d.turn); this.setTimer(d.deadline); this.bar();
    this.status(d.turn < 0 ? '' : d.passed ? (d.turn === this.seat ? 'Die Gegenseite kann nicht ziehen' : 'Du kannst nicht ziehen') : '');
  }
  on(d) {
    if (d.k !== 'put') return;
    this.sent = false; const g = this.guess, own = g && d.p === this.seat && d.i === g.i, old = g ? g.old : this.board; this.guess = null; this.apply(d); if (!own) this.turnAll(d, old);
  }
  turnAll(d, old) {
    this.anim = {}; fx('drop');
    const [x0, y0] = [d.i % 8, Math.floor(d.i / 8)];
    for (const i of d.flips) this.anim[i] = { t: -0.12 - 0.07 * Math.max(Math.abs((i % 8) - x0), Math.abs(Math.floor(i / 8) - y0)), from: old[i] };
    this.anim[d.i] = { t: 0, from: -1 };
    if (d.flips.length > 4) this.sp.add(...at(d.i), 26, ['#fff', '#ffc928', '#a7d15c'], 170);
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt;
    this.stage.layer('brett', (q) => {
      q.fillStyle = '#719c33'; q.fillRect(0, 0, 360, 360); q.strokeStyle = '#33491a'; q.lineWidth = 1.2;
      for (let i = 0; i <= 8; i++) { q.beginPath(); q.moveTo(i * S, 0); q.lineTo(i * S, 360); q.moveTo(0, i * S); q.lineTo(360, i * S); q.stroke(); }
      for (const [a, b] of [[2, 2], [6, 2], [2, 6], [6, 6]]) { q.fillStyle = '#2a3c15'; q.beginPath(); q.arc(a * S, b * S, 3.4, 0, 7); q.fill(); }
    });
    const mine = this.mine(); if (this.turn >= 0 && !this.sent) for (const i of this.can) { const [x, y] = at(i); c.fillStyle = `rgba(222,240,190,${mine ? 0.55 + 0.15 * Math.sin(this.t * 4) : 0.25})`; c.beginPath(); c.arc(x, y, 6.6, 0, 7); c.fill(); }
    const pick = mine ? (this.hov >= 0 ? this.hov : this.sel) : -1, ring = (x, y, col, r = 19.4, w = 2.8) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
    this.board.forEach((v, i) => {
      if (v < 0) return;
      const [x, y] = at(i), a = this.anim[i];
      let who = v, sx = 1, up = 0, z = 1;
      if (a) { const was = a.t; a.t += dt; const u = Math.min(1, Math.max(0, a.t / 0.28)); if (a.from < 0) z = 1 + (1 - u) * 0.5; else { if (was <= 0 && a.t > 0) fx('tap'); who = u < 0.5 ? a.from : v; sx = Math.abs(Math.cos(u * Math.PI)); up = Math.sin(u * Math.PI) * 12; } if (u >= 1) delete this.anim[i]; }
      if (sx < 0.98) { c.fillStyle = who === this.black ? '#3a3c46' : '#b5b5b0'; c.beginPath(); c.ellipse(x + 2.5, y - up + 1, Math.max(1.5, 18 * sx), 18, 0, 0, 7); c.fill(); }
      c.save(); c.translate(x, y - up); c.scale(Math.max(0.05, sx) * z, z); stone(c, 0, 0, 18, this.col(who)); c.restore();
      if (this.last === i) ring(x, y - up, '#ffd447');
    });
    if (pick >= 0) { // Vorschau: das würde sich drehen
      c.globalAlpha = 0.9; stone(c, ...at(pick), 18, this.col(this.seat)); c.globalAlpha = 1; ring(...at(pick), '#6cc4ff');
      for (const i of flips(this.board, this.seat, pick)) ring(...at(i), 'rgba(108,196,255,.75)', 11, 2.4); }
    this.sp.draw(c, dt);
  }
  destroy() { clearTimeout(this.gt); this.stage.destroy(); }
}
