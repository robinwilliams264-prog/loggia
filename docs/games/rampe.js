import { CUPS, RAMPE_MODES, land, FLY_MS, PATH_MS, STEP_MS, bonuses, ROUND } from '../shared/rampe.js';
import { Roller, DIMPLES, rolling, Stage, COLORS, fx, swipe, flick, rr, orb, lin, grain, Sparks } from '../ui.js';
const B = (x, y) => [180 + x * 1.45, 356 - y * 1.12]; // Brett auf Bildschirm
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.n = RAMPE_MODES[x.mode].balls; this.stage = new Stage(x.box, 360, 580); this.p = snap.p; this.seed = snap.seed; this.t = 0; this.sp = new Sparks(); this.pop = null; this.ro = new Roller(DIMPLES);
    this.sw = swipe(this.stage, { can: () => !this.anim && !this.wait && !this.p[this.seat].done, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'), go: ({ slope, speed }) => {
      const p = Math.round(1000 * flick(speed)), y = -10 + p * 0.3, x = slope * (520 - B(0, y)[1]) / 1.45; // landet genau in Wischrichtung
      const d = { a: Math.round(Math.max(-1, Math.min(1, x / (60 + y * 0.5))) * 1000), p }, me = this.p[this.seat], bon = bonuses(this.seed, me.mi, me.pts.length);
      this.send({ k: 'roll', ...d }); this.anim = { t: 0, l: land(d, bon), bon, d: null }; fx('roll'); this.at = null; // sofort losrollen
      clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.anim && !this.anim.d) this.anim = null; }, 5000); } });
    this.setTimer(snap.ends); this.show(); this.status('Nach vorn wischen: Tempo ist Weite. Zu fest prallt hinten ab!');
  }
  show() { this.setScores(this.p.map((q) => q.total)); }
  on(d) {
    if (d.k === 'out') { this.p[d.p].out = true; return; }
    if (d.k !== 'roll') return;
    if (d.p !== this.seat) { this.p[d.p] = d.s; this.show(); if (d.d.pts >= 50) this.note(`${this.names[d.p]}: ${d.d.pts} Punkte!`); return; }
    if (this.anim) this.anim.d = d; else this.anim = { t: 0, l: land(d.d, d.d.bon), bon: d.d.bon, d };
  }
  frame(dt) {
    const c = this.stage.begin(), an = this.anim; this.t += dt;
    this.stage.layer('rampe', (q) => this.board(q));
    for (let i = 0; i < 13; i++) { const on = Math.floor(this.t * 3 + i) % 3; if (on) { const g = c.createRadialGradient(30 + i * 25, 30, 1, 30 + i * 25, 30, 15); g.addColorStop(0, 'rgba(255,217,119,.75)'); g.addColorStop(1, 'rgba(255,217,119,0)'); c.fillStyle = g; c.fillRect(14 + i * 25, 14, 32, 32); } orb(c, 30 + i * 25, 30, 6, on ? '#ffc94d' : '#b98a4a'); }
    const now = this.p[this.seat], bon = an ? an.bon : now.pts.length < this.n ? bonuses(this.seed, now.mi, now.pts.length) : [];
    for (const { cup, f } of bon) {
      const q = CUPS[cup], [x, y] = B(q.x, q.y), z = 1 + 0.07 * Math.sin(this.t * 6), col = f === 3 ? '#ff5a8a' : '#ffd23f';
      c.strokeStyle = col; for (const [w, a] of [[19, 0.12], [13, 0.22], [7, 1]]) { c.globalAlpha = a; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, q.r * 1.45 * z, q.r * 1.12 * z, 0, 0, 7); c.stroke(); } c.globalAlpha = 1;
      const bx = x + (x > 200 ? -1 : 1) * (q.r * 1.45 + 13), by = y - q.r * 0.9; c.fillStyle = col; rr(c, bx - 15, by - 10, 30, 20, 10); c.fill(); c.fillStyle = '#2a1f3d'; c.font = '800 14px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('×' + f, bx, by + 0.5);
    }
    const ball = (x, y, r, sh) => { if (this.at) this.ro.roll(x - this.at[0], y - this.at[1], r); this.at = [x, y]; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y + sh, r, r * 0.6, 0, 0, 7); c.fill(); orb(c, x, y, r, COLORS[this.colors[this.seat]]); this.ro.draw(c, x, y, r, 0.14, 'rgba(255,255,255,.28)'); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(x - r * 0.35, y - r * 0.42, r * 0.24, r * 0.15, -0.7, 0, 7); c.fill(); };
    const me = this.p[this.seat], done = me.pts.length + (an ? 1 : 0);
    if (an) {
      an.t += dt * 1000;
      const { l } = an, A = 430, T = an.t - FLY_MS, [lx, ly] = B(l.x, Math.max(-8, l.y)), midx = 180 + (lx - 180) * 0.35;
      if (an.t < A) { const u = an.t / A; ball(180 + (midx - 180) * u, 520 - 136 * u, 17 - 4 * u, 6); rolling(0.55 + 0.3 * u, 260); }
      else if (T < 0) { const u = (an.t - A) / (FLY_MS - A), a = Math.sin(u * Math.PI) * 60; ball(midx + (lx - midx) * u, 384 + (ly - 384) * u - a, 13 - u, 6 + a * 0.8); }
      else {
        if (!an.hit) { an.hit = true; an.k = 0; fx(l.wall ? 'crash' : 'wall', l.wall ? 0.6 : 0.5); this.sp.add(lx, ly, 6, ['#fff', '#ffe2a0'], 80, { up: 30, r: 2 }); }
        while (an.k < l.hits.length && l.hits[an.k][0] * STEP_MS <= T) { const [, v] = l.hits[an.k++]; fx('lip', v); } // Ringe klackern
        const at = Math.min(T, l.ms) / PATH_MS, q = Math.min(l.path.length - 1, Math.floor(at)), e = Math.min(l.path.length - 1, q + 1), f = Math.min(1, at - q), px = l.path[q][0] + (l.path[e][0] - l.path[q][0]) * f, py = l.path[q][1] + (l.path[e][1] - l.path[q][1]) * f, [x, y] = B(px, py);
        const hopp = Math.max(0, 1 - T / 260), up = l.pts || T < 60 ? Math.abs(Math.sin(T / 260 * Math.PI)) * 11 * hopp : 0;
        if (T < l.ms) { ball(x, y - up, 12, 3 + up); if (T > 200) rolling(0.3, 340); }
        else {
          if (!an.end) { an.end = true; an.held = 0; if (l.cup >= 0) fx('sink'); }
          const u = Math.min(1, (T - l.ms) / 300);
          if (l.cup >= 0 && u < 1) { const g = CUPS[l.cup], [gx, gy] = B(g.x, l.cup === 5 ? g.y - g.r + 9 : g.y); ball(x + (gx - x) * u, y + (gy - y) * u, 12 * (1 - u * 0.75), 1); }
          if (an.d && !an.got) { // jetzt zählt es
            const { d } = an; an.got = true; an.fin = an.t + 290;
            this.sp.add(x, y, d.d.pts >= 50 ? 40 : 8, l.f > 1 ? ['#ffd23f', '#fff'] : ['#fff', '#f5b82e', '#e76ba2'], d.d.pts >= 50 ? 200 : 90, { up: 60 }); if (d.d.pts >= 50) fx('goal');
            this.pop = { t: 0, x, y: Math.max(90, y), s: d.d.pts }; this.p[this.seat] = d.s; this.show(); this.status(d.s.done ? `Fertig mit ${d.s.total} Punkten` : `${l.wall && d.d.pts <= 10 ? 'Zu fest, abgeprallt! ' : ''}Kugel ${d.s.pts.length + 1} von ${this.n}`);
          }
        }
      }
      if (an.got && an.t >= an.fin) this.anim = null;
    } else if (!me.done) ball(180, 520, 17, 7);
    if (!an && !this.wait && !me.done && !this.sw.on) { for (let q = 0; q < 3; q++) { c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; const y = 478 - q * 24; c.beginPath(); c.moveTo(168, y + 6); c.lineTo(180, y - 6); c.lineTo(192, y + 6); c.stroke(); } c.globalAlpha = 1; }
    if (an && !an.lip && an.t > 430) { an.lip = true; fx('clack', 0.4); } // Kante der Schanze
    this.sw.draw(c); this.sw.meter(c, 338, 400, 140);
    const shown = this.anim && !this.anim.got ? done - 1 : this.p[this.seat].pts.length;
    const rnd = Math.min(Math.ceil(this.n / ROUND) - 1, Math.floor(Math.min(shown, this.n - 1) / ROUND));
    for (let i = 0; i < ROUND; i++) { c.fillStyle = i < shown - rnd * ROUND ? 'rgba(255,255,255,.2)' : COLORS[this.colors[this.seat]]; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(17, 566 - i * 15, 5.5, 0, 7); c.fill(); c.stroke(); }
    if (this.n > ROUND) { c.fillStyle = '#fff'; c.font = '700 14px Bricolage, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(`Runde ${rnd + 1}/${this.n / ROUND}`, 350, 562); }
    this.sp.draw(c, dt);
    if (this.pop && (this.pop.t += dt) < 1) { c.globalAlpha = Math.min(1, 2 - this.pop.t * 2); c.font = '800 38px Bricolage, sans-serif'; c.textAlign = 'center'; c.lineWidth = 8; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#fff'; const y = this.pop.y - 20 - this.pop.t * 40; c.strokeText('+' + this.pop.s, this.pop.x, y); c.fillText('+' + this.pop.s, this.pop.x, y); c.globalAlpha = 1; }
  }
  board(c) {
    c.fillStyle = lin(c, 0, 0, 0, 580, '#54203a', '#2a1f3d'); rr(c, 0, 0, 360, 580, 16); c.fill();
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 20 * this.stage.k; c.shadowOffsetY = 8 * this.stage.k; c.fillStyle = lin(c, 0, 12, 0, 384, '#f0593c', '#a92c2c'); rr(c, 14, 12, 332, 372, 16); c.fill(); c.restore();
    c.strokeStyle = 'rgba(255,220,180,.5)'; c.lineWidth = 2; rr(c, 17, 15, 326, 366, 14); c.stroke();
    c.save(); rr(c, 24, 48, 312, 326, 10); c.clip(); c.fillStyle = lin(c, 0, 48, 0, 374, '#3c2a66', '#6d3b7c', '#c55f6a'); c.fillRect(24, 48, 312, 326);
    c.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 16; i++) { c.beginPath(); c.moveTo(180, 220); c.arc(180, 220, 330, i * 0.3927, i * 0.3927 + 0.196); c.fill(); }
    for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,240,200,.55)'; c.beginPath(); c.arc(30 + ((i * 97) % 300), 54 + ((i * 61) % 150), 1 + (i % 3) * 0.5, 0, 7); c.fill(); } c.restore();
    [...CUPS].reverse().forEach((q) => {
      const [x, y] = B(q.x, q.y), big = q.pts === 20, rx = q.r * 1.45, ry = q.r * 1.12, col = q.pts === 100 ? '#e2492f' : q.pts === 50 ? '#f5b82e' : q.pts === 40 ? '#e76ba2' : q.pts === 30 ? '#1b9c9c' : '#f4e6ff';
      c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 9 * this.stage.k; c.shadowOffsetY = 6 * this.stage.k; c.strokeStyle = col; c.lineWidth = 8; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.stroke(); c.restore();
      if (big) c.fillStyle = 'rgba(255,255,255,.14)'; else { const g = c.createRadialGradient(x, y + ry * 0.5, 1, x, y, rx); g.addColorStop(0, '#3a2c55'); g.addColorStop(1, '#0c0716'); c.fillStyle = g; } c.beginPath(); c.ellipse(x, y, rx - 1, ry - 1, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y - 1.5, rx + 1, ry + 1, 0, 3.4, 5.6); c.stroke();
      c.fillStyle = '#fff'; c.font = '800 15px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.pts, x, big ? y + ry - 13 : y);
    });
    c.fillStyle = '#fff'; c.font = '800 15px Bricolage, sans-serif'; c.fillText('10', 60, 350); c.fillText('10', 300, 350);
    c.save(); c.beginPath(); c.moveTo(84, 384); c.lineTo(276, 384); c.lineTo(322, 580); c.lineTo(38, 580); c.clip();
    for (let i = 0; i < 12; i++) { c.fillStyle = ['#c98a4b', '#bd7e40', '#d3965a'][(i * 5) % 3]; c.beginPath(); c.moveTo(84 + i * 16, 384); c.lineTo(100 + i * 16, 384); c.lineTo(38 + (i + 1) * 23.7, 580); c.lineTo(38 + i * 23.7, 580); c.fill(); }
    grain(c, 38, 384, 284, 196, 700, 'rgba(255,240,210,.13)', 'rgba(90,40,5,.18)', 2.2); c.fillStyle = lin(c, 0, 384, 0, 580, 'rgba(30,10,30,.45)', 'rgba(255,255,255,.12)', 'rgba(30,10,30,.15)'); c.fillRect(0, 384, 360, 196); c.restore();
    c.fillStyle = lin(c, 0, 372, 0, 398, '#f2c28a', '#8a5a2d', '#5c3416'); rr(c, 76, 374, 208, 22, 9); c.fill();
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
