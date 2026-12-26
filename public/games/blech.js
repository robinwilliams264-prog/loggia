import { AW, AH, CX, CY, BOTS, ACTS, BOMB, ROCK_R, DT, newFight, stepFight } from '../shared/blech.js';
import { Pull, Stage, COLORS, fx, buzz, h, rr, lin, grain, tint, orb, Sparks } from '../ui.js';
const KEEP = 92; // Zieh-Länge für volle Kraft
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, AW, AH); this.t = 0; this.sp = new Sparks(); this.queue = []; this.pops = []; this.rings = []; this.act = 0; this.v = null; this.fall = {}; this.look = {};
    this.apply(snap);
    this.stage.ondown = (e) => { if (this.free() && this.act !== 2) this.drag = new Pull(e, KEEP + 8); };
    this.stage.onmove = (e) => { const d = this.drag; if (!d || d.id !== e.id) return; d.move(e); this.take(d.v); };
    this.stage.onup = (e) => { if (this.drag?.id === e.id) { this.take(this.drag.end(e)); this.drag = null; } };
    this.stage.oncancel = (e) => { if (this.drag?.id === e.id) this.drag = null; };
  }
  take(q) { if (!q || !this.free()) return; const v = { x: Math.trunc(-q.x * q.p * 100), y: Math.trunc(-q.y * q.p * 100) }; if (v.x || v.y) { this.v = v; this.fire.disabled = false; } } // hier zeigt der Finger zum Ziel
  free() { return this.st.b[this.seat].up && !this.done[this.seat] && !this.w && !this.queue.length; }
  apply(d) {
    const nu = this.round !== d.round || this.st?.turn !== d.st.turn;
    this.st = d.st; this.round = d.round; this.done = d.done; this.pick = d.pick; this.setScores(d.score); this.setTimer(d.deadline);
    if (nu) { this.v = null; this.fall = {}; }
    this.ui();
  }
  ui() {
    const me = this.st.b[this.seat], open = this.done.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0);
    this.fire = h('button', { class: 'big', disabled: this.act !== 2 && !this.v, onclick: () => this.go() }, 'Feuern');
    const show = me.up && !this.done[this.seat]; // sonst bleibt der Platz frei, damit das Feld nicht springt
    if (!show) { this.hide(); this.status(!me.up ? 'Du bist raus und schaust zu' : open.length ? `Warten auf ${open.map((i) => this.names[i]).join(', ')}` : ''); return; }
    const acts = h('div', { class: 'acts' }, ACTS.map((a, i) => h('button', { 'aria-pressed': String(i === this.act), onclick: () => { this.act = i; fx('tap'); this.ui(); } }, h('span', { svg: ICON[i] }), a.name)));
    const picks = this.pick && h('div', { class: 'picks' }, BOTS.map((b, i) => h('button', { class: i === me.k ? 'on' : '', onclick: () => { this.send({ k: 'pick', b: i }); fx('tap'); } }, h('b', {}, b.name), h('small', {}, b.info))));
    this.cmd = h('div', { class: 'cmd' }, picks, acts, this.fire); this.controls(this.cmd);
    this.status(this.pick ? 'Roboter wählen, Aktion wählen, mit dem Finger zielen' : ACTS[this.act].info + (this.act === 2 ? '' : '. Zieh in die Richtung.'));
  }
  hide() { this.cmd ||= h('div', { class: 'cmd' }, h('div', { class: 'acts' }, h('button', {}, '')), h('button', { class: 'big' }, '')); this.cmd.classList.add('zu'); this.cmd.inert = true; if (!this.cmd.isConnected) this.controls(this.cmd); }
  go() { if (!this.free() || (this.act !== 2 && !this.v)) return; const v = this.act === 2 ? { x: 0, y: 0 } : this.v; this.send({ k: 'act', a: this.act, ...v }); this.done = this.done.map((q, i) => q || i === this.seat); fx('tap'); this.ui(); }
  on(d) {
    if (d.k === 'pick') { if (!this.w) this.st = d.st; this.ui(); } else if (d.k === 'ready') { this.done = d.done; if (!this.w) this.ui(); } else if (d.k === 'fight' || d.k === 'out') { this.queue.push(d); if (!this.w) this.next(); }
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'out') { this.apply(d); this.next(); return; }
    this.cur = d; this.w = newFight(d.from, d.acts); this.acc = 0; this.hold = d.win === null ? 0.35 : 2; this.hide(); this.status('Alle auf einmal!'); this.setTimer(0);
    d.acts.forEach((a, i) => { if (!a) return; if (a.x || a.y) this.look[i] = Math.atan2(a.y, a.x); fx(a.a === 0 ? 'shot' : a.a === 3 ? 'power' : 'putt', 0.5); });
  }
  run(dt) {
    const w = this.w; this.acc += dt * (this.queue.length ? 3 : 1);
    while (this.acc >= DT && !w.over) {
      this.acc -= DT; stepFight(w);
      for (const [k, a, b, r] of w.ev) {
        if (k === 'boom') { this.rings.push({ x: a, y: b, r, t: 0 }); this.sp.add(a, b, 26, ['#ffd23f', '#ff7a4d', '#fff', '#5c4a70'], 60 + r * 3.4, { life: 0.55, r: 4, g: 0 }); fx('crash', r / 48); this.shake = 0.28; }
        if (k === 'hit') { if (a === this.seat) buzz([60, 30, 40], 3); } if (k === 'hit') this.pops.push({ x: w.b[a].x, y: w.b[a].y - 26, s: '−' + b, t: 0, me: a === this.seat });
        if (k === 'splash') { this.sp.add(a, b, 18, ['#fff', '#9fd0ff'], 100, { up: 60 }); fx('splash', 0.5); }
        if (k === 'clack') { fx('clack', 0.5); this.sp.add(a, b, 5, ['#fff', '#ffe08a'], 90, { life: 0.3, r: 2, g: 0 }); }
        if (k === 'fall' || k === 'dead') { this.fall[a] = { t: 0, x: w.b[a].x, y: w.b[a].y, dead: k === 'dead' }; fx(k === 'fall' ? 'splash' : 'crash'); this.sp.add(w.b[a].x, w.b[a].y, 34, k === 'fall' ? ['#fff', '#9fd0ff', '#5aa5ee'] : ['#ffd23f', '#ff7a4d', '#2a1f3d'], 170, { up: 60, r: 4 }); }
      }
    }
    if (!w.over) return;
    const { win } = this.cur;
    if (win !== null && !this.msg) { this.msg = win < 0 ? 'Alle raus, noch mal' : win === this.seat ? 'Runde für dich!' : `Runde für ${this.names[win]}`; if (win === this.seat) fx('goal'); }
    if ((this.hold -= dt) <= 0) { this.w = null; this.msg = null; this.apply(this.cur); this.next(); }
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt);
    if (this.w) this.run(dt);
    const w = this.w, r = w ? w.r : this.st.r, f = w && !w.over ? (this.acc / DT - 1) * DT : 0, bots = w ? w.b.map((b) => (f && b.up ? { ...b, x: b.x + b.vx * f, y: b.y + b.vy * f } : b)) : this.st.b, rocks = w ? w.rocks : this.st.rocks, key = `insel${Math.round(r)}-${rocks.length}-${rocks[0]?.[0] ?? 0}`;
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 22 * this.shake, (Math.random() - 0.5) * 22 * this.shake);
    this.stage.layer(key, (q) => this.island(q, r, rocks));
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; for (let q = 0; q < 2; q++) { const f = (this.t * 0.35 + q / 2) % 1; c.globalAlpha = 0.6 * (1 - f); c.beginPath(); c.arc(CX, CY + 7, r + 8 + f * 22, 0, 7); c.stroke(); } c.globalAlpha = 1;
    if (!w && this.st.turn >= 2 && r > 40) { c.setLineDash([9, 8]); c.strokeStyle = `rgba(226,73,47,${0.5 + 0.3 * Math.sin(this.t * 5)})`; c.lineWidth = 3; c.beginPath(); c.arc(CX, CY, Math.max(40, r - 13), 0, 7); c.stroke(); c.setLineDash([]); }
    if (!w && this.free()) this.aim(c, bots[this.seat]);
    [...bots.keys()].sort((a, b) => bots[a].y - bots[b].y).forEach((i) => {
      const b = bots[i], f = this.fall[i];
      if (b.up) this.bot(c, b, i, 1, b.air > 0 ? Math.sin((1 - (b.air - f / DT) / 36) * Math.PI) * 46 : 0, b.shield);
      else if (f && (f.t += dt) < 0.8) { c.save(); c.globalAlpha = 1 - f.t / 0.8; this.bot(c, { ...b, x: f.x, y: f.y, hp: 0 }, i, 1 - f.t * 0.8, 0); c.restore(); }
    });
    for (const o of w?.shots || []) {
      const s = { ...o, x: o.x + o.vx * f, y: o.y + o.vy * f };
      if (s.a === 0) { c.save(); c.translate(s.x, s.y); c.rotate(Math.atan2(s.vy, s.vx)); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-9, 5, 18, 5); c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(-9, -4); c.lineTo(-20 - Math.random() * 9, 0); c.lineTo(-9, 4); c.fill(); c.fillStyle = lin(c, 0, -5, 0, 5, '#fff', '#c9c4d6'); rr(c, -9, -4.5, 15, 9, 3); c.fill(); c.fillStyle = '#e2492f'; c.beginPath(); c.moveTo(5, -5); c.lineTo(13, 0); c.lineTo(5, 5); c.fill(); c.restore(); this.sp.add(s.x, s.y, 1, ['rgba(255,255,255,.7)'], 12, { r: 3.5, g: 0, life: 0.5 }); } else { const u = Math.max(0, s.n + f / DT) / 54, z = Math.sin(u * Math.PI) * 90; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(s.x, s.y, 9, 5, 0, 0, 7); c.fill(); orb(c, s.x, s.y - z, 9 + z * 0.04, '#2a1f3d'); orb(c, s.x + 5, s.y - z - 9, 3, '#ffb347'); }
    }
    for (const q of this.rings) { q.t += dt; const u = q.t / 0.4; if (u < 1) { c.strokeStyle = `rgba(255,240,200,${1 - u})`; c.lineWidth = 8 * (1 - u) + 1; c.beginPath(); c.arc(q.x, q.y, q.r * (0.3 + 0.8 * u), 0, 7); c.stroke(); } } this.rings = this.rings.filter((q) => q.t < 0.4);
    this.sp.draw(c, dt);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const q of this.pops) { q.t += dt; c.globalAlpha = Math.max(0, 1 - q.t); c.font = '800 21px Bricolage, sans-serif'; c.lineWidth = 6; c.strokeStyle = '#2a1f3d'; c.fillStyle = q.me ? '#ff9a7a' : '#ffd23f'; c.strokeText(q.s, q.x, q.y - q.t * 34); c.fillText(q.s, q.x, q.y - q.t * 34); } c.globalAlpha = 1; this.pops = this.pops.filter((q) => q.t < 1);
    c.restore();
    if (this.msg) { c.font = '800 31px Bricolage, sans-serif'; c.lineWidth = 11; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#fff'; c.strokeText(this.msg, CX, CY, 340); c.fillText(this.msg, CX, CY, 340); }
  }
  aim(c, b) {
    const v = this.v; c.lineCap = 'round';
    if (this.act === 2) { c.strokeStyle = 'rgba(159,208,255,.9)'; c.lineWidth = 4; c.setLineDash([8, 7]); c.lineDashOffset = -this.t * 30; c.beginPath(); c.arc(b.x, b.y, 32, 0, 7); c.stroke(); c.setLineDash([]); return; }
    if (!v) return;
    const l = Math.hypot(v.x, v.y) || 1, ux = v.x / l, uy = v.y / l, p = l / 100, D = this.act === 0 ? 300 : p * (this.act === 1 ? BOMB : BOTS[b.k].jump);
    this.look[this.seat] = Math.atan2(uy, ux);
    for (let q = 30; q < D; q += 13) { c.fillStyle = `rgba(42,31,61,${this.act === 0 ? 0.8 - q / 420 : 0.65})`; c.beginPath(); c.arc(b.x + ux * q, b.y + uy * q, 3.4, 0, 7); c.fill(); c.fillStyle = `rgba(255,255,255,${this.act === 0 ? 0.95 - q / 340 : 0.9})`; c.beginPath(); c.arc(b.x + ux * q, b.y + uy * q, 2.4, 0, 7); c.fill(); }
    if (this.act !== 0) { const x = b.x + ux * D, y = b.y + uy * D, R = this.act === 1 ? 48 : 24; c.fillStyle = this.act === 1 ? 'rgba(226,73,47,.28)' : 'rgba(47,98,201,.28)'; c.strokeStyle = this.act === 1 ? '#e2492f' : '#2f62c9'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x - 7, y); c.lineTo(x + 7, y); c.moveTo(x, y - 7); c.lineTo(x, y + 7); c.stroke(); }
  }
  bot(c, b, i, z, up, shield) {
    const B = BOTS[b.k], r = B.r, col = COLORS[this.colors[i]], G = (x0, y0, x1, y1) => lin(c, x0, y0, x1, y1, tint(col, 0.45), col, tint(col, -0.4));
    c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(b.x + 2, b.y + 9, r * (1 - up / 120), r * 0.6 * (1 - up / 120), 0, 0, 7); c.fill();
    c.save(); c.translate(b.x, b.y - up); c.scale(z, z);
    const w = this.look[i] ?? Math.atan2(CY - b.y, CX - b.x);
    c.save(); c.rotate(w); // Fahrwerk und Rohr drehen sich mit
    c.fillStyle = '#2a1f3d'; for (const s of [-1, 1]) { rr(c, -r, s * (r - 4) - 4, r * 2, 8, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.22)'; for (let q = -r + 3; q < r - 2; q += 6) c.fillRect(q, s * (r - 4) - 3, 2.5, 6); c.fillStyle = '#2a1f3d'; }
    c.fillStyle = G(-r, -r, r, r);
    if (b.k === 0) { c.beginPath(); c.arc(0, 0, r - 2, 0, 7); c.fill(); c.strokeStyle = 'rgba(42,31,61,.55)'; c.lineWidth = 2.5; for (const q of [0.5, 0.78]) { c.beginPath(); c.arc(0, 0, (r - 2) * q, 0, 7); c.stroke(); } }
    if (b.k === 1) { c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * 0.4, -r * 0.75); c.lineTo(-r + 2, 0); c.lineTo(-r * 0.4, r * 0.75); c.fill(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 0.4, -r * 0.4); c.lineTo(r * 0.6, 0); c.stroke(); }
    if (b.k === 2) { rr(c, -r + 3, -r + 4, r * 2 - 6, r * 2 - 8, 6); c.fill(); c.fillStyle = '#ff8a3d'; rr(c, -11, -9, 14, 4.5, 2); c.fill(); rr(c, -11, 5, 14, 4.5, 2); c.fill(); }
    c.fillStyle = lin(c, 0, -5, 0, 5, '#e8e4f0', '#8f86a3'); rr(c, r * 0.25, -4.5, r * 0.95, 9, 3); c.fill(); c.fillStyle = '#2a1f3d'; c.fillRect(r * 1.08, -3, 4, 6); c.restore();
    c.fillStyle = '#fff'; for (const e of [-6, 6]) { c.beginPath(); c.ellipse(e, -5, 4.6, 5.4, 0, 0, 7); c.fill(); } c.fillStyle = '#2a1f3d'; for (const e of [-6, 6]) { c.beginPath(); c.arc(e + Math.cos(w) * 1.8, -5 + Math.sin(w) * 1.8, 2.3, 0, 7); c.fill(); }
    if (b.hp < BOTS[b.k].hp * 0.45 && b.hp > 0) { c.strokeStyle = 'rgba(42,31,61,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-10, 5); c.lineTo(-5, 9); c.lineTo(-8, 13); c.stroke(); if (Math.random() < 0.15) this.sp.add(b.x, b.y - 10, 1, ['rgba(60,50,70,.6)'], 14, { up: 30, g: -40, r: 5, life: 0.9 }); }
    if (shield) { const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r + 13); g.addColorStop(0, 'rgba(120,190,255,.05)'); g.addColorStop(1, 'rgba(120,190,255,.6)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r + 13, 0, 7); c.fill(); c.strokeStyle = '#d6ecff'; c.lineWidth = 2.5; c.stroke(); }
    if (b.hp > 0) { const hp = b.hp / B.hp; c.fillStyle = 'rgba(42,31,61,.85)'; rr(c, -22, -r - 17, 44, 9, 4.5); c.fill(); c.fillStyle = hp > 0.55 ? '#5fd07a' : hp > 0.28 ? '#f5b82e' : '#e2492f'; rr(c, -20.5, -r - 15.5, Math.max(4, 41 * hp), 6, 3); c.fill(); if (i === this.seat) { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-6, -r - 28); c.lineTo(6, -r - 28); c.lineTo(0, -r - 20); c.fill(); } }
    if (!this.w && this.done[i] && b.up && i !== this.seat) { c.fillStyle = '#5fd07a'; c.beginPath(); c.arc(r, -r, 8, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(r - 4, -r); c.lineTo(r - 1, -r + 3); c.lineTo(r + 4, -r - 3); c.stroke(); }
    c.restore();
  }
  island(c, r, rocks) {
    c.fillStyle = lin(c, 0, 0, 0, AH, '#2b6cb8', '#3f93dc', '#2a5fa8'); rr(c, 0, 0, AW, AH, 16); c.fill(); c.save(); c.clip();
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; for (let y = 14; y < AH; y += 24) { c.beginPath(); for (let x = 0; x <= AW; x += 8) c.lineTo(x, y + Math.sin(x / 15 + y) * 3); c.stroke(); }
    c.save(); c.shadowColor = 'rgba(0,20,60,.6)'; c.shadowBlur = 26 * this.stage.k; c.shadowOffsetY = 16 * this.stage.k; c.fillStyle = '#7a4a2b'; c.beginPath(); c.arc(CX, CY + 15, r + 2, 0, 7); c.fill(); c.restore();
    c.fillStyle = lin(c, CX - r, 0, CX + r, 0, '#c98a54', '#8f5a34', '#6b3f22'); c.beginPath(); c.arc(CX, CY + 10, r + 2, 0, 7); c.fill();
    c.fillStyle = '#efd595'; c.beginPath(); c.arc(CX, CY, r + 2, 0, 7); c.fill(); c.save(); c.clip(); grain(c, CX - r, CY - r, r * 2, r * 2, 700, 'rgba(255,255,255,.4)', 'rgba(140,95,30,.3)'); c.restore();
    const g = c.createRadialGradient(CX - 50, CY - 70, 10, CX, CY, r); g.addColorStop(0, '#86d47f'); g.addColorStop(1, '#4aa860'); c.fillStyle = g; c.beginPath(); c.arc(CX, CY, Math.max(1, r - 11), 0, 7); c.fill(); c.save(); c.clip(); grain(c, CX - r, CY - r, r * 2, r * 2, 1500, 'rgba(255,255,255,.12)', 'rgba(0,60,20,.16)');
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 5; c.beginPath(); c.arc(CX, CY, 62, 0, 7); c.stroke(); c.restore();
    for (const [x, y] of rocks) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 3, y + 9, ROCK_R + 2, ROCK_R * 0.8, 0, 0, 7); c.fill(); orb(c, x, y, ROCK_R, '#8d879c'); orb(c, x - 6, y - 7, 8, '#a9a3b8'); c.strokeStyle = 'rgba(42,31,61,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 2, y - 9); c.lineTo(x + 6, y); c.lineTo(x + 1, y + 8); c.stroke(); }
    c.restore();
  }
  destroy() { this.stage.destroy(); }
}
const ic = (s) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s}</svg>`;
const ICON = [ic('<path d="M4 20l4-1 11-11c1-1 1-3 1-4-1 0-3 0-4 1L5 16zM9 12l-4 0M12 15v4"/>'), ic('<circle cx="10" cy="14" r="7"/><path d="M15 9l3-3M18 6c0-2 2-3 3-2"/>'), ic('<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>'), ic('<path d="M4 19c1-9 12-13 15-6M19 13V7M19 13h-6"/><path d="M3 21h18"/>')];
