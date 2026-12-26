import { KW, KH, GOAL_W, DR, BR, MAX_V, DT, FORMS, newShot, stepShot } from '../shared/kicker.js';
import { Pull, Roller, PENTA, rolling, Stage, COLORS, drawCap, fx, rr, h, orb, lin, tint, planks, grain, Sparks } from '../ui.js';
const PX = 12, PY = 48, PULL = 140;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, KW + PX * 2, KH + PY * 2);
    this.t = 0; this.sp = new Sparks(); this.queue = []; this.sk = [new Roller(PENTA), new Roller(PENTA.map(([a, b, c]) => [b, c, a]))]; this.flash = 0; this.shake = 0;
    this.fw = 0; this.forms = snap.forms; this.view = snap.pos; this.apply(snap); this.fresh = true;
    // Jeder sieht das eigene Tor unten
    this.pt = (e) => this.seat ? [KW - (e.x - PX), KH - (e.y - PY)] : [e.x - PX, e.y - PY];
    this.stage.ondown = (e) => {
      if (this.pick || !this.mine()) return;
      const [x0, y0] = this.pt(e); let b = null;
      for (let i = this.seat * 5; i < this.seat * 5 + 5; i++) { const d = Math.hypot(this.view[i][0] - x0, this.view[i][1] - y0); if (d < 42 && (!b || d < b.d)) b = { d, i }; }
      // Antippen wählt aus. Danach darf man überall ziehen: so verdeckt der Finger nichts und am Rand reicht der Platz.
      const i = b ? b.i : this.sel; if (i == null) return;
      this.sel = i; this.pick = { id: e.id, i, pull: new Pull({ ...e, x: x0, y: y0 }, PULL, 1.2) }; fx('tap');
    };
    this.stage.onmove = (e) => { const q = this.pick; if (!q || q.id !== e.id) return; const [x, y] = this.pt(e); q.pull.move({ ...e, x, y }); };
    this.stage.onup = (e) => { const q = this.pick; if (!q || q.id !== e.id) return; q.pull.end(e); const v = this.aim(); this.pick = null; if (v && this.mine()) this.shoot(q.i, v); };
    this.stage.oncancel = () => { this.pick = null; };
    this.menu();
  }
  mine() { return this.turn === this.seat && !this.sim && !this.queue.length; }
  aim() {
    const v = this.pick.pull.v; // null: zurück zum Korken, abbrechen
    return v && { vx: Math.trunc(v.x * v.p * MAX_V), vy: Math.trunc(v.y * v.p * MAX_V) };
  }
  shoot(i, v) { // sofort losschnipsen, der Server bestätigt gleich
    const d = { k: 'shot', p: this.seat, i, ...v, from: this.view, opt: { pass: this.passes > 0, hold: this.ball2 }, guess: true };
    this.send({ k: 'shot', i, ...v }); this.queue.push(d); this.next();
    clearTimeout(this.gt); this.gt = setTimeout(() => { if (this.cur?.guess) { this.sim = null; this.cur = null; this.hold = 0; this.view = this.pos; this.next(); } }, 5000);
  }
  menu() {
    const tab = (w, t) => h('button', { 'aria-pressed': String(this.fw === w), onclick: () => { this.fw = w; fx('tap'); this.menu(); } }, t);
    this.controls(h('div', { class: 'forms' }, h('div', { class: 'ftabs' }, h('span', {}, 'Aufstellung bei'), tab(0, 'eigenem Anstoß'), tab(1, 'fremdem Anstoß')),
      h('div', { class: 'chipsel' }, Object.entries(FORMS).map(([k, f]) => h('button', { 'aria-pressed': String(this.forms[this.seat][this.fw] === k), onclick: () => { fx('tap'); this.send({ k: 'form', w: this.fw, f: k }); } }, f.label)))));
  }
  apply(d) {
    this.sel = null; this.pos = d.pos; this.view = d.pos; this.turn = d.turn; this.ball2 = d.hold; this.passes = d.passes; this.setScores(d.score); this.setTurn(d.turn); this.setTimer(d.deadline);
    const me = d.turn === this.seat, left = d.passes === 1 ? '1 Pass' : `${d.passes} Pässe`;
    let t = d.turn < 0 ? '' : d.hold ? (me ? `Angespielt! Du bist noch mal dran${d.passes ? ` (noch ${left})` : ', jetzt schießen'}` : `${this.names[d.turn]} hat gepasst`) : me ? `Du bist dran: zurückziehen, loslassen${d.passes ? ` (${left})` : ''}` : `${this.names[d.turn]} ist dran`;
    if (t && d.left <= 0) t = 'Golden Goal! ' + t; else if (t && d.left <= 4) t += `, noch ${d.left} Züge`;
    this.status(t);
  }
  on(d) {
    if (d.k === 'form') { this.forms = d.forms; if (d.pos && !this.sim) { this.pos = this.view = d.pos; } this.menu(); return; }
    if (d.k !== 'shot' && d.k !== 'skip') return;
    if (d.k === 'shot' && this.cur?.guess && d.p === this.seat && d.i === this.cur.i && d.vx === this.cur.vx && d.vy === this.cur.vy) { this.cur = d; return; }
    if (this.cur?.guess) { this.sim = null; this.cur = null; this.hold = 0; } // der Server hat anders entschieden
    this.pick = null; this.queue.push(d); if (!this.sim) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'skip') { this.apply(d); fx('oops', 0.4); this.next(); return; }
    if (this.fresh) { this.fresh = false; this.menu(); }
    this.sel = null; this.cur = d; this.sim = newShot(d.from, d.i, d.vx, d.vy, d.opt); this.prev = null; this.posted = false; this.ball2 = null; this.glued = false; this.acc = 0; this.hold = 0; this.setTimer(0); this.status('');
    const f = Math.hypot(d.vx, d.vy) / MAX_V; fx(f > 0.85 ? 'power' : 'shot', f);
  }
  run(dt) {
    if (!this.sim) return;
    if (this.hold > 0) { if ((this.hold -= dt) <= 0) this.finishShot(); return; }
    const s = this.sim; this.acc += dt * (this.queue.length ? 3 : 1); // Rückstand zügig aufholen
    while (this.acc >= DT && !s.over) {
      this.acc -= DT; this.prev = s.o.map((a) => [a.x, a.y]); stepShot(s);
      if (s.post > 20) { fx('post', s.post / 500); this.shake = 0.08; if (s.post > 90 && !this.posted) { this.posted = true; this.txt = { t: 0, s: 'Pfosten!' }; } }
      if (s.hit > 25) { fx('clack', s.hit / 800); this.sp.add(s.hx, s.hy, s.hit > 350 ? 8 : 3, ['#fff', '#ffe2a0'], 90, { r: 2, life: 0.35, g: 0 }); if (s.hit > 600) this.shake = 0.12; }
      if (s.wall > 30) fx('wall', s.wall / 700);
    }
    const f = s.over || !this.prev ? 1 : this.acc / DT, old = this.view; // weich zwischen zwei Rechenschritten
    this.view = s.o.map((a, i) => (this.prev ? [this.prev[i][0] + (a.x - this.prev[i][0]) * f, this.prev[i][1] + (a.y - this.prev[i][1]) * f] : [a.x, a.y]));
    if (s.stuck && !this.glued) { this.glued = true; const q = s.o[s.stuck.d]; fx('sink'); this.sp.add(q.x, q.y, 20, ['#ff9ccb', '#fff', '#ffd23f'], 110, { g: 0 }); this.txt = { t: 0, s: 'Pass!' }; }
    for (let i = 10; i < s.o.length; i++) this.sk[i - 10].roll((this.view[i][0] - old[i][0]) * (this.seat ? -1 : 1), (this.view[i][1] - old[i][1]) * (this.seat ? -1 : 1), BR);
    rolling(Math.max(...s.o.map((a) => Math.hypot(a.vx, a.vy))) / 1300, 520);
    if (!s.over || this.cur.guess) return;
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
    const opt = { pass: this.passes > 0, hold: this.ball2 }, view = v ? newShot(this.view, this.pick.i, v.vx, v.vy, opt).o.map((a) => [a.x, a.y]) : this.view, held = this.sim?.stuck || (!this.sim && this.ball2);
    if (v) this.preview(c, v, opt);
    if (held) { const [x, y] = view[held.d]; c.strokeStyle = '#ff9ccb'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, DR + 7 + Math.sin(this.t * 6) * 1.5, 0, 7); c.stroke(); const [p, q] = view[held.b]; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(p, q); c.stroke(); }
    view.forEach(([x, y], i) => {
      const r = i < 10 ? DR : BR; c.fillStyle = 'rgba(0,20,10,.38)'; c.beginPath(); c.arc(x + g * 2, y + g * 5, r, 0, 7); c.fill();
      if (i >= 10) { up(x, y, () => this.ball(c, i)); return; }
      const p = i < 5 ? 0 : 1, sel = (this.pick ? this.pick.i : act ? this.sel : null) === i, k = sel && v ? 7 * Math.hypot(v.vx, v.vy) / MAX_V / Math.hypot(v.vx, v.vy) : 0; // gespannt: Korken weicht zurück
      if (act && p === this.seat && !this.pick) { c.strokeStyle = `rgba(255,255,255,${0.45 + 0.3 * Math.sin(this.t * 5)})`; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.stroke(); }
      if (sel && !this.pick) { c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r + 7, 0, 7); c.stroke(); }
      up(x - (k ? v.vx * k : 0), y - (k ? v.vy * k : 0), () => drawCap(c, 0, sel ? -2 : 0, r + (sel ? 2 : 0), this.colors[p], this.letters[p]));
    });
    if (v) { // Kraftring um den gewählten Korken
      const [x, y] = this.view[this.pick.i], k = Math.hypot(v.vx, v.vy) / MAX_V, w = Math.atan2(v.vy, v.vx);
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 7; c.beginPath(); c.arc(x, y, DR + 9, 0, 7); c.stroke();
      c.strokeStyle = k > 0.8 ? '#ff7a4d' : '#ffd23f'; c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, DR + 9, w + Math.PI - k * 3.1, w + Math.PI + k * 3.1); c.stroke();
    }
    this.sp.draw(c, dt); c.restore();
    if (this.txt && (this.txt.t += dt) < 0.9) { c.save(); c.globalAlpha = Math.min(1, 2 - this.txt.t * 2.2); c.font = '800 44px Bricolage, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 11; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#ff9ccb'; c.strokeText(this.txt.s, PX + KW / 2, PY + KH / 2 - this.txt.t * 30); c.fillText(this.txt.s, PX + KW / 2, PY + KH / 2 - this.txt.t * 30); c.restore(); }
    if (this.flash > 0) { const z = Math.min(1, (1.3 - this.flash) * 6); c.save(); c.translate(PX + KW / 2, PY + KH / 2); c.scale(z, z); c.rotate(-0.07); c.font = '800 58px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#f5b82e'; c.strokeText(this.flashTxt, 0, 0); c.fillText(this.flashTxt, 0, 0); c.restore(); }
  }
  // Ziellinie bis zur ersten Berührung, danach gelb der Weg des Balls; ein Mitspieler im Weg leuchtet als Pass auf
  preview(c, v, opt) {
    const s = newShot(this.view, this.pick.i, v.vx, v.vy, opt), a = s.o[this.pick.i], dots = (col, r) => { let last = null, d = 0; return (x, y) => { if (last) d += Math.hypot(x - last[0], y - last[1]); last = [x, y]; if (d > 13) { d = 0; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }; }, own = dots('rgba(255,255,255,.9)', 2.4), bl = s.o.map((o) => o.ball && dots('#ffd23f', 2.8));
    let hit = 0;
    for (let n = 0; n < 200 && !s.over && !s.stuck; n++) {
      stepShot(s);
      if (!hit) { own(a.x, a.y); if (s.hit > 0) { hit = n + 1; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.arc(a.x, a.y, DR, 0, 7); c.stroke(); } }
      if (hit) { if (n - hit > 20) break; s.o.forEach((o, i) => { if (o.ball && (o.vx || o.vy)) bl[i](o.x, o.y); }); }
    }
    if (s.stuck) { const m = s.o[s.stuck.d]; c.strokeStyle = '#ff9ccb'; c.lineWidth = 4; c.setLineDash([7, 5]); c.beginPath(); c.arc(m.x, m.y, DR + 7, 0, 7); c.stroke(); c.setLineDash([]); }
  }
  ball(c, i) {
    orb(c, 0, 0, BR, i > 10 ? '#ffb54a' : '#eef0f4'); this.sk[i - 10].draw(c, 0, 0, BR, 0.33, '#2a1f3d'); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-3.5, -5, 3.4, 2, -0.6, 0, 7); c.fill();
  }
  table(c) {
    const W = KW + PX * 2, H = KH + PY * 2, k = this.stage.k, L = (KW - GOAL_W) / 2;
    c.save(); rr(c, 0, 0, W, H, 18); c.clip(); planks(c, 0, 0, W, H, 32, '#7d4b2b', '#8b5633'); grain(c, 0, 0, W, H, 900, 'rgba(255,220,170,.1)', 'rgba(40,15,0,.2)', 2.4); c.restore();
    c.strokeStyle = 'rgba(255,225,180,.35)'; c.lineWidth = 2; rr(c, 2, 2, W - 4, H - 4, 16); c.stroke();
    for (const [y0, p] of [[4, 1 - this.seat], [H - 40, this.seat]]) { // Fankurven aus lauter Kronkorken
      c.fillStyle = '#1b1430'; rr(c, 10, y0, W - 20, 36, 9); c.fill(); c.save(); c.clip();
      for (let row = 0; row < 3; row++) for (let q = 0; q < 26; q++) { const x = 14 + q * 14 + (row % 2) * 7, y = y0 + 7 + row * 12 + ((q * 5 + row * 3) % 4) - 1; drawCap(c, x, y, 6.4, (q * 7 + row * 3) % 5 < 3 ? this.colors[p] : ['gelb', 'weiss', 'blau'][(q + row) % 3] in COLORS ? ['gelb', 'weiss', 'blau'][(q + row) % 3] : 'gelb'); }
      c.fillStyle = 'rgba(20,10,35,.28)'; c.fillRect(10, y0, W - 20, 36); c.restore(); }
    c.translate(PX, PY);
    for (const [y, p] of [[-24, 1 - this.seat], [KH, this.seat]]) { // Tore in Teamfarbe
      const col = COLORS[this.colors[p]]; c.fillStyle = '#120c1f'; c.fillRect(L, y, GOAL_W, 24); c.save(); c.beginPath(); c.rect(L, y, GOAL_W, 24); c.clip(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1;
      for (let x = -24; x < GOAL_W; x += 8) { c.beginPath(); c.moveTo(L + x, y); c.lineTo(L + x + 24, y + 24); c.moveTo(L + x + 24, y); c.lineTo(L + x, y + 24); c.stroke(); } c.restore();
      c.strokeStyle = tint(col, 0.15); c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); const o = y < 0 ? -24 : KH + 24, i = y < 0 ? 0 : KH; c.moveTo(L, i); c.lineTo(L, o); c.lineTo(L + GOAL_W, o); c.lineTo(L + GOAL_W, i); c.stroke();
    }
    c.save(); c.beginPath(); c.rect(0, 0, KW, KH); c.clip(); c.fillStyle = lin(c, 0, 0, KW, KH, '#4fb56a', '#2c8350'); c.fillRect(0, 0, KW, KH);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < KH; y += 108) c.fillRect(0, y, KW, 54); grain(c, 0, 0, KW, KH, 2200, 'rgba(255,255,255,.08)', 'rgba(0,45,20,.14)');
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.strokeRect(6, 6, KW - 12, KH - 12); c.beginPath(); c.moveTo(6, KH / 2); c.lineTo(KW - 6, KH / 2); c.stroke(); for (const [x, y, w] of [[6, 6, 0], [KW - 6, 6, 1.571], [KW - 6, KH - 6, 3.142], [6, KH - 6, 4.712]]) { c.beginPath(); c.arc(x, y, 14, w, w + 1.571); c.stroke(); } c.beginPath(); c.arc(KW / 2, KH / 2, 50, 0, 7); c.stroke();
    for (const s of [0, 1]) { c.strokeRect(KW / 2 - 100, s ? KH - 86 : 6, 200, 80); c.strokeRect(KW / 2 - 66, s ? KH - 40 : 6, 132, 34); c.beginPath(); c.arc(KW / 2, s ? KH - 86 : 86, 26, s ? Math.PI : 0, s ? Math.PI * 2 : Math.PI); c.stroke(); }
    for (const [x, y] of [[0, 0], [KW, 0], [0, KH], [KW, KH]]) { const q = c.createRadialGradient(x, y, 5, x, y, 260); q.addColorStop(0, 'rgba(255,250,215,.26)'); q.addColorStop(1, 'rgba(255,250,215,0)'); c.fillStyle = q; c.fillRect(0, 0, KW, KH); } // Flutlicht
    c.fillStyle = '#fff'; c.beginPath(); c.arc(KW / 2, KH / 2, 4, 0, 7); c.fill();
    c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 16 * k; c.shadowOffsetY = 5 * k; c.strokeStyle = '#5c3416'; c.lineWidth = 4; for (const y of [-2, KH + 2]) { c.beginPath(); c.moveTo(-4, y); c.lineTo(L, y); c.moveTo(L + GOAL_W, y); c.lineTo(KW + 4, y); c.stroke(); } for (const x of [-2, KW + 2]) { c.beginPath(); c.moveTo(x, -4); c.lineTo(x, KH + 4); c.stroke(); } c.restore();
    for (const [x, y] of [[L, 0], [L + GOAL_W, 0], [L, KH], [L + GOAL_W, KH]]) { c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.arc(x + 1.5, y + 3, 5.5, 0, 7); c.fill(); orb(c, x, y, 5.5, '#f4f6fa'); }
  }
  destroy() { clearTimeout(this.gt); this.stage.destroy(); }
}
