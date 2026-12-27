import { LUDO_MODES, GOAL, LANE, ROLL_MS, HOP_MS, quad, mate, cellXY, ringXY, teamHome, moveMs } from '../shared/ludo.js';
import { Stage, COLORS, drawCap, fx, rr, lin, tint, planks, grain, Sparks } from '../ui.js';
const C = 23.2, OX = 6, TY = 408, X = (x) => OX + (x + 0.5) * C, ease = (u) => 1 - (1 - u) * (1 - u);
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.m = LUDO_MODES[x.mode]; this.n = x.names.length; this.stage = new Stage(x.box, 360, 456); this.sp = new Sparks(); this.t = 0; this.queue = []; this.face = 6;
    this.view = (4 - quad(this.n, this.seat)) % 4; // eigene Ecke liegt immer unten links
    this.apply(snap); if (snap.r) this.face = snap.r;
    this.stage.ondown = (p) => {
      if (this.down || !this.mine()) return;
      if (!this.r) { this.down = { id: p.id, die: Math.hypot(p.x - 180, p.y - TY) < 95 }; if (this.down.die) fx('tap'); return; }
      const s = this.near(p); this.down = { id: p.id, s }; if (s) fx('tick', 0.6);
    };
    this.stage.onmove = (p) => { const d = this.down; if (d?.id !== p.id || !this.r || !this.mine()) return; const s = this.near(p); if (s !== d.s) { d.s = s; if (s) fx('tick', 0.6); } };
    this.stage.onup = (p) => {
      const d = this.down; if (d?.id !== p.id) return; this.down = null;
      if (!this.mine()) return;
      if (!this.r) { if (d.die) { this.send({ k: 'roll' }); this.tumble = { t: 0, wait: true }; this.setTimer(0); } return; }
      const s = this.near(p); if (!s) { fx('oops', 0.13); this.status('Tipp auf einen Korken mit weißem Ring'); return; }
      this.send({ k: 'move', o: s.o, i: s.i }); this.queue.push({ k: 'move', p: this.seat, s, guess: true }); this.next();
    };
    this.stage.oncancel = () => { this.down = null; };
  }
  mine() { return this.turn === this.seat && !this.an && !this.tumble && !this.queue.length; }
  xy(o, s, i) { const [x, y] = cellXY((quad(this.n, o) + this.view) % 4, s, i); return [X(x), X(y)]; }
  // nächster beweglicher Korken, auch wenn man etwas danebentippt
  near(p) { let b = null, bd = 34; for (const s of this.opts) { const [x, y] = this.spot(s.o, s.i), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; b = s; } } return b; }
  apply(d) {
    this.pos = d.pos; this.turn = d.turn; this.r = d.r; this.opts = d.opts; this.out = d.out; this.setTurn(d.turn); this.setTimer(d.deadline); this.setScores(d.pos.map((_, p) => `${teamHome(this.m, d.pos, p)}/${this.m.need}`));
    const me = d.turn === this.seat, pal = this.m.team && !me && mate(this.m, this.seat) === d.turn;
    this.status(d.turn < 0 ? '' : me ? (d.r ? (d.opts.length === 1 ? '' : 'Welcher Korken soll ziehen?') : d.left ? `Du bist dran: ${d.left === 3 ? 'drei Versuche' : d.left === 2 ? 'noch zwei Versuche' : 'letzter Versuch'} für 6 oder 1` : 'Du bist dran: Tipp auf den Würfel') : `${this.names[d.turn]}${pal ? ' (dein Partner)' : ''} ist dran`);
  }
  on(d) {
    if (this.an?.d.guess && d.k === 'move' && d.p === this.seat) { this.an.d = d; return; }
    if (this.an?.d.guess) { this.an = null; }
    this.queue.push(d); if (!this.an && (!this.tumble || this.tumble.wait)) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'roll') { this.tumble = { t: this.tumble?.wait ? Math.min(this.tumble.t, 0.3) : 0, d, n: 0 }; this.setTurn(d.p); this.setTimer(0); if (d.p !== this.seat) this.status(`${this.names[d.p]} würfelt`); return; }
    this.tumble = null;
    if (d.k === 'move') { this.an = { d, s: d.s, t: 0, n: 0 }; this.setTimer(0); this.status(''); return; }
    if (d.k === 'out') { fx('oops', 0.4); this.apply(d); }
    this.next();
  }
  // Bildschirmort eines Korkens, mehrere auf einem Feld rücken zusammen
  spot(o, i) {
    const s = this.pos[o][i], [x, y] = this.xy(o, s, i); if (s < 0 || s === GOAL) return [x, y, s < 0 ? 12 : 7.5];
    const all = []; this.pos.forEach((a, q) => a.forEach((z, k) => { if (z >= 0 && z < GOAL) { const [u, v] = this.xy(q, z, k); if (Math.abs(u - x) + Math.abs(v - y) < 2) all.push(q * 4 + k); } }));
    if (all.length === 1) return [x, y, 10.5];
    const k = all.indexOf(o * 4 + i), w = k / all.length * 6.283 + 0.785; return [x + Math.cos(w) * 5.4, y + Math.sin(w) * 5.4, 7.8];
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt);
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 22 * this.shake, (Math.random() - 0.5) * 22 * this.shake);
    this.stage.layer('brett' + this.out.join(), (q) => this.board(q));
    if (this.turn >= 0 && !this.tumble?.d) { const [x, y] = this.yard(this.turn); c.strokeStyle = `rgba(255,255,255,${0.6 + 0.35 * Math.sin(this.t * 5)})`; c.lineWidth = 4; rr(c, x + 3, y + 3, C * 6 - 6, C * 6 - 6, 14); c.stroke(); }
    const can = this.mine() && this.r ? this.opts : [], hov = this.down?.s, a = this.an, list = [];
    this.pos.forEach((q, o) => { if (!this.m.team && this.out[o]) return; q.forEach((_, i) => { if (a && ((a.s.o === o && a.s.i === i) || a.s.hit.some(([p, k]) => p === o && k === i))) return; const [x, y, r] = this.spot(o, i); list.push({ x, y, r, o, i }); }); });
    list.sort((p, q) => p.y - q.y);
    for (const { x, y, r, o, i } of list) {
      const s = can.find((z) => z.o === o && this.pos[o][z.i] === this.pos[o][i]), up = s ? 2 + 2 * Math.abs(Math.sin(this.t * 5)) : 0;
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 1, y + 3, r, r * 0.9, 0, 0, 7); c.fill();
      drawCap(c, x, y - up, r + (s && s === hov ? 3 : 0), this.colors[o], this.letters[o]);
      if (s) { c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.beginPath(); c.arc(x, y - up, r + 3.5, 0, 7); c.stroke(); }
    }
    if (hov && can.includes(hov)) { const [x, y] = this.xy(hov.o, hov.to, hov.i); c.strokeStyle = hov.hit.length ? '#e2492f' : '#2a1f3d'; c.lineWidth = 3.5; c.setLineDash([5, 4]); c.beginPath(); c.arc(x, y, 13, 0, 7); c.stroke(); c.setLineDash([]); }
    if (a) this.hop(c, dt);
    this.die(c, dt); this.sp.draw(c, dt); c.restore();
    if (this.txt && (this.txt.t += dt) < 1.1) { const q = this.txt, z = Math.min(1, q.t * 7); c.save(); c.globalAlpha = Math.min(1, (1.1 - q.t) * 4); c.translate(180, 180); c.scale(z, z); c.font = '800 34px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = '#2a1f3d'; c.fillStyle = '#ffd23f'; c.strokeText(q.s, 0, 0, 340); c.fillText(q.s, 0, 0, 340); c.restore(); }
  }
  hop(c, dt) { // Feld für Feld hüpfen, danach fliegen Geschlagene nach Hause
    const a = this.an, { s } = a; a.t += dt * 1000 * (this.queue.length > 1 ? 2 : 1);
    const steps = s.from < 0 ? 1 : s.to - s.from, len = s.from < 0 ? HOP_MS * 2 : HOP_MS, k = Math.min(steps, Math.floor(a.t / len)), u = k >= steps ? 0 : (a.t - k * len) / len, at = (n) => this.xy(s.o, s.from < 0 ? (n ? 0 : -1) : s.from + n, s.i), [x0, y0] = at(k), [x1, y1] = at(Math.min(steps, k + 1));
    if (k > a.n) { a.n = k; if (k < steps) fx('tick', 0.3 + k * 0.1); else { fx('drop'); if (s.hit.length) { a.hit = a.t; fx('crash', 0.9); this.shake = 0.25; this.sp.add(x0, y0, 34, [COLORS[this.colors[s.hit[0][0]]], '#fff', '#ffd23f'], 190); this.txt = { t: 0, s: s.hit.some(([o]) => o === this.seat) ? 'Rausgeworfen!' : 'Geschlagen!' }; } if (s.to === GOAL) { fx('goal'); this.sp.add(x0, y0, 44, ['#ffd23f', '#fff', COLORS[this.colors[s.o]]], 200, { up: 60 }); this.txt = { t: 0, s: 'Im Ziel!' }; } } }
    for (const [o, i] of s.hit) { const v = a.hit === undefined ? 0 : ease(Math.min(1, (a.t - a.hit) / 420)), [p, q] = this.xy(o, this.pos[o][i], i), [e, f] = this.xy(o, -1, i); drawCap(c, p + (e - p) * v, q + (f - q) * v - Math.sin(v * Math.PI) * 50, 10.5, this.colors[o], this.letters[o], v * 9); }
    const z = Math.sin(u * Math.PI), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + 1, y + 4, 10, 8, 0, 0, 7); c.fill(); drawCap(c, x, y - z * 11, 11.5 + z * 2, this.colors[s.o], this.letters[s.o]);
    if (a.t < moveMs(s) || a.d.guess) { if (a.t > 5000) { this.an = null; } return; }
    this.an = null; this.apply(a.d); this.next();
  }
  die(c, dt) {
    const w = this.tumble, who = w?.d ? w.d.p : this.turn; let ang = 0, sq = 1, up = 0, x = 180;
    if (w) {
      w.t += dt; const L = ROLL_MS / 1000 - 0.15, u = Math.min(1, w.t / L);
      if (w.wait && w.t > 4) { this.tumble = null; } // keine Antwort: noch mal tippen lassen
      const n = Math.floor(w.t / (0.05 + 0.09 * u));
      if ((w.wait || u < 1) && n !== w.n) { w.n = n; this.face = 1 + ((this.face + 1 + Math.floor(Math.random() * 4)) % 6); fx('bounce', 0.4); }
      if (w.wait) { ang = w.t * 11; up = 14 + Math.sin(w.t * 16) * 8; } else if (u < 1) { ang = (1 - u) * 9; up = Math.abs(Math.cos(u * 7.8)) * 34 * (1 - u); x += Math.sin(u * 5) * 26 * (1 - u); }
      else {
        if (!w.land) { w.land = true; this.face = w.d.n; fx('clack', w.d.n === 6 ? 1 : 0.7); if (w.d.n === 6) this.sp.add(180, TY, 22, ['#ffd23f', '#fff'], 150); if (w.d.lost) this.txt = { t: 0, s: 'Dritte 6: Zug weg' }; else if (w.d.none) this.status(w.d.again ? `Keine 6 und keine 1, noch ${w.d.left === 1 ? 'ein Versuch' : w.d.left + ' Versuche'}` : `${w.d.p === this.seat ? 'Du kannst' : this.names[w.d.p] + ' kann'} mit der ${w.d.n} nicht ziehen${w.d.n === 6 ? ', würfelt aber noch mal'.replace('würfelt', w.d.p === this.seat ? 'würfelst' : 'würfelt') : ''}`); }
        sq = 1 + 0.18 * Math.max(0, 1 - (w.t - L) / 0.12);
        if (w.t > ROLL_MS / 1000 + (w.d.again ? 0.25 : w.d.none ? 0.6 : 0)) { const d = w.d; this.tumble = null; this.apply(d); this.next(); }
      }
    }
    const go = this.mine() && !this.r, press = this.down?.die ? 0.92 : 1, z = go ? 1 + 0.035 * Math.sin(this.t * 6) : 1, col = COLORS[this.colors[Math.max(0, who)]];
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, TY + 27, 27 * (1 - up / 130), 7, 0, 0, 7); c.fill();
    if (go) { c.strokeStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(this.t * 6)})`; c.lineWidth = 4; rr(c, x - 35, TY - 35, 70, 70, 18); c.stroke(); }
    c.save(); c.translate(x, TY - up); c.rotate(ang); c.scale(z * press * sq, z * press / sq);
    c.fillStyle = tint(col, -0.35); rr(c, -26, -23, 52, 52, 12); c.fill(); c.fillStyle = lin(c, -26, -26, 26, 26, '#fff', '#f3eefa', '#d6cce6'); rr(c, -26, -26, 52, 52, 12); c.fill(); c.strokeStyle = col; c.lineWidth = 3.5; c.stroke();
    for (const [p, q] of PIPS[this.face]) { c.fillStyle = this.face === 6 ? '#e2492f' : '#2a1f3d'; c.beginPath(); c.arc(p * 13.5, q * 13.5, 5, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(p * 13.5 - 1.4, q * 13.5 - 1.6, 1.5, 0, 7); c.fill(); }
    c.restore();
  }
  yard(o) { const q = (quad(this.n, o) + this.view) % 4; return [OX + (q === 0 || q === 1 ? 0 : 9) * C, OX + (q === 1 || q === 2 ? 0 : 9) * C]; }
  board(c) {
    const B = 15 * C, who = [null, null, null, null]; for (let o = 0; o < this.n; o++) if (this.m.team || !this.out[o]) who[(quad(this.n, o) + this.view) % 4] = o;
    const col = who.map((o) => (o === null ? '#b8a68f' : COLORS[this.colors[o]]));
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 18 * this.stage.k; c.shadowOffsetY = 7 * this.stage.k; c.fillStyle = '#7a4a2b'; rr(c, 0, 0, 360, B + OX * 2, 16); c.fill(); c.restore();
    c.save(); rr(c, 0, 0, 360, B + OX * 2, 16); c.clip(); planks(c, 0, 0, 360, B + OX * 2, 40, '#94603a', '#855230'); c.restore();
    c.fillStyle = '#f8efdd'; rr(c, OX, OX, B, B, 10); c.fill(); c.save(); c.clip(); grain(c, OX, OX, B, B, 1500, 'rgba(255,255,255,.5)', 'rgba(150,110,60,.12)', 1.8); c.restore();
    const cell = (x, y, f) => { const u = OX + x * C, v = OX + y * C; c.fillStyle = f; rr(c, u + 1.2, v + 1.2, C - 2.4, C - 2.4, 5); c.fill(); c.strokeStyle = 'rgba(70,40,20,.28)'; c.lineWidth = 1.2; c.stroke(); };
    for (let i = 0; i < 52; i++) { // ringXY dreht im Uhrzeigersinn, Ecke 0 ist unten links
      const [x, y] = ringXY(i), q = Math.floor(i / 13), st = i % 13 === 0; cell(x, y, st ? col[q] : '#fffdf7');
      if (st || (this.m.stars && i % 13 === 8)) { c.fillStyle = st ? 'rgba(255,255,255,.85)' : '#e0a92e'; c.beginPath(); for (let k = 0; k < 10; k++) { const w = k * 0.6283 - 1.5708, r = k % 2 ? 3.4 : 7.8; c.lineTo(X(x) + Math.cos(w) * r, X(y) + Math.sin(w) * r); } c.fill(); }
    }
    for (let q = 0; q < 4; q++) for (let s = LANE; s < GOAL; s++) { const [x, y] = cellXY(q, s, 0); cell(x, y, tint(col[q], 0.12)); }
    for (let q = 0; q < 4; q++) {
      const x = OX + (q < 2 ? 0 : 9) * C, y = OX + (q === 1 || q === 2 ? 0 : 9) * C, w = C * 6; c.fillStyle = lin(c, x, y, x + w, y + w, tint(col[q], 0.2), tint(col[q], -0.15)); rr(c, x + 2, y + 2, w - 4, w - 4, 15); c.fill();
      c.fillStyle = 'rgba(255,253,247,.92)'; rr(c, x + 17, y + 25, w - 34, w - 42, 13); c.fill();
      for (let i = 0; i < 4; i++) { const [a, b] = cellXY(q, -1, i); c.fillStyle = tint(col[q], 0.55); c.beginPath(); c.arc(X(a), X(b), 15, 0, 7); c.fill(); c.strokeStyle = tint(col[q], -0.1); c.lineWidth = 2; c.stroke(); }
      const o = who[q]; if (o !== null) { c.fillStyle = 'rgba(42,31,61,.62)'; rr(c, x + 10, y + 5, w - 20, 17, 8); c.fill(); c.fillStyle = '#fff'; c.font = '700 12px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((o === this.seat ? 'Du' : this.names[o]) + (this.m.team && o !== this.seat ? (mate(this.m, this.seat) === o ? ' · Partner' : ' · Gegner') : ''), x + w / 2, y + 14, w - 28); }
    }
    const m = OX + 7.5 * C, r = 1.5 * C, k = [[-1, 1], [-1, -1], [1, -1], [1, 1]]; // Zielecke je Farbe
    for (let q = 0; q < 4; q++) { c.fillStyle = lin(c, m - r, m - r, m + r, m + r, tint(col[q], 0.18), col[q]); c.beginPath(); c.moveTo(m, m); c.lineTo(m + k[q][0] * r, m + k[q][1] * r); const e = k[(q + 3) % 4]; c.lineTo(m + e[0] * r, m + e[1] * r); c.closePath(); c.fill(); c.strokeStyle = '#fffdf7'; c.lineWidth = 2.5; c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.08)'; rr(c, 110, TY - 42, 140, 86, 20); c.fill();
  }
  destroy() { this.stage.destroy(); }
}
