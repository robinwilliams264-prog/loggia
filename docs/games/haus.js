import { HAUS_MODES, BOARD, GROUP_COLORS, CARDS, N, HOP, DIE_MS, JAIL_AT, SALARY, BAIL, FLOOR, BONUS, PUB, groupOf, hasSet, rent, rentAt, net, canBuild, sellPrice, canSwap, mine, evMs, usd } from '../shared/haus.js';
import { Stage, COLORS, INK, fx, rr, lin, tint, Sparks, piece, dice, shout, stamp, h } from '../ui.js';
import { bauwerk } from './haus-bilder.js';
import { drawFig } from '../figs.js';
const W = 360, HH = 490, K = 54, TW = (W - 2 * K) / 6, SH = (HH - 2 * K) / 6, CX = W / 2, DY = 366, ease = (u) => 1 - (1 - u) ** 3, cl = (v) => Math.max(0, Math.min(1, v));
// Los ist unten links, es geht im Uhrzeigersinn: [x, y, Breite, Höhe]
const cellAt = (i) => { const s = (Math.floor(i / 7) + 1) % 4, o = i % 7; if (!o) return [[W - K, HH - K], [0, HH - K], [0, 0], [W - K, 0]][s].concat(K, K); return s === 0 ? [W - K - o * TW, HH - K, TW, K] : s === 1 ? [0, HH - K - o * SH, K, SH] : s === 2 ? [K + (o - 1) * TW, 0, TW, K] : [W - K, K + (o - 1) * SH, K, SH]; };
const mid = (i) => { const [x, y, w, q] = cellAt(i); return [x + w / 2, y + q / 2]; };
const dark = () => '#fff';
const fcol = (i) => (BOARD[i].t === 'amt' ? '#5d7480' : GROUP_COLORS[BOARD[i].g]);
const txt = (c, s, x, y, size, col = INK, wgt = 700, al = 'center', max) => { c.font = `${wgt} ${size}px Bricolage, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y, max); };
// Kleine bunte Bilder für die Stadtwerke
function symbol(c, kind) {
  const p = (f, ...q) => { c.fillStyle = f; c.beginPath(); q.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); };
  if (kind === 'zug') { p('#c22b2b', [-16, 4], [6, -7], [15, -3], [16, 5], [-6, 14], [-16, 11]); p('#ef4d43', [-16, 4], [6, -7], [15, -3], [-7, 8]); p('#fff', [-7, 8], [15, -3], [15.4, 0], [-6.6, 11]); p('#24303a', [-15, 6], [-8, 9], [-7.6, 12], [-15, 9.4]); p('#8fd0f4', [-3, 4], [2, 1.6], [2, 4.6], [-3, 7]); p('#8fd0f4', [4.4, 0.4], [9.4, -2], [9.4, 1], [4.4, 3.4]); }
  else if (kind === 'schiff') { p('#3f9be0', [-18, 10], [18, 10], [14, 15], [-14, 15]); p('#8d5a2b', [-13, 5], [14, 3], [9, 11], [-9, 11]); p('#b77a3f', [-13, 5], [14, 3], [13, 5.4], [-12, 7.4]); p('#24303a', [-1, -14], [1, -14], [1, 5], [-1, 5]); p('#e8f3fb', [2, -13], [12, 2], [2, 3]); p('#48abea', [-2, -11], [-2, 3], [-10, 3.6]); p('#f4502f', [1, -14], [7, -12], [1, -10]); }
  else if (kind === 'strom') { c.fillStyle = 'rgba(255,205,40,.35)'; c.beginPath(); c.arc(0, -3, 14, 0, 7); c.fill(); c.fillStyle = '#ffc928'; c.beginPath(); c.arc(0, -4, 9.5, 0, 7); c.fill(); p('#ffc928', [-6, 2], [6, 2], [4, 8], [-4, 8]); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-3.5, -7.5, 3, 2, -0.7, 0, 7); c.fill(); for (const y of [8, 11]) { c.fillStyle = '#7a8a92'; c.fillRect(-4.4, y, 8.8, 2.2); } }
  else { p('#c9d6dd', [-14, 9], [-8, 9], [12, -5], [17, -11], [10, -9]); p('#fff', [-15, 7], [-9, 8], [14, -6], [17, -11], [9, -9.5]); p('#f08a24', [-3, 3], [3, -1], [11, 12], [7, 13]); p('#f9a94e', [-1, -1], [5, -6], [-10, -10], [-14, -8]); p('#f08a24', [-15, 7], [-11, 4], [-16, -1], [-18, 0]); }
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
  row(p) { return this.tok(p); }
  begin(d) { if (d.k === 'roll') this.news = ''; // Ton und Effekt zu Beginn eines Ereignisses
    const me = d.p === this.seat, nm = me ? 'Du' : this.names[d.p], [x, y] = d.i !== undefined ? mid(d.i) : mid(this.v.at[d.p] ?? 0);
    if (d.k === 'rent') { this.status(me ? `Du zahlst ${usd(d.c)} Miete an ${this.names[d.to]}` : d.to === this.seat ? `${nm} zahlt dir ${usd(d.c)} Miete` : `${nm} zahlt ${this.names[d.to]} ${usd(d.c)} Miete`); if (d.to === this.seat) fx('coin'); else fx(me ? 'oops' : 'tap', 0.5); if (d.c >= 300) this.shake = 0.3; this.float('−' + usd(d.c), x, y - 14, '#ff9a86'); }
    else if (d.k === 'buy') { fx('stamp'); this.sp.add(x, y, 22, [COLORS[this.colors[d.p]], '#fff'], 130); this.news = `${nm} ${me ? 'hast' : 'hat'} ${BOARD[d.i].name} gekauft`; this.status(this.news); if (hasSet(d, d.i)) { this.big = { t: 0, s: 'Ganze Farbe!' }; fx('goal'); } }
    else if (d.k === 'build') { fx('clack', 0.9); this.sp.add(x, y, 16, ['#ffd23f', '#fff'], 120); }
    else if (d.k === 'sell') { fx('coin'); this.float('+' + usd(d.c), x, y - 14, '#8ff0b0'); }
    else if (d.k === 'cash') this.float(usd(d.c), x, y - 14, d.c < 0 ? '#ff9a86' : '#8ff0b0');
    else if (d.k === 'card') { fx('throw', 0.7); }
    else if (d.k === 'jail') { this.big = { t: 0, s: 'Ab in den Knast!' }; fx('oops', 0.7); this.shake = 0.25; }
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
    else if (this.can('offer')) { const ok = own && canSwap(v, i); if (ok) add(`${f.kurz} anbieten`, S({ k: 'offer', i }), 'on'); add('Nichts tauschen', S({ k: 'offer', i: -1 })); this.status(ok ? `Klappt der Tausch, bekommt ihr beide ${usd(BONUS)}` : 'Traden: Tipp auf ein Feld, das du tauschen willst'); }
    else if (this.can('bids')) { const ok = own && canSwap(v, i); if (ok) add(`${f.kurz} bieten`, S({ k: 'bid', i }), 'on'); add('Ablehnen', S({ k: 'bid', i: -1 })); this.status(`${this.names[v.turn]} bietet ${BOARD[v.item].kurz}. ${ok ? `Dafür gibst du ${f.kurz}.` : 'Tipp auf dein Gegenangebot.'}`); }
    else if (this.can('pick')) { v.bids.forEach((b, o) => { if (b >= 0) add(h('span', {}, BOARD[b].kurz, h('small', {}, 'von ' + this.names[o])), S({ k: 'pick', i: o }), 'on'); }); add('Keins', S({ k: 'pick', i: -1 })); this.status(`Was nimmst du für ${BOARD[v.item].name}?`); }
    else if (!this.an && !this.tw && !this.queue.length) this.status(v.ph === 'ende' ? '' : v.out[me] ? 'Du bist pleite und schaust zu' : v.ph === 'bids' ? 'Warten auf Gegenangebote' : v.turn === me ? '' : `${this.names[v.turn]} ${{ buy: `überlegt bei ${BOARD[v.at[v.turn]].name}`, jail: 'sitzt im Knast', offer: 'überlegt, was zu tauschen ist', pick: 'sieht sich die Angebote an', debt: 'muss verkaufen' }[v.ph] || 'ist dran'}`);
    const key = B.map((b) => b.textContent + b.className + b.disabled).join('|'); if (key !== this.ck) { this.ck = key; this.controls(h('div', { class: 'hausctl' }, B)); }
  }
  tok(p) { // wo steht die Figur gerade?
    const v = this.v, a = this.an, d = a?.d; let i = v.at[p], u = 0, up = 0;
    if (d && d.p === p && (d.k === 'roll' || d.k === 'move')) {
      const q = Math.max(0, a.t - (d.k === 'roll' ? DIE_MS / 1000 : 0)) * 1000 / HOP, n = Math.min(Math.abs(d.steps), d.k === 'move' && Math.abs(d.steps) > 12 ? q * Math.abs(d.steps) / 12 : q), s = Math.floor(n), g = Math.sign(d.steps); u = n - s; up = Math.sin(u * Math.PI) * 13;
      if (s > a.n) { a.n = s; fx(s === Math.abs(d.steps) ? 'drop' : 'tick', 0.4 + s * 0.08); if (d.pass && (i + s) % N === 0) { this.float('+' + usd(SALARY), 62, HH - 62, '#8ff0b0'); fx('coin'); } }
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
    if (this.big) { this.big.t += dt; shout(c, this.big.s, CX, 200, this.big.t, 1.4, 'feuer', 40, 330); }
    c.restore();
    if (a && a.t * 1000 >= evMs(a.d)) { this.an = null; this.apply(a.d); this.next(); }
  }
  coin(c, x, y, r) { c.fillStyle = '#b87a10'; c.beginPath(); c.arc(x, y + 1.5, r, 0, 7); c.fill(); c.fillStyle = '#ffcf3d'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#fff3b8'; c.lineWidth = 1.2; c.beginPath(); c.arc(x, y, r * 0.65, 0, 7); c.stroke(); }
  pawn(c, p, x, y, up, on) {
    if (on) { c.strokeStyle = `rgba(26,135,236,${0.6 + 0.4 * Math.sin(this.t * 5)})`; c.lineWidth = 3.5; c.beginPath(); c.arc(x, y, 16.5, 0, 7); c.stroke(); }
    if (up) { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + 1, y + 5, 11, 7, 0, 0, 7); c.fill(); }
    piece(c, x, y + 2 - up, 12.5, this.colors[p], this.figs[p]);
  }
  glow(c) { // tippbare und ausgewählte Felder
    const v = this.v, me = this.seat, w = 0.5 + 0.5 * Math.sin(this.t * 5), mark = (i, col, lw = 3) => { const [x, y, a, b] = cellAt(i); c.strokeStyle = col; c.lineWidth = lw; rr(c, x + 1, y + 1, a - 2, b - 2, 3); c.stroke(); };
    if (this.can('roll')) v.own.forEach((_, i) => { if (canBuild(v, me, i)) mark(i, `rgba(26,135,236,${0.4 + 0.6 * w})`, 4); });
    if (this.can('offer') || this.can('bids')) for (const i of mine(v, me)) if (canSwap(v, i)) mark(i, `rgba(26,135,236,${0.45 + 0.55 * w})`, 4);
    if (this.can('debt')) for (const i of mine(v, me)) if (sellPrice(v, me, i)) mark(i, `rgba(255,122,94,${0.4 + 0.6 * w})`, 4);
    if (v.item >= 0) mark(v.item, '#1a87ec', 4); if (v.bids && v.ph === 'pick') v.bids.forEach((b) => { if (b >= 0) mark(b, `rgba(26,135,236,${0.5 + 0.5 * w})`, 4); });
    if (this.sel >= 0) mark(this.sel, '#1a87ec', 4.5);
  }
  center(c, dt) { // Bauwerk des aktuellen Feldes, Runde, Ziel und Würfel
    const v = this.v, i = v.at[Math.max(0, v.turn)] ?? 0;
    if (i !== this.bw) { this.bw = i; this.bt = 0; } this.bt = Math.min(1, (this.bt ?? 1) + dt * 4); const z = 0.86 + 0.14 * ease(this.bt);
    c.save(); c.translate(CX, 226); c.scale(z, z); c.globalAlpha = 0.35 + 0.65 * this.bt; stamp(c, 'bau' + i + '/' + v.h[i], 0, 0, 250, 250, (q) => bauwerk(q, i, v.h[i])); c.restore();
    txt(c, `Runde ${v.round}${this.m.rounds ? ` von ${this.m.rounds}` : ''}`, K + 14, K + 19, 12, '#44545c', 700, 'left'); txt(c, `Ziel ${usd(this.m.goal)}`, W - K - 14, K + 19, 12, '#44545c', 700, 'right');
    if (this.news) txt(c, this.news, CX, K + 42, 14.5, '#2f3b41', 700, 'center', 236);
    v.cash.forEach((g, p) => {
      const nt = net(v, p); this.cash[p] += (g - this.cash[p]) * Math.min(1, dt * 7); this.nets[p] += (nt - this.nets[p]) * Math.min(1, dt * 7);
      const near = (q, z) => (Math.abs(q - z) < 3 ? q : Math.round(z)); this.setGeld(p, v.out[p] ? 'pleite' : usd(near(g, this.cash[p])), v.out[p] ? '' : v.jail[p] ? 'im Knast' : usd(near(nt, this.nets[p])));
    });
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
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(x, DY + 33, 32 * (1 - up / 130), 8, 0, 0, 7); c.fill();
    if (go) { c.strokeStyle = '#1a87ec'; c.globalAlpha = 0.6 + 0.4 * Math.sin(this.t * 6); c.lineWidth = 4.5; rr(c, CX - 41, DY - 40, 82, 82, 25); c.stroke(); c.globalAlpha = 1; }
    c.save(); c.translate(x, DY - up); c.rotate(ang); c.scale(z * sq, z / sq); dice(c, this.face, 30, col === COLORS.sGelb ? '#f0b400' : col); c.restore();
  }
  overlay(c) {
    const v = this.v, a = this.an, y = 178;
    if (a?.d.k === 'card') { // Karte dreht sich um
      const d = a.d, [t, s] = CARDS[d.c], u = cl(a.t / 0.45), back = u < 0.5, sx = Math.abs(Math.cos(u * Math.PI)); if (!back && !a.flip) { a.flip = true; const e = CARDS[d.c][2], good = d.d > 0 || e.free || (e.to === 0); fx(good ? 'coin' : d.d < 0 || e.jail ? 'oops' : 'drop', 0.6); if (d.d) this.float((d.d > 0 ? '+' : '') + usd(d.d), CX, 366, d.d > 0 ? '#8ff0b0' : '#ff9a86'); }
      c.save(); c.translate(CX, 268); c.scale(Math.max(0.03, sx), 1); c.rotate(-0.03); c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, -88, -62, 180, 134, 16); c.fill();
      c.fillStyle = back ? '#5d7480' : '#fff'; rr(c, -92, -68, 184, 134, 16); c.fill(); c.strokeStyle = back ? '#fff' : '#c4d5dc'; c.lineWidth = 4; rr(c, -86, -62, 172, 122, 11); c.stroke();
      if (back) txt(c, '?', 0, 4, 76, '#fff', 800); else { txt(c, 'EREIGNIS', 0, -42, 11, '#1a87ec', 800); txt(c, t, 0, -12, 24, INK, 800, 'center', 160); const wd = s.split(' '), k = s.length > 24 ? Math.ceil(wd.length / 2) : wd.length; txt(c, wd.slice(0, k).join(' '), 0, k < wd.length ? 15 : 20, 13.5, '#4d4260', 600, 'center', 162); txt(c, wd.slice(k).join(' '), 0, 32, 13.5, '#4d4260', 600, 'center', 162); } c.restore(); return;
    }
    if (a || this.tw) return;
    if (v.item >= 0 && /bids|pick/.test(v.ph)) { this.mini(c, v.item, CX - 62, y + 2, `${v.turn === this.seat ? 'Du gibst' : this.names[v.turn] + ' gibt'}`); if (this.sel >= 0 && this.sel !== v.item) this.mini(c, this.sel, CX + 62, y + 2, v.own[this.sel] === this.seat ? 'Du gibst' : v.own[this.sel] >= 0 ? this.names[v.own[this.sel]] : 'frei'); else { c.setLineDash([6, 5]); c.strokeStyle = 'rgba(50,70,80,.6)'; c.lineWidth = 2.5; rr(c, CX + 7, y + 20, 110, 134, 12); c.stroke(); c.setLineDash([]); txt(c, '?', CX + 62, y + 88, 46, 'rgba(50,70,80,.7)', 800); } return; }
    if (this.sel >= 0) this.deed(c, this.sel, y); else if (v.ph === 'buy') this.deed(c, v.at[v.turn], y);
  }
  mini(c, i, x, y, top) {
    const f = BOARD[i], v = this.v; txt(c, top, x, y + 8, 12, '#2f3b41', 700, 'center', 112); c.fillStyle = '#fff'; rr(c, x - 55, y + 20, 110, 134, 12); c.fill(); c.fillStyle = fcol(i); rr(c, x - 55, y + 20, 110, 34, [12, 12, 0, 0]); c.fill(); txt(c, f.kurz, x, y + 38, f.kurz.length > 11 ? 13 : 15, dark(i), 800, 'center', 102);
    txt(c, 'Wert ' + usd(f.price), x, y + 72, 13); txt(c, 'Miete ' + usd(rent(v, i)), x, y + 91, 13); this.dots(c, i, x, y + 118); txt(c, f.t === 'amt' ? 'Stadtwerke' : 'diese Farbe', x, y + 139, 10.5, '#655a78', 600);
  }
  dots(c, i, x, y) { const l = groupOf(BOARD[i].g); l.forEach((k, q) => { const o = this.v.own[k], X = x + (q - (l.length - 1) / 2) * 24; c.fillStyle = o < 0 ? '#e5dbea' : COLORS[this.colors[o]]; c.beginPath(); c.arc(X, y, 9.5, 0, 7); c.fill(); if (k === i) { c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); } if (o >= 0) { c.save(); c.translate(X, y - 1); c.scale(0.19, 0.19); drawFig(c, this.figs[o]); c.restore(); } }); }
  deed(c, i, y) { // Besitzkarte
    const f = BOARD[i], v = this.v, o = v.own[i], x = CX - 100, w = 200, set = hasSet(v, i), pc = f.t === 'amt' ? groupOf(PUB).filter((k) => v.own[k] === o && o >= 0).length : 0;
    c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x + 3, y + 5, w, 222, 16); c.fill(); c.fillStyle = '#fff'; rr(c, x, y, w, 222, 16); c.fill(); c.fillStyle = fcol(i); rr(c, x, y, w, 42, [16, 16, 0, 0]); c.fill();
    txt(c, f.name, CX, y + 22, f.name.length > 15 ? 18 : 21, dark(i), 800, 'center', w - 20);
    const rows = f.t === 'amt' ? [1, 2, 3, 4].map((k) => [k === 1 ? '1 Stadtwerk' : `${k} Stadtwerke`, rentAt(i, 0, false, k), pc === k]) : [['Miete', rentAt(i, 0, false), o >= 0 && !set], ['Ganze Farbe', rentAt(i, 0, true), set && !v.h[i]], ...[1, 2, 3].map((k) => [k === 1 ? '1 Haus' : `${k} Häuser`, rentAt(i, k), v.h[i] === k])];
    rows.forEach(([l, m, on], k) => { const Y = y + 57 + k * 20; if (on) { c.fillStyle = '#cfe6fb'; rr(c, x + 8, Y - 10, w - 16, 20, 6); c.fill(); } txt(c, l, x + 16, Y, 13, INK, on ? 800 : 600, 'left'); txt(c, usd(m), x + w - 16, Y, 13, INK, on ? 800 : 600, 'right'); });
    c.fillStyle = '#ddd0e7'; c.fillRect(x + 14, y + 158, w - 28, 1.5); txt(c, `Preis ${usd(f.price)}`, x + 16, y + 172, 12, '#655a78', 700, 'left'); if (f.house) txt(c, `Haus ${usd(f.house)}`, x + w - 16, y + 172, 12, '#655a78', 700, 'right'); this.dots(c, i, CX, y + 200);
  }
  board(c, v) {
    c.save(); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 10 * this.stage.k; c.shadowOffsetY = 4 * this.stage.k; c.fillStyle = '#fff'; rr(c, 0, 0, W, HH, 5); c.fill(); c.restore();
    c.fillStyle = '#d2e0e6'; c.fillRect(K + 5, K + 5, W - 2 * K - 10, HH - 2 * K - 10); c.fillStyle = '#bfd2da'; c.fillRect(K + 8, K + 8, W - 2 * K - 16, HH - 2 * K - 16);
    for (let i = 0; i < N; i++) this.cell(c, i, v);
    for (let i = 0; i < N; i++) if (v.own[i] >= 0) this.tag(c, i, v);
  }
  cell(c, i, v) {
    const [x0, y0, w0, q0] = cellAt(i), x = x0 + 1, y = y0 + 1, w = w0 - 2, q = q0 - 2, f = BOARD[i], o = v.own[i], mx = x + w / 2, B = 16;
    if (!f.price) {
      c.strokeStyle = c.fillStyle = '#93a3ab'; c.lineWidth = 7; c.lineJoin = 'miter'; c.lineCap = 'butt';
      if (f.t === 'start') { c.beginPath(); c.moveTo(mx, y + 6); c.lineTo(mx + 12, y + 18); c.lineTo(mx + 5, y + 18); c.lineTo(mx + 5, y + 30); c.lineTo(mx - 5, y + 30); c.lineTo(mx - 5, y + 18); c.lineTo(mx - 12, y + 18); c.closePath(); c.fill(); }
      else if (f.t === 'knast') { c.fillStyle = '#e4eaed'; c.fillRect(x + 11, y + 6, 30, 26); c.fillStyle = '#6d7f88'; c.fillRect(x + 8, y + 4, 36, 5); c.fillRect(x + 8, y + 29, 36, 4); for (const k of [13, 20, 27, 34]) c.fillRect(x + k, y + 8, 3.6, 22); }
      else if (f.t === 'tausch') { c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x + 11, y + 13); c.lineTo(x + 39, y + 13); c.lineTo(x + 33, y + 7); c.stroke(); c.strokeStyle = '#1a87ec'; c.beginPath(); c.moveTo(x + 41, y + 25); c.lineTo(x + 13, y + 25); c.lineTo(x + 19, y + 31); c.stroke(); }
      else { c.fillStyle = '#e8edf0'; rr(c, x + 11, y + 4, 30, 30, 4); c.fill(); txt(c, '?', mx, y + 20, 25, '#8495a0', 800); }
      c.fillStyle = '#93a3ab'; rr(c, x + 3, y + q - 14, w - 6, 12.5, 6); c.fill(); txt(c, f.name.toUpperCase(), mx, y + q - 7.4, 9, '#fff', 800, 'center', w - 12); return;
    }
    const col = fcol(i), two = f.feld.length > 1;
    if (f.t === 'amt') { c.fillStyle = '#edf5f9'; c.fillRect(x, y, w, q); stamp(c, 'sym' + f.icon, mx, y + (q > 55 ? 32 : 27), 40, 32, (k) => symbol(k, f.icon)); txt(c, f.feld.join(' ').replace('- ', ''), mx, y + q - 6, 7.6, '#4d626d', 800, 'center', w - 3); if (o < 0) txt(c, usd(f.price), mx, y + 8, 9.5, '#4d626d', 800, 'center', w - 3); return; }
    c.fillStyle = tint(col, 0.32); c.fillRect(x, y, w, B); c.fillStyle = col; c.fillRect(x, y + B, w, q - B);
    if (o < 0) txt(c, usd(f.price), mx, y + B / 2 + 0.8, 9.8, '#fff', 800, 'center', w - 3);
    const hs = v.h[i] > 0, cy = y + B + (q - B) / 2 - (hs ? 5 : 0); f.feld.forEach((l, k) => txt(c, l.toUpperCase(), mx, cy + 0.6 + (k - (two ? 0.5 : 0)) * 9.6, 8.8, '#fff', 800, 'center', w - 3));
    for (let k = 0; k < v.h[i]; k++) house(c, mx + (k - (v.h[i] - 1) / 2) * 12, y + q - 7, 5.2, v.h[i] === 3);
  }
  tag(c, i, v) { // erhabenes Preisschild in der Farbe des Besitzers: So viel kostet es, hier zu landen
    const [x, y, w] = cellAt(i), k = COLORS[this.colors[v.own[i]]]; c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 4 * this.stage.k; c.shadowOffsetY = 2 * this.stage.k; c.fillStyle = '#fff'; c.fillRect(x + 2, y - 2, w - 4, 20); c.restore(); c.fillStyle = k; c.fillRect(x + 3.5, y - 0.5, w - 7, 17); txt(c, usd(rent(v, i)), x + w / 2, y + 8.6, 11, this.colors[v.own[i]] === 'sGelb' ? '#4a3800' : '#fff', 800, 'center', w - 9);
  }
  destroy() { this.stage.destroy(); }
}
