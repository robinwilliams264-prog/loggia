import { LW, FOUL, BR, QS, QMAX, BOWL_MODES, newRoll, stepRoll, scoreCard } from '../shared/bowling.js';
import { Roller, rolling, Stage, fx, swipe, flick, rr, orb, lin, stamp, shout, Sparks } from '../ui.js';
// Echte Perspektive: Gerade Läufe bleiben auch auf dem Schirm gerade
const H = 640, A = 1227, D = 846, U = -189, V = 513;
const P = (x, y) => { const k = A / (D + FOUL - y); return [180 + (x - LW / 2) * k, U + V * k, k]; }, zurueck = (sx, sy) => { const k = (sy - U) / V; return [LW / 2 + (sx - 180) / k, D + FOUL - A / k]; }, KUGEL = '#e3111c';
const lim = (v, m) => Math.max(-m, Math.min(m, v));
// Fingerweg -> Wurf: Die Linie beginnt an der Kugel und liegt sonst genau so auf der Bahn, wie der Finger sie gezogen hat
function wurf(x, pts, speed) {
  const [bx, by] = P(x, FOUL), v = Math.round(430 + 460 * flick(speed)), f = pts[0], way = [[x, FOUL]]; let top = Infinity;
  for (const p of pts) { const sy = by + p.y - f.y; if (sy >= by || sy >= top) continue; top = sy; const [lx, ly] = zurueck(bx + p.x - f.x, sy); way.push([lx, ly]); if (ly < FOUL - QS * QMAX) break; }
  if (way.length < 2) return { x, a: 0, v, s: 0 };
  let xy = 0, yy = 0; for (const [a, b] of way) { xy += (a - x) * (FOUL - b); yy += (FOUL - b) * (FOUL - b); }
  const m = xy / yy; if (way.every(([a, b]) => Math.abs(a - x - m * (FOUL - b)) < 5)) return { x, a: Math.round(lim(m, 0.36) * v), v, s: 0 }; // gerade gewischt: schnurgerade
  const q = []; let j = 1;
  for (let i = 1; i <= QMAX; i++) { const y = FOUL - i * QS; while (j < way.length && way[j][1] > y) j++; if (j >= way.length) break; const [x0, y0] = way[j - 1], [x1, y1] = way[j]; q.push(Math.round(lim(x0 + (x1 - x0) * (y0 - y) / (y0 - y1) - 100, 200) * 10 + 1000)); }
  if (q.length < 2) return { x, a: Math.round(lim(m, 0.36) * v), v, s: 0 };
  const n = q.length, at = (i) => (i < 0 ? x * 10 : q[i]), e = Math.min(3, n), end = (q[n - 1] - at(n - 1 - e)) / (e * QS * 10), h = Math.floor(n / 2), mid = (q[h] - x * 10) / ((h + 1) * QS * 10);
  return { x, a: Math.round(lim(end, 0.15) * v), v, s: Math.round(lim((end - mid) * 60, 30)), q };
}
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.frames = BOWL_MODES[x.mode].frames; this.stage = new Stage(x.box, 360, H);
    this.p = snap.p; this.x = 100; this.t = 0; this.sp = new Sparks(); this.st = this.p[this.seat].standing; this.ro = new Roller([[-0.16, 0.2, 1], [0.16, 0.2, 1], [0, -0.16, 1]]); this.ro2 = new Roller(Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4), Math.sin(i * 2.4) * 0.8, Math.cos(i * 1.7)]));
    this.sw = swipe(this.stage, { ganz: true, can: () => !this.anim && !this.wait && !this.p[this.seat].done,
      move: (dx) => { this.x = Math.max(BR, Math.min(LW - BR, this.x + dx / P(0, FOUL)[2])); const n = Math.round(this.x / 10); if (n !== this.nx) { this.nx = n; fx('tick', 0.3); } }, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'),
      go: ({ speed, pts }) => {
        this.x = Math.round(this.x); const d = wurf(this.x, pts, speed);
        this.send({ k: 'roll', ...d }); this.start(d); // sofort losrollen, der Server zählt gleich mit
        clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.anim && !this.anim.d) this.anim = null; }, 6000); } });
    this.setTimer(snap.ends); this.show(); this.status('Kugel schieben, dann wischen: Sie folgt deiner Linie.');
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
        if (d.d.down === 10 || sp) { fx('goal'); this.big = { t: 0, s: sp ? 'SPARE!' : 'STRIKE!' }; this.sp.add(180, 190, 60, ['#f5b82e', '#fff', '#e76ba2', '#5aa5ee'], 260, { life: 1.2, r: 4, up: 90 }); }
      }
    }
    this.shake = Math.max(0, (this.shake || 0) - dt); c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    this.stage.layer('bahn', (q) => this.lane(q, P));

    const items = [], w = an?.w;
    if (w) { w.pins.forEach((p, i) => { if (!p.gone) items.push({ y: p.y, d: () => this.pin(c, p, p.up) }); }); const f = w.over ? 0 : an.acc / 240, bx = w.ball.x + w.ball.vx * f, by = w.ball.y + w.ball.vy * f, q = this.at || [bx, by]; this.ro.roll(bx - q[0], by - q[1], BR); this.ro2.roll(bx - q[0], by - q[1], BR); this.at = [bx, by]; for (const p of w.pins) { if (p.wt !== undefined) p.wt += dt; if (p.ht) p.ht += dt; } items.push({ y: by, d: () => this.ball(c, bx, by) }); }
    else { newRoll({ x: 0, a: 0, v: 0, s: 0 }, this.st).pins.forEach((p) => { if (!p.gone) items.push({ y: p.y, d: () => this.pin(c, p, true) }); }); if (!this.p[this.seat].done) items.push({ y: FOUL, d: () => this.ball(c, this.x, FOUL) }); this.lx ??= this.x; this.ro.roll(this.x - this.lx, 0, BR); this.ro2.roll(this.x - this.lx, 0, BR); this.lx = this.x; }
    items.sort((a, b) => a.y - b.y).forEach((i) => i.d());
    this.stage.layer('blende', (q) => this.front(q), 1);
    if (!an && !this.wait && !this.p[this.seat].done) { // Pfeile laden zum Wischen ein
      if (!this.sw.on) for (let q = 0; q < 3; q++) { const [x, y] = P(this.x, FOUL - 60 - q * 34); c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 11, y + 6); c.lineTo(x, y - 5); c.lineTo(x + 11, y + 6); c.stroke(); } c.globalAlpha = 1; }
    const am = this.sw.aim(); // Die Linie, die die Kugel nimmt, schon beim Wischen zeigen
    if (am) this.linie(c, wurf(Math.round(this.x), this.sw.pts, am.speed));
    this.sw.meter(c, 342, 440, 150);
    this.sp.draw(c, dt);
    if (this.big) { this.big.t += dt; shout(c, this.big.s, 180, 262, this.big.t, 1.5, 'blau', 66); }
    c.restore();
    this.card(c);
  }
  linie(c, d) {
    const w = newRoll(d, Array(10).fill(false)), to = d.q ? FOUL - d.q.length * QS : FOUL - 260, hand = [], rest = []; let y = FOUL;
    for (let n = 0; !w.over && !w.gutter && w.ball.y > 165; n++) { stepRoll(w); if (w.ball.y > to) { if (n % 4 === 0) hand.push(P(w.ball.x, w.ball.y)); } else if (y - w.ball.y > 30) { y = w.ball.y; rest.push(P(w.ball.x, y)); } }
    const col = w.gutter ? '#ff5a4d' : '#fff'; c.lineCap = c.lineJoin = 'round';
    for (const [k, z] of [['rgba(60,25,0,.35)', 9], [col, 5]]) { c.strokeStyle = k; c.lineWidth = z; c.beginPath(); hand.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); }
    rest.forEach(([a, b, k], i) => { c.globalAlpha = 0.85 - i / rest.length * 0.45; c.fillStyle = col; c.beginPath(); c.arc(a, b, 3.6 * k, 0, 7); c.fill(); }); c.globalAlpha = 1;
  }
  lane(c) {
    c.fillStyle = '#08060a'; c.fillRect(0, 0, 360, H);
    const quad = (x0, x1, y0, y1, col) => { c.fillStyle = col; c.beginPath(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) c.lineTo(...P(x, y)); c.fill(); }, HI = -70, LO = 960;
    for (const o of [-305, 305, 0]) { // drei Bahnen nebeneinander
      quad(o, o + LW, HI, LO, '#d9a469'); const cols = ['#dcaa6e', '#cf985a', '#e5b87f', '#d5a065', '#c98f52'];
      for (let i = 0; i < 16; i++) for (let y = HI - (i * 53) % 90, n = 0; y < LO; n++) { const L = 70 + ((i * 31 + n * 47) % 80), y0 = Math.max(HI, y); if (y + L > HI) quad(o + i * 12.5, o + (i + 1) * 12.5, y0, Math.min(LO, y + L), cols[(i * 7 + n * 3) % 5]); y += L; }
    }
    c.fillStyle = lin(c, 0, 180, 0, H, 'rgba(255,250,235,.32)', 'rgba(255,255,255,0)', 'rgba(70,30,0,.18)'); c.fillRect(0, 176, 360, H);
    c.save(); c.globalAlpha = 0.5; const g = c.createRadialGradient(180, 330, 10, 180, 330, 120); g.addColorStop(0, 'rgba(255,245,220,.6)'); g.addColorStop(1, 'rgba(255,245,220,0)'); c.fillStyle = g; c.fillRect(60, 210, 240, 260); c.restore();
    for (const s of [-1, 1]) { // schwarze Rinne, silberne Schiene mit blauen Streifen
      const X = (x) => (s < 0 ? -x : LW + x), Q = (a, b, col) => quad(X(a), X(b), HI, LO, col); Q(0, 105, '#141216'); Q(2, 27, lin(c, 0, 200, 0, 580, '#050406', '#2c292f')); Q(9, 18, 'rgba(255,255,255,.07)'); Q(30, 78, '#1c1f27'); Q(33, 38, '#1d7fdd'); Q(70, 75, '#1d7fdd');
      Q(39, 69, lin(c, 0, 205, 0, 580, '#5a616e', '#e6eaf0', '#8d95a3', '#c9cfd8', '#767d8a')); Q(46, 56, 'rgba(255,255,255,.35)'); Q(39, 41, '#4a505c'); Q(67, 69, '#4a505c'); Q(0, 1.6, '#5b3512'); }
    for (let i = -3; i <= 3; i++) { if (!i) continue; const [x, y, k] = P(100 + i * 25, 590 + Math.abs(i) * 22), u = (100 + i * 25 - 100) * 0.004; c.fillStyle = '#8e1511'; c.beginPath(); c.moveTo(x - u * 20, y - 11 * k); c.lineTo(x - 5 * k, y + 6 * k); c.lineTo(x + 5 * k, y + 6 * k); c.fill(); }
    quad(0, LW, FOUL + 27, FOUL + 31, '#4a2a10');
    c.fillStyle = lin(c, 0, 100, 0, 180, '#000', '#0b090d'); c.fillRect(0, 100, 360, 79); c.fillStyle = lin(c, 0, 176, 0, 204, 'rgba(0,0,0,.75)', 'rgba(0,0,0,0)'); c.fillRect(0, 176, 360, 28);
  }
  front(c) { // goldene Blenden mit Pins und Kugel über den drei Bahnen
    c.fillStyle = '#20140f'; c.fillRect(0, 0, 360, 72); c.fillStyle = lin(c, 0, 62, 0, 78, '#1d3f94', '#0b1a44'); c.fillRect(0, 62, 360, 16); for (let i = 0; i < 13; i++) { const x = 15 + i * 27.5, g = c.createRadialGradient(x, 70, 0, x, 70, 13); g.addColorStop(0, '#d9ecff'); g.addColorStop(0.35, 'rgba(110,170,255,.8)'); g.addColorStop(1, 'rgba(60,110,255,0)'); c.fillStyle = g; c.fillRect(x - 13, 58, 26, 24); }
    c.fillStyle = lin(c, 0, 78, 0, 88, '#8a4a22', '#4a2210'); c.fillRect(0, 78, 360, 9);
    c.save(); c.translate(0, 87); c.scale(1, 0.74); c.translate(0, -87);
    for (const x of [-10, 180, 370]) {
      const w = 90, y = 87, b = 172; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.lineTo(x + w - 6, b); c.quadraticCurveTo(x, b + 17, x - w + 6, b); c.closePath(); c.fillStyle = lin(c, x - w, 0, x + w, 0, '#6b4d12', '#c79a31', '#e3bc55', '#c79a31', '#6b4d12'); c.fill();
      c.save(); c.clip(); c.lineWidth = 1; for (let a = -w; a < w; a += 7) for (let e = y; e < b + 18; e += 6) { c.strokeStyle = (a / 7 + e) % 2 ? 'rgba(90,55,5,.35)' : 'rgba(255,235,170,.3)'; c.beginPath(); c.moveTo(x + a, e); c.lineTo(x + a + 3.5, e + 3); c.lineTo(x + a + 7, e); c.stroke(); } c.fillStyle = lin(c, 0, y, 0, b + 14, 'rgba(0,0,0,.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.25)'); c.fillRect(x - w, y, w * 2, 110); c.restore();
      c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 48, y + 9); c.lineTo(x + 48, y + 9); c.lineTo(x, y + 80); c.closePath(); c.strokeStyle = '#7d5a14'; c.lineWidth = 9; c.stroke(); c.strokeStyle = '#f0cf6d'; c.lineWidth = 6; c.stroke(); c.fillStyle = lin(c, 0, y, 0, y + 80, '#3d7fb5', '#75b5df'); c.fill();
      for (const [d, r, e] of [[-22, -0.34, 4], [22, 0.34, 4], [-11, -0.16, 1], [11, 0.16, 1], [0, 0, 0]]) { c.save(); c.translate(x + d, y + 56 + e); c.rotate(r); this.kegel(c, 1.12); c.restore(); }
      orb(c, x, y + 57, 16, KUGEL); c.fillStyle = '#5a0508'; for (const [p, q] of [[-4, -7], [3, -8], [0, -2]]) { c.beginPath(); c.arc(x + p, y + 57 + q, 1.9, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.moveTo(x - w + 6, b); c.quadraticCurveTo(x, b + 17, x + w - 6, b); c.lineTo(x + w - 6, b + 6); c.quadraticCurveTo(x, b + 24, x - w + 6, b + 6); c.fill();
    }
    c.restore();
    for (const x of [85, 275]) { c.fillStyle = lin(c, x - 7, 0, x + 7, 0, '#2a0f09', '#8d3b22', '#2a0f09'); c.fillRect(x - 6, 86, 12, 80); }
  }
  kegel(c, k) { // ein Pin, Fuß im Nullpunkt
    c.save(); c.scale(k, k); c.fillStyle = lin(c, -10, 0, 10, 0, '#d9d4cf', '#fff', '#fbfaf7', '#b5ada6'); c.beginPath(); c.moveTo(-5, 0); c.bezierCurveTo(-13, -14, -8, -22, -4.5, -28); c.bezierCurveTo(-8, -40, 8, -40, 4.5, -28); c.bezierCurveTo(8, -22, 13, -14, 5, 0); c.closePath(); c.fill(); c.strokeStyle = 'rgba(90,75,70,.55)'; c.lineWidth = 0.8; c.stroke();
    c.fillStyle = '#d31b1f'; c.fillRect(-4.9, -29.4, 9.8, 2); c.fillRect(-5.6, -25.6, 11.2, 2); c.restore();
  }
  pin(c, p, up) {
    const [x, y0, k] = P(p.x, p.y), y = y0 - (p.ht && p.ht < 0.5 ? Math.sin(p.ht / 0.5 * Math.PI) * 34 * k : 0); // hart getroffene Pins fliegen
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(x, y + 2, 13 * k, 6 * k, 0, 0, 7); c.fill();
    if (up) { c.save(); c.globalAlpha = 0.16; c.translate(x, y + 2); c.scale(k, -k * 0.7); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, -14, 8, 14, 0, 0, 7); c.fill(); c.restore(); }
    c.save(); c.translate(x, y);
    if (!up) { const a = Math.atan2(p.vy, p.vx || 0.01); p.rot ??= (a < -Math.PI / 2 || a > Math.PI / 2 ? -1 : 1) * (1.2 + ((p.x * 7) % 5) / 10); p.lie = Math.min(1, (p.lie || 0) + 0.12); c.rotate(p.rot * p.lie); } else if (p.wt < 1.1) c.rotate(Math.sin(p.wt * 26) * 0.2 * (1 - p.wt / 1.1));
    const z = k * 1.25; stamp(c, 'kegel' + z.toFixed(2), 0, -18 * z, 28 * z, 44 * z, (q) => { q.translate(0, 18 * z); this.kegel(q, z); }); c.restore();
  }
  ball(c, bx, by) {
    const [x, y, k] = P(bx, by), r = BR * k; if (by < -65) return;
    c.save(); c.globalAlpha = 0.2; c.translate(x, y + r * 1.05); c.scale(1, -0.55); orb(c, 0, 0, r * 0.95, KUGEL); c.restore(); // Spiegelung auf der Bahn
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y + r * 0.35, r, r * 0.45, 0, 0, 7); c.fill();
    const bc = KUGEL; orb(c, x, y - r * 0.4, r, bc); c.save(); c.beginPath(); c.arc(x, y - r * 0.4, r, 0, 7); c.clip(); this.ro2.draw(c, x, y - r * 0.4, r, 0.42, 'rgba(255,255,255,.08)'); this.ro.draw(c, x, y - r * 0.4, r, 0.1, '#1b1430'); c.restore();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.8, r * 0.22, 0, 7); c.fill();
  }
  card(c) { // Anschreibekarten: gelber Kopf, blau = läuft gerade
    const { frames } = scoreCard(this.p[this.seat].rolls, this.frames), n = this.frames, w = Math.min(54, 352 / n), x0 = 180 - w * n / 2, cur = frames.findIndex((f) => !f.complete), T = (s, x, y, z, m, col = '#151217') => { c.fillStyle = col; c.font = `800 ${z}px Bricolage, sans-serif`; c.fillText(s, x, y, m); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const f = frames[i] || { rolls: [] }, x = x0 + i * w + 1.5, W = w - 3, last = i === n - 1; let rack = 10;
      const t = f.rolls.map((r, k) => { const full = r === rack, first = rack === 10; rack = full ? 10 : rack - r; if (rack < 0) rack = 10; return full ? (first && (k === 0 || last) ? 'X' : '/') : r === 0 ? '–' : String(r); });
      c.fillStyle = '#151217'; c.fillRect(x, 1, W, 58); c.fillStyle = i === cur ? '#1a87ec' : '#ffc21a'; c.fillRect(x + 1.5, 2.5, W - 3, 16); T(i + 1, x + W / 2, 11, 12.5, W, i === cur ? '#fff' : '#151217');
      const m = last ? 3 : 2, b = (W - 3) / m; for (let k = 0; k < m; k++) { c.fillStyle = '#fbf7e2'; c.fillRect(x + 1.5 + k * b + (k ? 0.75 : 0), 20, b - (k ? 0.75 : 0), 17.5); const s = !last && t[0] === 'X' ? (k ? 'X' : '') : t[k]; if (s) T(s, x + 1.5 + (k + 0.5) * b, 29.6, n > 5 ? 11 : 13, b); }
      c.fillStyle = '#fbf7e2'; c.fillRect(x + 1.5, 39, W - 3, 18.5); if (f.total != null) T(f.total, x + W / 2, 49, n > 5 ? 12.5 : 15, W - 4);
    }
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
