import { CUP_R, FLY, HOP, toss } from '../shared/becher.js';
import { Stage, COLORS, fx, swipe, flick, rr, orb, lin, tint, planks, grain, Sparks } from '../ui.js';
// Tisch in Perspektive: Bildschirmpunkt und Maßstab
const P = (x, y) => { const t = y / 230, k = 1.42 - 0.62 * t; return [180 + x * k * 1.05, 520 - 330 * (t * 1.28 - 0.28 * t * t), k]; };
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, 360, 560); this.t = 0; this.sp = new Sparks(); this.queue = []; this.gone = []; this.wob = [];
    this.apply(snap);
    this.sw = swipe(this.stage, { can: () => this.turn === this.seat && !this.an && !this.queue.length, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'), go: ({ slope, speed }) => {
      const p = Math.round(1000 * flick(speed)), y = 20 + p * 0.21, [px, py] = P(1, y), x = slope * (505 - py) / (px - 180); // landet genau in Wischrichtung
      const d = { a: Math.round(Math.max(-1, Math.min(1, x / (50 + y * 0.45))) * 1000), p };
      this.send({ k: 'toss', ...d }); this.queue.push({ k: 'toss', p: this.seat, d, from: this.cups[1 - this.seat], guess: true }); this.next(); // sofort werfen
      clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.an?.d.guess) { this.an = null; this.next(); } }, 5000);
    } });
  }
  apply(d) {
    this.cups = d.cups; this.turn = d.turn; this.balls = d.balls; this.setTurn(d.turn); this.setTimer(d.deadline); this.setScores([d.total - d.cups[1].length, d.total - d.cups[0].length]);
    if (d.turn >= 0) this.status((d.again ? 'Beide drin, gleich noch mal! ' : '') + (d.turn === this.seat ? `Du bist dran: nach vorn wischen (${d.balls} ${d.balls === 1 ? 'Ball' : 'Bälle'})` : `${this.names[d.turn]} wirft`));
  }
  on(d) { if (d.k === 'toss' || d.k === 'skip') { if (this.an?.d.guess && d.k === 'toss' && d.p === this.seat) { this.an.d = d; return; } if (this.an?.d.guess) this.an = null; this.queue.push(d); if (!this.an) this.next(); } }
  next() { const d = this.queue.shift(); if (!d) return; if (d.k === 'skip') { this.apply(d); this.next(); return; } this.an = { d, t: 0, l: toss(d.from, d.d) }; this.setTimer(0); this.status(''); if (d.p !== this.seat) fx('throw', 0.3); }
  frame(dt) {
    const c = this.stage.begin(), an = this.an; this.t += dt;
    const who = an ? an.d.p : this.turn >= 0 ? this.turn : this.lastWho ?? this.seat, foe = 1 - who; this.lastWho = who;
    this.stage.layer('tisch', (q) => this.table(q));
    let cups = an ? an.d.from : this.cups[foe];
    if (an) {
      an.t += dt;
      const { l } = an, hopEnd = FLY + (l.hop ? HOP : 0);
      if (an.t >= FLY && !an.tap) { an.tap = true; if (l.hop) { const [sx, sy] = P(l.x, l.y); if (l.rim >= 0) { fx('lip', 0.8); this.wob[l.rim] = 0.5; this.sp.add(sx, sy - 34, 5, ['#fff', '#ffd977'], 80, { r: 2 }); } else fx('clack', 0.35); } }
      if (an.t >= hopEnd && !an.hit) {
        an.hit = true; const [sx, sy] = l.hit >= 0 ? P(...an.d.from[l.hit]) : P(l.x2, Math.min(225, l.y2));
        if (l.hit >= 0) { fx('splash'); fx('goal', 0.5); this.sp.add(sx, sy - 34, 30, ['#ffd977', '#fff', '#f5b82e'], 150, { up: 120 }); this.txt = { t: 0, s: l.rim >= 0 ? 'Vom Rand rein!' : l.table ? 'Aufsetzer!' : 'Drin!', x: Math.max(125, Math.min(235, sx)), y: sy - 60 }; } else if (l.rim >= 0) { fx('wall', 0.4); this.txt = { t: 0, s: 'Rand!', x: sx, y: sy - 60 }; } else fx('wall', 0.5);
      }
      if (an.hit && l.hit >= 0) cups = cups.filter((_, i) => i !== l.hit);
      if (an.t > l.ms / 1000 - 0.05 && !an.d.guess) { const d = an.d; this.an = null; this.apply(d); this.next(); }
    }
    const items = cups.map((q) => { const i = an ? an.d.from.indexOf(q) : -1, w = i >= 0 && this.wob[i] > 0 ? Math.sin(this.wob[i] * 40) * this.wob[i] * 5 : 0; return { y: q[1], d: () => this.cup(c, q[0] + w, q[1], COLORS[this.colors[foe]]) }; }); this.wob = this.wob.map((v) => Math.max(0, v - dt));
    if (an) items.push({ y: an.hit && an.l.hit < 0 ? 0 : an.t > FLY ? Math.min(an.l.y, an.l.y2) - 2 : an.l.y + 1, d: () => this.flight(c, an) });
    items.sort((a, b) => b.y - a.y).forEach((q) => q.d());
    if (!an && this.turn >= 0) { // wartende Bälle vorn
      for (let i = 0; i < this.balls; i++) { const x = 180 + (i ? 52 : 0), y = 505; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y + 13, 15, 5, 0, 0, 7); c.fill(); orb(c, x, y, i ? 11 : 15, '#f7f3ea'); }
      if (this.turn === this.seat && !this.sw.on) { for (let q = 0; q < 3; q++) { c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; const y = 470 - q * 22; c.beginPath(); c.moveTo(168, y + 6); c.lineTo(180, y - 6); c.lineTo(192, y + 6); c.stroke(); } c.globalAlpha = 1; }
    }
    if (this.turn === this.seat) this.sw.meter(c, 338, 390, 150);
    this.sw.draw(c); this.sp.draw(c, dt);
    if (this.txt && (this.txt.t += dt) < 0.9) { const q = this.txt; c.globalAlpha = Math.min(1, 2 - q.t * 2.2); c.font = '800 34px Bricolage, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#ffd23f'; c.strokeText(q.s, q.x, q.y - q.t * 30); c.fillText(q.s, q.x, q.y - q.t * 30); c.globalAlpha = 1; }
  }
  flight(c, { t, l }) {
    const [ex, ey, k] = P(l.x, l.y), top = l.table ? 0 : 34 * k, [fx2, fy2, k2] = P(l.x2, Math.min(228, l.y2)), top2 = l.hit >= 0 ? 34 * k2 : 0, u = t / FLY;
    let x, y, r = 15 - 7 * Math.min(1, u), g;
    if (u < 1) { x = 180 + (ex - 180) * u; y = 505 + (ey - top - 505) * u - Math.sin(u * Math.PI) * 150; g = 505 + (ey - 505) * u; }
    else if (l.hop && t < FLY + HOP) { const v = (t - FLY) / HOP; x = ex + (fx2 - ex) * v; y = ey - top + (fy2 - top2 - ey + top) * v - Math.sin(v * Math.PI) * (l.table ? 62 : 34); g = ey + (fy2 - ey) * v; }
    else {
      const v = Math.min(1, (t - FLY - (l.hop ? HOP : 0)) / 0.55); if (l.hit >= 0) return;
      const s = l.x >= 0 ? 1 : -1, [bx, by] = l.hop ? [fx2, fy2] : [ex, ey]; x = bx + s * v * 95; y = by + v * 70 - Math.abs(Math.sin(v * Math.PI * 2)) * 40 * (1 - v); g = by + v * 74; c.globalAlpha = Math.max(0, 1 - v * v);
    }
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, g + 2, r, r * 0.4, 0, 0, 7); c.fill(); orb(c, x, y, r, '#f7f3ea'); c.globalAlpha = 1;
  }
  cup(c, x, y, col) {
    const [sx, sy, k] = P(x, y), r = CUP_R * k * 1.02, h = 40 * k;
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(sx + 4, sy + 3, r * 0.95, r * 0.4, 0, 0, 7); c.fill();
    c.fillStyle = lin(c, sx - r, 0, sx + r, 0, tint(col, 0.25), col, tint(col, -0.4)); c.beginPath(); c.moveTo(sx - r, sy - h); c.lineTo(sx - r * 0.72, sy); c.ellipse(sx, sy, r * 0.72, r * 0.27, 0, Math.PI, 0, true); c.lineTo(sx + r, sy - h); c.fill();
    c.strokeStyle = tint(col, -0.25); c.lineWidth = 1.5; for (const q of [0.35, 0.62]) { const w = r * (1 - 0.28 * q); c.beginPath(); c.ellipse(sx, sy - h * (1 - q), w, w * 0.34, 0, 0, Math.PI); c.stroke(); }
    c.fillStyle = '#f5efe6'; c.beginPath(); c.ellipse(sx, sy - h, r, r * 0.38, 0, 0, 7); c.fill(); c.fillStyle = tint(col, -0.55); c.beginPath(); c.ellipse(sx, sy - h, r * 0.88, r * 0.31, 0, 0, 7); c.fill();
    c.fillStyle = '#e8a63a'; c.beginPath(); c.ellipse(sx, sy - h + r * 0.1, r * 0.78, r * 0.22, 0, 0, 7); c.fill();
  }
  table(c) {
    c.fillStyle = lin(c, 0, 0, 0, 560, '#3b2a6b', '#a5466f', '#ff9d5c', '#5b2f5e', '#2a1f3d'); rr(c, 0, 0, 360, 560, 16); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 14; i++) { const x = i * 27 + 4, h = 24 + ((i * 37) % 46); c.fillStyle = 'rgba(42,24,62,.75)'; c.fillRect(x, 156 - h, 24, h); c.fillStyle = 'rgba(255,210,122,.8)'; if (i % 3) c.fillRect(x + 6, 164 - h, 4, 6); if (i % 2) c.fillRect(x + 14, 174 - h, 4, 6); }
    c.strokeStyle = '#1f1630'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 26); c.quadraticCurveTo(90, 70, 180, 36); c.quadraticCurveTo(270, 70, 360, 26); c.stroke();
    for (const [x, y] of [[36, 41], [80, 51], [126, 49], [180, 37], [234, 49], [280, 51], [324, 41]]) { const g = c.createRadialGradient(x, y + 6, 1, x, y + 6, 20); g.addColorStop(0, 'rgba(255,233,168,.8)'); g.addColorStop(1, 'rgba(255,233,168,0)'); c.fillStyle = g; c.fillRect(x - 20, y - 14, 40, 40); orb(c, x, y + 6, 5, '#ffdf8a'); }
    const q = (x0, x1, y0, y1) => { c.beginPath(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) c.lineTo(...P(x, y).slice(0, 2)); };
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 30 * this.stage.k; q(-108, 108, -30, 226); c.fillStyle = '#5c3416'; c.fill(); c.restore();
    c.save(); q(-104, 104, -30, 222); c.clip(); planks(c, 0, 130, 360, 440, 30, '#c98a4b', '#bd7e40'); grain(c, 0, 130, 360, 440, 1500, 'rgba(255,240,210,.13)', 'rgba(90,40,5,.18)', 2.2); c.fillStyle = lin(c, 0, 150, 0, 560, 'rgba(255,190,130,.35)', 'rgba(255,255,255,0)', 'rgba(40,10,40,.35)'); c.fillRect(0, 130, 360, 440); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; q(-98, 98, -20, 216); c.closePath(); c.stroke(); c.beginPath(); c.moveTo(...P(-98, 60).slice(0, 2)); c.lineTo(...P(98, 60).slice(0, 2)); c.stroke(); c.restore();
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
