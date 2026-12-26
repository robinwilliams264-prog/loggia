import { LW, FOUL, BR, BOWL_MODES, newRoll, stepRoll, scoreCard } from '../shared/bowling.js';
import { Roller, rolling, Stage, COLORS, fx, swipe, flick, rr, orb, lin, grain, tint, drawCap, Sparks } from '../ui.js';
const P = (x, y) => { const t = (y + 70) / 710, k = 0.8 + 0.72 * t * t * 0.55 + 0.72 * t * 0.45; return [180 + (x - LW / 2) * k, 150 + t * 370, k]; };
// So steil, dass die Kugel am Schirm genau der Wischrichtung folgt
const AIM = (P(0, 150)[1] - P(0, FOUL)[1]) / (150 - FOUL) / P(0, 150)[2];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.frames = BOWL_MODES[x.mode].frames; this.stage = new Stage(x.box, 360, 580);
    this.p = snap.p; this.x = 100; this.t = 0; this.sp = new Sparks(); this.st = this.p[this.seat].standing; this.ro = new Roller([[-0.16, 0.2, 1], [0.16, 0.2, 1], [0, -0.16, 1]]); this.ro2 = new Roller(Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4), Math.sin(i * 2.4) * 0.8, Math.cos(i * 1.7)]));
    const lim = (v, m) => Math.max(-m, Math.min(m, v));
    this.sw = swipe(this.stage, { can: () => !this.anim && !this.wait && !this.p[this.seat].done,
      move: (dx) => { this.x = Math.max(BR, Math.min(LW - BR, this.x + dx / P(0, FOUL)[2])); const n = Math.round(this.x / 10); if (n !== this.nx) { this.nx = n; fx('tick', 0.3); } }, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'),
      go: ({ slope, speed, curve }) => {
        const v = Math.round(430 + 460 * flick(speed)); this.x = Math.round(this.x);
        const d = { x: this.x, a: Math.round(lim(slope * AIM * v, 160)), v, s: Math.round(lim(curve * 50, 30)) };
        this.send({ k: 'roll', ...d }); this.start(d); // sofort losrollen, der Server zählt gleich mit
        clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.anim && !this.anim.d) this.anim = null; }, 6000); } });
    this.setTimer(snap.ends); this.show(); this.status('Kugel schieben, dann wischen. Bogen gibt Drall. Volle Kraft ist nicht am besten!');
  }
  show() { this.setScores(this.p.map((q) => q.total)); }
  on(d) {
    if (d.k === 'out') { this.p[d.p].out = true; return; }
    if (d.k !== 'roll') return;
    if (d.p !== this.seat) { this.p[d.p] = d.s; this.show(); this.note(`${this.names[d.p]}: ${d.d.down === 10 ? 'Strike!' : d.d.down + (d.d.down === 1 ? ' Pin' : ' Pins')}`); return; }
    if (!this.anim) this.start(d.d);
    this.anim.d = d;
  }
  start(d) { this.anim = { w: newRoll(d, this.st), acc: 0, d: null, hold: 0.7 }; this.at = null; fx('roll'); fx('clack', 0.3); }
  frame(dt) {
    const c = this.stage.begin(), an = this.anim; this.t += dt;
    if (an) {
      an.acc += dt * 240;
      while (an.acc >= 1 && !an.w.over) { an.acc--; stepRoll(an.w); if (an.w.hit > 160) { const [x, y] = P(an.w.ball.x, Math.max(-40, an.w.ball.y)); this.sp.add(x, y - 14, 5, ['#fff', '#ffd977'], 120, { life: 0.4, r: 2 }); this.shake = 0.15; } if (an.w.hit > 220) fx('crash', an.w.hit / 800); else if (an.w.hit > 14) fx('pin', an.w.hit / 220); for (const p of an.w.pins) { if (p.wob === 1) { p.wob = 0.99; p.wt = 0; if (p.up) fx('pin', 0.3); } if (p.fly > 0 && !p.ht) p.ht = 0.001; } if (an.w.gutter && !an.gut) { an.gut = true; fx('wall', 0.9); } }
      if (!an.w.over && !an.w.gutter && an.w.ball.y > -60) rolling(0.35 + 0.65 * (FOUL - an.w.ball.y) / FOUL, 210); else if (an.w.gutter && !an.w.over) rolling(0.8, 130);
      if (an.w.over && (an.hold -= dt) <= 0 && an.d) {
        const { d } = an; this.p[this.seat] = d.s; this.st = d.s.standing; this.anim = null; this.show();
        const sp = d.d.down < 10 && d.d.before.filter(Boolean).length < 10 && d.d.before.filter(Boolean).length === d.d.down;
        this.status(d.s.done ? `Fertig mit ${d.s.total} Punkten` : d.d.down === 10 && d.d.before.every(Boolean) ? 'Strike!' : sp ? 'Spare!' : `${d.d.down} ${d.d.down === 1 ? 'Pin' : 'Pins'}`);
        if (d.d.down === 10 || sp) { fx('goal'); this.big = { t: 0, s: sp ? 'Spare!' : 'Strike!' }; this.sp.add(180, 190, 60, ['#f5b82e', '#fff', '#e76ba2', '#5aa5ee'], 260, { life: 1.2, r: 4, up: 90 }); }
      }
    }
    const quad = (x0, x1, y0, y1, col) => { c.fillStyle = col; c.beginPath(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) c.lineTo(...P(x, y)); c.fill(); };
    this.shake = Math.max(0, (this.shake || 0) - dt); c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    this.stage.layer('bahn', (q) => this.lane(q, P));
    for (let i = 0; i < 12; i++) { const on = Math.floor(this.t * 4 + i) % 4 === 0; for (const sd of [-1, 1]) { const [x, y, k] = P(sd < 0 ? -34 : LW + 34, -40 + i * 60); c.fillStyle = on ? '#ffe9a8' : '#e76ba2'; c.globalAlpha = on ? 1 : 0.55; c.beginPath(); c.arc(x, y, 3 * k, 0, 7); c.fill(); } } c.globalAlpha = 1;

    const items = [], w = an?.w;
    if (w) { w.pins.forEach((p, i) => { if (!p.gone) items.push({ y: p.y, d: () => this.pin(c, p, p.up) }); }); const f = w.over ? 0 : an.acc / 240, bx = w.ball.x + w.ball.vx * f, by = w.ball.y + w.ball.vy * f, q = this.at || [bx, by]; this.ro.roll(bx - q[0], by - q[1], BR); this.ro2.roll(bx - q[0], by - q[1], BR); this.at = [bx, by]; for (const p of w.pins) { if (p.wt !== undefined) p.wt += dt; if (p.ht) p.ht += dt; } items.push({ y: by, d: () => this.ball(c, bx, by) }); }
    else { newRoll({ x: 0, a: 0, v: 0, s: 0 }, this.st).pins.forEach((p) => { if (!p.gone) items.push({ y: p.y, d: () => this.pin(c, p, true) }); }); if (!this.p[this.seat].done) items.push({ y: FOUL, d: () => this.ball(c, this.x, FOUL) }); this.lx ??= this.x; this.ro.roll(this.x - this.lx, 0, BR); this.ro2.roll(this.x - this.lx, 0, BR); this.lx = this.x; }
    items.sort((a, b) => a.y - b.y).forEach((i) => i.d());
    this.stage.layer('blende', (q) => this.front(q), 1);
    if (!an && !this.wait && !this.p[this.seat].done) { // Pfeile laden zum Wischen ein
      if (!this.sw.on) for (let q = 0; q < 3; q++) { const [x, y] = P(this.x, FOUL - 60 - q * 34); c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 11, y + 6); c.lineTo(x, y - 5); c.lineTo(x + 11, y + 6); c.stroke(); } c.globalAlpha = 1; }
    const am = this.sw.aim(); // Laufrichtung schon beim Wischen zeigen
    if (am && am.dy > 40) { const dots = 14; for (let q = 1; q < dots; q++) { const y = FOUL - q * 36, bx = this.x + Math.max(-0.36, Math.min(0.36, am.slope * AIM)) * (FOUL - y); if (bx < 0 || bx > LW) break; const [x, yy, k] = P(bx, y); c.fillStyle = `rgba(255,255,255,${0.85 - q / dots * 0.6})`; c.beginPath(); c.arc(x, yy, 3.4 * k, 0, 7); c.fill(); } }
    this.sw.draw(c); this.sw.meter(c, 338, 400, 150);
    this.sp.draw(c, dt);
    if (this.big && (this.big.t += dt) < 1.3) { const z = Math.min(1, this.big.t * 6); c.save(); c.translate(180, 270); c.scale(z, z); c.rotate(-0.08); c.font = '800 60px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#f5b82e'; c.strokeText(this.big.s, 0, 0); c.fillText(this.big.s, 0, 0); c.restore(); }
    c.restore();
    this.card(c);
  }
  lane(c) {
    c.fillStyle = lin(c, 0, 0, 0, 580, '#1b1433', '#3a2658', '#2a1f3d'); rr(c, 0, 0, 360, 580, 16); c.fill(); c.save(); c.clip();
    for (const [x, col] of [[20, 'rgba(231,107,162,.35)'], [340, 'rgba(47,98,201,.4)']]) { const g = c.createRadialGradient(x, 230, 5, x, 230, 210); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 360, 580); }
    const quad = (x0, x1, y0, y1, col) => { c.fillStyle = col; c.beginPath(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) c.lineTo(...P(x, y)); c.fill(); };
    quad(-42, LW + 42, -70, 720, '#241a38'); quad(-28, LW + 28, -70, 720, lin(c, 0, 150, 0, 560, '#0d0918', '#2c2144'));
    for (let i = 0; i < 20; i++) quad(i * 10, i * 10 + 10, -70, 720, ['#e2a968', '#d99c59', '#e8b476', '#d39452'][(i * 7) % 4]);
    c.save(); c.beginPath(); for (const [x, y] of [[0, -70], [LW, -70], [LW, 720], [0, 720]]) c.lineTo(...P(x, y)); c.clip(); grain(c, 40, 150, 280, 420, 1300, 'rgba(255,240,210,.12)', 'rgba(110,55,10,.16)', 2.2);
    c.fillStyle = lin(c, 0, 150, 0, 580, 'rgba(255,255,255,.42)', 'rgba(255,255,255,.04)', 'rgba(60,20,40,.22)'); c.fillRect(0, 150, 360, 430);
    c.fillStyle = lin(c, 120, 0, 240, 0, 'rgba(255,255,255,0)', 'rgba(255,255,255,.2)', 'rgba(255,255,255,0)'); c.fillRect(100, 150, 160, 430); c.restore();
    c.fillStyle = '#b13a5e'; for (let i = -2; i <= 2; i++) { const [x, y, k] = P(100 + i * 32, 430 - (2 - Math.abs(i)) * 34); c.beginPath(); c.moveTo(x, y - 11 * k); c.lineTo(x - 5 * k, y + 5 * k); c.lineTo(x, y + 2 * k); c.lineTo(x + 5 * k, y + 5 * k); c.fill(); }
    quad(0, LW, FOUL + 23, FOUL + 29, '#2a1f3d');
    c.fillStyle = lin(c, 0, 100, 0, 152, '#080510', '#1a1228'); c.fillRect(74, 98, 212, 54); c.restore();
  }
  front(c) { // Blende über den Pins
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 12; c.shadowOffsetY = 5; c.fillStyle = lin(c, 0, 70, 0, 112, '#4b3377', '#2a1f3d'); rr(c, 56, 70, 248, 42, 10); c.fill(); c.restore();
    c.strokeStyle = '#e76ba2'; c.lineWidth = 2; c.shadowColor = '#e76ba2'; c.shadowBlur = 8; rr(c, 60, 74, 240, 34, 8); c.stroke(); c.shadowBlur = 0;
    c.fillStyle = '#ffd977'; c.font = '800 20px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Loggia', 180, 92);
    drawCap(c, 84, 91, 12, 'gelb', 'L'); drawCap(c, 276, 91, 12, 'tomate', 'L');
  }
  pin(c, p, up) {
    const [x, y0, k] = P(p.x, p.y), y = y0 - (p.ht && p.ht < 0.5 ? Math.sin(p.ht / 0.5 * Math.PI) * 34 * k : 0); // hart getroffene Pins fliegen
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(x, y + 2, 11 * k, 5 * k, 0, 0, 7); c.fill();
    if (up) { c.save(); c.globalAlpha = 0.16; c.translate(x, y + 2); c.scale(k, -k * 0.7); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -14, 8, 14, 0, 0, 7); c.fill(); c.restore(); }
    c.save(); c.translate(x, y);
    if (!up) { const a = Math.atan2(p.vy, p.vx || 0.01); p.rot ??= (a < -Math.PI / 2 || a > Math.PI / 2 ? -1 : 1) * (1.2 + ((p.x * 7) % 5) / 10); p.lie = Math.min(1, (p.lie || 0) + 0.12); c.rotate(p.rot * p.lie); } else if (p.wt < 1.1) c.rotate(Math.sin(p.wt * 26) * 0.2 * (1 - p.wt / 1.1));
    c.scale(k, k); c.fillStyle = lin(c, -10, 0, 10, 0, '#fff', '#f5f3f8', '#a59cb8'); c.beginPath(); c.moveTo(-5, 0); c.bezierCurveTo(-13, -14, -8, -22, -4.5, -28); c.bezierCurveTo(-8, -40, 8, -40, 4.5, -28); c.bezierCurveTo(8, -22, 13, -14, 5, 0); c.fill(); c.strokeStyle = '#c3b8d2'; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#e2492f'; c.fillRect(-4.6, -28, 9.2, 3); c.restore();
  }
  ball(c, bx, by) {
    const [x, y, k] = P(bx, by), r = BR * k; if (by < -65) return;
    c.save(); c.globalAlpha = 0.2; c.translate(x, y + r * 1.05); c.scale(1, -0.55); orb(c, 0, 0, r * 0.95, COLORS[this.colors[this.seat]]); c.restore(); // Spiegelung auf der Bahn
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y + r * 0.35, r, r * 0.45, 0, 0, 7); c.fill();
    const bc = COLORS[this.colors[this.seat]]; orb(c, x, y - r * 0.4, r, bc); c.save(); c.beginPath(); c.arc(x, y - r * 0.4, r, 0, 7); c.clip(); this.ro2.draw(c, x, y - r * 0.4, r, 0.42, tint(bc, 0.28)); this.ro.draw(c, x, y - r * 0.4, r, 0.1, '#1b1430'); c.restore();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.8, r * 0.22, 0, 7); c.fill();
  }
  card(c) {
    const { frames } = scoreCard(this.p[this.seat].rolls, this.frames), w = 340 / this.frames, cur = frames.findIndex((f) => !f.complete);
    frames.forEach((f, i) => {
      const x = 10 + i * w; c.fillStyle = i === cur ? '#fff' : '#d9cdea'; rr(c, x + 1.5, 10, w - 3, 52, 6); c.fill();
      const last = i === this.frames - 1; let rack = 10;
      const t = f.rolls.map((r, k) => { const full = r === rack, first = rack === 10; rack = full ? 10 : rack - r; if (rack < 0) rack = 10; return full ? (first && (k === 0 || last) ? 'X' : '/') : r === 0 ? '–' : String(r); });
      c.fillStyle = '#2a1f3d'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${this.frames > 5 ? 11 : 15}px Bricolage, sans-serif`; c.fillText(t.join(' '), x + w / 2, 25, w - 5);
      c.font = `800 ${this.frames > 5 ? 14 : 19}px Bricolage, sans-serif`; c.fillText(f.total ?? '', x + w / 2, 47);
    });
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
