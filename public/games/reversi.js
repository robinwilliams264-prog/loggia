import { moves, count } from '../shared/reversi.js';
import { Stage, drawCap, fx, rr, lin, planks, grain, Sparks, COLORS } from '../ui.js';
const S = 41, X0 = 16, Y0 = 16;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, 360, 360); this.t = 0; this.sp = new Sparks(); this.anim = {}; this.apply(snap);
    this.stage.onup = (p) => {
      const cx = Math.floor((p.x - X0) / S), cy = Math.floor((p.y - Y0) / S), i = cy * 8 + cx;
      if (this.turn !== this.seat || this.sent || cx < 0 || cx > 7 || cy < 0 || cy > 7) return;
      if (!this.can.includes(i)) { this.status('Dort schließt du nichts ein. Tipp auf einen hellen Punkt.'); return; }
      this.sent = true; setTimeout(() => { this.sent = false; }, 1500); this.send({ k: 'put', i });
    };
  }
  apply(d) {
    this.board = d.board; this.turn = d.turn; this.last = d.last ?? null; this.can = d.turn >= 0 ? moves(d.board, d.turn) : [];
    this.setScores(count(d.board)); this.setTurn(d.turn); this.setTimer(d.deadline);
    this.status(d.turn < 0 ? '' : (d.passed ? `${d.turn === this.seat ? 'Die Gegenseite kann nicht ziehen. ' : 'Du kannst nicht ziehen. '}` : '') + (d.turn === this.seat ? 'Du bist dran: Schließ fremde Korken ein' : `${this.names[d.turn]} ist dran`));
  }
  on(d) {
    if (d.k !== 'put') return;
    this.sent = false; const old = this.board; this.anim = {}; this.apply(d); fx('drop');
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
    this.sp.draw(c, dt);
  }
  destroy() { this.stage.destroy(); }
}
