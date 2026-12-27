import { CUP_R, FLY, HOP, toss } from '../shared/becher.js';
import { Stage, h, fx, swipe, flick, orb, lin, tint, stamp, shout, Sparks } from '../ui.js';
// Tisch steil von oben: Bildschirmpunkt und Maßstab. ROT = Becherfarbe, Y0 = Abwurfpunkt
const P = (x, y) => { const k = 1.84 - 0.0014 * y; return [180 + x * k, 400 - 1.72 * y + 0.0024 * y * y, k]; }, ROT = '#e8202c', Y0 = 500;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, 360, 560); this.t = 0; this.sp = new Sparks(); this.queue = []; this.gone = []; this.wob = [];
    this.apply(snap);
    this.sw = swipe(this.stage, { can: () => this.turn === this.seat && !this.an && !this.queue.length, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'), go: ({ slope, speed }) => {
      const p = Math.round(1000 * flick(speed)), y = 20 + p * 0.21, [px, py, k] = P(1, y), x = slope * (Y0 - py + 34 * k) / (px - 180); // landet genau in Wischrichtung
      const d = { a: Math.round(Math.max(-1, Math.min(1, x / (50 + y * 0.45))) * 1000), p };
      this.send({ k: 'toss', ...d }); this.queue.push({ k: 'toss', p: this.seat, d, from: this.cups[1 - this.seat], guess: true }); this.next(); // sofort werfen
      clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.an?.d.guess) { this.an = null; this.next(); } }, 5000);
    } });
  }
  apply(d) {
    this.cups = d.cups; this.turn = d.turn; this.balls = d.balls; this.setTurn(d.turn); this.setTimer(d.deadline); this.setScores([d.total - d.cups[1].length, d.total - d.cups[0].length]); this.setMid(h('small', {}, d.rounds && d.round > d.rounds ? 'ZUSATZ' : 'RUNDE'), d.rounds && d.round <= d.rounds ? `${d.round}/${d.rounds}` : d.round);
    if (d.turn >= 0) this.status((d.again ? 'Beide drin, zwei Bonuswürfe! ' : '') + (d.turn === this.seat ? `Du bist dran: nach vorn wischen (${d.balls} ${d.balls === 1 ? 'Ball' : 'Bälle'})` : `${this.names[d.turn]} wirft`));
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
      if (an.t >= FLY && !an.tap) { an.tap = true; if (l.hop) { const [sx, sy] = P(l.x, l.y); if (l.rim >= 0) { fx('lip', 0.8); this.wob[l.rim] = 0.5; this.sp.add(sx, sy - 58, 5, ['#fff', '#ffd977'], 80, { r: 2 }); } else fx('clack', 0.35); } }
      if (an.t >= hopEnd && !an.hit) {
        an.hit = true; const [sx, sy] = l.hit >= 0 ? P(...an.d.from[l.hit]) : P(l.x2, Math.min(225, l.y2));
        if (l.hit >= 0) { fx('splash'); fx('goal', 0.5); this.sp.add(sx, sy - 58, 30, ['#fff', '#ffd21f', '#ff6a5e'], 150, { up: 120 }); this.txt = { t: 0, s: l.rim >= 0 ? 'Vom Rand rein!' : l.table ? 'Aufsetzer!' : 'Drin!', x: Math.max(125, Math.min(235, sx)), y: sy - 80 }; } else if (l.rim >= 0) { fx('wall', 0.4); this.txt = { t: 0, s: 'Rand!', x: sx, y: sy - 80 }; } else fx('wall', 0.5);
      }
      if (an.hit && l.hit >= 0) cups = cups.filter((_, i) => i !== l.hit);
      if (an.t > l.ms / 1000 - 0.05 && !an.d.guess) { const d = an.d; this.an = null; this.apply(d); this.next(); }
    }
    const items = cups.map((q) => { const i = an ? an.d.from.indexOf(q) : -1, w = i >= 0 && this.wob[i] > 0 ? Math.sin(this.wob[i] * 40) * this.wob[i] * 5 : 0; return { y: q[1], d: () => this.cup(c, q[0] + w, q[1]) }; }); this.wob = this.wob.map((v) => Math.max(0, v - dt));
    if (an) items.push({ y: an.hit && an.l.hit < 0 ? 0 : an.t > FLY ? Math.min(an.l.y, an.l.y2) - 2 : an.l.y + 1, d: () => this.flight(c, an) });
    items.sort((a, b) => b.y - a.y).forEach((q) => q.d());
    if (!an && this.turn >= 0) { // wartende Bälle vorn
      for (let i = 0; i < this.balls; i++) { const x = i ? 26 : 180, y = i ? 540 : Y0; c.fillStyle = 'rgba(0,30,10,.3)'; c.beginPath(); c.ellipse(x + 2, y + (i ? 9 : 17), i ? 12 : 20, i ? 5 : 8, 0, 0, 7); c.fill(); orb(c, x, y, i ? 14 : 22, '#f4f4f2'); }
      if (this.turn === this.seat && !this.sw.on) { for (let q = 0; q < 3; q++) { c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; const y = 452 - q * 22; c.beginPath(); c.moveTo(168, y + 6); c.lineTo(180, y - 6); c.lineTo(192, y + 6); c.stroke(); } c.globalAlpha = 1; }
    }
    if (this.turn === this.seat) this.sw.meter(c, 338, 390, 150);
    this.sw.draw(c); this.sp.draw(c, dt);
    if (this.txt) { this.txt.t += dt; shout(c, this.txt.s, this.txt.x, this.txt.y - this.txt.t * 20, this.txt.t, 1.1, 'feuer', 40, 230); }
  }
  flight(c, { t, l }) {
    const [ex, ey, k] = P(l.x, l.y), top = l.table ? 0 : 34 * k, [fx2, fy2, k2] = P(l.x2, Math.min(228, l.y2)), top2 = l.hit >= 0 ? 34 * k2 : 0, u = t / FLY;
    let x, y, r = 22 - 10 * Math.min(1, u), g;
    if (u < 1) { x = 180 + (ex - 180) * u; y = Y0 + (ey - top - Y0) * u - Math.sin(u * Math.PI) * 120; g = Y0 + (ey - Y0) * u; this.schweif(c, u, ex, ey - top); }
    else if (l.hop && t < FLY + HOP) { const v = (t - FLY) / HOP; x = ex + (fx2 - ex) * v; y = ey - top + (fy2 - top2 - ey + top) * v - Math.sin(v * Math.PI) * (l.table ? 62 : 34); g = ey + (fy2 - ey) * v; }
    else {
      const v = Math.min(1, (t - FLY - (l.hop ? HOP : 0)) / 0.55); if (l.hit >= 0) return;
      const s = l.x >= 0 ? 1 : -1, [bx, by] = l.hop ? [fx2, fy2] : [ex, ey]; x = bx + s * v * 95; y = by + v * 70 - Math.abs(Math.sin(v * Math.PI * 2)) * 40 * (1 - v); g = by + v * 74; c.globalAlpha = Math.max(0, 1 - v * v);
    }
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, g + 2, r, r * 0.5, 0, 0, 7); c.fill(); orb(c, x, y, r, '#f4f4f2'); c.globalAlpha = 1;
  }
  schweif(c, u, ex, ey) { // heller Schweif hinter dem Ball
    for (let q = 9; q > 0; q--) { const w = Math.max(0, u - q * 0.018), x = 180 + (ex - 180) * w, y = Y0 + (ey - Y0) * w - Math.sin(w * Math.PI) * 120; c.fillStyle = `rgba(255,255,255,${0.16 - q * 0.015})`; c.beginPath(); c.arc(x, y, (22 - 10 * w) * (1 - q * 0.05), 0, 7); c.fill(); }
  }
  cup(c, x, y) { // roter Becher, innen weiß
    const [sx, sy, k] = P(x, y), r = CUP_R * k, hh = 34 * k, e = 0.6; stamp(c, 'becher' + k.toFixed(2), sx, sy - hh / 2, r * 2.6, hh + r * 2.4, (q) => {
      const T = -hh / 2, U = hh / 2; q.fillStyle = 'rgba(0,30,10,.3)'; q.beginPath(); q.ellipse(3, U + 2, r * 0.8, r * 0.45, 0, 0, 7); q.fill();
      q.fillStyle = lin(q, -r, 0, r, 0, tint(ROT, -0.25), ROT, tint(ROT, 0.18), ROT, tint(ROT, -0.42)); q.beginPath(); q.moveTo(-r, T); q.lineTo(-r * 0.68, U); q.ellipse(0, U, r * 0.68, r * 0.34, 0, Math.PI, 0, true); q.lineTo(r, T); q.closePath(); q.fill();
      q.strokeStyle = 'rgba(120,0,10,.55)'; q.lineWidth = 1.4; for (const p of [0.5, 0.62]) { const w = r * (1 - 0.32 * p); q.beginPath(); q.ellipse(0, T + hh * p, w, w * 0.5, 0, 0.1, Math.PI - 0.1); q.stroke(); }
      q.fillStyle = '#fff'; q.beginPath(); q.ellipse(0, T, r, r * e, 0, 0, 7); q.fill(); q.strokeStyle = 'rgba(150,20,30,.35)'; q.lineWidth = 0.8; q.stroke();
      q.fillStyle = lin(q, -r, 0, r, 0, '#8f949b', '#e6e8eb', '#fbfbfc', '#c5c9ce'); q.beginPath(); q.ellipse(0, T + 0.8, r * 0.88, r * e * 0.86, 0, 0, 7); q.fill();
      q.save(); q.clip(); q.fillStyle = lin(q, 0, T - r * 0.3, 0, T + r * 0.6, 'rgba(70,75,85,.45)', 'rgba(255,255,255,0)'); q.fillRect(-r, T - r, r * 2, r * 2); q.fillStyle = 'rgba(255,255,255,.8)'; q.beginPath(); q.ellipse(r * 0.1, T + r * 0.62, r * 0.6, r * 0.3, 0, 0, 7); q.fill(); q.restore();
    });
  }
  table(c) {
    c.fillStyle = lin(c, 0, 0, 0, 160, '#2c1a13', '#4b2f22'); c.fillRect(0, 0, 360, 560); // Holzwand
    for (let i = 0; i < 9; i++) { const x = i * 44 - 14; c.fillStyle = i % 2 ? 'rgba(255,200,150,.05)' : 'rgba(0,0,0,.12)'; c.beginPath(); c.moveTo(180 + (x - 180) * 0.8, 0); c.lineTo(180 + (x - 136) * 0.8, 0); c.lineTo(x + 44, 150); c.lineTo(x, 150); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(180 + (x - 180) * 0.8, 0); c.lineTo(x, 150); c.stroke(); }
    const y = 148; c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16 * this.stage.k; c.fillStyle = '#0a8f47'; c.fillRect(0, y, 360, 420); c.restore();
    c.fillStyle = lin(c, 0, y, 0, 560, '#0b8a45', '#14b45c', '#1cc267'); c.fillRect(0, y, 360, 560); c.fillStyle = lin(c, 0, 0, 360, 0, 'rgba(0,60,25,.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,60,25,.35)'); c.fillRect(0, y, 360, 560);
    c.fillStyle = '#f2f5f2'; c.fillRect(0, y - 4, 360, 8); c.fillStyle = 'rgba(0,50,20,.35)'; c.fillRect(0, y + 4, 360, 3);
    c.fillStyle = '#f2f5f2'; c.beginPath(); c.moveTo(176.8, y); c.lineTo(183.2, y); c.lineTo(185, 560); c.lineTo(175, 560); c.fill();
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
