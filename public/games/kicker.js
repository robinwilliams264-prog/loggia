import { KW, KH, GOAL_W, DR, BR, MAX_V, DT, FORMS, newShot, stepShot } from '../shared/kicker.js';
import { Stage, COLORS, drawCap, fx, rr, h, orb, lin, tint, planks, grain, Sparks } from '../ui.js';
const PX = 12, PY = 30, PULL = 120;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, KW + PX * 2, KH + PY * 2);
    this.t = 0; this.sp = new Sparks(); this.queue = []; this.roll = 0; this.flash = 0; this.shake = 0;
    this.forms = snap.forms; this.view = snap.pos; this.apply(snap); this.fresh = true;
    // Jeder sieht das eigene Tor unten
    this.pt = (e) => this.seat ? [KW - (e.x - PX), KH - (e.y - PY)] : [e.x - PX, e.y - PY];
    this.stage.ondown = (e) => {
      if (this.pick || !this.mine()) return;
      const [x0, y0] = this.pt(e); let b = null;
      for (let i = this.seat * 5; i < this.seat * 5 + 5; i++) { const d = Math.hypot(this.view[i][0] - x0, this.view[i][1] - y0); if (d < 42 && (!b || d < b.d)) b = { d, i }; }
      if (b) { this.pick = { id: e.id, i: b.i, x0, y0, dx: 0, dy: 0 }; fx('tap'); }
    };
    this.stage.onmove = (e) => { const q = this.pick; if (!q || q.id !== e.id) return; const [a, b] = this.pt(e); q.dx = q.x0 - a; q.dy = q.y0 - b; };
    this.stage.onup = (e) => { const q = this.pick; if (!q || q.id !== e.id) return; const v = this.aim(); this.pick = null; if (v && this.mine()) { this.sent = true; setTimeout(() => { this.sent = false; }, 1500); this.send({ k: 'shot', i: q.i, ...v }); } };
    this.stage.oncancel = () => { this.pick = null; };
    this.menu();
  }
  mine() { return this.turn === this.seat && !this.sim && !this.queue.length && !this.sent; }
  aim() {
    const q = this.pick, l = Math.hypot(q.dx, q.dy);
    if (l < 12) return null; // zurück zum Korken: abbrechen
    const v = Math.min(1, l / PULL) * MAX_V;
    return { vx: Math.trunc(q.dx / l * v), vy: Math.trunc(q.dy / l * v) };
  }
  menu() {
    this.controls(h('div', { class: 'forms' }, h('span', {}, this.fresh ? 'Aufstellung' : 'Ab dem nächsten Anstoß'), h('div', { class: 'chipsel' }, Object.entries(FORMS).map(([k, f]) => h('button', { 'aria-pressed': String(this.forms[this.seat] === k), onclick: () => { fx('tap'); this.send({ k: 'form', f: k }); } }, f.label)))));
  }
  apply(d) {
    this.pos = d.pos; this.view = d.pos; this.turn = d.turn; this.setScores(d.score); this.setTurn(d.turn); this.setTimer(d.deadline);
    const who = d.turn < 0 ? '' : d.turn === this.seat ? 'Du bist dran: Korken zurückziehen und loslassen' : `${this.names[d.turn]} ist dran`;
    this.status(who && (d.left <= 0 ? 'Golden Goal! ' + who : d.left <= 6 ? `${who} (noch ${d.left} Züge)` : who));
  }
  on(d) {
    if (d.k === 'form') { this.forms = d.forms; if (d.pos && !this.sim) { this.pos = this.view = d.pos; } this.menu(); return; }
    if (d.k !== 'shot' && d.k !== 'skip') return;
    this.sent = false; this.pick = null; this.queue.push(d); if (!this.sim) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'skip') { this.apply(d); fx('oops', 0.4); this.next(); return; }
    if (this.fresh) { this.fresh = false; this.menu(); }
    this.cur = d; this.sim = newShot(d.from, d.i, d.vx, d.vy); this.acc = 0; this.hold = 0; this.setTimer(0); this.status('');
    fx(Math.hypot(d.vx, d.vy) > MAX_V * 0.8 ? 'power' : 'shot');
  }
  run(dt) {
    if (!this.sim) return;
    if (this.hold > 0) { if ((this.hold -= dt) <= 0) this.finishShot(); return; }
    const s = this.sim; this.acc += dt * (this.queue.length ? 3 : 1); // Rückstand zügig aufholen
    while (this.acc >= DT && !s.over) {
      this.acc -= DT; stepShot(s);
      if (s.hit > 40) { fx('clack', Math.min(1, s.hit / 700)); this.sp.add(s.hx, s.hy, s.hit > 350 ? 8 : 3, ['#fff', '#ffe2a0'], 90, { r: 2, life: 0.35, g: 0 }); if (s.hit > 600) this.shake = 0.12; }
      if (s.wall > 60) fx('clack', 0.25);
    }
    this.view = s.o.map((a) => [a.x, a.y]);
    const b = s.o[10]; this.roll += Math.hypot(b.vx, b.vy) * dt / BR;
    if (!s.over) return;
    if (s.goal < 0) { this.finishShot(); return; }
    const g = this.cur.goal, me = g === this.seat;
    this.hold = 1.3; this.flash = 1.3; this.flashTxt = me ? 'Tor!' : 'Gegentor'; this.shake = 0.3; fx(me ? 'goal' : 'oops'); this.setScores(this.cur.score);
    this.sp.add(KW / 2, g === 0 ? 0 : KH, 60, ['#f5b82e', '#fff', COLORS[this.colors[g]]], 260, { life: 1.1, r: 4, g: 0 });
  }
  finishShot() { this.sim = null; this.hold = 0; this.apply(this.cur); this.next(); }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.flash -= dt; this.shake = Math.max(0, this.shake - dt);
    this.run(dt);
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 14 * this.shake, (Math.random() - 0.5) * 14 * this.shake);
    this.stage.layer('feld', (q) => this.table(q));
    c.translate(PX, PY); if (this.seat) { c.translate(KW, KH); c.rotate(Math.PI); }
    const g = this.seat ? -1 : 1, up = (x, y, f) => { c.save(); c.translate(x, y); if (this.seat) c.rotate(Math.PI); f(); c.restore(); };
    const v = this.pick && this.aim(), act = this.turn === this.seat && !this.sim;
    if (v) this.preview(c, v);
    this.view.forEach(([x, y], i) => {
      const r = i < 10 ? DR : BR; c.fillStyle = 'rgba(0,20,10,.38)'; c.beginPath(); c.arc(x + g * 2, y + g * 5, r, 0, 7); c.fill();
      if (i >= 10) { up(x, y, () => this.ball(c, i)); return; }
      const p = i < 5 ? 0 : 1, sel = this.pick?.i === i;
      if (act && p === this.seat && !this.pick) { c.strokeStyle = `rgba(255,255,255,${0.45 + 0.3 * Math.sin(this.t * 5)})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.stroke(); }
      up(x, y, () => drawCap(c, 0, sel ? -2 : 0, r + (sel ? 2 : 0), this.colors[p], this.names[p]?.[0]?.toUpperCase() || ''));
    });
    if (v) { // Kraftring um den gewählten Korken
      const [x, y] = this.view[this.pick.i], k = Math.hypot(v.vx, v.vy) / MAX_V, w = Math.atan2(v.vy, v.vx);
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 7; c.beginPath(); c.arc(x, y, DR + 9, 0, 7); c.stroke();
      c.strokeStyle = k > 0.8 ? '#ff7a4d' : '#ffd23f'; c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, DR + 9, w + Math.PI - k * 3.1, w + Math.PI + k * 3.1); c.stroke();
    }
    this.sp.draw(c, dt); c.restore();
    if (this.flash > 0) { const z = Math.min(1, (1.3 - this.flash) * 6); c.save(); c.translate(PX + KW / 2, PY + KH / 2); c.scale(z, z); c.rotate(-0.07); c.font = '800 58px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#f5b82e'; c.strokeText(this.flashTxt, 0, 0); c.fillText(this.flashTxt, 0, 0); c.restore(); }
  }
  // Ziellinie bis zur ersten Berührung, dazu kurz die Richtung des getroffenen Balls
  preview(c, v) {
    const s = newShot(this.view, this.pick.i, v.vx, v.vy), a = s.o[this.pick.i], pts = [[a.x, a.y]];
    for (let n = 0; n < 150 && !s.over; n++) { stepShot(s); pts.push([a.x, a.y]); if (s.hit > 0) break; }
    c.fillStyle = 'rgba(255,255,255,.9)'; let last = pts[0], d = 0;
    for (const p of pts) { d += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; if (d > 13) { d = 0; c.beginPath(); c.arc(p[0], p[1], 2.4, 0, 7); c.fill(); } }
    if (!s.hit) return;
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, DR, 0, 7); c.stroke();
    for (const b of s.o) { const q = Math.hypot(b.vx, b.vy); if (b === a || q < 20) continue; const l = b.ball ? 46 : 26; c.strokeStyle = b.ball ? '#ffd23f' : 'rgba(255,255,255,.7)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x + b.vx / q * l, b.y + b.vy / q * l); c.stroke(); }
  }
  ball(c, i) {
    orb(c, 0, 0, BR, i > 10 ? '#ffb54a' : '#eef0f4'); c.save(); c.beginPath(); c.arc(0, 0, BR - 0.5, 0, 7); c.clip(); c.fillStyle = '#2a1f3d';
    for (let k = 0; k < 6; k++) { const w = k * 1.257 + this.roll * 0.35, r = k ? BR * 0.95 : 0; c.beginPath(); for (let q = 0; q < 5; q++) c.lineTo(Math.cos(w) * r + Math.cos(q * 1.257 + w) * 3.7, Math.sin(w) * r + Math.sin(q * 1.257 + w) * 3.7); c.fill(); }
    c.restore(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-3.5, -5, 3.4, 2, -0.6, 0, 7); c.fill();
  }
  table(c) {
    const W = KW + PX * 2, H = KH + PY * 2, k = this.stage.k, L = (KW - GOAL_W) / 2;
    c.save(); rr(c, 0, 0, W, H, 18); c.clip(); planks(c, 0, 0, W, H, 32, '#7d4b2b', '#8b5633'); grain(c, 0, 0, W, H, 900, 'rgba(255,220,170,.1)', 'rgba(40,15,0,.2)', 2.4); c.restore();
    c.strokeStyle = 'rgba(255,225,180,.35)'; c.lineWidth = 2; rr(c, 2, 2, W - 4, H - 4, 16); c.stroke();
    c.translate(PX, PY);
    for (const [y, p] of [[-24, 1 - this.seat], [KH, this.seat]]) { // Tore in Teamfarbe
      const col = COLORS[this.colors[p]]; c.fillStyle = '#120c1f'; c.fillRect(L, y, GOAL_W, 24); c.save(); c.beginPath(); c.rect(L, y, GOAL_W, 24); c.clip(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1;
      for (let x = -24; x < GOAL_W; x += 8) { c.beginPath(); c.moveTo(L + x, y); c.lineTo(L + x + 24, y + 24); c.moveTo(L + x + 24, y); c.lineTo(L + x, y + 24); c.stroke(); } c.restore();
      c.strokeStyle = tint(col, 0.15); c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); const o = y < 0 ? -24 : KH + 24, i = y < 0 ? 0 : KH; c.moveTo(L, i); c.lineTo(L, o); c.lineTo(L + GOAL_W, o); c.lineTo(L + GOAL_W, i); c.stroke();
    }
    c.save(); c.beginPath(); c.rect(0, 0, KW, KH); c.clip(); c.fillStyle = lin(c, 0, 0, KW, KH, '#4fb56a', '#2c8350'); c.fillRect(0, 0, KW, KH);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < KH; y += 108) c.fillRect(0, y, KW, 54); grain(c, 0, 0, KW, KH, 2200, 'rgba(255,255,255,.08)', 'rgba(0,45,20,.14)');
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.strokeRect(6, 6, KW - 12, KH - 12); c.beginPath(); c.moveTo(6, KH / 2); c.lineTo(KW - 6, KH / 2); c.stroke(); c.beginPath(); c.arc(KW / 2, KH / 2, 50, 0, 7); c.stroke();
    for (const s of [0, 1]) { c.strokeRect(KW / 2 - 100, s ? KH - 86 : 6, 200, 80); c.strokeRect(KW / 2 - 66, s ? KH - 40 : 6, 132, 34); c.beginPath(); c.arc(KW / 2, s ? KH - 86 : 86, 26, s ? Math.PI : 0, s ? Math.PI * 2 : Math.PI); c.stroke(); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(KW / 2, KH / 2, 4, 0, 7); c.fill();
    c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 16 * k; c.shadowOffsetY = 5 * k; c.strokeStyle = '#5c3416'; c.lineWidth = 4; for (const y of [-2, KH + 2]) { c.beginPath(); c.moveTo(-4, y); c.lineTo(L, y); c.moveTo(L + GOAL_W, y); c.lineTo(KW + 4, y); c.stroke(); } for (const x of [-2, KW + 2]) { c.beginPath(); c.moveTo(x, -4); c.lineTo(x, KH + 4); c.stroke(); } c.restore();
    for (const [x, y] of [[L, 0], [L + GOAL_W, 0], [L, KH], [L + GOAL_W, KH]]) orb(c, x, y, 5, '#f4f6fa');
  }
  destroy() { this.stage.destroy?.(); }
}
