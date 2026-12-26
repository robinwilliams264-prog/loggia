import { HAUS_MODES, BOARD, GROUP_COLORS, CARDS, N, HOP, DIE_MS, JAIL_AT, SALARY, BAIL, FLOOR, BONUS, PUB, groupOf, hasSet, rent, rentAt, net, canBuild, sellPrice, canSwap, mine, evMs, usd } from '../shared/haus.js';
import { Stage, COLORS, INK, fx, rr, lin, tint, grain, Sparks, h } from '../ui.js';
import { drawFig } from '../figs.js';
const W = 360, HH = 490, K = 54, TW = (W - 2 * K) / 6, SH = (HH - 2 * K) / 6, CX = W / 2, DY = 262, ease = (u) => 1 - (1 - u) ** 3, cl = (v) => Math.max(0, Math.min(1, v));
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
// Start ist unten rechts, es geht im Uhrzeigersinn: [x, y, Breite, Höhe]
const cellAt = (i) => { const s = Math.floor(i / 7), o = i % 7; if (!o) return [[W - K, HH - K], [0, HH - K], [0, 0], [W - K, 0]][s].concat(K, K); return s === 0 ? [W - K - o * TW, HH - K, TW, K] : s === 1 ? [0, HH - K - o * SH, K, SH] : s === 2 ? [K + (o - 1) * TW, 0, TW, K] : [W - K, K + (o - 1) * SH, K, SH]; };
const mid = (i) => { const [x, y, w, q] = cellAt(i); return [x + w / 2, y + q / 2]; };
const dark = (i) => (BOARD[i].g === 1 || BOARD[i].g === 5 ? INK : '#fff');
const fcol = (i) => (BOARD[i].t === 'amt' ? '#6b5f80' : GROUP_COLORS[BOARD[i].g]);
const txt = (c, s, x, y, size, col = INK, wgt = 700, al = 'center', max) => { c.font = `${wgt} ${size}px Bricolage, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y, max); };
function icon(c, kind, x, y, s, col = INK) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20); c.fillStyle = c.strokeStyle = col; c.lineWidth = 2.4; c.lineCap = c.lineJoin = 'round'; c.beginPath();
  if (kind === 'zug') { c.roundRect(-8, -9, 16, 15, 4); c.fill(); c.fillStyle = '#ffe9a8'; c.fillRect(-5, -6, 10, 5); c.beginPath(); c.arc(-4, 3, 1.5, 0, 7); c.arc(4, 3, 1.5, 0, 7); c.fill(); c.beginPath(); c.moveTo(-5, 7); c.lineTo(-8, 10); c.moveTo(5, 7); c.lineTo(8, 10); c.stroke(); }
  else if (kind === 'schiff') { c.moveTo(-10, 1); c.lineTo(10, 1); c.lineTo(6, 8); c.lineTo(-6, 8); c.closePath(); c.fill(); c.fillRect(-5, -5, 10, 5); c.fillRect(0, -10, 3.5, 5); }
  else if (kind === 'strom') { c.moveTo(3, -10); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-3, 10); c.lineTo(7, -3); c.lineTo(1, -3); c.closePath(); c.fill(); }
  else { c.moveTo(0, -10); c.quadraticCurveTo(2.4, -8, 2, -3); c.lineTo(10, 3); c.lineTo(10, 5.5); c.lineTo(2, 3); c.lineTo(1.5, 7); c.lineTo(4, 9.5); c.lineTo(-4, 9.5); c.lineTo(-1.5, 7); c.lineTo(-2, 3); c.lineTo(-10, 5.5); c.lineTo(-10, 3); c.lineTo(-2, -3); c.quadraticCurveTo(-2.4, -8, 0, -10); c.fill(); }
  c.restore();
}
const house = (c, x, y, s, big) => { c.fillStyle = big ? '#ffd23f' : '#fff'; c.strokeStyle = INK; c.lineWidth = 1.3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - s, y); c.lineTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x + s * 0.72, y); c.lineTo(x + s * 0.72, y + s * 0.85); c.lineTo(x - s * 0.72, y + s * 0.85); c.lineTo(x - s * 0.72, y); c.closePath(); c.fill(); c.stroke(); };
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.m = HAUS_MODES[x.mode]; this.stage = new Stage(x.box, W, HH); this.sp = new Sparks(); this.t = 0; this.queue = []; this.fl = []; this.face = 6; this.sel = -1; this.shake = 0;
    this.cash = [...snap.cash]; this.nets = snap.cash.map((_, p) => net(snap, p));
    this.stage.ondown = (p) => { this.dn = p.id; if (this.can('roll') && this.sel < 0 && Math.hypot(p.x - CX, p.y - DY) < 48) { this.press = true; fx('tap'); } };
    this.stage.onup = (p) => {
      if (this.dn !== p.id) return; const was = this.press; this.press = false; this.dn = null;
      if (was) { if (Math.hypot(p.x - CX, p.y - DY) < 60) this.roll(); return; }
      const i = this.hit(p); if (i >= 0 && BOARD[i].price) { this.sel = i === this.sel ? -1 : i; fx('tick', 0.5); } else if (this.sel >= 0) { this.sel = -1; fx('tick', 0.2); }
      this.ui();
    };
    this.stage.oncancel = () => { this.press = false; };
    this.apply(snap);
  }
  hit(p) { for (let i = 0; i < N; i++) { const [x, y, w, q] = cellAt(i); if (p.x >= x - 3 && p.x < x + w + 3 && p.y >= y - 3 && p.y < y + q + 3) return i; } return -1; }
  can(ph) { return !this.an && !this.tw && !this.queue.length && this.v.ph === ph && (ph === 'bids' ? this.v.bids?.[this.seat] === -2 : this.v.turn === this.seat); }
  apply(d) {
    const was = this.v; this.v = d; this.setTurn(d.ph === 'ende' ? -1 : d.turn); this.setTimer(d.deadline);
    if (!was || was.ph !== d.ph || was.turn !== d.turn) { this.sel = -1; if (d.ph === 'roll' && d.turn === this.seat && was) fx('sink', 0.6); }
    this.ui();
  }
  roll() { this.send({ k: 'roll' }); this.tw = { t: 0 }; this.sel = -1; this.setTimer(0); this.ui(); }
  on(d) { this.queue.push(d); if (!this.an) this.next(); }
  next() {
    const d = this.queue.shift(); if (!d) { this.ui(); return; }
    if (d.k === 'ph') { this.apply(d); this.next(); return; }
    this.an = { d, t: d.k === 'roll' && this.tw ? Math.min(this.tw.t, 0.35) : 0, n: 0 }; if (d.k === 'roll') this.tw = null; this.setTimer(0); this.sel = -1; this.ui(); this.begin(d);
    if (!evMs(d)) { this.apply(d); this.an = null; this.next(); }
  }
  float(s, x, y, col = '#fff') { this.fl.push({ s, x, y, col, t: 0 }); }
  row(p) { return [K + 24, K + 42 + p * 27]; }
  begin(d) { // Ton und Effekt zu Beginn eines Ereignisses
    const me = d.p === this.seat, nm = me ? 'Du' : this.names[d.p], [x, y] = d.i !== undefined ? mid(d.i) : mid(this.v.at[d.p] ?? 0);
    if (d.k === 'rent') { this.status(me ? `Du zahlst ${usd(d.c)} Miete an ${this.names[d.to]}` : d.to === this.seat ? `${nm} zahlt dir ${usd(d.c)} Miete` : `${nm} zahlt ${this.names[d.to]} ${usd(d.c)} Miete`); if (d.to === this.seat) fx('coin'); else fx(me ? 'oops' : 'tap', 0.5); if (d.c >= 300) this.shake = 0.3; this.float('−' + usd(d.c), x, y - 14, '#ff9a86'); }
    else if (d.k === 'buy') { fx('stamp'); this.sp.add(x, y, 22, [COLORS[this.colors[d.p]], '#fff'], 130); this.status(`${nm} ${me ? 'hast' : 'hat'} ${BOARD[d.i].name} gekauft`); if (hasSet(d, d.i)) { this.big = { t: 0, s: 'Ganze Farbe!' }; fx('goal'); } }
    else if (d.k === 'build') { fx('clack', 0.9); this.sp.add(x, y, 16, ['#ffd23f', '#fff'], 120); }
    else if (d.k === 'sell') { fx('coin'); this.float('+' + usd(d.c), x, y - 14, '#8ff0b0'); }
    else if (d.k === 'cash') this.float(usd(d.c), x, y - 14, d.c < 0 ? '#ff9a86' : '#8ff0b0');
    else if (d.k === 'card') { fx('throw', 0.7); }
    else if (d.k === 'jail') { this.big = { t: 0, s: 'Ab ins Gefängnis!' }; fx('oops', 0.7); this.shake = 0.25; }
    else if (d.k === 'sit') this.status(d.left ? `${nm} sitzt noch ${d.left} ${d.left === 1 ? 'Runde' : 'Runden'}` : `${nm} ${me ? 'bist' : 'ist'} nächste Runde frei`);
    else if (d.k === 'nodeal') this.status('Niemand wollte tauschen');
    else if (d.k === 'deal') { fx('goal'); this.big = { t: 0, s: 'Getauscht!' }; for (const q of [d.a, d.b]) { const [a, b] = mid(q); this.sp.add(a, b, 24, ['#ffd23f', '#fff'], 150); } this.status(`${BOARD[d.a].kurz} gegen ${BOARD[d.b].kurz}, je ${usd(BONUS)} dazu`); }
    else if (d.k === 'out') { fx('crash', 0.9); this.shake = 0.35; this.big = { t: 0, s: me ? 'Du bist pleite!' : `${nm} ist pleite!` }; }
    else if (d.k === 'roll' && !me) this.status(`${nm} würfelt`);
  }
  // Knöpfe und Hinweise unter dem Brett
  ui() {
    const v = this.v, me = this.seat, i = this.sel, own = i >= 0 && v.own[i] === me, B = [], add = (l, f, cls = '', dis = false) => B.push(h('button', { class: cls, disabled: dis, onclick: () => { fx('tap'); f(); } }, l)), S = (d) => () => { this.send(d); this.setTimer(0); for (const b of B) b.disabled = true; }, f = BOARD[i];
    if (!v) return;
    if (this.can('roll') || this.can('debt')) {
      const debt = v.ph === 'debt', p = sellPrice(v, me, i);
      if (own) {
        if (!debt && f.t === 'stadt') add(h('span', {}, 'Haus bauen', h('small', {}, usd(f.house))), S({ k: 'build', i }), 'on', !canBuild(v, me, i));
        add(h('span', {}, v.h[i] ? 'Haus verkaufen' : 'Verkaufen', h('small', {}, p ? '+' + usd(p) : 'erst Häuser weg')), S({ k: 'sell', i }), debt ? 'on' : '', !p); add('Zurück', () => { this.sel = -1; this.ui(); });
        this.status(f.t === 'amt' ? 'Je mehr Stadtwerke du hast, desto mehr Miete' : v.h[i] >= 3 ? 'Mehr als 3 Häuser gehen nicht' : !hasSet(v, i) ? 'Bauen geht erst mit der ganzen Farbe' : v.cash[me] < f.house ? 'Dafür reicht dein Geld nicht' : 'Mehr Häuser, mehr Miete');
      } else if (debt) this.status(`Du bist ${usd(FLOOR - v.cash[me])} zu tief im Minus. Tipp auf Besitz, um ihn zu verkaufen.`);
      else { add('Würfeln', () => this.roll(), 'on'); const b = v.own.some((_, k) => canBuild(v, me, k)); this.status(b ? 'Du kannst bauen: Tipp auf ein leuchtendes Feld' : 'Du bist dran'); }
    } else if (this.can('buy')) { const k = v.at[me]; add(h('span', {}, 'Kaufen', h('small', {}, usd(BOARD[k].price))), S({ k: 'buy', on: true }), 'on'); add('Nicht kaufen', S({ k: 'buy', on: false })); this.status(`${BOARD[k].name} ist noch frei`); }
    else if (this.can('jail')) { add(h('span', {}, 'Freikaufen', h('small', {}, usd(BAIL))), S({ k: 'bail', on: true }), 'on'); add('Absitzen', S({ k: 'bail', on: false })); this.status(`Noch ${v.jail[me]} ${v.jail[me] === 1 ? 'Runde' : 'Runden'}. Freikaufen: nächste Runde wieder frei.`); }
    else if (this.can('offer')) { const ok = own && canSwap(v, i); if (ok) add(`${f.kurz} anbieten`, S({ k: 'offer', i }), 'on'); add('Nichts tauschen', S({ k: 'offer', i: -1 })); this.status(ok ? `Klappt der Tausch, bekommt ihr beide ${usd(BONUS)}` : 'Flohmarkt: Tipp auf ein Feld, das du tauschen willst'); }
    else if (this.can('bids')) { const ok = own && canSwap(v, i); if (ok) add(`${f.kurz} bieten`, S({ k: 'bid', i }), 'on'); add('Ablehnen', S({ k: 'bid', i: -1 })); this.status(`${this.names[v.turn]} bietet ${BOARD[v.item].kurz}. ${ok ? `Dafür gibst du ${f.kurz}.` : 'Tipp auf dein Gegenangebot.'}`); }
    else if (this.can('pick')) { v.bids.forEach((b, o) => { if (b >= 0) add(h('span', {}, BOARD[b].kurz, h('small', {}, 'von ' + this.names[o])), S({ k: 'pick', i: o }), 'on'); }); add('Keins', S({ k: 'pick', i: -1 })); this.status(`Was nimmst du für ${BOARD[v.item].name}?`); }
    else if (!this.an && !this.tw && !this.queue.length) this.status(v.ph === 'ende' ? '' : v.out[me] ? 'Du bist pleite und schaust zu' : v.ph === 'bids' ? 'Warten auf Gegenangebote' : v.turn === me ? '' : `${this.names[v.turn]} ${{ buy: `überlegt bei ${BOARD[v.at[v.turn]].name}`, jail: 'sitzt im Gefängnis', offer: 'überlegt, was zu tauschen ist', pick: 'sieht sich die Angebote an', debt: 'muss verkaufen' }[v.ph] || 'ist dran'}`);
    const key = B.map((b) => b.textContent + b.className + b.disabled).join('|'); if (key !== this.ck) { this.ck = key; this.controls(h('div', { class: 'hausctl' }, B)); }
  }
  tok(p) { // wo steht die Figur gerade?
    const v = this.v, a = this.an, d = a?.d; let i = v.at[p], u = 0, up = 0;
    if (d && d.p === p && (d.k === 'roll' || d.k === 'move')) {
      const q = Math.max(0, a.t - (d.k === 'roll' ? DIE_MS / 1000 : 0)) * 1000 / HOP, n = Math.min(Math.abs(d.steps), d.k === 'move' && Math.abs(d.steps) > 12 ? q * Math.abs(d.steps) / 12 : q), s = Math.floor(n), g = Math.sign(d.steps); u = n - s; up = Math.sin(u * Math.PI) * 13;
      if (s > a.n) { a.n = s; fx(s === Math.abs(d.steps) ? 'drop' : 'tick', 0.4 + s * 0.08); if (d.pass && (i + s) % N === 0) { this.float('+' + usd(SALARY), W - 62, HH - 62, '#8ff0b0'); fx('coin'); } }
      const [x0, y0] = mid((i + g * s + N) % N), [x1, y1] = mid((i + g * Math.min(Math.abs(d.steps), s + 1) + N) % N); return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, up, true];
    }
    if (d?.k === 'jail' && d.p === p) { const w = ease(cl(a.t / 0.7)), [x0, y0] = mid(i), [x1, y1] = mid(JAIL_AT); return [x0 + (x1 - x0) * w, y0 + (y1 - y0) * w, Math.sin(w * Math.PI) * 60, true]; }
    const all = v.at.map((_, q) => q).filter((q) => v.at[q] === i && !v.out[q] && !(d && d.p === q && /roll|move|jail/.test(d.k))), k = all.indexOf(p), [x, y] = mid(i); if (all.length < 2) return [x, y, 0];
    return [x + (k % 2 ? 9 : -9), y + (all.length > 2 ? (k > 1 ? 9 : -9) : 0), 0];
  }
  frame(dt) {
    const c = this.stage.begin(), v = this.v, a = this.an, sp = this.queue.length > 3 ? 1.8 : 1; this.t += dt; if (this.tw) { this.tw.t += dt; if (this.tw.t > 4) { this.tw = null; this.ui(); } } if (a) a.t += dt * sp; this.shake = Math.max(0, this.shake - dt);
    c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 20 * this.shake, (Math.random() - 0.5) * 20 * this.shake);
    const sv = a && /buy|build|sell|deal|out/.test(a.d.k) && a.t > 0.12 ? a.d : v;
    this.stage.layer('b' + sv.own.join() + sv.h.join(''), (q) => this.board(q, sv));
    this.glow(c); this.center(c, dt);
    const live = v.cash.map((_, p) => p).filter((p) => !v.out[p]).map((p) => [p, ...this.tok(p)]).sort((p, q) => (p[4] ? 1 : 0) - (q[4] ? 1 : 0) || p[2] - q[2]);
    for (const [p, x, y, up] of live) this.pawn(c, p, x, y, up, p === v.turn);
    if (a?.d.k === 'rent') { const [x0, y0] = mid(a.d.i), [x1, y1] = this.row(a.d.to); for (let k = 0; k < 7; k++) { const u = cl((a.t - k * 0.06) / 0.55); if (u > 0 && u < 1) this.coin(c, x0 + (x1 - x0) * ease(u), y0 + (y1 - y0) * ease(u) - Math.sin(u * 3.14) * 34, 6); } }
    this.overlay(c); this.sp.draw(c, dt);
    this.fl = this.fl.filter((f) => (f.t += dt) < 1.3); for (const f of this.fl) { c.globalAlpha = cl((1.3 - f.t) * 3); c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = INK; c.font = '800 17px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const x = Math.max(34, Math.min(W - 34, f.x)), y = Math.max(16, f.y - f.t * 26); c.strokeText(f.s, x, y); c.fillStyle = f.col; c.fillText(f.s, x, y); c.globalAlpha = 1; }
    if (this.big && (this.big.t += dt) < 1.25) { const q = this.big, z = Math.min(1, q.t * 7); c.save(); c.globalAlpha = Math.min(1, (1.25 - q.t) * 4); c.translate(CX, 236); c.scale(z, z); c.font = '800 32px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = INK; c.fillStyle = '#ffd23f'; c.strokeText(q.s, 0, 0, 330); c.fillText(q.s, 0, 0, 330); c.restore(); }
    c.restore();
    if (a && a.t * 1000 >= evMs(a.d)) { this.an = null; this.apply(a.d); this.next(); }
  }
  coin(c, x, y, r) { c.fillStyle = '#b87a10'; c.beginPath(); c.arc(x, y + 1.5, r, 0, 7); c.fill(); c.fillStyle = '#ffcf3d'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#fff3b8'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, r * 0.65, 0, 7); c.stroke(); }
  pawn(c, p, x, y, up, on) {
    const col = COLORS[this.colors[p]]; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y + 12, 12 - up * 0.1, 4.5, 0, 0, 7); c.fill();
    if (on) { c.strokeStyle = `rgba(255,255,255,${0.55 + 0.4 * Math.sin(this.t * 5)})`; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y + 10, 16, 6.5, 0, 0, 7); c.stroke(); }
    c.fillStyle = tint(col, -0.3); c.beginPath(); c.ellipse(x, y + 11 - up, 12, 5, 0, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.ellipse(x, y + 8.5 - up, 12, 5, 0, 0, 7); c.fill();
    c.save(); c.translate(x, y - 5 - up); c.scale(0.32, 0.32); drawFig(c, this.figs[p]); c.restore();
  }
  glow(c) { // tippbare und ausgewählte Felder
    const v = this.v, me = this.seat, w = 0.5 + 0.5 * Math.sin(this.t * 5), mark = (i, col, lw = 3) => { const [x, y, a, b] = cellAt(i); c.strokeStyle = col; c.lineWidth = lw; rr(c, x + 2, y + 2, a - 4, b - 4, 7); c.stroke(); };
    if (this.can('roll')) v.own.forEach((_, i) => { if (canBuild(v, me, i)) mark(i, `rgba(255,210,63,${0.4 + 0.6 * w})`, 4); });
    if (this.can('offer') || this.can('bids')) for (const i of mine(v, me)) if (canSwap(v, i)) mark(i, `rgba(255,255,255,${0.45 + 0.55 * w})`, 4);
    if (this.can('debt')) for (const i of mine(v, me)) if (sellPrice(v, me, i)) mark(i, `rgba(255,122,94,${0.4 + 0.6 * w})`, 4);
    if (v.item >= 0) mark(v.item, '#ffd23f', 4); if (v.bids && v.ph === 'pick') v.bids.forEach((b) => { if (b >= 0) mark(b, `rgba(255,255,255,${0.5 + 0.5 * w})`, 4); });
    if (this.sel >= 0) mark(this.sel, INK, 4.5);
  }
  center(c, dt) { // Rangliste, Runde und Würfel in der Brettmitte
    const v = this.v, x = K + 10, w = W - 2 * K - 20;
    txt(c, `Runde ${v.round}${this.m.rounds ? ` von ${this.m.rounds}` : ''}`, x + 2, K + 18, 12.5, '#fff', 700, 'left'); txt(c, `Ziel ${usd(this.m.goal)}`, x + w - 2, K + 18, 12.5, '#ffd23f', 700, 'right');
    v.cash.forEach((g, p) => {
      const y = K + 31 + p * 27, col = COLORS[this.colors[p]], nt = net(v, p); this.cash[p] += (g - this.cash[p]) * Math.min(1, dt * 7); this.nets[p] += (nt - this.nets[p]) * Math.min(1, dt * 7);
      c.globalAlpha = v.out[p] ? 0.35 : 1; c.fillStyle = 'rgba(20,10,40,.45)'; rr(c, x, y, w, 23, 9); c.fill(); if (p === v.turn) { c.strokeStyle = '#fff'; c.lineWidth = 1.8; c.stroke(); }
      c.save(); rr(c, x, y, w, 23, 9); c.clip(); c.fillStyle = lin(c, x, 0, x + w, 0, tint(col, -0.15), col); c.globalAlpha *= 0.75; c.fillRect(x, y, w * cl(this.nets[p] / this.m.goal), 23); c.restore();
      c.save(); c.translate(x + 14, y + 11); c.scale(0.24, 0.24); drawFig(c, this.figs[p]); c.restore();
      const near = (q, z) => (Math.abs(q - z) < 3 ? q : Math.round(z)); txt(c, v.out[p] ? 'pleite' : usd(near(g, this.cash[p])), x + 34, y + 12.5, 13.5, g < 0 ? '#ffb4a3' : '#fff', 800, 'left'); if (!v.out[p]) { txt(c, usd(near(nt, this.nets[p])), x + w - 8, y + 12.5, 13, '#b9ffc9', 700, 'right'); if (v.jail[p]) txt(c, 'im Knast', x + w * 0.55, y + 12.5, 11, '#ffe9a8', 700); }
      c.globalAlpha = 1;
    });
    this.setScores(v.cash.map((g, p) => (v.out[p] ? 'pleite' : usd(g))));
    if (this.sel < 0 && !/buy|offer|bids|pick/.test(v.ph)) this.die(c, dt);
    else if (this.an || this.tw) this.die(c, dt);
  }
  die(c, dt) {
    const a = this.an?.d.k === 'roll' ? this.an : null, w = this.tw || a; let ang = 0, up = 0, x = CX, sq = 1; const L = DIE_MS / 1000 - 0.12;
    if (w) {
      const u = this.tw ? 0 : cl(w.t / L), n = Math.floor(w.t / (0.05 + 0.09 * u));
      if (this.tw || u < 1) { if (n !== this.dn2) { this.dn2 = n; this.face = 1 + ((this.face + 1 + Math.floor(Math.random() * 4)) % 6); fx('bounce', 0.4); } }
      if (this.tw) { ang = w.t * 11; up = 14 + Math.sin(w.t * 16) * 8; } else if (u < 1) { ang = (1 - u) * 9; up = Math.abs(Math.cos(u * 7.8)) * 44 * (1 - u); x += Math.sin(u * 5) * 40 * (1 - u); }
      else { if (!a.land) { a.land = true; this.face = a.d.n; fx('clack', a.d.n === 6 ? 1 : 0.7); if (a.d.n === 6) { this.sp.add(CX, DY, 24, ['#ffd23f', '#fff'], 160); this.float('Noch mal!', CX, DY - 44, '#ffd23f'); } } sq = 1 + 0.18 * Math.max(0, 1 - (w.t - L) / 0.12); }
    }
    const go = this.can('roll'), z = (go ? 1 + 0.035 * Math.sin(this.t * 6) : 1) * (this.press ? 0.92 : 1), col = COLORS[this.colors[a ? a.d.p : this.v.turn]] || '#6b5f80';
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x, DY + 33, 32 * (1 - up / 130), 8, 0, 0, 7); c.fill();
    if (go) { c.strokeStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(this.t * 6)})`; c.lineWidth = 4; rr(c, CX - 42, DY - 42, 84, 84, 21); c.stroke(); }
    c.save(); c.translate(x, DY - up); c.rotate(ang); c.scale(z * sq, z / sq); c.fillStyle = tint(col, -0.35); rr(c, -31, -27, 62, 62, 15); c.fill(); c.fillStyle = lin(c, -31, -31, 31, 31, '#fff', '#f3eefa', '#d6cce6'); rr(c, -31, -31, 62, 62, 15); c.fill(); c.strokeStyle = col; c.lineWidth = 4; c.stroke();
    for (const [p, q] of PIPS[this.face]) { c.fillStyle = this.face === 6 ? '#e2492f' : INK; c.beginPath(); c.arc(p * 16, q * 16, 6, 0, 7); c.fill(); } c.restore();
  }
  overlay(c) {
    const v = this.v, a = this.an, y = 178;
    if (a?.d.k === 'card') { // Karte dreht sich um
      const d = a.d, [t, s] = CARDS[d.c], u = cl(a.t / 0.45), back = u < 0.5, sx = Math.abs(Math.cos(u * Math.PI)); if (!back && !a.flip) { a.flip = true; const e = CARDS[d.c][2], good = d.d > 0 || e.free || (e.to === 0); fx(good ? 'coin' : d.d < 0 || e.jail ? 'oops' : 'drop', 0.6); if (d.d) this.float((d.d > 0 ? '+' : '') + usd(d.d), CX, 366, d.d > 0 ? '#8ff0b0' : '#ff9a86'); }
      c.save(); c.translate(CX, 268); c.scale(Math.max(0.03, sx), 1); c.rotate(-0.03); c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, -88, -62, 180, 134, 16); c.fill();
      c.fillStyle = back ? lin(c, -90, -66, 90, 66, '#ff9d5c', '#c2527a') : '#fffaf0'; rr(c, -92, -68, 184, 134, 16); c.fill(); c.strokeStyle = back ? '#fff' : '#ff9d5c'; c.lineWidth = 4; rr(c, -86, -62, 172, 122, 11); c.stroke();
      if (back) txt(c, '?', 0, 4, 76, '#fff', 800); else { txt(c, 'EREIGNIS', 0, -42, 11, '#c2527a', 800); txt(c, t, 0, -12, 24, INK, 800, 'center', 160); const wd = s.split(' '), k = s.length > 24 ? Math.ceil(wd.length / 2) : wd.length; txt(c, wd.slice(0, k).join(' '), 0, k < wd.length ? 15 : 20, 13.5, '#4d4260', 600, 'center', 162); txt(c, wd.slice(k).join(' '), 0, 32, 13.5, '#4d4260', 600, 'center', 162); } c.restore(); return;
    }
    if (a || this.tw) return;
    if (v.item >= 0 && /bids|pick/.test(v.ph)) { this.mini(c, v.item, CX - 62, y + 2, `${v.turn === this.seat ? 'Du gibst' : this.names[v.turn] + ' gibt'}`); if (this.sel >= 0 && this.sel !== v.item) this.mini(c, this.sel, CX + 62, y + 2, v.own[this.sel] === this.seat ? 'Du gibst' : v.own[this.sel] >= 0 ? this.names[v.own[this.sel]] : 'frei'); else { c.setLineDash([6, 5]); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2.5; rr(c, CX + 7, y + 20, 110, 134, 12); c.stroke(); c.setLineDash([]); txt(c, '?', CX + 62, y + 88, 46, 'rgba(255,255,255,.7)', 800); } return; }
    if (this.sel >= 0) this.deed(c, this.sel, y); else if (v.ph === 'buy') this.deed(c, v.at[v.turn], y);
  }
  mini(c, i, x, y, top) {
    const f = BOARD[i], v = this.v; txt(c, top, x, y + 8, 12, '#fff', 700, 'center', 112); c.fillStyle = '#fffaf0'; rr(c, x - 55, y + 20, 110, 134, 12); c.fill(); c.fillStyle = fcol(i); rr(c, x - 55, y + 20, 110, 34, [12, 12, 0, 0]); c.fill(); txt(c, f.kurz, x, y + 38, f.kurz.length > 11 ? 13 : 15, dark(i), 800, 'center', 102);
    txt(c, 'Wert ' + usd(f.price), x, y + 72, 13); txt(c, 'Miete ' + usd(rent(v, i)), x, y + 91, 13); this.dots(c, i, x, y + 118); txt(c, f.t === 'amt' ? 'Stadtwerke' : 'diese Farbe', x, y + 139, 10.5, '#655a78', 600);
  }
  dots(c, i, x, y) { const l = groupOf(BOARD[i].g); l.forEach((k, q) => { const o = this.v.own[k], X = x + (q - (l.length - 1) / 2) * 24; c.fillStyle = o < 0 ? '#e5dbea' : COLORS[this.colors[o]]; c.beginPath(); c.arc(X, y, 9.5, 0, 7); c.fill(); if (k === i) { c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); } if (o >= 0) { c.save(); c.translate(X, y - 1); c.scale(0.19, 0.19); drawFig(c, this.figs[o]); c.restore(); } }); }
  deed(c, i, y) { // Besitzkarte
    const f = BOARD[i], v = this.v, o = v.own[i], x = CX - 100, w = 200, set = hasSet(v, i), pc = f.t === 'amt' ? groupOf(PUB).filter((k) => v.own[k] === o && o >= 0).length : 0;
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x + 3, y + 5, w, 222, 16); c.fill(); c.fillStyle = '#fffaf0'; rr(c, x, y, w, 222, 16); c.fill(); c.fillStyle = lin(c, x, y, x, y + 42, tint(fcol(i), 0.12), fcol(i)); rr(c, x, y, w, 42, [16, 16, 0, 0]); c.fill();
    txt(c, f.name, CX, y + 22, f.name.length > 15 ? 18 : 21, dark(i), 800, 'center', w - 20);
    const rows = f.t === 'amt' ? [1, 2, 3, 4].map((k) => [k === 1 ? '1 Stadtwerk' : `${k} Stadtwerke`, rentAt(i, 0, false, k), pc === k]) : [['Miete', rentAt(i, 0, false), o >= 0 && !set], ['Ganze Farbe', rentAt(i, 0, true), set && !v.h[i]], ...[1, 2, 3].map((k) => [k === 1 ? '1 Haus' : `${k} Häuser`, rentAt(i, k), v.h[i] === k])];
    rows.forEach(([l, m, on], k) => { const Y = y + 57 + k * 20; if (on) { c.fillStyle = '#ffe08a'; rr(c, x + 8, Y - 10, w - 16, 20, 6); c.fill(); } txt(c, l, x + 16, Y, 13, INK, on ? 800 : 600, 'left'); txt(c, usd(m), x + w - 16, Y, 13, INK, on ? 800 : 600, 'right'); });
    c.fillStyle = '#ddd0e7'; c.fillRect(x + 14, y + 158, w - 28, 1.5); txt(c, `Preis ${usd(f.price)}`, x + 16, y + 172, 12, '#655a78', 700, 'left'); if (f.house) txt(c, `Haus ${usd(f.house)}`, x + w - 16, y + 172, 12, '#655a78', 700, 'right'); this.dots(c, i, CX, y + 200);
  }
  board(c, v) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 16 * this.stage.k; c.shadowOffsetY = 6 * this.stage.k; c.fillStyle = '#efe0c4'; rr(c, 0, 0, W, HH, 14); c.fill(); c.restore();
    c.save(); rr(c, 0, 0, W, HH, 14); c.clip(); c.fillStyle = '#e2f0df'; c.fillRect(0, 0, W, HH); grain(c, 0, 0, W, HH, 1600, 'rgba(255,255,255,.5)', 'rgba(150,110,60,.1)', 1.6);
    // Mitte: Stadt am Abend
    const x0 = K, y0 = K, w = W - 2 * K, q = HH - 2 * K; c.save(); c.beginPath(); c.rect(x0, y0, w, q); c.clip(); c.fillStyle = lin(c, 0, y0, 0, y0 + q, '#2d2052', '#6b3b7f', '#c2527a', '#ff9d5c'); c.fillRect(x0, y0, w, q);
    c.fillStyle = 'rgba(255,227,160,.9)'; c.beginPath(); c.arc(250, 330, 26, 0, 7); c.fill();
    for (const [base, col, sd, wd] of [[96, '#7d3f72', 3, 22], [62, '#4a2a5e', 7, 27]]) for (let x = x0 - 6, k = sd; x < x0 + w; k++) { const bw = wd + ((k * 13) % 12), bh = base * (0.55 + ((k * 37) % 50) / 60); c.fillStyle = col; c.fillRect(x, y0 + q - bh, bw, bh); if (k % 3 === 0) { c.beginPath(); c.moveTo(x, y0 + q - bh); c.lineTo(x + bw / 2, y0 + q - bh - 14); c.lineTo(x + bw, y0 + q - bh); c.fill(); } c.fillStyle = 'rgba(255,214,120,.75)'; for (let a = 0; a < bh - 10; a += 10) for (let b = 4; b < bw - 5; b += 8) if ((k * 7 + a + b * 3) % 5 < 2) c.fillRect(x + b, y0 + q - bh + 6 + a, 3, 4.5); x += bw + 2; }
    const by = y0 + q, D = '#38204d'; c.fillStyle = D; // vorn: Heizkraftwerk mit drei Türmen, Neues Rathaus, Telemax
    for (const k of [0, 1, 2]) { rr(c, x0 + 12 + k * 17, by - 100, 12, 100, 3); c.fill(); c.fillStyle = '#e2826a'; c.fillRect(x0 + 13 + k * 17, by - 95, 10, 5); c.fillStyle = D; } c.fillRect(x0 + 6, by - 34, 62, 34);
    const rx = CX + 14; c.fillRect(rx - 52, by - 46, 104, 46); c.fillRect(rx - 20, by - 70, 40, 30); c.beginPath(); c.moveTo(rx - 18, by - 70); c.bezierCurveTo(rx - 20, by - 104, rx - 6, by - 108, rx - 4, by - 116); c.lineTo(rx - 4, by - 126); c.lineTo(rx, by - 140); c.lineTo(rx + 4, by - 126); c.lineTo(rx + 4, by - 116); c.bezierCurveTo(rx + 6, by - 108, rx + 20, by - 104, rx + 18, by - 70); c.fill();
    for (const k of [-44, 44]) { c.beginPath(); c.moveTo(rx + k - 10, by - 46); c.lineTo(rx + k, by - 68); c.lineTo(rx + k + 10, by - 46); c.fill(); }
    const tx = x0 + w - 26; c.fillRect(tx - 2.5, by - 128, 5, 128); rr(c, tx - 9, by - 104, 18, 9, 3); c.fill(); rr(c, tx - 6, by - 92, 12, 6, 2); c.fill(); c.fillRect(tx - 1, by - 156, 2, 30);
    c.fillStyle = 'rgba(255,214,120,.85)'; for (const k of [-42, -30, -18, -6, 6, 18, 30, 42]) for (const b of [36, 22]) c.fillRect(rx + k - 2, by - b, 4, 7); for (const k of [-10, 0, 10]) c.fillRect(rx + k - 1.5, by - 62, 3, 9);
    c.restore();
    for (let i = 0; i < N; i++) this.cell(c, i, v);
    c.restore(); c.strokeStyle = '#7a4a2b'; c.lineWidth = 3; rr(c, 1.5, 1.5, W - 3, HH - 3, 13); c.stroke();
  }
  cell(c, i, v) {
    const [x, y, w, q] = cellAt(i), f = BOARD[i], s = (Math.floor(i / 7) + 2) % 4, o = v.own[i], mx = x + w / 2; c.strokeStyle = 'rgba(90,55,30,.45)'; c.lineWidth = 1.2; c.strokeRect(x + 0.6, y + 0.6, w - 1.2, q - 1.2);
    if (!f.price) {
      c.fillStyle = { start: '#5cba6a', knast: '#8a93a8', tausch: '#f5b82e', karte: '#e0559a' }[f.t]; c.fillRect(x + 1, y + 1, w - 2, q - 2); c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 4; c.lineCap = c.lineJoin = 'round';
      if (f.t === 'start') { c.beginPath(); c.moveTo(x + 42, y + 22); c.lineTo(x + 14, y + 22); c.moveTo(x + 23, y + 13); c.lineTo(x + 13, y + 22); c.lineTo(x + 23, y + 31); c.stroke(); }
      else if (f.t === 'knast') { c.fillStyle = '#3c4560'; rr(c, x + 11, y + 8, 32, 28, 4); c.fill(); c.lineWidth = 3; c.strokeStyle = '#dfe5f2'; c.beginPath(); for (const k of [17, 24, 31, 38]) { c.moveTo(x + k - 0.5, y + 10); c.lineTo(x + k - 0.5, y + 34); } c.stroke(); }
      else if (f.t === 'tausch') { c.beginPath(); c.moveTo(x + 12, y + 16); c.lineTo(x + 40, y + 16); c.lineTo(x + 34, y + 10); c.moveTo(x + 42, y + 29); c.lineTo(x + 14, y + 29); c.lineTo(x + 20, y + 35); c.stroke(); }
      else txt(c, '?', mx, y + 23, 34, '#fff', 800);
      txt(c, f.name, mx, y + 45, 10.5, f.t === 'tausch' ? INK : '#fff', 800, 'center', w - 5); return;
    }
    if (o >= 0) { const k = COLORS[this.colors[o]]; c.fillStyle = tint(k, 0.55); c.fillRect(x + 1, y + 1, w - 2, q - 2); c.strokeStyle = k; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, w - 4, q - 4); }
    const B = 13, bar = s === 0 ? [x, y + q - B, w, B] : s === 1 ? [x, y, B, q] : s === 2 ? [x, y, w, B] : [x + w - B, y, B, q]; c.fillStyle = fcol(i); c.fillRect(...bar);
    const vert = s % 2 === 1, tx = vert ? x + w / 2 + (s === 1 ? B / 2 : -B / 2) : mx, tw = vert ? w - B - 5 : w - 5, ty = s === 2 ? y + B : y, th = vert ? q : q - B;
    for (let k = 0; k < v.h[i]; k++) { const u = (k - (v.h[i] - 1) / 2) * 12; house(c, vert ? bar[0] + B / 2 : mx + u, vert ? y + q / 2 + u : bar[1] + B / 2 + 1, 5.4, v.h[i] === 3); }
    const two = f.feld.length > 1, z = two ? 8.9 : 9.8, price = usd(o >= 0 ? rent(v, i) : f.price), pc = o >= 0 ? '#a3280f' : '#5a4d70', py = ty + th - (vert ? 10 : 7);
    f.feld.forEach((l, k) => txt(c, l, tx, ty + (vert ? 12 : 8.5) + k * 9.4 + (two ? 0 : 4), z, INK, 800, 'center', tw));
    const face = (x, y, k) => { c.save(); c.translate(x, y); c.scale(k, k); drawFig(c, this.figs[o]); c.restore(); };
    if (vert) { txt(c, price, tx, py, 9.6, pc, 800, 'center', tw); if (f.icon) icon(c, f.icon, tx, ty + 37, 17); else if (o >= 0) face(tx, ty + 37, 0.22); }
    else { const pic = f.icon || o >= 0; if (f.icon) icon(c, f.icon, x + 9.5, py - 1, 11); else if (o >= 0) face(x + 10, py - 2, 0.13); txt(c, price, pic ? tx + 7 : tx, py, pic ? 9 : 9.6, pc, 800, 'center', pic ? tw - 15 : tw); }
  }
  destroy() { this.stage.destroy(); }
}
