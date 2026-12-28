import { KW, KH, GOAL_W, DR, BR, MAX_V, DT, newShot, stepShot } from '../shared/kicker.js';
import { Pull, aimLine, meter, Roller, PENTA, rolling, Stage, fx, rr, orb, lin, tint, stamp, shout, h, Sparks } from '../ui.js';
import { trikot } from './flaggen.js';
// Rasen bis an alle Ränder: PX, PY = Ecke des Spielfelds, richtet sich nach Bildschirm und Kopfzeile
let PX = 36, PY = 48, W = KW + 72, H = KH + 96;
const PULL = 150, ARM = 72, GL = (KW - GOAL_W) / 2;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, W, H, (w, hh) => this.ansicht(w, hh));
    this.t = 0; this.sp = new Sparks(); this.queue = []; this.sk = [new Roller(PENTA), new Roller(PENTA.map(([a, b, c]) => [b, c, a]))]; this.flash = 0; this.shake = 0;
    this.teams = snap.teams; this.trail = [[], []]; this.weg = new Map(); this.view = snap.pos; this.apply(snap); this.stage.fit();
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
  }
  tore(q) { this.wappen ||= [0, 1].map((p) => { const v = h('canvas', { width: 72, height: 72, class: 'wappen' }), c = v.getContext('2d'); c.translate(36, 35); trikot(c, this.teams[p], 33); return v; }); this.setMid(h('span', { class: 'stand2' }, this.wappen[0], `${q[0]} – ${q[1]}`, this.wappen[1])); }
  mine() { return this.turn === this.seat && !this.sim && !this.slide && !this.queue.length; }
  aim() {
    const v = this.pick.pull.look(); // null: zurück zum Korken, abbrechen
    return v && { vx: Math.trunc(v.x * v.p * MAX_V), vy: Math.trunc(v.y * v.p * MAX_V) };
  }
  shoot(i, v) { // sofort losschnipsen, der Server bestätigt gleich
    const d = { k: 'shot', p: this.seat, i, ...v, from: this.view, opt: { pass: this.passes > 0, hold: this.ball2 }, guess: true };
    this.send({ k: 'shot', i, ...v }); this.queue.push(d); this.next();
    clearTimeout(this.gt); this.gt = setTimeout(() => { if (this.cur?.guess) { this.sim = null; this.cur = null; this.hold = 0; this.view = this.pos; this.next(); } }, 5000);
  }
  ansicht(w, hh) {
    const st = this.box.parentElement?.querySelector('.status')?.getBoundingClientRect(), kopf = st ? Math.max(0, st.bottom - this.box.getBoundingClientRect().top) : 0, k = Math.min(w / (KW + 72), (hh - kopf - 6) / (KH + 92)), frei = hh / k - kopf / k - KH - 92;
    W = w / k; H = hh / k; PX = (W - KW) / 2; PY = kopf / k + 46 + frei * 0.45; return [W, H];
  }
  apply(d) {
    // Angespielt: Der Korken läuft um den Ball herum, bis er dahinter steht
    this.slide = d.hold && this.sim ? { t: 0, a: this.view, d: d.hold.d, b: d.hold.b } : null;
    this.sel = d.hold ? d.hold.d : null; this.pos = d.pos; this.view = d.pos; this.turn = d.turn; this.ball2 = d.hold; this.passes = d.passes; this.tore(d.score); this.setTurn(d.turn); this.setTimer(d.deadline);
    const me = d.turn === this.seat, left = d.passes === 1 ? '1 Pass' : `${d.passes} Pässe`;
    let t = d.turn < 0 ? '' : d.hold ? (me ? `Angespielt! Spiel weiter nach vorn${d.passes ? ` (noch ${left})` : ', jetzt schießen'}` : `${this.names[d.turn]} hat gepasst`) : me ? `Du bist dran: zurückziehen, loslassen${d.passes ? ` (${left})` : ''}` : `${this.names[d.turn]} ist dran`;
    if (t && d.left <= 0) t = 'Golden Goal! ' + t; else if (t && d.left <= 4) t += `, noch ${d.left} Züge`;
    this.status(t);
  }
  on(d) {
    if (d.k !== 'shot' && d.k !== 'skip') return;
    if (d.k === 'shot' && this.cur?.guess && d.p === this.seat && d.i === this.cur.i && d.vx === this.cur.vx && d.vy === this.cur.vy) { this.cur = d; return; }
    if (this.cur?.guess) { this.sim = null; this.cur = null; this.hold = 0; } // der Server hat anders entschieden
    this.pick = null; this.queue.push(d); if (!this.sim) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'skip') { this.apply(d); fx('oops', 0.4); this.next(); return; }
    this.sel = null; this.slide = null; this.trail = [[], []]; this.cur = d; this.sim = newShot(d.from, d.i, d.vx, d.vy, d.opt); this.prev = null; this.posted = false; this.ball2 = null; this.glued = false; this.acc = 0; this.hold = 0; this.setTimer(0); this.status('');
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
    this.hold = 1.6; this.flash = 1.6; this.net = g; this.flashTxt = me ? 'TOR!' : 'GEGENTOR'; this.shake = 0.3; fx(me ? 'goal' : 'oops'); this.tore(this.cur.score);
    this.sp.add(KW / 2, g === 0 ? 0 : KH, 60, ['#ffc21a', '#fff', '#ff6a1a'], 260, { life: 1.1, r: 4, g: 0 });
  }
  finishShot() { this.hold = 0; this.apply(this.cur); this.sim = null; this.next(); }
  // Wo alles gerade zu sehen ist, auch während der Angespielte hinter den Ball läuft
  shown(dt) {
    const q = this.slide; if (!q) return this.view;
    q.t += dt / 0.28; if (q.t >= 1) { this.slide = null; fx('tick', 0.6); return this.view; }
    const u = q.t * q.t * (3 - 2 * q.t), [ax, ay] = q.a[q.d], [px, py] = q.a[q.b], [bx, by] = this.pos[q.b], [ex, ey] = this.pos[q.d], cx = px + (bx - px) * u, cy = py + (by - py) * u;
    const w0 = Math.atan2(ay - py, ax - px), dw = Math.atan2(Math.sin(Math.atan2(ey - by, ex - bx) - w0), Math.cos(Math.atan2(ey - by, ex - bx) - w0)), l = DR + BR + 1 + Math.sin(u * Math.PI) * 4, w = w0 + dw * u;
    return this.pos.map((o, i) => (i === q.d ? [cx + Math.cos(w) * l, cy + Math.sin(w) * l] : i === q.b ? [cx, cy] : o));
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.flash -= dt; this.shake = Math.max(0, this.shake - dt);
    this.run(dt); const view = this.shown(dt);
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 14 * this.shake, (Math.random() - 0.5) * 14 * this.shake);
    this.stage.layer('feld' + PY.toFixed(1), (q) => this.table(q));
    c.translate(PX, PY); if (this.seat) { c.translate(KW, KH); c.rotate(Math.PI); }
    const g = this.seat ? -1 : 1, up = (x, y, f) => { c.save(); c.translate(x, y); if (this.seat) c.rotate(Math.PI); f(); c.restore(); };
    const v = this.pick && this.aim(), act = this.mine(), opt = { pass: this.passes > 0, hold: this.ball2 }, held = !this.sim && this.ball2;
    if (this.flash > 0 && this.net !== undefined) { const y = this.net === 0 ? 0 : KH, q = c.createRadialGradient(KW / 2, y, 5, KW / 2, y, 150); q.addColorStop(0, `rgba(255,240,170,${0.8 * Math.min(1, this.flash)})`); q.addColorStop(1, 'rgba(255,240,170,0)'); c.fillStyle = q; c.fillRect(0, y - 150, KW, 300); }
    if (this.sim) for (let i = 10; i < view.length; i++) { const t = this.trail[i - 10]; t.push(view[i]); if (t.length > 14) t.shift(); }
    else this.trail = [[], []];
    this.trail.forEach((t) => { c.lineCap = 'round'; for (let k = 1; k < t.length; k++) { c.strokeStyle = `rgba(255,255,255,${k / t.length * 0.3})`; c.lineWidth = BR * 1.7 * k / t.length; c.beginPath(); c.moveTo(...t[k - 1]); c.lineTo(...t[k]); c.stroke(); } });
    if (this.sim) view.forEach(([x, y], i) => { if (i >= 10) return; const w = this.weg.get(i) || [], l = w.at(-1); if (!l || Math.hypot(l[0] - x, l[1] - y) > 1.5) w.push([x, y]); else if (w.length) w.shift(); if (w.length > 16) w.shift(); this.weg.set(i, w); }); else this.weg.clear();
    for (const w of this.weg.values()) if (w.length > 3) { const [x0, y0] = w[0], [x1, y1] = w.at(-1), l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l; c.fillStyle = lin(c, x0, y0, x1, y1, 'rgba(255,255,255,0)', 'rgba(255,255,255,.5)'); c.beginPath(); for (const [a, b, r] of [[x0, y0, 5], [x1, y1, DR * 0.85], [x1, y1, -DR * 0.85], [x0, y0, -5]]) c.lineTo(a + nx * r, b + ny * r); c.fill(); } // Lichtschweif
    if (act && !this.pick) for (let i = this.seat * 5; i < this.seat * 5 + 5; i++) { const [x, y] = view[i], sel = this.sel === i; c.strokeStyle = sel ? '#ffd23f' : `rgba(255,255,255,${0.55 + 0.35 * Math.sin(this.t * 5)})`; c.lineWidth = sel ? 4.5 : 3.2; c.beginPath(); c.arc(x, y, DR + (sel ? 6 + Math.sin(this.t * 6) : 4), 0, 7); c.stroke(); }
    else if (held && !act) { const [x, y] = view[held.d]; c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, DR + 6, 0, 7); c.stroke(); }
    if (this.pick && act) { const [x, y] = view[this.pick.i]; c.fillStyle = 'rgba(12,50,16,.42)'; c.beginPath(); c.arc(x, y, ARM + DR, 0, 7); c.fill(); }
    if (v) this.preview(c, v, opt);
    view.forEach(([x, y], i) => {
      if (i >= 10 && (y < 0 || y > KH) && this.flash > 0) y += (y < 0 ? -1 : 1) * this.tief(); // rollt bis ins Netz
      if (i >= 10) { c.fillStyle = 'rgba(0,25,12,.42)'; c.beginPath(); c.ellipse(x + g * 3, y + g * 6, BR, BR * 0.9, 0, 0, 7); c.fill(); up(x, y, () => this.ball(c, i)); return; }
      const sel = this.pick?.i === i, l = v && sel ? Math.hypot(v.vx, v.vy) : 0, k = l ? 6 / MAX_V : 0; // gespannt: Korken weicht etwas zurück
      c.fillStyle = 'rgba(0,25,12,.36)'; c.beginPath(); c.arc(x + g * 3, y + g * 7, DR + 1, 0, 7); c.fill();
      up(x - (k ? v.vx * k : 0), y - (k ? v.vy * k : 0), () => this.puck(c, i < 5 ? 0 : 1, sel));
    });
    if (this.flash > 0 && this.net !== undefined && this.sim) this.netz(c, view);
    this.sp.draw(c, dt); c.restore();
    if (this.pick && this.mine()) meter(c, PX - 26, PY - 45, KW + 52, v ? Math.hypot(v.vx, v.vy) / MAX_V : null);
    if (this.txt) { this.txt.t += dt; shout(c, this.txt.s, W / 2, PY + KH / 2 - this.txt.t * 30, this.txt.t, 1, 'blau', 50); }
    if (this.flash > 0) this.jubel(c, 1.6 - this.flash);
  }
  // Zielhilfe: hinten das Gummiband, vorne der Weg des Korkens bis zur ersten Berührung, danach gelb der Weg des Balls
  preview(c, v, opt) {
    const i = this.pick.i, s = newShot(this.view, i, v.vx, v.vy, opt), a = s.o[i], l = Math.hypot(v.vx, v.vy), p = l / MAX_V, ux = v.vx / l, uy = v.vy / l, x0 = a.x, y0 = a.y, lead = s.o.findIndex((o) => o.ball && (o.vx || o.vy)); // Ball liegt am Fuß
    // Gerade Linie bis zum ersten Kontakt, danach nur noch ein kurzer, verblassender Ansatz
    const own = [[x0 + ux * DR, y0 + uy * DR]], b0 = lead >= 0 ? s.o[lead] : null, kurz = []; let ab = null, weg = 0, end = null;
    const ansatz = (q) => { const l = ab.at(-1), d = Math.hypot(q[0] - l[0], q[1] - l[1]); ab.push(q); return (weg += d) > (b0 ? 28 : 44); };
    for (let n = 0; n < 200 && !s.over; n++) {
      stepShot(s); const m = b0 || a;
      if (ab) { if (s.stuck || ansatz([m.x, m.y])) break; continue; }
      if (!b0 && s.hit > 0) { end = [a.x, a.y]; s.o.forEach((o) => { if (o.ball && (o.vx || o.vy)) { const u = Math.hypot(o.vx, o.vy); kurz.push([o.x, o.y, o.vx / u, o.vy / u]); } }); break; }
      if (Math.hypot(m.x - x0, m.y - y0) > DR) own.push([m.x, m.y]);
      if (s.stuck || (b0 && s.hit > 0)) break;
      if (s.wall > 0 || s.post > 0) { ab = [[m.x, m.y]]; end = [m.x, m.y]; }
    }
    aimLine(c, own, b0 ? '#ffd23f' : 'rgba(255,255,255,.9)', b0 ? 3.4 : 2.4, false);
    if (end) { c.strokeStyle = '#fff'; c.fillStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2.5; c.beginPath(); c.arc(end[0], end[1], b0 ? BR : DR, 0, 7); c.fill(); c.stroke(); }
    const blass = (q) => { c.lineCap = 'round'; c.lineWidth = 3; for (let k = 1; k < q.length; k++) { c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k / q.length)})`; c.beginPath(); c.moveTo(...q[k - 1]); c.lineTo(...q[k]); c.stroke(); } };
    if (ab) blass(ab);
    for (const [x, y, nx, ny] of kurz) blass(Array.from({ length: 9 }, (_, k) => [x + nx * (BR + k * 3), y + ny * (BR + k * 3)]));
    const L = DR + 10 + (ARM - 10) * p, N = [-uy, ux]; c.fillStyle = '#fff'; c.save(); c.shadowColor = 'rgba(0,20,5,.5)'; c.shadowBlur = 5 * this.stage.k; c.beginPath(); // dicker weißer Pfeil: je länger, desto fester
    for (const [d, w] of [[DR - 3, 6], [L - 14, 6], [L - 14, 14.5], [L, 0], [L - 14, -14.5], [L - 14, -6], [DR - 3, -6]]) c.lineTo(x0 + ux * d + N[0] * w, y0 + uy * d + N[1] * w); c.closePath(); c.fill(); c.restore();
  }
  // Spielfigur: glänzende Scheibe im Trikot, einmal gemalt und dann kopiert
  puck(c, p, sel) { const z = sel ? 1.07 : 1; c.save(); c.scale(z, z); stamp(c, 'fig' + this.teams[p], 0, 0, 44, 44, (q) => trikot(q, this.teams[p], DR)); c.restore(); }
  tief() { const t = 1.6 - this.flash; return 13 * Math.min(1, t * 9) - 5 * Math.min(1, Math.max(0, t - 0.11) * 3); }
  netz(c, view) { // Das Netz beult an der Stelle aus, wo der Ball einschlägt, und schwingt nach
    const t = 1.6 - this.flash, b = view.slice(10).find(([, y]) => y < 0 || y > KH); if (!b) return;
    const d = b[1] < 0 ? -1 : 1, y0 = b[1] < 0 ? -31 : KH + 31, a = 15 * Math.min(1, t * 9) * (0.45 + 0.55 * Math.exp(-t * 3) * Math.cos(Math.max(0, t - 0.11) * 21)), f = (x) => a * Math.exp(-(((x - b[0]) / 24) ** 2));
    c.save(); c.strokeStyle = 'rgba(245,247,252,.85)'; c.lineWidth = 1; for (const q of [0, 6.2, 12.4]) { c.beginPath(); for (let x = GL; x <= GL + GOAL_W; x += 6.1) c.lineTo(x, y0 - d * q + d * f(x) * (1 - q / 22)); c.stroke(); }
    for (let x = GL + 6.1; x < GL + GOAL_W; x += 6.1) if (f(x) > 0.6) { c.beginPath(); c.moveTo(x, y0 - d * 16); c.lineTo(x, y0 + d * f(x)); c.stroke(); } c.restore();
  }
  // Tor: brennender Ball mit Schriftzug
  jubel(c, t) {
    const z = Math.min(1, t * 6) * (1 + 0.02 * Math.sin(t * 20)), x = W / 2 - 104, y = PY + KH / 2 + 8; c.save(); c.globalAlpha = Math.min(1, (1.6 - t) * 5); c.translate(x, y); c.scale(z, z);
    for (const [col, L, w] of [['rgba(214,40,10,.85)', 190, 50], ['rgba(255,120,10,.9)', 150, 42], ['rgba(255,205,50,.95)', 100, 32]]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, -w); for (let k = 1; k <= 7; k++) { const u = k / 7, e = L * u; c.quadraticCurveTo(e - 6, -w * (1 - u) - 14 * Math.sin(t * 17 + k * 2 + L) - 10, e, -w * (1 - u) * 0.75 - 16 * u); } for (let k = 6; k >= 0; k--) { const u = k / 7, e = L * u; c.quadraticCurveTo(e + 14, w * (1 - u) * 0.4 + 9 * Math.sin(t * 15 + k * 1.7), e, w * (1 - u) * 0.9 - 10 * u); } c.closePath(); c.fill(); }
    orb(c, 0, 0, 44, '#f4f6fa'); this.gr ||= new Roller(PENTA); this.gr.roll(-3, 1, 44); this.gr.draw(c, 0, 0, 44, 0.31, '#1d1b24'); c.strokeStyle = 'rgba(255,140,20,.8)'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 44, -1.4, 1.2); c.stroke(); c.restore();
    shout(c, this.flashTxt, W / 2 + 46, PY + KH / 2 - 2, t, 1.6, 'weiss', 74, 216);
  }
  ball(c, i) {
    orb(c, 0, 0, BR, i > 10 ? '#ffb54a' : '#f4f6fa'); this.sk[i - 10].draw(c, 0, 0, BR, 0.33, '#2a1f3d'); c.strokeStyle = 'rgba(20,14,34,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, BR, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-3.5, -5, 3.4, 2, -0.6, 0, 7); c.fill();
  }
  // Rasen, schmale Tribünen links und rechts, graue Mauer, Tore mit Netz, Eckfahnen
  table(c) {
    const k = this.stage.k; let z = 5; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
    c.fillStyle = '#33611f'; c.fillRect(0, 0, W, H); for (let n = 0; n < W * H / 50; n++) { c.fillStyle = n % 3 ? 'rgba(20,50,8,.3)' : 'rgba(130,180,70,.16)'; c.fillRect(rnd() * W, rnd() * H, 1.4, 2.6); }
    for (const s of [0, 1]) { // Tribüne
      const x0 = s ? PX + KW + 16 : PX - 34, w = 18, o = PY - 14, u = PY + KH + 14; c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 7 * k; c.fillStyle = '#4c5058'; c.fillRect(x0, o, w, u - o); c.restore();
      for (let y = o + 2; y < u - 4; y += 47) { c.fillStyle = '#2a2430'; c.fillRect(x0 + 1.5, y, w - 3, Math.min(43, u - y - 2)); for (let r = 0; r < 4; r++) for (let q = 0; q < 11; q++) { const X = x0 + 3.6 + r * 3.7 + rnd(), Y = y + 2.5 + q * 3.8 + rnd(); c.fillStyle = ['#e2392f', '#f2c832', '#3f74d8', '#efe9df', '#5aa53c', '#c06ad0', '#a8672f'][Math.floor(rnd() * 7)]; c.fillRect(X, Y, 2.6, 2.4); c.fillStyle = ['#f0c39c', '#c58a5c', '#8a5636'][Math.floor(rnd() * 3)]; c.beginPath(); c.arc(X + 1.3, Y - 0.4, 1.1, 0, 7); c.fill(); } }
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(s ? x0 : x0 + w - 1.6, o, 1.6, u - o);
    }
    { const g = c.createRadialGradient(W / 2, PY + KH / 2, KH * 0.4, W / 2, PY + KH / 2, H * 0.72); g.addColorStop(0, 'rgba(0,20,0,0)'); g.addColorStop(1, 'rgba(0,20,0,.42)'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    c.translate(PX, PY);
    c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 9 * k; c.shadowOffsetY = 3 * k; c.fillStyle = '#8d8a98'; c.fillRect(-7, -7, KW + 14, KH + 14); c.restore();
    c.fillStyle = '#c9c7d2'; c.fillRect(-7, -7, KW + 14, KH + 11); c.fillStyle = 'rgba(60,58,75,.55)'; for (let y = 20; y < KH; y += 42) { c.fillRect(-7, y, 7, 1.4); c.fillRect(KW, y, 7, 1.4); } for (let x = 24; x < KW; x += 42) { c.fillRect(x, -7, 1.4, 7); c.fillRect(x, KH, 1.4, 7); }
    c.save(); c.beginPath(); c.rect(0, 0, KW, KH); c.clip(); const S = KH / 13;
    for (let y = 0; y < 13; y++) { c.fillStyle = y % 2 ? '#4a9c2f' : '#5bb23a'; c.fillRect(0, y * S, KW, S + 1); }
    c.lineWidth = 0.9; for (let n = 0; n < 3400; n++) { const x = rnd() * KW, y = rnd() * KH; c.strokeStyle = n % 2 ? 'rgba(200,240,130,.13)' : 'rgba(10,60,5,.16)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd() * 2 - 1, y - 2 - rnd() * 2.5); c.stroke(); }
    c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.88)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, KH / 2); c.lineTo(KW, KH / 2); c.stroke(); c.beginPath(); c.arc(KW / 2, KH / 2, 58, 0, 7); c.stroke(); c.beginPath(); c.arc(KW / 2, KH / 2, 5, 0, 7); c.fill();
    for (const q of [0, 1]) { const y = q ? KH : 0, d = q ? -1 : 1; c.strokeRect(KW / 2 - 82, q ? KH - 62 : -2, 164, 64); c.beginPath(); c.arc(KW / 2, y + d * 42, 38, q ? Math.PI * 1.18 : Math.PI * 0.18, q ? Math.PI * 1.82 : Math.PI * 0.82); c.stroke(); }
    const g = c.createRadialGradient(KW / 2, KH / 2, 60, KW / 2, KH / 2, 340); g.addColorStop(0, 'rgba(220,255,140,.16)'); g.addColorStop(0.5, 'rgba(220,255,140,0)'); g.addColorStop(1, 'rgba(0,30,0,.28)'); c.fillStyle = g; c.fillRect(0, 0, KW, KH);
    c.shadowColor = 'rgba(0,25,0,.8)'; c.shadowBlur = 8 * k; c.strokeStyle = '#a5a3b0'; c.lineWidth = 3; c.strokeRect(-2, -2, KW + 4, KH + 4); c.restore();
    for (const y of [-31, KH]) { // Tore
      const top = y < 0, i = top ? 0 : KH, o = top ? -31 : KH + 31; c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 6 * k; c.fillStyle = '#3f7a28'; c.fillRect(GL, y, GOAL_W, 31); c.restore(); c.fillStyle = '#4f9a31'; c.fillRect(GL, top ? -8 : KH, GOAL_W, 8); c.fillStyle = 'rgba(0,20,0,.28)'; c.fillRect(GL, y, GOAL_W, 31);
      c.strokeStyle = 'rgba(240,242,248,.72)'; c.lineWidth = 0.9; for (let x = 0; x <= GOAL_W; x += 6.1) { c.beginPath(); c.moveTo(GL + x, y); c.lineTo(GL + x, y + 31); c.stroke(); } for (let q = 0; q <= 31; q += 6.2) { c.beginPath(); c.moveTo(GL, y + q); c.lineTo(GL + GOAL_W, y + q); c.stroke(); }
      c.lineJoin = 'round'; for (const [f, w] of [['#4c5060', 7], ['#b9bcc9', 5], ['#f4f5f9', 2]]) { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(GL, i); c.lineTo(GL, o); c.lineTo(GL + GOAL_W, o); c.lineTo(GL + GOAL_W, i); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(GL + 3, i); c.lineTo(GL + GOAL_W - 3, i); c.stroke();
    }
    for (const x of [GL, GL + GOAL_W]) for (const y of [0, KH]) { c.fillStyle = 'rgba(0,20,0,.45)'; c.beginPath(); c.arc(x + 1.5, y + 3, 5.5, 0, 7); c.fill(); orb(c, x, y, 5.5, '#e9ebf2'); }
    for (const [x, y, d] of [[-4, -4, -1], [KW + 4, -4, 1], [-4, KH + 4, -1], [KW + 4, KH + 4, 1]]) { c.strokeStyle = '#f1efe8'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + d * 5, y - 21); c.stroke(); c.fillStyle = '#e2392f'; c.beginPath(); c.moveTo(x + d * 5, y - 22); c.lineTo(x + d * 14, y - 12); c.lineTo(x + d * 3, y - 10); c.fill(); }
  }
  destroy() { clearTimeout(this.gt); this.stage.destroy(); }
}
