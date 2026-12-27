import { KW, KH, GOAL_W, DR, BR, MAX_V, DT, newShot, stepShot } from '../shared/kicker.js';
import { Pull, aimLine, meter, heat, Roller, PENTA, rolling, Stage, COLORS, inkOn, fx, rr, orb, lin, tint, Sparks } from '../ui.js';
import { FIGS, drawFig } from '../figs.js';
const PX = 12, PY = 48, PULL = 150, W = KW + PX * 2, H = KH + PY * 2, GL = (KW - GOAL_W) / 2;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, KW + PX * 2, KH + PY * 2);
    this.t = 0; this.sp = new Sparks(); this.queue = []; this.sk = [new Roller(PENTA), new Roller(PENTA.map(([a, b, c]) => [b, c, a]))]; this.flash = 0; this.shake = 0;
    this.trail = [[], []]; this.pucks = new Map(); this.view = snap.pos; this.apply(snap);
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
  apply(d) {
    // Angespielt: Der Korken läuft um den Ball herum, bis er dahinter steht
    this.slide = d.hold && this.sim ? { t: 0, a: this.view, d: d.hold.d, b: d.hold.b } : null;
    this.sel = d.hold ? d.hold.d : null; this.pos = d.pos; this.view = d.pos; this.turn = d.turn; this.ball2 = d.hold; this.passes = d.passes; this.setScores(d.score); this.setTurn(d.turn); this.setTimer(d.deadline);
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
    this.hold = 1.3; this.flash = 1.3; this.net = g; this.flashTxt = me ? 'Tor!' : 'Gegentor'; this.shake = 0.3; fx(me ? 'goal' : 'oops'); this.setScores(this.cur.score);
    this.sp.add(KW / 2, g === 0 ? 0 : KH, 60, ['#f5b82e', '#fff', COLORS[this.colors[g]]], 260, { life: 1.1, r: 4, g: 0 });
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
    this.stage.layer('feld', (q) => this.table(q));
    c.translate(PX, PY); if (this.seat) { c.translate(KW, KH); c.rotate(Math.PI); }
    const g = this.seat ? -1 : 1, up = (x, y, f) => { c.save(); c.translate(x, y); if (this.seat) c.rotate(Math.PI); f(); c.restore(); };
    const v = this.pick && this.aim(), act = this.mine(), opt = { pass: this.passes > 0, hold: this.ball2 }, held = !this.sim && this.ball2;
    if (this.flash > 0 && this.net !== undefined) { const y = this.net === 0 ? 0 : KH, q = c.createRadialGradient(KW / 2, y, 5, KW / 2, y, 150); q.addColorStop(0, `rgba(255,240,170,${0.8 * Math.min(1, this.flash)})`); q.addColorStop(1, 'rgba(255,240,170,0)'); c.fillStyle = q; c.fillRect(0, y - 150, KW, 300); }
    if (this.sim) for (let i = 10; i < view.length; i++) { const t = this.trail[i - 10]; t.push(view[i]); if (t.length > 14) t.shift(); }
    else this.trail = [[], []];
    this.trail.forEach((t) => { c.lineCap = 'round'; for (let k = 1; k < t.length; k++) { c.strokeStyle = `rgba(255,255,255,${k / t.length * 0.3})`; c.lineWidth = BR * 1.7 * k / t.length; c.beginPath(); c.moveTo(...t[k - 1]); c.lineTo(...t[k]); c.stroke(); } });
    if (act && !this.pick) for (let i = this.seat * 5; i < this.seat * 5 + 5; i++) { const [x, y] = view[i], sel = this.sel === i; c.strokeStyle = sel ? '#ffd23f' : `rgba(255,255,255,${0.5 + 0.3 * Math.sin(this.t * 5)})`; c.lineWidth = sel ? 4.5 : 3; c.beginPath(); c.arc(x, y, DR + (sel ? 6 + Math.sin(this.t * 6) : 4), 0, 7); c.stroke(); }
    else if (held && !act) { const [x, y] = view[held.d]; c.strokeStyle = '#ffd23f'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, DR + 6, 0, 7); c.stroke(); }
    if (v) this.preview(c, v, opt);
    view.forEach(([x, y], i) => {
      if (i >= 10) { c.fillStyle = 'rgba(0,25,12,.42)'; c.beginPath(); c.ellipse(x + g * 3, y + g * 6, BR, BR * 0.9, 0, 0, 7); c.fill(); up(x, y, () => this.ball(c, i)); return; }
      const sel = this.pick?.i === i, l = v && sel ? Math.hypot(v.vx, v.vy) : 0, k = l ? 6 / MAX_V : 0; // gespannt: Korken weicht etwas zurück
      c.fillStyle = 'rgba(0,25,12,.36)'; c.beginPath(); c.arc(x + g * 3, y + g * 7, DR + 1, 0, 7); c.fill();
      up(x - (k ? v.vx * k : 0), y - (k ? v.vy * k : 0), () => this.puck(c, i < 5 ? 0 : 1, sel));
    });
    this.sp.draw(c, dt); c.restore();
    if (this.pick && this.mine()) meter(c, 10, 3, W - 20, v ? Math.hypot(v.vx, v.vy) / MAX_V : null);
    if (this.txt && (this.txt.t += dt) < 0.9) { c.save(); c.globalAlpha = Math.min(1, 2 - this.txt.t * 2.2); c.font = '800 44px Bricolage, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 11; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#ffd23f'; c.strokeText(this.txt.s, PX + KW / 2, PY + KH / 2 - this.txt.t * 30); c.fillText(this.txt.s, PX + KW / 2, PY + KH / 2 - this.txt.t * 30); c.restore(); }
    if (this.flash > 0) { const z = Math.min(1, (1.3 - this.flash) * 6); c.save(); c.translate(PX + KW / 2, PY + KH / 2); c.scale(z, z); c.rotate(-0.07); c.font = '800 58px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#f5b82e'; c.strokeText(this.flashTxt, 0, 0); c.fillText(this.flashTxt, 0, 0); c.restore(); }
  }
  // Zielhilfe: hinten das Gummiband, vorne der Weg des Korkens bis zur ersten Berührung, danach gelb der Weg des Balls
  preview(c, v, opt) {
    const i = this.pick.i, s = newShot(this.view, i, v.vx, v.vy, opt), a = s.o[i], l = Math.hypot(v.vx, v.vy), p = l / MAX_V, ux = v.vx / l, uy = v.vy / l, x0 = a.x, y0 = a.y, lead = s.o.findIndex((o) => o.ball && (o.vx || o.vy)); // Ball liegt am Fuß
    c.lineCap = 'round'; for (const [q, z] of [['rgba(18,12,31,.4)', 11], ['rgba(255,255,255,.75)', 6]]) { c.strokeStyle = q; c.lineWidth = z; c.beginPath(); c.moveTo(x0 - ux * (DR + 2), y0 - uy * (DR + 2)); c.lineTo(x0 - ux * (DR + 4 + 46 * p), y0 - uy * (DR + 4 + 46 * p)); c.stroke(); }
    const own = [[x0 + ux * DR, y0 + uy * DR]], bl = s.o.map((o) => o.ball && [[o.x, o.y]]); let hit = lead >= 0 ? 1 : 0;
    for (let n = 0; n < 260 && !s.over && !s.stuck; n++) {
      stepShot(s);
      if (!hit) { if (Math.hypot(a.x - x0, a.y - y0) > DR) own.push([a.x, a.y]); if (s.hit > 0) { hit = n + 1; own.end = [a.x, a.y]; } }
      if (hit) { if (n - hit > 55) break; s.o.forEach((o, k) => { if (o.ball && (o.vx || o.vy)) bl[k].push([o.x, o.y]); }); }
    }
    if (lead < 0) { aimLine(c, own, heat(p), 4, !own.end); if (own.end) { c.strokeStyle = '#fff'; c.fillStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2.5; c.beginPath(); c.arc(own.end[0], own.end[1], DR, 0, 7); c.fill(); c.stroke(); } }
    bl.forEach((q) => { if (q && q.length > 3) aimLine(c, q, lead < 0 ? '#ffd23f' : heat(p), 4); });
    if (s.stuck) { const m = s.o[s.stuck.d]; c.strokeStyle = '#ffd23f'; c.lineWidth = 5; c.beginPath(); c.arc(m.x, m.y, DR + 7 + Math.sin(this.t * 9) * 1.5, 0, 7); c.stroke(); }
  }
  // Spielfigur: dicke Scheibe in Teamfarbe mit Gesicht, einmal gemalt und dann kopiert
  puck(c, p, sel) {
    const k = this.stage.k, key = p + '|' + k; let im = this.pucks.get(key);
    if (!im) {
      const col = COLORS[this.colors[p]], f = this.letters[p]; im = document.createElement('canvas'); im.width = im.height = Math.ceil(60 * k); const q = im.getContext('2d'); q.scale(k, k); q.translate(30, 28);
      const disc = (y, r, fill) => { q.fillStyle = fill; q.beginPath(); q.arc(0, y, r, 0, 7); q.fill(); };
      disc(4.5, DR, tint(col, -0.62)); disc(2.5, DR, tint(col, -0.45)); disc(0, DR, lin(q, -DR, -DR, DR, DR, tint(col, 0.35), col, tint(col, -0.25)));
      q.strokeStyle = '#fff'; q.lineWidth = 2.2; q.beginPath(); q.arc(0, 0, DR - 1.1, 0, 7); q.stroke(); disc(0, DR - 5.2, FIGS[f] ? lin(q, 0, -DR, 0, DR, tint(col, 0.62), tint(col, 0.3)) : tint(col, -0.08));
      if (FIGS[f]) { q.save(); q.scale(0.325, 0.325); drawFig(q, f); q.restore(); } else { q.fillStyle = inkOn(this.colors[p]); q.font = '800 17px Bricolage, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(f || '', 0, 1); }
      if (this.pucks.size > 6) this.pucks.clear(); this.pucks.set(key, im);
    }
    const z = sel ? 1.08 : 1; c.drawImage(im, -30 * z, -28 * z - (sel ? 2 : 0), 60 * z, 60 * z);
  }
  ball(c, i) {
    orb(c, 0, 0, BR, i > 10 ? '#ffb54a' : '#f4f6fa'); this.sk[i - 10].draw(c, 0, 0, BR, 0.33, '#2a1f3d'); c.strokeStyle = 'rgba(20,14,34,.55)'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, BR, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-3.5, -5, 3.4, 2, -0.6, 0, 7); c.fill();
  }
  // Stadion bei Flutlicht: Ränge, Werbebande, Tore mit Netz, gemähter Rasen, klare Linien
  table(c) {
    const k = this.stage.k, col = (p) => COLORS[this.colors[p]];
    let z = 5; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
    c.save(); rr(c, 0, 0, W, H, 20); c.clip(); c.fillStyle = lin(c, 0, 0, 0, H, '#1d2748', '#10162c', '#1d2748'); c.fillRect(0, 0, W, H);
    for (const [y0, p] of [[0, 1 - this.seat], [H - 24, this.seat]]) for (let row = 0; row < 3; row++) for (let x = 5 + (row % 2) * 4; x < W; x += 8.5) { // Publikum in Vereinsfarben
      const y = y0 + 4 + row * 8 + rnd() * 1.5, q = rnd(); c.fillStyle = tint(q < 0.62 ? col(p) : q < 0.8 ? '#f4f6fa' : '#39466f', -0.32); c.beginPath(); c.arc(x, y + 3.4, 3.5, Math.PI, 0); c.fill(); c.fillStyle = tint(['#e8b48c', '#b97a50', '#f1cda9'][Math.floor(rnd() * 3)], -0.25); c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); }
    for (const [y0, p] of [[PY - 21, 1 - this.seat], [KH + PY + 5, this.seat]]) for (const [x, w] of [[PX, GL - 8], [PX + GL + GOAL_W + 8, GL - 8]]) { // Werbebande
      c.fillStyle = lin(c, 0, y0, 0, y0 + 16, tint(col(p), -0.1), tint(col(p), -0.45)); rr(c, x, y0, w, 16, 3); c.fill(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.stroke(); c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '800 11px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('LOGGIA', x + w / 2, y0 + 8.5); }
    c.restore(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 2; rr(c, 1, 1, W - 2, H - 2, 19); c.stroke();
    c.translate(PX, PY);
    c.fillStyle = lin(c, 0, 0, KW, 0, '#fbfcff', '#cfd6e6', '#fbfcff'); rr(c, -6, -6, KW + 12, KH + 12, 8); c.fill(); // weiße Bande
    for (const [y, p] of [[-26, 1 - this.seat], [KH, this.seat]]) { // Tore
      const o = y < 0 ? -26 : KH + 26, i = y < 0 ? 0 : KH; c.fillStyle = lin(c, 0, o, 0, i, '#0a1020', '#24502f'); c.fillRect(GL, y, GOAL_W, 26);
      c.save(); c.beginPath(); c.rect(GL, y, GOAL_W, 26); c.clip(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 0.9; for (let x = -28; x < GOAL_W + 28; x += 7) { c.beginPath(); c.moveTo(GL + x, y); c.lineTo(GL + x + 26, y + 26); c.moveTo(GL + x + 26, y); c.lineTo(GL + x, y + 26); c.stroke(); } c.restore();
      c.lineJoin = 'round'; for (const [q, w] of [['rgba(0,0,0,.45)', 8], [col(p), 5.5], [tint(col(p), 0.45), 1.8]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(GL, i); c.lineTo(GL, o); c.lineTo(GL + GOAL_W, o); c.lineTo(GL + GOAL_W, i); c.stroke(); }
    }
    c.save(); c.beginPath(); c.rect(0, 0, KW, KH); c.clip(); const S = KH / 12;
    for (let y = 0; y < 12; y++) { c.fillStyle = y % 2 ? '#38a055' : '#43b363'; c.fillRect(0, y * S, KW, S + 1); }
    c.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < KW; x += KW / 4) c.fillRect(x, 0, KW / 8, KH);
    c.lineCap = 'round'; c.lineWidth = 0.8; for (let n = 0; n < 2600; n++) { const x = rnd() * KW, y = rnd() * KH; c.strokeStyle = n % 2 ? 'rgba(210,255,190,.13)' : 'rgba(0,60,25,.17)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd() * 2 - 1, y - 2 - rnd() * 2.5); c.stroke(); }
    c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.93)'; c.lineWidth = 3; c.lineCap = 'butt'; c.strokeRect(5, 5, KW - 10, KH - 10); c.beginPath(); c.moveTo(5, KH / 2); c.lineTo(KW - 5, KH / 2); c.stroke(); c.beginPath(); c.arc(KW / 2, KH / 2, 52, 0, 7); c.stroke(); c.beginPath(); c.arc(KW / 2, KH / 2, 4.5, 0, 7); c.fill();
    for (const [x, y, w] of [[5, 5, 0], [KW - 5, 5, 1.571], [KW - 5, KH - 5, 3.142], [5, KH - 5, 4.712]]) { c.beginPath(); c.arc(x, y, 14, w, w + 1.571); c.stroke(); }
    for (const q of [0, 1]) { c.strokeRect(KW / 2 - 102, q ? KH - 91 : 5, 204, 86); c.strokeRect(KW / 2 - 70, q ? KH - 41 : 5, 140, 36); const y = q ? KH - 91 : 91; c.beginPath(); c.arc(KW / 2, y, 28, q ? Math.PI : 0, q ? Math.PI * 2 : Math.PI); c.stroke(); c.beginPath(); c.arc(KW / 2, q ? KH - 64 : 64, 3, 0, 7); c.fill(); }
    let g = c.createRadialGradient(KW / 2, KH / 2, 90, KW / 2, KH / 2, 350); g.addColorStop(0, 'rgba(255,255,220,.13)'); g.addColorStop(0.5, 'rgba(255,255,220,0)'); g.addColorStop(1, 'rgba(0,25,20,.36)'); c.fillStyle = g; c.fillRect(0, 0, KW, KH);
    for (const [x, y] of [[0, 0], [KW, 0], [0, KH], [KW, KH]]) { g = c.createRadialGradient(x, y, 2, x, y, 190); g.addColorStop(0, 'rgba(255,252,225,.34)'); g.addColorStop(1, 'rgba(255,252,225,0)'); c.fillStyle = g; c.fillRect(0, 0, KW, KH); }
    c.shadowColor = 'rgba(0,30,15,.75)'; c.shadowBlur = 9 * k; c.shadowOffsetY = 3 * k; c.strokeStyle = '#e8ecf5'; c.lineWidth = 4; c.beginPath(); for (const y of [-2, KH + 2]) { c.moveTo(-4, y); c.lineTo(GL, y); c.moveTo(GL + GOAL_W, y); c.lineTo(KW + 4, y); } for (const x of [-2, KW + 2]) { c.moveTo(x, -4); c.lineTo(x, KH + 4); } c.stroke(); c.restore();
    for (const x of [GL, GL + GOAL_W]) for (const y of [0, KH]) { c.fillStyle = 'rgba(0,20,10,.45)'; c.beginPath(); c.arc(x + 2, y + 4, 6, 0, 7); c.fill(); orb(c, x, y, 5.5, '#ffffff'); c.strokeStyle = 'rgba(20,14,34,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.stroke(); }
  }
  destroy() { clearTimeout(this.gt); this.stage.destroy(); }
}
