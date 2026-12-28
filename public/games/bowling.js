import { KDAUER, LW, FOUL, BR, QS, QMAX, BOWL_MODES, newRoll, stepRoll, scoreCard } from '../shared/bowling.js';
import { Roller, rolling, Stage, fx, swipe, flick, rr, orb, lin, stamp, shout, Sparks } from '../ui.js';
// Echte Perspektive: Gerade Läufe bleiben auch auf dem Schirm gerade. Die Ansicht richtet sich nach dem Bildschirm (ansicht), OBEN verdeckt die Kopfzeile.
let W = 360, H = 640, OBEN = 90, CX = 180, U = -189, V = 513; const K0 = 0.66, KF = 1.42, D = FOUL * K0 / (KF - K0), A = D * KF; // K0/KF: Maßstab hinten und an der Foullinie
const P = (x, y) => { const k = A / (D + FOUL - y); return [CX + (x - LW / 2) * k, U + V * k, k]; }, zurueck = (sx, sy) => { const k = (sy - U) / V; return [LW / 2 + (sx - CX) / k, D + FOUL - A / k]; }, KUGEL = '#e3111c';
const sanft = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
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
    this.frames = BOWL_MODES[x.mode].frames; this.stage = new Stage(x.box, W, H, (w, hh) => this.ansicht(w, hh));
    this.p = snap.p; this.turn = snap.turn; this.wer = Math.max(0, snap.turn); this.queue = []; this.x = 100; this.t = 0; this.sp = new Sparks(); this.st = this.p[this.wer].standing; this.ro = new Roller([[-0.16, 0.2, 1], [0.16, 0.2, 1], [0, -0.16, 1]]); this.ro2 = new Roller(Array.from({ length: 9 }, (_, i) => [Math.cos(i * 2.4), Math.sin(i * 2.4) * 0.8, Math.cos(i * 1.7)]));
    this.sw = swipe(this.stage, { ganz: true, can: () => this.dran(),
      move: (dx) => { this.x = Math.max(BR, Math.min(LW - BR, this.x + dx / P(0, FOUL)[2])); const n = Math.round(this.x / 10); if (n !== this.nx) { this.nx = n; fx('tick', 0.3); } this.zeig(); }, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'),
      go: ({ speed, pts }) => {
        this.x = Math.round(this.x); const d = wurf(this.x, pts, speed);
        this.send({ k: 'roll', ...d }); this.start(d); // sofort losrollen, der Server zählt gleich mit
        clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.anim && !this.anim.d) { this.anim = null; this.next(); } }, 6000); } });
    this.show(); this.zug(snap, true); this.stage.fit();
  }
  ansicht(w, hh) { // füllt den ganzen Platz: hinten die Pins gleich unter den Anschreibekarten, vorn die Kugel über dem unteren Rand
    H = Math.max(600, 360 * hh / w); W = H * w / hh; CX = W / 2;
    const st = this.box.parentElement?.querySelector('.status')?.getBoundingClientRect(); OBEN = st ? (st.bottom - this.box.getBoundingClientRect().top) * H / hh + 4 : 4;
    const s0 = OBEN + 112, sF = H - 84; V = (sF - s0) / (KF - K0); U = s0 - V * K0; return [W, H];
  }
  show() { this.setScores(this.p.map((q) => q.total)); }
  dran() { return this.turn === this.seat && !this.anim && !this.queue.length && !this.p[this.seat].done; }
  // Mitspieler sehen, wie die Kugel vor dem Wurf hin und her geschoben wird
  zeig() { if (this.names.length < 2 || this.zt) return; this.zt = setTimeout(() => { this.zt = 0; if (this.dran()) this.send({ k: 'schieb', x: Math.round(this.x) }); }, 130); }
  zug(d, start) { // Wer ist dran? Alle schauen auf seine Bahn und seine Karte
    const neu = this.turn !== d.turn || start; this.turn = d.turn; this.setTurn(d.turn); this.setTimer(d.deadline);
    if (d.turn < 0) return; const allein = this.names.length < 2, me = d.turn === this.seat, zweiter = this.p[d.turn].standing.some((q) => !q);
    if (neu) { this.wer = d.turn; this.st = this.p[d.turn].standing; this.x = 100; this.ziel = null; this.lx = undefined; if (!allein && !start) { this.neu = 0; this.ruf = { t: 0, s: me ? 'DU BIST DRAN!' : `${this.names[d.turn]} ist dran` }; if (me) fx('goal', 0.4); } }
    this.status(allein ? 'Kugel schieben, dann wischen: Sie folgt deiner Linie.' : me ? `Du bist dran${zweiter ? ': noch ein Wurf' : ''}. Kugel schieben, dann wischen` : `${this.names[d.turn]} wirft${zweiter ? ' noch einmal' : ''}, schau zu`);
  }
  on(d) {
    if (d.k === 'schieb') { if (d.p !== this.seat && d.p === this.turn) this.ziel = d.x; return; }
    if (d.k === 'out') { this.p[d.p].out = this.p[d.p].done = true; }
    if (d.k === 'roll' && d.p === this.seat && this.anim && !this.anim.d) { const q = this.anim.wurf; if (!d.auto && q.x === d.d.x && q.a === d.d.a && q.v === d.d.v) { this.anim.d = d; return; } this.anim = null; } // eigener Wurf bestätigt, sonst gilt der vom Server
    this.queue.push(d); if (!this.anim) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k !== 'roll') { this.zug(d); this.next(); return; }
    this.setTimer(0); this.wer = d.p; this.st = d.d.before;
    if (this.queue.some((q) => q.k === 'roll')) { this.p[d.p] = d.s; this.show(); this.st = d.s.standing; this.zug(d); this.next(); return; } // war das Handy kurz weg, nur den letzten Wurf zeigen
    this.x = d.d.x; this.start(d.d); this.anim.d = d; if (d.auto && d.p === this.seat) this.status('Zeit um, die Kugel rollt von allein');
  }
  start(d) { this.status(''); this.anim = { w: newRoll(d, this.st), wurf: d, acc: 0, d: null, hold: 0.5, f: 0 }; this.ziel = null; this.at = null; this.setTimer(0); fx('roll'); fx('clack', 0.3); }
  frame(dt) {
    const c = this.stage.begin(), an = this.anim; this.t += dt;
    if (!an && this.ziel != null) this.x += (this.ziel - this.x) * Math.min(1, dt * 10); // Kugel des Mitspielers gleitet mit
    if (an) {
      an.acc += dt * 240;
      while (an.acc >= 1 && !an.w.over) { an.acc--; stepRoll(an.w); if (an.w.hit > 160) { const [x, y] = P(an.w.ball.x, Math.max(-40, an.w.ball.y)); this.sp.add(x, y - 14, 5, ['#fff', '#ffd977'], 120, { life: 0.4, r: 2 }); this.shake = 0.15; } if (an.w.hit > 220) fx('crash', an.w.hit / 800); else if (an.w.hit > 14) fx('pin', an.w.hit / 220); for (const p of an.w.pins) { if (p.kipp === 1) fx('pin', 0.7); if (p.wob === 1) { p.wob = 0.99; p.wt = 0; if (p.up) fx('pin', 0.3); } if (p.fly > 0 && !p.ht) p.ht = 0.001; } if (an.w.gutter && !an.gut) { an.gut = true; fx('wall', 0.9); } }
      if (!an.w.over && !an.w.gutter && an.w.ball.y > -60) rolling(0.35 + 0.65 * (FOUL - an.w.ball.y) / FOUL, 210); else if (an.w.gutter && !an.w.over) rolling(0.8, 130);
      if (an.w.over && !an.f) { an.f = 0.001; if (an.w.pins.some((p) => !p.gone && !p.up)) an.hold = 1.15; } if (an.f) an.f += dt;
      if (an.f > 0.2 && an.d && !an.sagt) { // Ergebnis sofort zeigen, während hinten aufgeräumt wird
        const { d } = an, vor = d.d.before.filter(Boolean).length, sp = d.d.down < 10 && vor < 10 && vor === d.d.down; an.sagt = true; this.p[d.p] = d.s; this.show();
        this.status((d.p === this.seat ? '' : this.names[d.p] + ': ') + (d.s.done ? `Fertig mit ${d.s.total} Punkten` : d.d.down === 10 ? 'Strike!' : sp ? 'Spare!' : `${d.d.down} ${d.d.down === 1 ? 'Pin' : 'Pins'}`));
        if (d.d.down === 10 || sp) { fx('goal'); this.big = { t: 0, s: sp ? 'SPARE!' : 'STRIKE!' }; this.sp.add(...P(100, 80).slice(0, 2), 70, ['#f5b82e', '#fff', '#e76ba2', '#5aa5ee'], 260, { life: 1.2, r: 4, up: 90 }); }
      }
      if (an.w.over && (an.hold -= dt) <= 0 && an.sagt) { this.st = an.d.s.standing; this.neu = an.f > 0.9 ? 0 : 1; this.anim = null; this.x = 100; this.lx = undefined; this.zug(an.d); this.next(); }
    }
    this.shake = Math.max(0, (this.shake || 0) - dt); c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    const nah = an && !an.w.gutter && !this.sw.on ? sanft((430 - an.w.ball.y) / 330) * (1 - sanft((an.f - 0.75) / 0.4)) : 0; this.zoom = this.sw.on ? 0 : (this.zoom || 0) + (nah - (this.zoom || 0)) * Math.min(1, dt * 9);
    if (this.zoom > 0.002) { const z = 1 + 0.3 * this.zoom, y = OBEN + 58; c.translate(CX, y); c.scale(z, z); c.translate(-CX, -y); } // Kamera geht mit an die Pins heran
    this.stage.layer('bahn' + OBEN, (q) => this.lane(q));

    const items = [], w = an?.w;
    if (w) { const f = w.over ? 0 : an.acc / 240, balken = an.f && an.hold > -9 && w.pins.some((p) => !p.gone && !p.up) ? 215 - 300 * sanft((an.f - 0.3) / 0.6) : null, hoch = balken === null ? 0 : 140 * sanft(an.f / 0.3);
      w.pins.forEach((p) => { if (p.gone) return; const y = p.y + (p.up ? 0 : p.vy * f), yy = balken !== null && !p.up ? Math.min(y, balken - 6) : y; if (p.up || yy > -62) items.push({ y: yy, d: () => this.pin(c, p, p.up, p.x + (p.up ? 0 : p.vx * f), yy, p.up ? hoch : 0) }); });
      if (balken !== null && balken > -68 && an.f > 0.12) items.push({ y: balken, d: () => this.raeumer(c, balken, 1 - sanft((an.f - 0.12) / 0.16)) }); // der Räumer fegt die gefallenen Pins weg, die stehenden werden angehoben
      const bx = w.ball.x + w.ball.vx * f, by = w.ball.y + w.ball.vy * f, q = this.at || [bx, by]; this.ro.roll(bx - q[0], by - q[1], BR); this.ro2.roll(bx - q[0], by - q[1], BR); this.at = [bx, by]; for (const p of w.pins) { if (p.wt !== undefined) p.wt += dt; if (p.ht) p.ht += dt; } items.push({ y: by, d: () => this.ball(c, bx, by) }); }
    else { this.neu = Math.min(1, (this.neu ?? 1) + dt / 0.4); const ab = 140 * (1 - sanft(this.neu)); newRoll({ x: 0, a: 0, v: 0, s: 0 }, this.st).pins.forEach((p) => { if (!p.gone) items.push({ y: p.y, d: () => this.pin(c, p, true, p.x, p.y, ab) }); }); if (this.turn >= 0 && !this.p[this.wer].done) items.push({ y: FOUL, d: () => this.ball(c, this.x, FOUL) }); this.lx ??= this.x; this.ro.roll(this.x - this.lx, 0, BR); this.ro2.roll(this.x - this.lx, 0, BR); this.lx = this.x; }
    items.sort((a, b) => a.y - b.y).forEach((i) => i.d());
    this.stage.layer('blende' + OBEN, (q) => this.front(q), 1);
    if (this.dran()) { // Pfeile laden zum Wischen ein
      if (!this.sw.on) for (let q = 0; q < 3; q++) { const [x, y] = P(this.x, FOUL - 60 - q * 34); c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - 11, y + 6); c.lineTo(x, y - 5); c.lineTo(x + 11, y + 6); c.stroke(); } c.globalAlpha = 1; }
    const am = this.sw.aim(); // Die Linie, die die Kugel nimmt, schon beim Wischen zeigen
    if (am) this.linie(c, wurf(Math.round(this.x), this.sw.pts, am.speed));
    if (this.wer === this.seat) this.sw.meter(c, W - 20, H - 250, 150);
    this.sp.draw(c, dt);
    if (this.big) { this.big.t += dt; shout(c, this.big.s, CX, OBEN + 190, this.big.t, 1.5, 'blau', 66); }
    c.restore();
    if (this.ruf) { this.ruf.t += dt; shout(c, this.ruf.s, CX, OBEN + 230, this.ruf.t, 1.3, 'blau', 46, Math.min(330, W - 30)); }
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
    const quad = (x0, x1, y0, y1, col) => { c.fillStyle = col; c.beginPath(); for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) c.lineTo(...P(x, y)); c.fill(); }, HI = -70, LO = zurueck(0, H + 12)[1], hy = P(0, HI)[1], N = Math.ceil(CX / K0 / 305), los = [];
    for (let i = N; i > 0; i--) los.push(-i * 305, i * 305); los.push(0);
    c.fillStyle = '#070509'; c.fillRect(0, 0, W, H);
    const cols = ['#dfb27a', '#d6a76d', '#e6bd88', '#dbad74', '#d0a067'];
    for (const o of los) { // Dielen: schmal und lang, mit feiner Maserung
      quad(o, o + LW, HI, LO, '#d9ab72');
      for (let i = 0; i < 20; i++) for (let y = HI - (i * 83) % 190, n = 0; y < LO; n++) { const L = 150 + ((i * 61 + n * 97) % 130), y0 = Math.max(HI, y), y1 = Math.min(LO, y + L), x = o + i * 10; if (y1 > HI) { quad(x, x + 10, y0, y1, cols[(i * 7 + n * 3) % 5]); quad(x + 3 + (i * 3 + n) % 4, x + 3.7 + (i * 3 + n) % 4, y0 + 12, y1 - 20, 'rgba(120,70,25,.16)'); quad(x, x + 10, y1 - 1.2, y1, 'rgba(90,48,15,.35)'); } y += L; }
      for (let i = 1; i < 20; i++) quad(o + i * 10 - 0.25, o + i * 10 + 0.25, HI, LO, 'rgba(90,48,15,.28)');
      quad(o, o + LW, FOUL + 6, LO, 'rgba(120,62,20,.16)'); quad(o, o + LW, FOUL + 6, FOUL + 11, '#3a1d0a'); // Anlauf und Foullinie
      for (let i = -3; i <= 3; i++) { const x = o + 100 + i * 25, y = 520 + Math.abs(i) * 26, t = (q) => { c.beginPath(); for (const [a, b] of q) c.lineTo(...P(x + a, y + b)); c.closePath(); c.fill(); }; c.fillStyle = '#9c1a14'; t([[0, -24], [-5.5, 14], [0, 7], [5.5, 14]]); }
      for (const i of [-4, -3, -2, -1, 1, 2, 3, 4]) { const [x, y, k] = P(o + 100 + i * 20, 705); c.fillStyle = 'rgba(70,32,10,.75)'; c.beginPath(); c.ellipse(x, y, 2.3 * k, 1.5 * k, 0, 0, 7); c.fill(); }
    }
    for (const o of los) for (const s of [-1, 1]) { // runde Rinne und Kugelrücklauf mit blauen Streifen
      const X = (x) => o + (s < 0 ? -x : LW + x), Q = (a, b, col) => quad(X(a), X(b), HI, LO, col); Q(0, 52.6, '#15131a');
      for (const [a, b, col] of [[1.5, 6, '#0a090d'], [6, 11, '#16141b'], [11, 17, '#26242d'], [17, 23, '#34323d'], [23, 27, '#4a4854'], [27, 29.5, '#0c0b10']]) Q(a, b, col);
      Q(29.5, 52.6, '#1c1f28'); Q(32, 36, '#1f86e6'); Q(38, 52.6, lin(c, 0, hy, 0, H, '#525966', '#e4e9f0', '#969eac', '#ccd2db', '#7b8290')); Q(42, 46, 'rgba(255,255,255,.3)'); Q(38, 39, '#444a56'); Q(0, 1.5, '#4d2b10'); }
    // Lack: Licht der Leuchten hinten, Spiegelung in der Mitte, vorn etwas dunkler
    c.save(); c.beginPath(); for (const o of los) { const q = [[o, HI], [o + LW, HI], [o + LW, LO], [o, LO]].map(([x, y]) => P(x, y)); c.moveTo(...q[0]); for (const z of q.slice(1)) c.lineTo(z[0], z[1]); c.closePath(); } c.clip();
    c.fillStyle = lin(c, 0, hy, 0, H, 'rgba(255,250,235,.38)', 'rgba(255,250,235,.12)', 'rgba(255,255,255,0)', 'rgba(70,30,0,.1)', 'rgba(50,20,0,.3)'); c.fillRect(0, hy, W, H - hy);
    for (const o of los) { const [x, y] = P(o + 100, 400); c.save(); c.translate(x, y); c.scale(1, 3.2); const g = c.createRadialGradient(0, 0, 4, 0, 0, 62); g.addColorStop(0, 'rgba(255,246,222,.36)'); g.addColorStop(1, 'rgba(255,246,222,0)'); c.fillStyle = g; c.fillRect(-62, -62, 124, 124); c.restore(); }
    c.restore();
    const tief = P(0, 40)[1]; c.fillStyle = lin(c, 0, hy, 0, tief, 'rgba(0,0,0,.6)', 'rgba(0,0,0,0)'); c.fillRect(0, hy, W, tief - hy);
  }
  front(c) { // goldene Blenden mit Pins und Kugel über den Bahnen, dahinter die dunkle Pingrube
    const y0 = 20, b0 = OBEN + 8, hh = b0 - y0, q = hh / 100, w = 305 * K0 / 2 - 7, N = Math.ceil(CX / (w * 2)) + 1;
    c.fillStyle = lin(c, 0, 0, 0, y0, '#0b1a44', '#1d3f94'); c.fillRect(0, 0, W, y0); for (let x = CX % 27.5; x < W + 14; x += 27.5) { const g = c.createRadialGradient(x, 10, 0, x, 10, 13); g.addColorStop(0, '#d9ecff'); g.addColorStop(0.35, 'rgba(110,170,255,.8)'); g.addColorStop(1, 'rgba(60,110,255,0)'); c.fillStyle = g; c.fillRect(x - 13, 0, 26, 24); }
    for (let i = -N; i <= N; i++) {
      const x = CX + i * 305 * K0; c.beginPath(); c.moveTo(x - w, y0); c.lineTo(x + w, y0); c.lineTo(x + w - 5, b0 - 8); c.quadraticCurveTo(x, b0 + 8, x - w + 5, b0 - 8); c.closePath(); c.fillStyle = lin(c, x - w, 0, x + w, 0, '#6b4d12', '#c79a31', '#e3bc55', '#c79a31', '#6b4d12'); c.fill();
      c.save(); c.clip(); c.lineWidth = 1; for (let a = -w; a < w; a += 7) for (let e = y0; e < b0 + 8; e += 6) { c.strokeStyle = (Math.round(a / 7) + Math.round(e / 6)) % 2 ? 'rgba(90,55,5,.35)' : 'rgba(255,235,170,.3)'; c.beginPath(); c.moveTo(x + a, e); c.lineTo(x + a + 3.5, e + 3); c.lineTo(x + a + 7, e); c.stroke(); } c.fillStyle = lin(c, 0, y0, 0, b0 + 8, 'rgba(0,0,0,.4)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.35)'); c.fillRect(x - w, y0, w * 2, hh + 10); c.restore();
      c.save(); c.translate(x, y0); c.scale(q, q); c.lineJoin = 'round'; c.beginPath(); c.moveTo(-50, 8); c.lineTo(50, 8); c.lineTo(0, 88); c.closePath(); c.strokeStyle = '#7d5a14'; c.lineWidth = 9; c.stroke(); c.strokeStyle = '#f0cf6d'; c.lineWidth = 6; c.stroke(); c.fillStyle = lin(c, 0, 0, 0, 88, '#3d7fb5', '#75b5df'); c.fill();
      for (const [d, r, e] of [[-20, -0.36, 2], [20, 0.36, 2], [0, 0, 0]]) { c.save(); c.translate(d, 60 + e); c.rotate(r); this.kegel(c, 0.72); c.restore(); }
      orb(c, 0, 56, 16, KUGEL); c.fillStyle = '#5a0508'; for (const [a, b] of [[-4, -7], [3, -8], [0, -2]]) { c.beginPath(); c.arc(a, 56 + b, 1.9, 0, 7); c.fill(); } c.restore();
      const z = x + 305 * K0 / 2; c.fillStyle = lin(c, z - 7, 0, z + 7, 0, '#1a0a07', '#7d3420', '#1a0a07'); c.fillRect(z - 6, y0, 12, hh + 14);
    }
    c.fillStyle = lin(c, 0, 0, 0, b0, 'rgba(8,5,12,.15)', 'rgba(8,5,12,.3)', 'rgba(8,5,12,.72)'); c.fillRect(0, y0, W, hh + 14); // Kopfzeile bleibt lesbar
  }
  kegel(c, k) { // ein Pin in echten Maßen: 72 hoch, 23 breit, Fuß im Nullpunkt
    c.save(); c.scale(k, k); const form = () => { c.beginPath(); c.moveTo(-5.4, 0); c.bezierCurveTo(-8.5, -7, -11.6, -14, -11.4, -22); c.bezierCurveTo(-11.2, -33, -4.6, -38, -4.4, -47); c.bezierCurveTo(-4.3, -53, -6.6, -56, -6.6, -62); c.bezierCurveTo(-6.6, -75, 6.6, -75, 6.6, -62); c.bezierCurveTo(6.6, -56, 4.3, -53, 4.4, -47); c.bezierCurveTo(4.6, -38, 11.2, -33, 11.4, -22); c.bezierCurveTo(11.6, -14, 8.5, -7, 5.4, 0); c.quadraticCurveTo(0, 1.8, -5.4, 0); c.closePath(); };
    form(); c.fillStyle = lin(c, -11.5, 0, 11.5, 0, '#c9c3bf', '#fff', '#fffefb', '#e4deda', '#a79d98'); c.fill();
    c.save(); form(); c.clip(); c.fillStyle = '#d31b1f'; c.fillRect(-12, -50.5, 24, 3.4); c.fillRect(-12, -44.6, 24, 3.4); c.fillStyle = lin(c, 0, -10, 0, 1, 'rgba(110,80,60,0)', 'rgba(110,80,60,.38)'); c.fillRect(-12, -10, 24, 12); c.fillStyle = lin(c, -11, 0, 11, 0, 'rgba(0,0,0,.06)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(60,35,30,.2)'); c.fillRect(-12, -74, 24, 76); c.restore();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(-3.8, -24, 1.7, 7.5, 0.12, 0, 7); c.fill(); c.beginPath(); c.ellipse(-2.4, -64, 1.3, 2.8, 0.2, 0, 7); c.fill();
    form(); c.strokeStyle = 'rgba(80,62,58,.5)'; c.lineWidth = 0.9; c.stroke(); c.restore();
  }
  pin(c, p, up, px, py, hoch = 0) {
    const [x, y0, k] = P(px, py), y = y0 - (hoch + (!up && p.ht && p.ht < 0.5 ? Math.sin(p.ht / 0.5 * Math.PI) * 52 : 0)) * k; // hart getroffene Pins fliegen
    c.fillStyle = `rgba(0,0,0,${0.24 * Math.max(0, 1 - hoch / 90)})`; c.beginPath(); c.ellipse(x, y0 + 1, 13 * k, 5.5 * k, 0, 0, 7); c.fill();
    const mal = (z) => stamp(c, 'kegel' + z.toFixed(2), 0, -36 * z, 28 * z, 78 * z, (q) => { q.translate(0, 36 * z); this.kegel(q, z); });
    if (up && !hoch) { c.save(); c.globalAlpha = 0.17; c.translate(x, y + 1); c.scale(1, -0.55); mal(k); c.restore(); } // Spiegelung im Lack
    c.save(); c.translate(x, y);
    if (!up) { const a = Math.atan2(p.vy, p.vx || 0.01); p.rot ??= (a < -Math.PI / 2 || a > Math.PI / 2 ? -1 : 1) * (1.3 + ((p.x * 7) % 5) / 12); p.lie = Math.min(1, (p.lie || 0) + 0.1); c.translate(0, -8 * k * p.lie); c.rotate(p.rot * sanft(p.lie)); } else if (p.kipp > 0) { const u = 1 - p.kipp / KDAUER; c.rotate(Math.sin(u * u * 9 + u * 9) * (0.08 + 0.16 * u) * (1 - u * u * u) + (p.kx < 0 ? -1 : 1) * 0.5 * u ** 5); } // wackelt immer stärker und kippt
    else if (p.wt < 1.1) c.rotate(Math.sin(p.wt * 26) * 0.14 * (1 - p.wt / 1.1));
    mal(k); c.restore();
  }
  raeumer(c, y, auf) { // Balken der Pinmaschine, kommt von oben herunter
    const [x0, y0, k] = P(-40, y), x1 = P(LW + 40, y)[0], hh = 30 * k, t = y0 - hh - auf * 90 * k; c.save(); c.globalAlpha = 1 - auf;
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x0, y0 - 1, x1 - x0, 5 * k); c.fillStyle = '#2b2f3a'; for (const x of [x0 + 5 * k, x1 - 11 * k]) c.fillRect(x, t - 120 * k, 6 * k, 122 * k);
    c.fillStyle = lin(c, 0, t, 0, t + hh, '#4b5262', '#2a2e39', '#171a22'); rr(c, x0, t, x1 - x0, hh, 3); c.fill(); c.save(); rr(c, x0 + 3, t + hh * 0.3, x1 - x0 - 6, hh * 0.4, 2); c.clip(); c.fillStyle = '#ffc21a'; c.fillRect(x0, t, x1 - x0, hh); c.strokeStyle = '#17131c'; c.lineWidth = 6 * k; for (let x = x0 - 20; x < x1 + 20; x += 15 * k) { c.beginPath(); c.moveTo(x, t + hh); c.lineTo(x + 16 * k, t); c.stroke(); } c.restore(); c.restore();
  }
  ball(c, bx, by) {
    const [x, y, k] = P(bx, by), r = BR * k, m = y - r * 0.72; if (by < -65) return;
    c.save(); c.globalAlpha = 0.2; c.translate(x, y + r * 0.72); c.scale(1, -0.62); orb(c, 0, 0, r * 0.95, KUGEL); c.restore(); // Spiegelung auf der Bahn
    c.fillStyle = 'rgba(40,15,0,.38)'; c.beginPath(); c.ellipse(x, y + r * 0.1, r * 0.92, r * 0.34, 0, 0, 7); c.fill();
    orb(c, x, m, r, KUGEL); c.save(); c.beginPath(); c.arc(x, m, r, 0, 7); c.clip(); this.ro2.draw(c, x, m, r, 0.42, 'rgba(255,255,255,.08)'); this.ro.draw(c, x, m, r, 0.12, '#25060c'); c.fillStyle = lin(c, 0, m + r * 0.3, 0, m + r, 'rgba(255,190,110,0)', 'rgba(255,190,110,.28)'); c.fillRect(x - r, m, r * 2, r); c.restore();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(x - r * 0.36, m - r * 0.5, r * 0.25, r * 0.15, -0.6, 0, 7); c.fill();
  }
  card(c) { // Anschreibekarten: gelber Kopf, blau = läuft gerade
    c.save(); c.translate(CX - 180, OBEN);
    const { frames } = scoreCard(this.p[this.wer].rolls, this.frames), n = this.frames, w = Math.min(46, 348 / n), x0 = 180 - w * n / 2, cur = frames.findIndex((f) => !f.complete), T = (s, x, y, z, m, col = '#151217') => { c.fillStyle = col; c.font = `800 ${z}px Bricolage, sans-serif`; c.fillText(s, x, y, m); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const f = frames[i] || { rolls: [] }, x = x0 + i * w + 1.5, W = w - 3, last = i === n - 1; let rack = 10;
      const t = f.rolls.map((r, k) => { const full = r === rack, first = rack === 10; rack = full ? 10 : rack - r; if (rack < 0) rack = 10; return full ? (first && (k === 0 || last) ? 'X' : '/') : r === 0 ? '–' : String(r); });
      c.fillStyle = '#151217'; c.fillRect(x, 1, W, 58); c.fillStyle = i === cur ? '#1a87ec' : '#ffc21a'; c.fillRect(x + 1.5, 2.5, W - 3, 16); T(i + 1, x + W / 2, 11, 12.5, W, i === cur ? '#fff' : '#151217');
      const m = last ? 3 : 2, b = (W - 3) / m; for (let k = 0; k < m; k++) { c.fillStyle = '#fbf7e2'; c.fillRect(x + 1.5 + k * b + (k ? 0.75 : 0), 20, b - (k ? 0.75 : 0), 17.5); const s = !last && t[0] === 'X' ? (k ? 'X' : '') : t[k]; if (s) T(s, x + 1.5 + (k + 0.5) * b, 29.6, n > 5 ? 11 : 13, b); }
      c.fillStyle = '#fbf7e2'; c.fillRect(x + 1.5, 39, W - 3, 18.5); if (f.total != null) T(f.total, x + W / 2, 49, n > 5 ? 12.5 : 15, W - 4);
    }
    c.restore();
  }
  destroy() { clearTimeout(this.wt); clearTimeout(this.zt); this.stage.destroy(); }
}
