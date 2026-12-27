import { LUDO_MODES, GOAL, LANE, Q,  ROLL_MS, HOP_MS, quad, mate, cellXY, ringXY, teamHome, moveMs } from '../shared/ludo.js';
import { Stage, COLORS, piece, dice, star, shout, fx, rr, tint, Sparks } from '../ui.js';
const C = 31, OX = 9.5, TY = 408, R1 = 11.5, X = (x) => OX + (x + 0.5) * C, ease = (u) => 1 - (1 - u) * (1 - u);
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
      const s = this.near(p); if (!s) { fx('oops', 0.13); this.status('Tipp auf eine Figur mit blauem Ring'); return; }
      this.send({ k: 'move', o: s.o, i: s.i }); this.queue.push({ k: 'move', p: this.seat, s, guess: true }); this.next();
    };
    this.stage.oncancel = () => { this.down = null; };
  }
  mine() { return this.turn === this.seat && !this.an && !this.tumble && !this.queue.length; }
  xy(o, s, i) { const [x, y] = cellXY((quad(this.n, o) + this.view) % 4, s, i); return [X(x), X(y)]; }
  // nächster bewegliche Figur, auch wenn man etwas danebentippt
  near(p) { let b = null, bd = 34; for (const s of this.opts) { const [x, y] = this.spot(s.o, s.i), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; b = s; } } return b; }
  apply(d) {
    this.pos = d.pos; this.turn = d.turn; this.r = d.r; this.opts = d.opts; this.out = d.out; this.setTurn(d.turn); this.setTimer(d.deadline); this.setScores(d.pos.map((_, p) => `${teamHome(this.m, d.pos, p)}/${this.m.need}`));
    const me = d.turn === this.seat, pal = this.m.team && !me && mate(this.m, this.seat) === d.turn;
    this.status(d.turn < 0 ? '' : me ? (d.r ? (d.opts.length === 1 ? '' : 'Welche Figur soll ziehen?') : d.left ? `Du bist dran: ${d.left === 3 ? 'drei Versuche' : d.left === 2 ? 'noch zwei Versuche' : 'letzter Versuch'} für 6 oder 1` : 'Du bist dran: Tipp auf den Würfel') : `${this.names[d.turn]}${pal ? ' (dein Partner)' : ''} ist dran`);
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
  // Bildschirmort einer Figur
  spot(o, i) { const s = this.pos[o][i]; return [...this.xy(o, s, i), s === GOAL ? 10 : R1]; }
  mark(o) { return o === this.seat ? '✓' : ''; } // eigene Figuren tragen einen Haken
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt);
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 22 * this.shake, (Math.random() - 0.5) * 22 * this.shake);
    this.stage.layer('brett' + this.out.join(), (q) => this.board(q));
    if (this.turn >= 0 && !this.tumble?.d) { const [x, y] = this.yard(this.turn); c.strokeStyle = `rgba(255,255,255,${0.55 + 0.4 * Math.sin(this.t * 5)})`; c.lineWidth = 3.5; c.strokeRect(x + 5, y + 5, C * 4 - 10, C * 4 - 10); }
    const can = this.mine() && this.r ? this.opts : [], hov = this.down?.s || (can.length === 1 ? can[0] : null), a = this.an, list = [];
    if (hov && can.includes(hov)) { // blaue Punkte zeigen den Weg
      const col = COLORS[this.colors[this.seat]]; for (let k = hov.from < 0 ? 0 : hov.from + 1; k <= hov.to; k++) { const [x, y] = this.xy(hov.o, k, hov.i), e = k === hov.to; c.fillStyle = k >= LANE ? '#fff' : col; c.beginPath(); c.arc(x, y, e ? 5 : 2.8, 0, 7); c.fill(); if (e) { c.strokeStyle = hov.hit.length ? '#e2492f' : c.fillStyle; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 11 + Math.sin(this.t * 7), 0, 7); c.stroke(); } }
    }
    this.pos.forEach((q, o) => { if (!this.m.team && this.out[o]) return; let gone = 0; q.forEach((s, i) => { if (a && ((a.s.o === o && a.s.i === i) || a.s.hit.some(([p, k]) => p === o && k === i))) return; if (s === GOAL && gone++) return; const [x, y, r] = this.spot(o, i); list.push({ x, y, r, o, i }); }); });
    list.sort((p, q) => p.y - q.y);
    for (const { x, y, r, o, i } of list) {
      const s = can.find((z) => z.o === o && this.pos[o][z.i] === this.pos[o][i]), up = s ? 3 * Math.abs(Math.sin(this.t * 5)) : 0;
      if (s) { c.fillStyle = 'rgba(26,135,236,.28)'; c.strokeStyle = '#1a87ec'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 1, r + 4 + (s === hov ? 1.5 : 0), 0, 7); c.fill(); c.stroke(); }
      piece(c, x, y - up, r + (s && s === this.down?.s ? 2 : 0), this.colors[o], this.mark(o));
    }
    this.pos.forEach((q, o) => { const n = q.filter((s) => s === GOAL).length; if (!n || (!this.m.team && this.out[o])) return; const [x, y] = this.xy(o, GOAL, 0); c.fillStyle = '#1b1a20'; c.beginPath(); c.arc(x + 10, y - 11, 7.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.font = '800 11px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x + 10, y - 10.5); });
    if (a) this.hop(c, dt);
    this.die(c, dt); this.sp.draw(c, dt); c.restore();
    if (this.txt) { this.txt.t += dt; shout(c, this.txt.s, 180, 180, this.txt.t, 1.2, 'feuer', 44); }
  }
  hop(c, dt) { // Feld für Feld hüpfen, danach fliegen Geschlagene nach Hause
    const a = this.an, { s } = a; a.t += dt * 1000 * (this.queue.length > 1 ? 2 : 1);
    const steps = s.from < 0 ? 1 : s.to - s.from, len = s.from < 0 ? HOP_MS * 2 : HOP_MS, k = Math.min(steps, Math.floor(a.t / len)), u = k >= steps ? 0 : (a.t - k * len) / len, at = (n) => this.xy(s.o, s.from < 0 ? (n ? 0 : -1) : s.from + n, s.i), [x0, y0] = at(k), [x1, y1] = at(Math.min(steps, k + 1));
    if (k > a.n) { a.n = k; if (k < steps) fx('tick', 0.3 + k * 0.1); else { fx('drop'); if (s.hit.length) { a.hit = a.t; fx('crash', 0.9); this.shake = 0.25; this.sp.add(x0, y0, 34, [COLORS[this.colors[s.hit[0][0]]], '#fff', '#ffd23f'], 190); this.txt = { t: 0, s: s.hit.some(([o]) => o === this.seat) ? 'Rausgeworfen!' : 'Geschlagen!' }; } if (s.to === GOAL) { fx('goal'); this.sp.add(x0, y0, 44, ['#ffd23f', '#fff', COLORS[this.colors[s.o]]], 200, { up: 60 }); this.txt = { t: 0, s: 'Im Ziel!' }; } } }
    for (const [o, i] of s.hit) { const v = a.hit === undefined ? 0 : ease(Math.min(1, (a.t - a.hit) / 420)), [p, q] = this.xy(o, this.pos[o][i], i), [e, f] = this.xy(o, -1, i); piece(c, p + (e - p) * v, q + (f - q) * v - Math.sin(v * Math.PI) * 50, R1, this.colors[o], this.mark(o)); }
    const z = Math.sin(u * Math.PI), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + 1, y + 4, 11, 8, 0, 0, 7); c.fill(); piece(c, x, y - z * 13, R1 + 1 + z * 2, this.colors[s.o], this.mark(s.o));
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
    if (go) { c.strokeStyle = '#1a87ec'; c.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 6); c.lineWidth = 4.5; rr(c, x - 37, TY - 36, 74, 74, 22); c.stroke(); c.globalAlpha = 1; }
    c.save(); c.translate(x, TY - up); c.rotate(ang); c.scale(z * press * sq, z * press / sq); dice(c, this.face, 27, col === COLORS.sGelb ? '#e0a800' : col); c.restore();
  }
  yard(o) { const q = (quad(this.n, o) + this.view) % 4; return [OX + (q < 2 ? 0 : 7) * C, OX + (q === 1 || q === 2 ? 0 : 7) * C]; }
  board(c) {
    const B = 11 * C, who = [null, null, null, null]; for (let o = 0; o < this.n; o++) if (this.m.team || !this.out[o]) who[(quad(this.n, o) + this.view) % 4] = o;
    const frei = ['sRot', 'sGruen', 'sGelb', 'sBlau'].filter((k) => !this.colors.slice(0, this.n).includes(k)), base = who.map((o) => COLORS[o === null ? frei.shift() || 'sRot' : this.colors[o]]), col = base.map((k, q) => (who[q] === null ? tint(k, 0.55) : k));
    c.fillStyle = '#fff'; rr(c, 0, 0, 360, B + OX * 2, 6); c.fill();
    const cell = (x, y, f) => { const u = OX + x * C, v = OX + y * C; if (f) { c.fillStyle = f; c.fillRect(u, v, C, C); } else { c.strokeStyle = '#dcdfe3'; c.lineWidth = 1; c.strokeRect(u + 0.5, v + 0.5, C - 1, C - 1); } };
    const dir = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4 * Q; i++) { // ringXY dreht im Uhrzeigersinn, Ecke 0 ist unten links
      const [x, y] = ringXY(i), q = Math.floor(i / Q), k = i % Q; cell(x, y, k ? null : col[q]); const px = X(x), py = X(y);
      if (k === 5 && this.m.stars) { star(c, px, py + 1, 9.5); c.strokeStyle = '#c3c8cf'; c.lineWidth = 1.5; c.lineJoin = 'round'; c.stroke(); }
      if (k === 7) { const o = (q + 1) % 4, [dx, dy] = dir[o]; c.save(); c.translate(px, py); c.rotate(Math.atan2(dy, dx)); c.beginPath(); for (const [a, b] of [[-9, -3.4], [1, -3.4], [1, -8], [9.5, 0], [1, 8], [1, 3.4], [-9, 3.4]]) c.lineTo(a, b); c.closePath(); c.strokeStyle = col[o]; c.lineWidth = 1.9; c.lineJoin = 'round'; c.stroke(); c.restore(); } // hier biegt jede Farbe ins Ziel ab
    }
    for (let q = 0; q < 4; q++) for (let s = LANE; s < GOAL; s++) { const [x, y] = cellXY(q, s, 0); cell(x, y, col[q]); }
    for (let q = 0; q < 4; q++) {
      const x = OX + (q < 2 ? 0 : 7) * C, y = OX + (q === 1 || q === 2 ? 0 : 7) * C, w = C * 4; c.fillStyle = col[q]; c.fillRect(x, y, w, w);
      c.fillStyle = tint(col[q], -0.14); rr(c, x + C * 0.58, y + C * 0.58, C * 2.84, C * 2.84, 4); c.fill();
      for (let i = 0; i < 4; i++) { const [a, b] = cellXY(q, -1, i); c.fillStyle = tint(col[q], -0.36); c.beginPath(); c.arc(X(a), X(b), 15.5, 0, 7); c.fill(); }
      const o = who[q]; if (o !== null) { c.fillStyle = '#fff'; c.font = '700 11.5px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((o === this.seat ? 'Du' : this.names[o]) + (this.m.team && o !== this.seat ? (mate(this.m, this.seat) === o ? ' · Partner' : ' · Gegner') : ''), x + w / 2, y + (q === 1 || q === 2 ? 10 : w - 8), w - 12); }
    }
    const m = OX + 5.5 * C, r = 1.5 * C, k = [[-1, 1], [-1, -1], [1, -1], [1, 1]]; // Zielecke je Farbe
    for (let q = 0; q < 4; q++) { c.fillStyle = col[q]; c.beginPath(); c.moveTo(m, m); c.lineTo(m + k[q][0] * r, m + k[q][1] * r); const e = k[(q + 3) % 4]; c.lineTo(m + e[0] * r, m + e[1] * r); c.closePath(); c.fill(); }
  }
  destroy() { this.stage.destroy(); }
}
