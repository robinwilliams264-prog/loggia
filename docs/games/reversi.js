import { moves, count, flips, put } from '../shared/reversi.js';
import { Stage, drawCap, fx, rr, lin, planks, grain, Sparks, COLORS } from '../ui.js';
const S = 41, X0 = 16, Y0 = 16;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, 360, 360); this.t = 0; this.sp = new Sparks(); this.anim = {}; this.apply(snap);
    // Der Finger rastet auf das nächste erlaubte Feld ein, wenn es höchstens gut ein halbes Feld entfernt ist
    const hit = (p) => { let b = -1, bd = S * 0.95; for (const i of this.can) { const d = Math.hypot(p.x - X0 - ((i % 8) + 0.5) * S, p.y - Y0 - (Math.floor(i / 8) + 0.5) * S); if (d < bd) { bd = d; b = i; } } return b; };
    this.stage.ondown = (p) => { this.down = p.id; this.stage.onmove(p); };
    this.stage.onmove = (p) => { if (this.down !== p.id || this.turn !== this.seat || this.sent) return; const i = hit(p); if (i !== this.hov) { this.hov = i; if (i >= 0) fx('tick', 0.5); } };
    this.stage.oncancel = () => { this.down = null; this.hov = -1; };
    this.stage.onup = (p) => {
      if (this.down !== p.id) return;
      this.down = null; this.hov = -1; const i = hit(p);
      if (this.turn !== this.seat || this.sent) return;
      if (i < 0) { fx('oops', 0.13); this.status('Dort schließt du nichts ein. Tipp auf einen hellen Punkt.'); return; }
      this.sent = true; clearTimeout(this.gt); this.gt = setTimeout(() => { this.sent = false; if (this.guess) { this.board = this.guess.old; this.guess = null; this.setScores(count(this.board)); } }, 4000); this.send({ k: 'put', i });
      const old = this.board; this.board = [...old]; this.guess = { i, old }; const f = put(this.board, this.seat, i); this.last = i; this.setScores(count(this.board)); this.turnAll({ i, p: this.seat, flips: f }, old); // sofort umdrehen, der Server bestätigt gleich
    };
  }
  apply(d) {
    this.board = d.board; this.turn = d.turn; this.last = d.last ?? null; this.can = d.turn >= 0 ? moves(d.board, d.turn) : [];
    this.setScores(count(d.board)); this.setTurn(d.turn); this.setTimer(d.deadline);
    this.status(d.turn < 0 ? '' : (d.passed ? `${d.turn === this.seat ? 'Die Gegenseite kann nicht ziehen. ' : 'Du kannst nicht ziehen. '}` : '') + (d.turn === this.seat ? 'Du bist dran: Schließ fremde Korken ein' : `${this.names[d.turn]} ist dran`));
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
    if (d.flips.length > 4) this.sp.add(X0 + (x0 + 0.5) * S, Y0 + (y0 + 0.5) * S, 26, [COLORS[this.colors[d.p]], '#fff', '#f5b82e'], 170);
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt;
    this.stage.layer('brett', (q) => {
      q.save(); rr(q, 0, 0, 360, 360, 18); q.clip(); planks(q, 0, 0, 360, 360, 36, '#8b5633', '#7d4b2b'); grain(q, 0, 0, 360, 360, 900, 'rgba(255,220,170,.12)', 'rgba(40,15,0,.2)', 2.4); q.restore();
      q.fillStyle = lin(q, 0, X0, 0, 344, '#3f9a68', '#25704c'); q.fillRect(X0, Y0, S * 8, S * 8); grain(q, X0, Y0, S * 8, S * 8, 1800, 'rgba(255,255,255,.07)', 'rgba(0,40,20,.14)');
      for (let i = 0; i < 64; i++) { const x = X0 + (i % 8) * S, y = Y0 + Math.floor(i / 8) * S; q.fillStyle = (i + Math.floor(i / 8)) % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,30,15,.1)'; q.fillRect(x, y, S, S); q.strokeStyle = 'rgba(10,50,30,.55)'; q.lineWidth = 1.5; q.strokeRect(x, y, S, S); }
      for (const [a, b] of [[2, 2], [6, 2], [2, 6], [6, 6]]) { q.fillStyle = 'rgba(10,50,30,.8)'; q.beginPath(); q.arc(X0 + a * S, Y0 + b * S, 4, 0, 7); q.fill(); }
      q.strokeStyle = 'rgba(0,0,0,.4)'; q.lineWidth = 4; q.strokeRect(X0 - 2, Y0 - 2, S * 8 + 4, S * 8 + 4);
    });
    this.board.forEach((v, i) => {
      if (v < 0) return;
      const x = X0 + ((i % 8) + 0.5) * S, y = Y0 + (Math.floor(i / 8) + 0.5) * S, a = this.anim[i];
      let who = v, sx = 1, up = 0, z = 1;
      if (a) { const was = a.t; a.t += dt; const u = Math.min(1, Math.max(0, a.t / 0.28)); if (a.from < 0) z = 1 + (1 - u) * 0.5; else { if (was <= 0 && a.t > 0) fx('tap'); who = u < 0.5 ? a.from : v; sx = Math.abs(Math.cos(u * Math.PI)); up = Math.sin(u * Math.PI) * 12; } if (u >= 1) delete this.anim[i]; }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 1, y + 4, 16 * Math.max(0.3, sx), 16, 0, 0, 7); c.fill();
      c.save(); c.translate(x, y - up); c.scale(Math.max(0.05, sx) * z, z); drawCap(c, 0, 0, 17, this.colors[who], this.letters[who]); c.restore();
      if (this.last === i) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y - up, 19, 0, 7); c.stroke(); }
    });
    if (this.turn === this.seat && !this.sent) for (const i of this.can) { c.fillStyle = `rgba(255,255,255,${0.4 + 0.2 * Math.sin(this.t * 4 + i)})`; c.beginPath(); c.arc(X0 + ((i % 8) + 0.5) * S, Y0 + (Math.floor(i / 8) + 0.5) * S, 6, 0, 7); c.fill(); }
    if (this.hov >= 0 && this.turn === this.seat && !this.sent) { // Vorschau: das würde sich drehen
      const at = (i) => [X0 + ((i % 8) + 0.5) * S, Y0 + (Math.floor(i / 8) + 0.5) * S]; c.globalAlpha = 0.75; drawCap(c, ...at(this.hov), 18, this.colors[this.seat], this.letters[this.seat]); c.globalAlpha = 1;
      c.strokeStyle = COLORS[this.colors[this.seat]]; c.lineWidth = 3.5; for (const i of flips(this.board, this.seat, this.hov)) { c.beginPath(); c.arc(...at(i), 19, 0, 7); c.stroke(); } }
    this.sp.draw(c, dt);
  }
  destroy() { clearTimeout(this.gt); this.stage.destroy(); }
}
