import { KORB_MODES, SEK, TICKS, DT, WARTE, BR, RR, ZR, BRETT, korb, punkte, newBall, stepBall } from '../shared/korb.js';
import { Stage, Roller, Sparks, fx, h, swipe, flick, rr, lin, orb, stamp, shout } from '../ui.js';
// Bildschirm: Höhe mindestens 760 Einheiten, der Ball liegt immer gleich weit über dem unteren Rand. k = Maßstab in der Tiefe z, am Ring genau 1.
let W = 360, H = 760, CX = 180, Y0 = 325; const AUGE = 260, K = (z) => 900 / (600 + z), P = (x, y, z) => { const k = K(z); return [CX + x * k, Y0 + (AUGE - y) * k, k]; };
const ENDE = SEK * 1000 * TICKS, ORANGE = '#f0701c', zufall = (i) => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
// Nähte des Balls als Punkte auf der Kugel: zwei Kreise und zwei gebogene Linien
const NAHT = 26, NAEHTE = [0, 1, 2, 3].flatMap((n) => Array.from({ length: NAHT }, (_, i) => { const w = i / NAHT * 2 * Math.PI, s = Math.sin(w), c = Math.cos(w); if (n < 2) return n ? [s, 0.001, c] : [0.001, s, c]; const x = (n === 2 ? 1 : -1) * (0.42 + 0.34 * s * s), q = Math.sqrt(1 - x * x); return [x, s * q, c * q]; }));
const TEXT = ['Der Korb steht still', 'Der Korb fährt hin und her', 'Jetzt auch hoch und runter', 'Alles etwas schneller', 'Volles Tempo!'];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.runden = KORB_MODES[x.mode].runden; this.t = 0; this.sp = new Sparks(); this.netz = { t: 9, v: 0, x: 0 }; this.hand = this.roller(); this.balls = [];
    this.stage = new Stage(x.box, W, H, (w, hh) => { H = Math.max(760, 360 * hh / w); W = H * w / hh; CX = W / 2; Y0 = H - 435; return [W, H]; });
    this.sw = swipe(this.stage, { can: () => this.dran() && this.tick() < ENDE && !this.soll, weak: () => this.status('Zu zaghaft: wisch schwungvoll nach oben'),
      go: ({ slope, speed }) => { this.soll = { a: Math.round(Math.max(-0.9, Math.min(0.9, slope)) * 1000), p: Math.round(1000 * flick(speed)) }; this.los(); } });
    this.zug(snap); this.stage.fit();
  }
  roller() { return new Roller(NAEHTE.map((q) => [...q])); }
  dran() { return this.turn === this.seat && !this.fertig; }
  // Schritte seit Zugbeginn. Zuschauer sehen alles eine Viertelsekunde später, dann passen Ball und Korb trotz Netz genau zusammen.
  real() { return (this.now() - this.start) * TICKS - (this.turn === this.seat ? 0 : 60); }
  tick() { return Math.floor(this.vt ?? this.real()); }
  clock(dt) { const z = this.real(); if (this.vt === undefined || Math.abs(z - this.vt) > 120) this.vt = z; else { this.vt += dt * 1000 * TICKS; this.vt += (z - this.vt) * Math.min(1, dt * 3); } }
  zug(s) { // neuer Zug oder Wiedereinstieg
    const neu = this.start !== s.start || this.turn !== s.turn; this.pts = [...s.pts]; this.out = s.out; this.turn = s.turn; this.runde = s.runde; this.start = s.start; this.fertig = s.turn < 0; this.setScores(this.pts); this.setTurn(s.turn); this.setTimer(s.deadline);
    if (!neu) return;
    this.vt = undefined; this.balls = []; this.swish = null; this.letzter = -WARTE * 9; this.soll = null; this.zaehl = null; this.sek = 6; this.serie = 0; this.zu = false;
    if (this.fertig) { this.status('Schluss!'); return; }
    this.setMid(h('small', {}, 'RUNDE'), `${s.runde + 1}/${this.runden}`); this.sage();
  }
  sage() { this.status(`Runde ${this.runde + 1} von ${this.runden}. ${this.turn === this.seat ? (this.names.length > 1 ? 'Du bist dran: ' : '') + 'Nach oben zum Korb wischen' : `${this.names[this.turn]} wirft`}`); }
  on(d) {
    if (d.k === 'zug') this.zug(d);
    else if (d.k === 'out') { this.out[d.p] = true; }
    else if (d.k === 'wurf' && d.p !== this.seat && d.p === this.turn) this.wirf(d.d);
  }
  los() { // Wurf ausführen, sobald der nächste Ball da ist
    const t = this.tick(); if (!this.soll) return;
    if (!this.dran() || t >= ENDE) { this.soll = null; return; }
    if (t < 0 || t < this.letzter + WARTE) return;
    const d = { ...this.soll, t }; this.soll = null; this.send({ k: 'wurf', ...d }); this.wirf(d); // sofort werfen, der Server rechnet gleich mit
  }
  wirf(d) { this.letzter = d.t; this.status(''); // freie Sicht auf den Ball
    this.balls.push({ b: newBall(d, this.runde), ro: this.hand, alt: null, weg: 0 }); this.hand = this.roller(); if (this.turn !== this.seat) fx('throw', 0.4); }
  treffer(q) {
    const eigen = this.turn === this.seat, h0 = korb(this.runde, this.tick()), [x, y] = P(h0.x, h0.y, ZR), glatt = !q.b.traf;
    this.pts[this.turn] += punkte(q.b.traf); this.serie++; this.setScores(this.pts); if (glatt) fx('swish', eigen ? 1 : 0.6); else { fx('korb', 0.7); if (eigen) fx('sink'); }
    this.pop = { t: 0, s: `+${punkte(q.b.traf)}` }; if (glatt) this.swish = { t: 0 }; this.netz = { t: 0, v: glatt ? 1 : 0.7, x: Math.max(-1, Math.min(1, q.b.vx / 200)) };
    this.sp.add(x, y + 26, glatt ? 34 : 9, glatt ? ['#7cc0ff', '#fff', '#ffd97a', '#2a9bff'] : ['#ffb13d', '#fff', '#ffd97a'], glatt ? 230 : 130, { up: glatt ? 90 : 50, r: glatt ? 3.2 : 2.6 });
    if (this.tick() > ENDE) { this.ruf = { t: 0, s: 'BUZZER!' }; fx('goal'); } else if (this.serie >= 3 && this.serie % 3 === 0) { this.ruf = { t: 0, s: `${this.serie} IN FOLGE!` }; if (eigen) fx('goal'); }
  }
  lauf(q, tick, dt) {
    const { b } = q; let guard = 260;
    while (!b.over && b.t + b.n < tick && guard--) {
      stepBall(b);
      if (b.ring > 40) { fx('ring', b.ring / 650); const [x, y] = P(b.x, b.y - BR, b.z); if (b.ring > 200) this.sp.add(x, y, 4, ['#fff', '#8fc0ff'], 90, { r: 1.8, life: 0.3 }); this.wackel = Math.max(this.wackel || 0, Math.min(1, b.ring / 600)); }
      if (b.brett > 40) { fx('brett', b.brett / 600); this.wackel = Math.max(this.wackel || 0, Math.min(1, b.brett / 500)); }
      if (b.boden > 60) fx('dribbel', b.boden / 1400 * (b.huepf > 1 ? 0.6 : 1));
      if (b.drin === b.n) { q.gut = true; this.treffer(q); }
      if (b.huepf === 1 && !q.gut && !q.daneben) { q.daneben = true; this.serie = 0; }
    }
    const f = b.over ? 0 : Math.max(0, Math.min(1, this.vt - b.t - b.n)) * DT, p = [b.x + b.vx * f, b.y + b.vy * f, b.z + b.vz * f];
    q.p = p; q.ro.roll(b.vx * dt * 0.5, (b.huepf ? 1 : -1) * (b.netz ? 60 : 330) * dt, BR); // Rückwärtsdrall im Flug
    if (b.over || b.huepf > 1) q.weg += dt * 3;
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.clock(dt); const T = this.vt, tick = Math.floor(T); this.los();
    for (const q of this.balls) this.lauf(q, tick, dt);
    this.balls = this.balls.filter((q) => q.weg < 1);
    this.stage.layer('platz', (q) => this.platz(q));
    const k0 = korb(this.runde, T); this.netz.t += dt; this.wackel = Math.max(0, (this.wackel || 0) - dt * 3.2);
    this.staender(c, k0);
    const hinten = this.balls.filter((q) => q.p[2] > BRETT.z), vorn = this.balls.filter((q) => q.p[2] <= ZR - RR || (q.b.huepf && q.p[2] < ZR)), mitte = this.balls.filter((q) => !hinten.includes(q) && !vorn.includes(q));
    for (const q of this.balls) this.schatten(c, q.p, 1 - q.weg);
    hinten.forEach((q) => this.ball(c, q)); this.brett(c, k0); if (this.swish) this.glanz(c, k0, dt); this.ring(c, k0, false); mitte.forEach((q) => this.ball(c, q)); this.ring(c, k0, true);
    vorn.sort((a, b) => b.p[2] - a.p[2]).forEach((q) => this.ball(c, q));
    const da = !this.fertig && T < ENDE ? Math.min(1, (T - this.letzter - WARTE * 0.35) / (WARTE * 0.6)) : 0;
    if (da > 0) { // nächster Ball rollt von unten herein
      const u = 1 - (1 - da) * (1 - da), y = BR - 130 * (1 - u); if (da < 1) this.hand.roll(0, -260 * dt, 42); this.schatten(c, [0, BR, 0], u); this.ball(c, { p: [0, y, 0], ro: this.hand, weg: 0 });
      if (this.dran() && !this.sw.on && T > 0 && this.t - (this.ruhe ||= this.t) > 1.2) { c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; for (let q = 0; q < 3; q++) { c.globalAlpha = 0.2 + 0.6 * Math.max(0, Math.sin(this.t * 4 - q)); const yy = H - 152 - q * 24; c.beginPath(); c.moveTo(CX - 12, yy + 6); c.lineTo(CX, yy - 6); c.lineTo(CX + 12, yy + 6); c.stroke(); } c.globalAlpha = 1; }
    }
    if (this.pop) { this.pop.t += dt; const u = this.pop.t / 0.9; if (u >= 1) this.pop = null; else { const [x, y] = P(k0.x + 74, k0.y + 4 + 62 * u, ZR); c.save(); c.globalAlpha = Math.min(1, (1 - u) * 2.5); c.translate(Math.min(W - 40, x), y); const z = u < 0.15 ? 0.5 + u * 4.2 : 1.13 - Math.min(0.13, (u - 0.15)); c.scale(z, z); c.font = `800 ${this.pop.s === '+2' ? 54 : 40}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = 'rgba(90,35,5,.55)'; c.strokeText(this.pop.s, 0, 0); c.fillStyle = this.pop.s === '+2' ? '#ffe04a' : '#ffb63a'; c.fillText(this.pop.s, 0, 0); c.restore(); } }
    if (this.sw.on || this.letzter > T - 300) this.ruhe = 0;
    this.sw.draw(c); if (this.dran()) this.sw.meter(c, W - 24, H - 270, 140);
    this.sp.draw(c, dt); if (this.swish) { const [x, y] = P(k0.x, k0.y, ZR); shout(c, 'SWISH!', Math.max(105, Math.min(W - 105, x)), y + 112, this.swish.t, 0.95, 'blau', 50); } this.ansage(c, T);
    if (this.ruf) { this.ruf.t += dt; shout(c, this.ruf.s, CX, H - 300, this.ruf.t, 1.1, 'feuer', 52); }
    // Die letzten fünf Sekunden ticken
    const rest = Math.ceil((ENDE - T) / 240); if (!this.fertig && rest <= 5 && rest > 0 && rest < this.sek) { this.sek = rest; fx('tick', 0.4 + (5 - rest) * 0.12); }
    if (!this.fertig && T >= ENDE && !this.zu) { this.zu = true; fx('stamp'); this.status('Zeit um!'); }
  }
  ansage(c, T) { // Runde, dann 3, 2, 1, los
    if (this.fertig || T > 130) return; const ms = T / TICKS, z = ms > -1800 ? (ms < 0 ? String(Math.ceil(-ms / 600)) : 'LOS!') : 'r';
    if (z !== this.zaehl) { this.zaehl = z; this.zt = this.t; if (z === 'LOS!') fx('goal', 0.6); else if (z !== 'r') fx('tick', 0.5); }
    const t = this.t - this.zt, y = H - 290;
    if (z === 'r') { shout(c, `RUNDE ${this.runde + 1}`, CX, y, t, 9, 'feuer', 62); const s = this.names.length > 1 ? `${this.turn === this.seat ? 'Du bist' : this.names[this.turn] + ' ist'} dran` : ''; c.textAlign = 'center'; c.textBaseline = 'middle'; [[TEXT[this.runde], 18, 58], [s, 16, 84]].forEach(([q, g, d]) => { if (!q) return; c.font = `700 ${g}px Bricolage, sans-serif`; const w = c.measureText(q).width + 26; c.fillStyle = 'rgba(27,20,48,.78)'; rr(c, CX - w / 2, y + d - 13, w, 26, 13); c.fill(); c.fillStyle = '#fff'; c.fillText(q, CX, y + d + 1); }); }
    else shout(c, z, CX, y, t, z === 'LOS!' ? 0.55 : 0.6, 'feuer', z === 'LOS!' ? 74 : 92);
  }
  glanz(c, k0, dt) { // Swish: Strahlen und Lichtringe um den Korb
    const s = this.swish; s.t += dt; const u = s.t / 0.95; if (u >= 1) { this.swish = null; return; }
    const [x, y] = P(k0.x, k0.y, ZR), a = Math.min(1, u * 9) * (1 - u) * (1 - u), g = c.createRadialGradient(x, y, 6, x, y, 130); c.save(); c.globalCompositeOperation = 'lighter';
    g.addColorStop(0, `rgba(150,205,255,${0.85 * a})`); g.addColorStop(1, 'rgba(60,130,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 130, 0, 7); c.fill();
    for (let i = 0; i < 12; i++) { const w = i * Math.PI / 6 + this.t * 0.9, l = 74 + 66 * Math.min(1, u * 3) - (i % 2) * 26; c.fillStyle = `rgba(190,225,255,${0.42 * a})`; c.beginPath(); c.moveTo(x + Math.cos(w) * 20, y + Math.sin(w) * 20); c.lineTo(x + Math.cos(w - 0.09) * l, y + Math.sin(w - 0.09) * l); c.lineTo(x + Math.cos(w + 0.09) * l, y + Math.sin(w + 0.09) * l); c.fill(); }
    for (const d of [0, 0.16]) { const v = Math.min(1, Math.max(0, (u - d) * 1.9)); if (v <= 0 || v >= 1) continue; const e = 1 - (1 - v) * (1 - v); c.strokeStyle = `rgba(200,230,255,${0.9 * (1 - v)})`; c.lineWidth = 7 * (1 - v) + 1; c.beginPath(); c.ellipse(x, y, RR + 74 * e, 12 + 30 * e, 0, 0, 7); c.stroke(); }
    c.restore();
  }
  // ---------- Zeichnen ----------
  schatten(c, [x, y, z], a) { const [sx, sy, k] = P(x, 0, Math.min(z, 470)), u = Math.max(0.25, 1 - y / 700); c.fillStyle = `rgba(15,8,25,${0.42 * a * u})`; c.beginPath(); c.ellipse(sx, sy, BR * k * (0.7 + 0.4 * u), BR * k * 0.26, 0, 0, 7); c.fill(); }
  ball(c, q) {
    const [x, y, k] = P(...q.p), r = BR * k; c.save(); c.globalAlpha = Math.max(0, 1 - q.weg);
    stamp(c, 'basketball', x, y, r * 2.1, r * 2.1, (g) => { g.scale(r, r); orb(g, 0, 0, 1, ORANGE); for (let i = 0; i < 130; i++) { const w = i * 2.4, d = Math.sqrt(i / 130) * 0.95; g.fillStyle = i % 2 ? 'rgba(110,35,0,.16)' : 'rgba(255,205,140,.14)'; g.beginPath(); g.arc(Math.cos(w) * d, Math.sin(w) * d, 0.028, 0, 7); g.fill(); } });
    c.strokeStyle = '#4a1c0b'; c.lineWidth = Math.max(1.4, r * 0.062); c.lineCap = 'round'; c.beginPath();
    for (let n = 0; n < 4; n++) for (let i = 0; i < NAHT; i++) { const a = q.ro.p[n * NAHT + i], b = q.ro.p[n * NAHT + (i + 1) % NAHT]; if (a[2] > -0.02 && b[2] > -0.02) { c.moveTo(x + a[0] * r * 0.985, y + a[1] * r * 0.985); c.lineTo(x + b[0] * r * 0.985, y + b[1] * r * 0.985); } }
    c.stroke(); c.fillStyle = 'rgba(255,255,255,.34)'; c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.5, r * 0.26, r * 0.14, -0.65, 0, 7); c.fill(); c.restore();
  }
  staender(c, q) { // Rohr und Rollwagen, fahren mit dem Korb mit
    const z = ZR + 66, [x, unten, k] = P(q.x, 0, z), oben = P(0, q.y + 40, z)[1], b = 19 * k;
    c.fillStyle = 'rgba(15,8,25,.35)'; c.beginPath(); c.ellipse(x, unten + 13, 74, 8, 0, 0, 7); c.fill();
    c.fillStyle = lin(c, x - b, 0, x + b, 0, '#3a3643', '#8d8798', '#6a6475', '#45404f', '#2a2632'); c.fillRect(x - b, oben, b * 2, unten - oben - 6);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x - b, oben, b * 2, 70); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x - b * 0.55, oben, b * 0.3, unten - oben - 8);
    stamp(c, 'wagen', x, unten - 2, 150, 44, (g) => { for (const s of [-1, 1]) { g.fillStyle = '#17151d'; g.beginPath(); g.arc(s * 46, 9, 9, 0, 7); g.fill(); g.fillStyle = '#8d8798'; g.beginPath(); g.arc(s * 46, 9, 4.2, 0, 7); g.fill(); } g.fillStyle = lin(g, 0, -18, 0, 12, '#6b6577', '#3b3745', '#211e29'); g.beginPath(); g.moveTo(-24, -20); g.lineTo(24, -20); g.quadraticCurveTo(34, -6, 70, -2); g.lineTo(70, 9); g.lineTo(-70, 9); g.lineTo(-70, -2); g.quadraticCurveTo(-34, -6, -24, -20); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-69, -1); g.quadraticCurveTo(-34, -5, -23, -19); g.stroke(); });
  }
  brett(c, q) { // Holzbrett: creme mit rotem Rahmen
    const [x, y, k] = P(q.x, q.y + BRETT.cy, BRETT.z), w = BRETT.w * 2 * k, hh = BRETT.h * 2 * k; c.save(); c.translate(x, y + hh / 2); c.rotate(Math.sin(this.t * 48) * 0.012 * this.wackel); c.translate(0, -hh / 2);
    stamp(c, 'korbbrett', 0, 3, w + 12, hh + 16, (g) => {
      g.fillStyle = 'rgba(20,8,20,.35)'; rr(g, -w / 2 + 1, -hh / 2 + 4, w, hh, 5); g.fill(); g.fillStyle = '#8e2524'; rr(g, -w / 2, -hh / 2, w, hh, 5); g.fill(); g.fillStyle = lin(g, 0, -hh / 2, 0, hh / 2, '#d94c46', '#c23a37'); rr(g, -w / 2, -hh / 2 - 2, w, hh, 5); g.fill();
      const a = 9, W0 = w - a * 2, H0 = hh - a * 2; g.save(); rr(g, -W0 / 2, -H0 / 2 - 2, W0, H0, 2); g.clip(); g.fillStyle = '#f3edd9'; g.fillRect(-w / 2, -hh / 2 - 3, w, hh);
      for (let i = 0; i < 4; i++) { const yy = -H0 / 2 - 2 + i * H0 / 4; g.fillStyle = ['#f8f3e3', '#efe7d0', '#f5efdc', '#ebe2c9'][i]; g.fillRect(-w / 2, yy, w, H0 / 4); g.fillStyle = 'rgba(120,90,50,.35)'; g.fillRect(-w / 2, yy, w, 1.1); for (let n = 0; n < 5; n++) { g.fillStyle = 'rgba(140,105,60,.16)'; g.fillRect(-W0 / 2 + zufall(i * 9 + n) * W0, yy + 4 + zufall(i + n * 7) * 18, 16 + zufall(n + i * 3) * 38, 1); } }
      g.fillStyle = lin(g, 0, -hh / 2, 0, hh / 2, 'rgba(255,255,255,.35)', 'rgba(255,255,255,0)', 'rgba(90,50,60,.22)'); g.fillRect(-w / 2, -hh / 2 - 3, w, hh); g.restore();
      g.strokeStyle = 'rgba(80,20,20,.35)'; g.lineWidth = 9; g.strokeRect(-43, -30 + 1.5, 86, 62); g.strokeStyle = '#d2453f'; g.lineWidth = 7; g.strokeRect(-43, -30, 86, 62);
      for (const [a1, b1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.fillStyle = '#6e1b1b'; g.beginPath(); g.arc(a1 * (w / 2 - 5), b1 * (hh / 2 - 5) - 2, 1.8, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(40,20,40,.16)'; g.beginPath(); g.ellipse(4, hh / 2 - 22, 40, 7, 0, 0, 7); g.fill();
    }); c.restore();
  }
  ring(c, q, vorn) { // Netz und blauer Ring; die hintere Hälfte liegt hinter dem Ball, die vordere davor
    const [x, y] = P(q.x, q.y, ZR), yv = P(0, q.y, ZR - RR)[1], yh = P(0, q.y, ZR + RR)[1], ry = Math.max(1.2, Math.abs(yv - yh) / 2), dir = yv < yh ? 1 : -1, n = this.netz, e = Math.exp(-n.t * 5) * n.v, len = 60 * (1 - 0.42 * e * Math.sin(Math.min(1, n.t * 5.5) * Math.PI * 1.5)), bauch = 9 * Math.exp(-Math.pow((n.t - 0.09) * 14, 2)) * n.v, schwung = e * Math.sin(n.t * 17) * 9 * (n.x || 0.5) - q.vx * 0.035;
    const pkt = (u, v) => { const w = 46 - 21 * Math.sqrt(v) * (1 - 0.18 * v) + bauch * Math.sin(v * 3); return [x + u * w + schwung * v * v, y + (vorn ? -dir : dir) * ry * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - v) + v * len + (1 - u * u) * 3 * v]; };
    const N = 8, R = 4; c.lineCap = c.lineJoin = 'round'; const maschen = () => { c.beginPath(); for (const s of [-1, 1]) for (let i = -R; i <= N + R; i++) { let an = false; for (let j = 0; j <= R; j++) { const u = (i + s * j * 0.5 + (vorn ? 0 : 0.5)) / N * 2 - 1; if (u < -1.001 || u > 1.001) { an = false; continue; } const [a, b] = pkt(Math.sin(u * Math.PI / 2), j / R); if (an) c.lineTo(a, b); else c.moveTo(a, b); an = true; } } for (let k = 0; k < 9; k++) { const [a, b] = pkt(k / 4 - 1, 1); if (k) c.lineTo(a, b); else c.moveTo(a, b); } };
    maschen(); if (vorn) { c.strokeStyle = 'rgba(60,40,70,.35)'; c.lineWidth = 4; c.stroke(); } c.strokeStyle = vorn ? '#fff' : 'rgba(215,210,225,.55)'; c.lineWidth = vorn ? 2.3 : 1.7; c.stroke();
    const bogen = (br, col, dy = 0) => { c.strokeStyle = col; c.lineWidth = br; c.beginPath(); c.ellipse(x, y + dy, RR + 1, ry, 0, vorn === (dir > 0) ? Math.PI : 0, vorn === (dir > 0) ? Math.PI * 2 : Math.PI); c.stroke(); };
    if (!vorn) { c.fillStyle = '#16409a'; rr(c, x - 13, y - 5, 26, 13, 3); c.fill(); bogen(6.5, '#17439f'); } else { bogen(8, '#143b8f', 1.2); bogen(6.4, '#2a6df0'); bogen(1.8, 'rgba(190,215,255,.75)', -1.7); }
  }
  platz(c) { // Abend auf dem Bolzplatz: Hochhäuser, Ziegelmauer, Büsche, Gras und der graue Platz mit weißen Linien
    const boden = Y0 + AUGE * K(480), mauer = boden - 196;
    c.fillStyle = lin(c, 0, 0, 0, mauer + 40, '#2b2749', '#4e4273', '#80659a', '#b8879f'); c.fillRect(0, 0, W, H);
    const haus = (x, y, w, f, s, an) => { c.fillStyle = f; c.fillRect(x, y, w, boden - y); c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x + w * 0.72, y, w * 0.28, boden - y); c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(x, y, w, 3); for (let i = 0; i * 13 + 14 < w; i++) for (let j = 0; y + 12 + j * 19 < mauer; j++) { const z = zufall(s + i * 13 + j * 7); c.fillStyle = z > an ? (z > 0.95 ? '#ffd68a' : '#d9a56c') : 'rgba(20,14,38,.42)'; c.fillRect(x + 6 + i * 13, y + 10 + j * 19, 7, 11); } };
    for (let i = 0; i * 58 < W + 58; i++) haus(i * 58 - 22, mauer - 190 - zufall(i + 3) * 150, 50, '#5c4f80', i * 31, 0.93);
    for (let i = 0; i * 96 < W + 96; i++) haus(i * 96 - 40 + zufall(i) * 14, mauer - 90 - zufall(i + 11) * 150, 74, i % 2 ? '#3d3560' : '#453b69', i * 57 + 5, 0.86);
    c.fillStyle = '#30294c'; for (const x of [CX - 128, CX + 140]) { c.fillRect(x, mauer - 252, 3, 60); c.fillRect(x - 9, mauer - 240, 21, 2.5); c.fillRect(x - 6, mauer - 230, 15, 2.5); }
    // Ziegelmauer
    c.fillStyle = '#3e1c25'; c.fillRect(0, mauer, W, boden - mauer); const farben = ['#8a4238', '#94493b', '#7e3b36', '#9d5140', '#86403a'];
    for (let r = 0; r * 21 < boden - mauer; r++) for (let i = -1; i * 48 < W; i++) { const x = i * 48 + (r % 2 ? 24 : 0), y = mauer + r * 21 + 1.5, f = farben[Math.floor(zufall(r * 37 + i * 11) * 5)]; c.fillStyle = f; rr(c, x + 1.5, y, 45, 18, 3); c.fill(); c.fillStyle = 'rgba(255,190,150,.17)'; rr(c, x + 3.5, y + 1.4, 40, 3, 1.5); c.fill(); c.fillStyle = 'rgba(30,5,20,.2)'; rr(c, x + 3, y + 14, 42, 3.4, 1.5); c.fill(); if (zufall(r * 5 + i * 3) > 0.8) { c.strokeStyle = 'rgba(40,10,20,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 14, y + 1); c.lineTo(x + 18, y + 8); c.lineTo(x + 16, y + 13); c.stroke(); } }
    c.fillStyle = '#a8604c'; rr(c, -4, mauer - 9, W + 8, 13, 3); c.fill(); c.fillStyle = 'rgba(255,215,180,.3)'; c.fillRect(0, mauer - 8, W, 3); c.fillStyle = 'rgba(30,5,20,.35)'; c.fillRect(0, mauer + 4, W, 4);
    c.save(); c.globalAlpha = 0.4; c.translate(CX - 116, mauer + 74); c.rotate(-0.09); c.font = '800 31px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 7; c.strokeStyle = '#2b1540'; c.strokeText('LOGGIA', 0, 0); c.fillStyle = '#ffcf4a'; c.fillText('LOGGIA', 0, 0); c.restore();
    c.save(); c.globalAlpha = 0.3; c.translate(CX + 126, mauer + 120); c.rotate(0.08); c.font = '800 22px Bricolage, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#d9f0ff'; c.fillText('WIEHBERG', 0, 0); c.restore();
    c.fillStyle = lin(c, 0, mauer, 0, boden, 'rgba(60,25,80,.38)', 'rgba(60,25,80,.05)', 'rgba(25,8,35,.42)'); c.fillRect(0, mauer, W, boden - mauer);
    // Büsche rechts, Palmblatt links
    const busch = (bx, by, g, s) => { for (let i = 0; i < 46; i++) { const w = zufall(s + i) * 6.283, d = Math.sqrt(zufall(s + i * 3)) * g, u = i / 46; c.fillStyle = ['#24493a', '#2f6042', '#43803f', '#66a544', '#8cc653'][Math.min(4, Math.floor(u * 5.2))]; c.beginPath(); c.ellipse(bx + Math.cos(w) * d * 1.35 - u * 8, by + Math.sin(w) * d * 0.72 - u * 13, g * 0.27 * (1.15 - u * 0.65), g * 0.21 * (1.15 - u * 0.65), w, 0, 7); c.fill(); } };
    busch(W - 14, mauer - 8, 66, 9); busch(W - 66, mauer - 1, 38, 71); busch(4, mauer + 6, 34, 131);
    for (const [a, l] of [[-0.55, 118], [-0.12, 104], [0.3, 88]]) { c.save(); c.translate(-14, mauer - 24); c.rotate(a); for (let i = 0; i < 15; i++) { const u = i / 15, L = 34 * Math.sin((u * 0.86 + 0.14) * Math.PI); for (const s of [-1, 1]) { c.fillStyle = s < 0 ? '#4f9048' : '#2f6b41'; c.beginPath(); c.moveTo(u * l, u * u * 34); c.quadraticCurveTo(u * l + 13, u * u * 34 + s * L * 0.55, u * l + 21, u * u * 34 + s * L); c.quadraticCurveTo(u * l + 5, u * u * 34 + s * L * 0.5, u * l - 5, u * u * 34); c.fill(); } } c.restore(); }
    // Platz
    c.fillStyle = lin(c, 0, boden, 0, H, '#6d6581', '#80779a', '#6a6184', '#4e4666'); c.fillRect(0, boden, W, H - boden);
    const flaeche = (f, ...p) => { c.fillStyle = f; c.beginPath(); for (const [x, z] of p) c.lineTo(...P(x, 0, z)); c.closePath(); c.fill(); };
    flaeche('#5d5478', [-104, 440], [104, 440], [150, -110], [-150, -110]); for (const s of [-1, 1]) flaeche('#e9e4ee', [s * 104, 440], [s * 113, 440], [s * 161, -110], [s * 150, -110]);
    flaeche('#e9e4ee', [-900, 440], [900, 440], [900, 424], [-900, 424]); c.strokeStyle = '#e9e4ee'; c.lineWidth = 4.5; { const [x, y] = P(0, 0, 40), w = 118; c.beginPath(); c.ellipse(x, y, w * 1.4, w * 0.42, 0, Math.PI, 0); c.stroke(); }
    for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(20,10,35,.13)'; c.fillRect(zufall(i) * W, boden + zufall(i + 500) * (H - boden), 2 + zufall(i + 9) * 3, 1.3); }
    c.strokeStyle = 'rgba(30,18,50,.35)'; c.lineWidth = 1.3; for (const [x, y] of [[CX - 150, boden + 80], [CX + 118, boden + 126]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 16, y + 6); c.lineTo(x + 25, y + 3); c.lineTo(x + 44, y + 13); c.stroke(); }
    const licht = c.createRadialGradient(CX, H - 150, 20, CX, H - 150, 230); licht.addColorStop(0, 'rgba(255,225,200,.2)'); licht.addColorStop(1, 'rgba(255,225,200,0)'); c.fillStyle = licht; c.fillRect(0, boden, W, H - boden);
    // Gras am Mauerfuß
    c.fillStyle = '#2f5c36'; c.fillRect(0, boden - 9, W, 11); for (let i = 0; i < W * 1.5; i++) { const x = zufall(i + 77) * W, g = 9 + zufall(i + 5) * 17 + (Math.abs(x - CX) > 120 ? zufall(i + 8) * 24 : 0), n = (zufall(i + 2) - 0.5) * 15; c.fillStyle = ['#2f6a38', '#3f8540', '#57a045', '#7cbf4e', '#a0d65c'][Math.floor(zufall(i + 31) * 5)]; c.beginPath(); c.moveTo(x - 2.2, boden + 2); c.quadraticCurveTo(x + n * 0.3, boden - g * 0.6, x + n, boden - g); c.quadraticCurveTo(x + n * 0.4 + 2, boden - g * 0.5, x + 2.4, boden + 2); c.fill(); }
    c.fillStyle = lin(c, 0, 0, 0, 116, 'rgba(20,12,40,.6)', 'rgba(20,12,40,0)'); c.fillRect(0, 0, W, 116); // Kopfzeile bleibt lesbar
  }
  destroy() { this.stage.destroy(); }
}
