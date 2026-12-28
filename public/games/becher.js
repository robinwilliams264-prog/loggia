import { CUP_R, FLY, HOP, KREIS, toss } from '../shared/becher.js';
import { Stage, h, fx, swipe, flick, rr, orb, lin, tint, stamp, shout, Sparks } from '../ui.js';
// Tisch steil von oben: Bildschirmpunkt und Maßstab. ROT = Becherfarbe, Y0 = Abwurfpunkt
const P = (x, y) => { const k = 1.84 - 0.0014 * y; return [180 + x * k, 400 - 1.72 * y + 0.0024 * y * y, k]; }, ROT = '#e8202c';
// Ganzer Bildschirm: Der Tisch rutscht unter die Kopfzeile, der Ball liegt immer gleich weit über dem unteren Rand (OX, OY = Versatz)
let W = 360, H = 660, OX = 0, OY = 40, Y0 = 534;
const kreisen = (v) => 1.35 * v - 0.35 * v * v; // wird beim Kreisen langsamer
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, W, H, (w, hh) => { H = Math.max(640, 360 * hh / w); W = H * w / hh; OX = (W - 360) / 2; OY = Math.max(30, (H - 560) * 0.56); Y0 = H - OY - 88; return [W, H]; }); this.t = 0; this.sp = new Sparks(); this.queue = []; this.gone = []; this.wob = [];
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
    this.stage.layer('tisch', (q) => { q.translate(OX, OY); this.table(q); }); c.save(); c.translate(OX, OY);
    let cups = an ? an.d.from : this.cups[foe], rein = -1;
    if (this.zeigt !== foe) { if (this.zeigt !== undefined) this.schub = 0; this.zeigt = foe; } this.schub = Math.min(1, (this.schub ?? 1) + dt / 0.35);
    if (an) {
      an.t += dt;
      const { l } = an, hopEnd = FLY + (l.kreis ? KREIS : l.hop ? HOP : 0);
      if (an.t >= FLY && !an.tap) { an.tap = true; if (l.hop) { const [sx, sy] = P(l.x, l.y); if (l.rim >= 0) { fx('lip', 0.8); this.wob[l.rim] = 0.5; this.sp.add(sx, sy - 58, 5, ['#fff', '#ffd977'], 80, { r: 2 }); an.tk = 0; } else fx('clack', 0.35); } }
      if (l.kreis && an.t > FLY && an.t < hopEnd) { const n = Math.floor(kreisen((an.t - FLY) / KREIS) * l.kreis / 1.6); if (n > an.tk) { an.tk = n; fx('kante', 0.4 + n * 0.1); } }
      if (an.t >= hopEnd && !an.hit) {
        an.hit = true; const [sx, sy] = l.hit >= 0 ? P(...an.d.from[l.hit]) : P(l.x2, Math.min(225, l.y2));
        if (l.hit >= 0) { fx('splash'); fx('goal', 0.5); this.sp.add(sx, sy - 58, 26, ['#e79a2c', '#f6bd4f', '#ffe3a0', '#fff'], 135, { up: 150, r: 2.8 }); this.wob[l.hit] = 0.35; this.txt = { t: 0, s: l.kreis ? 'Reingedreht!' : l.rim >= 0 ? 'Vom Rand rein!' : l.table ? 'Aufsetzer!' : 'Drin!', x: 180, y: 84 }; } else if (l.rim >= 0) { fx('wall', 0.4); this.txt = { t: 0, s: 'Rand!', x: 180, y: 84 }; } else fx('wall', 0.5);
      }
      if (an.hit && l.hit >= 0) { rein = (an.t - hopEnd) / 0.17; if (rein >= 1) cups = cups.filter((_, i) => i !== l.hit); }
      if (an.t > l.ms / 1000 - 0.05 && !an.d.guess) { const d = an.d; this.an = null; this.apply(d); this.next(); }
    }
    const items = cups.map((q) => { const i = an ? an.d.from.indexOf(q) : -1, w = i >= 0 && this.wob[i] > 0 ? Math.sin(this.wob[i] * 40) * this.wob[i] * 5 : 0; return { y: q[1], d: () => { this.cup(c, q[0] + w, q[1]); if (i >= 0 && i === an.l.hit && rein >= 0) this.plumps(c, q, Math.min(1, rein)); } }; }); this.wob = this.wob.map((v) => Math.max(0, v - dt));
    const ball = an && this.ort(an);
    if (ball) { // Schatten auf dem Tisch; der Ball liegt über allen Bechern, solange er höher ist als sie
      const s = 1 + ball.hoch / 160; c.fillStyle = `rgba(0,30,10,${0.32 / s * (ball.a ?? 1)})`; c.beginPath(); c.ellipse(ball.x + ball.hoch * 0.06, ball.g + 2, ball.r * s, ball.r * 0.5 * s, 0, 0, 7); c.fill();
      items.push({ y: ball.hoch >= ball.top * 0.98 || an.t < FLY && !an.l.table ? -999 : ball.ty, d: () => { if (an.t < FLY) this.schweif(c, an); this.flight(c, ball); } });
    }
    const e = 1 - (1 - this.schub) ** 3; c.save(); c.translate((1 - e) * (360 + OX), 0); items.sort((a, b) => b.y - a.y).forEach((q) => q.d()); c.restore();
    if (rein >= 1 && rein < 3.2) { const v = (rein - 1) / 2.2, q = an.d.from[an.l.hit]; c.save(); c.globalAlpha = 1 - v * v; c.translate(0, -v * 70); this.cup(c, ...q); c.restore(); } // getroffener Becher wird weggenommen
    const wen = foe === this.seat ? 'Deine Becher' : `Becher von ${this.names[foe]}`; if (OY > 90) { c.font = '700 15px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const bw = Math.min(250, c.measureText(wen).width + 26); c.fillStyle = 'rgba(0,0,0,.42)'; rr(c, 180 - bw / 2, 10, bw, 26, 13); c.fill(); c.fillStyle = '#fff'; c.fillText(wen, 180, 24, bw - 14); }
    if (!an && this.turn >= 0) { // wartende Bälle vorn
      for (let i = 0; i < this.balls; i++) { const x = i ? 26 : 180, y = i ? Y0 + 42 : Y0; c.fillStyle = 'rgba(0,30,10,.3)'; c.beginPath(); c.ellipse(x + 2, y + (i ? 9 : 17), i ? 12 : 20, i ? 5 : 8, 0, 0, 7); c.fill(); orb(c, x, y, i ? 14 : 22, '#f4f4f2'); }
      if (this.turn === this.seat && !this.sw.on) { for (let q = 0; q < 3; q++) { c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; const y = Y0 - 48 - q * 22; c.beginPath(); c.moveTo(168, y + 6); c.lineTo(180, y - 6); c.lineTo(192, y + 6); c.stroke(); } c.globalAlpha = 1; }
    }
    if (this.turn === this.seat) this.sw.meter(c, 338, Y0 - 110, 150);
    this.sp.draw(c, dt);
    if (this.txt) { this.txt.t += dt; shout(c, this.txt.s, this.txt.x, this.txt.y - this.txt.t * 20, this.txt.t, 1.1, 'feuer', 40, 230); }
    c.restore(); this.sw.draw(c);
  }
  // Wo der Ball gerade ist: Punkt auf dem Tisch (g), Höhe darüber (hoch) und Tiefe (ty) fürs Verdecken
  ort({ t, l, d }) {
    const [ex, ey, k] = P(l.x, l.y), top = l.table ? 0 : 34 * k, ueber = d.from.some(([a, b]) => Math.hypot(a - l.x2, b - l.y2) < CUP_R + 4), [fx2, fy2, k2] = P(l.x2, Math.min(228, l.y2)), top2 = ueber ? 34 * k2 : 0, u = t / FLY, bogen = (v) => 4 * v * (1 - v);
    if (u < 1) return { x: 180 + (ex - 180) * u, g: Y0 + 17 + (ey - Y0 - 17) * u, hoch: 17 * (1 - u) + top * u + bogen(u) * 185, r: (22 - 10 * u) * (1 + 0.32 * bogen(u)), ty: l.y * u, top: 34 * k };
    if (l.kreis && t < FLY + KREIS) { // läuft auf dem Rand im Kreis, wird enger und fällt hinein
      const v = (t - FLY) / KREIS, [cx, cy] = d.from[l.rim], w = Math.atan2(l.y - cy, l.x - cx) + (l.x < cx ? -1 : 1) * kreisen(v) * l.kreis, q = 1 - 0.55 * v * v, [zx, zy, kz] = P(cx, cy), rr2 = CUP_R * kz * 0.95 * q;
      return { x: zx + Math.cos(w) * rr2, g: zy - Math.sin(w) * rr2 * 0.6, hoch: top + 5 * (1 - v), r: 12 - 0.6 * v, ty: cy - 1, top: 34 * kz };
    }
    if (l.hop && t < FLY + HOP) { const v = (t - FLY) / HOP; return { x: ex + (fx2 - ex) * v, g: ey + (fy2 - ey) * v, hoch: top + (top2 - top) * v + bogen(v) * (l.table ? 70 : 44), r: 12, ty: l.y + (l.y2 - l.y) * v, top: 34 * k }; }
    if (l.hit >= 0) return null;
    const v = Math.min(1, (t - FLY - (l.kreis ? KREIS : l.hop ? HOP : 0)) / 0.58), a = 1 - Math.max(0, v - 0.7) / 0.3;
    if (l.rim >= 0) { const s = l.x2 >= 0 ? 1 : -1, [zx, zy] = P(s * 128, l.y2 - 20); return { x: fx2 + (zx - fx2) * v, g: fy2 + (zy - fy2) * v, hoch: top2 * (1 - v) + bogen(v) * 80, r: 12, ty: l.y2 - 20 * v, top: 34 * k2, a }; } // springt vom Rand zur Seite weg
    const vor = d.from.filter(([a2, b]) => b > l.y && Math.abs(a2 - l.x) < CUP_R + 9).map(([, b]) => b - CUP_R - 9), y1 = vor.length ? Math.max(l.y, Math.min(...vor)) : 0; // zu kurz: prallt vorn am Becher ab
    const x = l.x * (1 + v * 0.12), ty = vor.length ? (v < 0.4 ? l.y + (y1 - l.y) * v / 0.4 : y1 - (v - 0.4) * 75) : l.y + v * 45, [sx, sy] = P(x, Math.min(240, ty));
    return { x: sx, g: sy, hoch: Math.abs(Math.sin(v * Math.PI * 2.5)) * 34 * (1 - v), r: 12, ty, top: 34 * k, a };
  }
  flight(c, o) { c.globalAlpha = o.a ?? 1; orb(c, o.x, o.g - o.hoch, o.r, '#f4f4f2'); c.globalAlpha = 1; }
  schweif(c, an) { // heller Schweif hinter dem Ball
    for (let q = 10; q > 0; q--) { const w = an.t - q * 0.016; if (w < 0) continue; const o = this.ort({ ...an, t: w }); c.fillStyle = `rgba(255,255,255,${0.2 - q * 0.017})`; c.beginPath(); c.arc(o.x, o.g - o.hoch, o.r * (1 - q * 0.05), 0, 7); c.fill(); }
  }
  plumps(c, [x, y], v) { // von oben durch die Öffnung: vorn verdeckt der Becherrand den Ball
    const [sx, sy, k] = P(x, y), r = CUP_R * k, T = sy - 34 * k; c.save(); c.beginPath(); c.rect(sx - 60, T - 90, 120, 90); c.ellipse(sx, T, r * 0.88, r * 0.52, 0, 0, Math.PI); c.clip(); orb(c, sx, T - 4 + v * v * 30 * k, 12 - v, '#f4f4f2'); c.restore();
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
    const L = -OX, B = W, U = H - OY, y = 148;
    c.fillStyle = lin(c, 0, -OY, 0, 160, '#1d100b', '#38221a', '#54362a'); c.fillRect(L, -OY, B, OY + 170); // Holzwand
    for (let i = -Math.ceil(OX / 40) - 2; i < 11 + OX / 40; i++) { const x = i * 44 - 14, o = (v) => 180 + (v - 180) * (0.8 - OY * 0.0013); c.fillStyle = i % 2 ? 'rgba(255,200,150,.05)' : 'rgba(0,0,0,.12)'; c.beginPath(); c.moveTo(o(x), -OY); c.lineTo(o(x + 44), -OY); c.lineTo(x + 44, 150); c.lineTo(x, 150); c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(o(x), -OY); c.lineTo(x, 150); c.stroke();
      for (let n = 0; n < 5; n++) { const v = ((i * 37 + n * 53) % 90 + 90) % 90 / 90, a = -OY + v * (OY + 100); c.strokeStyle = 'rgba(255,205,160,.05)'; c.beginPath(); c.moveTo(o(x + 8 + n * 7) , a); c.lineTo(o(x + 8 + n * 7) + (x + 8 + n * 7 - o(x + 8 + n * 7)) * 0.3, a + 44); c.stroke(); } }
    const lampe = c.createRadialGradient(180, 60, 10, 180, 60, 230); lampe.addColorStop(0, 'rgba(255,196,130,.2)'); lampe.addColorStop(1, 'rgba(255,196,130,0)'); c.fillStyle = lampe; c.fillRect(L, -OY, B, OY + 148);
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 16 * this.stage.k; c.fillStyle = '#0a8f47'; c.fillRect(L, y, B, U); c.restore();
    c.fillStyle = lin(c, 0, y, 0, U, '#0b8a45', '#14b45c', '#1cc267'); c.fillRect(L, y, B, U); c.fillStyle = lin(c, L, 0, L + B, 0, 'rgba(0,60,25,.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,60,25,.35)'); c.fillRect(L, y, B, U);
    c.fillStyle = '#f2f5f2'; c.fillRect(L, y - 4, B, 8); c.fillStyle = 'rgba(0,50,20,.35)'; c.fillRect(L, y + 4, B, 3);
    c.fillStyle = '#f2f5f2'; c.beginPath(); c.moveTo(176.8, y); c.lineTo(183.2, y); c.lineTo(185.5, U); c.lineTo(174.5, U); c.fill();
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
