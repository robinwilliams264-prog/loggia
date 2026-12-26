import { AW, AH, CX, CY, BOTS } from '../shared/blech.js';
import { Stage, COLORS, fx, h, rr, drawCap, lin, grain, tint, Sparks } from '../ui.js';
import { Interp } from './interp.js';
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, AW, AH + 130); this.ip = new Interp(snap, x.now); this.f = snap; this.wins = snap.wins; this.t = 0; this.keys = {}; this.v = { x: 0, y: 0 }; this.sp = new Sparks(); this.skid = []; this.fall = {};
    this.stage.ondown = (e) => { if (this.j) this.ram(); else this.j = { id: e.id, x: e.x, y: e.y, cx: e.x, cy: e.y }; };
    this.stage.onmove = (e) => { const j = this.j; if (j?.id !== e.id) return; j.cx = e.x; j.cy = e.y; const l = Math.hypot(e.x - j.x, e.y - j.y), k = Math.min(1, l / 42); this.v = l > 4 ? { x: ((e.x - j.x) / l) * k, y: ((e.y - j.y) / l) * k } : { x: 0, y: 0 }; };
    this.stage.onup = this.stage.oncancel = (e) => { if (this.j?.id === e.id) { this.j = null; this.v = { x: 0, y: 0 }; } };
    this.kd = (e) => { if (e.key === ' ') { e.preventDefault(); if (!e.repeat) this.ram(); } if (e.key.startsWith('Arrow')) { e.preventDefault(); this.keys[e.key] = 1; } };
    this.ku = (e) => { delete this.keys[e.key]; };
    addEventListener('keydown', this.kd); addEventListener('keyup', this.ku);
    this.ui(); this.setScores(snap.g);
  }
  ui() {
    this.picking = this.f.pick; const mine = this.f.b[this.seat][5];
    if (this.picking) { this.controls(h('div', { class: 'picks' }, BOTS.map((b, i) => h('button', { class: i === mine ? 'on' : '', onclick: (e) => { this.send({ k: 'pick', b: i }); fx('tap'); for (const z of e.currentTarget.parentNode.children) z.classList.toggle('on', z === e.currentTarget); } }, h('b', {}, b.name), h('small', {}, b.info))))); this.status('Such dir deinen Roboter aus'); }
    else { this.controls(h('button', { class: 'big', onpointerdown: (e) => { e.preventDefault(); this.ram(); } }, 'Rammen')); this.status(`Schubs die anderen vom Dach. Kisten geben Vorteile.`); setTimeout(() => this.status(''), 5000); }
  }
  clash(f) { // Funken dort, wo sich zwei Roboter am nächsten sind
    let m = null; f.b.forEach((a, i) => f.b.forEach((b, j) => { if (j > i && a[4] && b[4]) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!m || d < m.d) m = { d, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; } }));
    if (m) this.sp.add(m.x, m.y, 16, ['#ffe08a', '#fff', '#ff9a5c'], 210, { life: 0.4, r: 2.2 });
  }
  ram() { this.send({ x: this.v.x, y: this.v.y, ram: 1 }); }
  on(f) {
    if (f.k !== 'f') return;
    this.f = f; this.ip.push(f); this.setScores(f.g); if (f.pick !== this.picking) this.ui();
    for (const e of f.e || []) {
      if (e === 'hit') { fx('crash', 0.7); this.shake = 0.2; this.clash(f); } else if (e === 'post') fx('clack', 0.6);
      else if (e.startsWith('item')) { const i = +e.slice(4); fx(i === this.seat ? 'goal' : 'tap'); this.sp.add(f.b[i][0], f.b[i][1], 18, ['#ffd977', '#fff'], 130); }
      else if (e.startsWith('fall')) { const i = +e.slice(4), b = f.b[i]; this.fall[i] = { t: 0, x: b[0], y: b[1] }; fx(i === this.seat ? 'oops' : 'drop'); }
      else if (e.startsWith('win')) { const i = +e.slice(3); this.msg = i === this.seat ? 'Runde für dich!' : `Runde für ${this.names[i]}`; if (i === this.seat) fx('goal'); }
      else if (e === 'none') this.msg = 'Alle unten, noch mal'; else if (e === 'round') { this.msg = null; this.fall = {}; }
    }
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt);
    const K = this.keys, kx = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0), ky = (K.ArrowDown ? 1 : 0) - (K.ArrowUp ? 1 : 0);
    if (kx || ky || this.kOn) { const l = Math.hypot(kx, ky) || 1; this.v = { x: kx / l, y: ky / l }; this.kOn = !!(kx || ky); }
    const key = this.v.x.toFixed(2) + this.v.y.toFixed(2);
    if (key !== this.sent && performance.now() - (this.st || 0) > 30) { this.sent = key; this.st = performance.now(); this.send(this.v); }
    const s = this.ip.at((a, b, k) => (a.n !== b.n ? b : { ...b, R: a.R + (b.R - a.R) * k, b: b.b.map((q, i) => q.map((v, j) => (j < 4 ? a.b[i][j] + (v - a.b[i][j]) * k : v))) }));
    this.stage.layer('stadt', (q) => this.city(q));
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    const R = Math.max(1, s.R), warn = R < 163;
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 30 * this.stage.k; c.shadowOffsetY = 22 * this.stage.k; c.fillStyle = '#54251b'; c.beginPath(); c.arc(CX, CY + 20, R, 0, 7); c.fill(); c.restore();
    c.fillStyle = lin(c, CX - R, 0, CX + R, 0, '#c25c40', '#7c3023', '#54251b'); c.beginPath(); c.arc(CX, CY + 12, R, 0, 7); c.fill();
    const g = c.createRadialGradient(CX - 50, CY - 70, 10, CX, CY, R); g.addColorStop(0, '#e9eef0'); g.addColorStop(1, '#a9b6ba'); c.fillStyle = g; c.beginPath(); c.arc(CX, CY, R, 0, 7); c.fill();
    c.save(); c.clip(); c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { c.strokeStyle = 'rgba(60,80,90,.28)'; c.beginPath(); c.moveTo(0, i * 45 + 30); c.lineTo(AW, i * 45 + 30); c.moveTo(i * 45, 0); c.lineTo(i * 45, AH); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(0, i * 45 + 31.5); c.lineTo(AW, i * 45 + 31.5); c.stroke(); }
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { c.fillStyle = 'rgba(60,80,90,.4)'; c.beginPath(); c.arc(i * 45 + 6, j * 45 + 36, 1.6, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(226,73,47,.35)'; c.lineWidth = 5; c.beginPath(); c.arc(CX, CY, 58, 0, 7); c.stroke();
    s.b.forEach((q) => { if (q[4] && (q[7] || Math.random() < 0.2)) this.skid.push([q[0], q[1], q[7] ? 0.3 : 0.1]); }); if (this.skid.length > 130) this.skid.splice(0, this.skid.length - 130);
    for (const k of this.skid) { c.fillStyle = `rgba(40,50,55,${k[2]})`; c.beginPath(); c.arc(k[0], k[1], 4, 0, 7); c.fill(); }
    for (const [x, y] of s.oil || []) { c.fillStyle = 'rgba(25,20,45,.85)'; c.beginPath(); c.ellipse(x, y, 31, 24, 0.4, 0, 7); c.ellipse(x + 20, y + 14, 12, 9, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(190,140,255,.55)'; c.lineWidth = 3; c.beginPath(); c.ellipse(x - 6, y - 5, 15, 8, 0.4, 3, 5.4); c.stroke(); }
    c.restore();
    c.lineWidth = 8; for (let i = 0; i < 24; i++) { c.strokeStyle = i % 2 ? '#f5b82e' : warn && Math.floor(this.t * 6) % 2 ? '#fff' : '#2a1f3d'; c.beginPath(); c.arc(CX, CY, Math.max(1, R - 4), (i / 24) * 6.2832, ((i + 1) / 24) * 6.2832); c.stroke(); }
    if (s.post) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(CX + 3, CY + 9, 21, 0, 7); c.fill(); drawCap(c, CX, CY, 22, 'gelb', 'L'); }
    if (s.it) { const [k, x, y0] = s.it, y = y0 + Math.sin(this.t * 4) * 3; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y0 + 15, 13, 5, 0, 0, 7); c.fill(); c.fillStyle = lin(c, x - 13, y - 13, x + 13, y + 13, '#e2aa6c', '#9b5f30'); rr(c, x - 13, y - 13, 26, 26, 5); c.fill(); c.strokeStyle = '#5c3416'; c.lineWidth = 2.5; c.stroke(); this.icon(c, k, x, y, 8); }
    s.b.forEach((b, i) => {
      if (b[4]) this.bot(c, b, i, 1); else if (this.fall[i] && (this.fall[i].t += dt) < 0.7) { const u = 1 - this.fall[i].t / 0.7; c.save(); c.globalAlpha = u; const q = [...b]; this.bot(c, q, i, u); c.restore(); }
    });
    this.sp.draw(c, dt);
    c.restore();
    const big = s.w > 0.05 && !this.picking ? String(Math.max(1, Math.ceil(s.w * 1.3))) : this.msg;
    if (big) { c.font = `800 ${big.length < 3 ? 80 : 30}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 10; c.lineJoin = 'round'; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#fff'; c.strokeText(big, CX, CY, 340); c.fillText(big, CX, CY, 340); }
    if (this.j) { const j = this.j, dx = j.cx - j.x, dy = j.cy - j.y, l = Math.hypot(dx, dy) || 1, m = Math.min(42, l); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(j.x, j.y, 46, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(j.x + (dx / l) * m, j.y + (dy / l) * m, 20, 0, 7); c.fill(); }
    else if (!this.picking) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3; c.beginPath(); c.arc(CX, AH + 62, 42, 0, 7); c.stroke(); c.beginPath(); c.arc(CX, AH + 62, 17, 0, 7); c.stroke(); }
  }
  bot(c, [x, y, dx, dy, , k, dent, ram, cool, buff], i, z) {
    const B = BOTS[k], r = B.r, col = COLORS[this.colors[i]];
    c.save(); c.translate(x, y); c.scale(z, z);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(3, 7, r, 0, 7); c.fill();
    if (i === this.seat) { c.strokeStyle = 'rgba(42,31,61,.25)'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r + 8, 0, 7); c.stroke(); c.strokeStyle = '#2a1f3d'; c.beginPath(); c.arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - Math.min(1, cool / (B.cool || 1.7)))); c.stroke(); }
    if (buff >= 0) { c.strokeStyle = buff ? '#5c6b75' : '#ff9a5c'; c.lineWidth = 4; c.setLineDash([6, 5]); c.lineDashOffset = -this.t * 30; c.beginPath(); c.arc(0, 0, r + 4, 0, 7); c.stroke(); c.setLineDash([]); this.icon(c, buff, 0, -r - 14, 7); }
    c.rotate(Math.atan2(dy, dx));
    const G = lin(c, -r, -r, r, r, tint(col, 0.4), col, tint(col, -0.4));
    if (ram) { c.fillStyle = '#f5b82e'; c.beginPath(); c.moveTo(-r, -9); c.lineTo(-r - 20 - Math.random() * 10, 0); c.lineTo(-r, 9); c.fill(); }
    c.fillStyle = '#2a1f3d';
    if (k === 0) { c.fillStyle = G; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.strokeStyle = '#2a1f3d'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r * 0.68, 0, 7); c.stroke(); c.fillStyle = '#9fb0ab'; rr(c, r - 6, -13, 9, 26, 3); c.fill(); }
    if (k === 1) { rr(c, -r - 1, -4.5, 13, 9, 3); c.fill(); rr(c, r - 12, -4.5, 13, 9, 3); c.fill(); c.fillStyle = G; c.beginPath(); c.ellipse(0, 0, r * 0.85, r * 0.62, 0, 0, 7); c.fill(); c.strokeStyle = '#2a1f3d'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(8, -14); c.lineTo(5, 0); c.lineTo(8, 14); c.stroke(); }
    if (k === 2) { for (const [a, b] of [[-14, -r], [5, -r], [-14, r - 6], [5, r - 6]]) { rr(c, a, b, 10, 6, 2); c.fill(); } c.fillStyle = G; rr(c, -r + 1, -r + 3, r * 2 - 2, r * 2 - 6, 7); c.fill(); c.fillStyle = '#2a1f3d'; rr(c, -10, -9, 18, 5, 2); c.fill(); rr(c, -10, 4, 18, 5, 2); c.fill(); }
    c.fillStyle = '#fff'; for (const e of [-6, 6]) { c.beginPath(); c.arc(r * 0.55, e, 4, 0, 7); c.fill(); } c.fillStyle = '#2a1f3d'; for (const e of [-6, 6]) { c.beginPath(); c.arc(r * 0.55 + 1.4, e, 2, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(42,31,61,.7)'; c.lineWidth = 2; for (let d = 0; d < dent; d++) { const a = d * 2.4 + 2, q = r * 0.62; c.beginPath(); c.moveTo(Math.cos(a) * q - 4, Math.sin(a) * q - 3); c.lineTo(Math.cos(a) * q + 1, Math.sin(a) * q + 1); c.lineTo(Math.cos(a) * q + 4, Math.sin(a) * q - 3); c.stroke(); }
    c.restore();
  }
  icon(c, k, x, y, r) {
    c.save(); c.translate(x, y); c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = c.fillStyle = '#fff';
    if (k === 0) { c.beginPath(); for (let i = 0; i < 5; i++) c.lineTo(i % 2 ? r * 0.7 : -r * 0.7, r - i * r * 0.5); c.stroke(); }
    if (k === 1) { c.beginPath(); c.moveTo(-r * 0.5, -r * 0.5); c.lineTo(r * 0.5, -r * 0.5); c.lineTo(r, r); c.lineTo(-r, r); c.fill(); c.beginPath(); c.arc(0, -r * 0.7, r * 0.35, 0, 7); c.stroke(); }
    if (k === 2) { c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r * 1.4, r * 0.4, r * 0.6, r, 0, r); c.bezierCurveTo(-r * 0.6, r, -r * 1.4, r * 0.4, 0, -r); c.fill(); }
    c.restore();
  }
  city(c) { // Straßenschlucht unter dem Dach
    c.fillStyle = lin(c, 0, 0, 0, AH + 130, '#2b2350', '#4a2f63', '#91465d'); rr(c, 0, 0, AW, AH + 130, 16); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 8; i++) { const w = 38 + ((i * 17) % 22), x = i * 48 - 10, y = (i * 53) % 60; c.fillStyle = i % 2 ? 'rgba(20,14,40,.55)' : 'rgba(32,22,58,.55)'; c.fillRect(x, y, w, 600);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 26; b++) { c.fillStyle = (i * 7 + a * 5 + b * 11) % 6 < 2 ? 'rgba(255,205,110,.75)' : 'rgba(255,255,255,.06)'; c.fillRect(x + 6 + a * (w / 3.2), y + 10 + b * 21, 7, 11); } }
    grain(c, 0, 0, AW, AH + 130, 300, 'rgba(255,255,255,.05)', 'rgba(0,0,0,.15)'); c.restore();
  }
  destroy() { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); this.stage.destroy(); }
}
