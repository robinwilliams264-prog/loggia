import { AW, AH, CX, SEA, BOTS, MAPS, ITEMS, DT, COOL, weapons, needsAim, validAct, target, floor, path, newFight, stepFight } from '../shared/blech.js';
import { Pull, Stage, COLORS, fx, buzz, h, rr, lin, orb, shout, Sparks } from '../ui.js';
import { roboter, kulisse, wasser } from './blech-bilder.js';
const KEEP = 110; // Zieh-Länge für volle Kraft
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, AW, AH); this.t = 0; this.sp = new Sparks(); this.queue = []; this.pops = []; this.rings = []; this.act = 1; this.v = null; this.fall = {}; this.look = {};
    this.apply(snap);
    this.stage.ondown = (e) => { this.tip = { x: e.x, y: e.y, t: e.t, id: e.id }; if (this.free() && this.aims()) this.drag = new Pull(e, KEEP); };
    this.stage.onmove = (e) => { const d = this.drag; if (!d || d.id !== e.id) return; d.move(e); this.take(d.v); };
    this.stage.onup = (e) => {
      if (this.drag?.id === e.id) { this.take(this.drag.end(e)); this.drag = null; }
      const q = this.tip; this.tip = null; if (!q || q.id !== e.id || Math.hypot(e.x - q.x, e.y - q.y) > 8 || e.t - q.t > 400) return; // kurz auf einen Roboter getippt: seine Werte zeigen
      const i = this.st.b.findIndex((b) => b.up && Math.hypot(b.x - e.x, b.y - e.y) < 30); this.info = i >= 0 && this.info?.i !== i ? { i, t: 0 } : null; if (this.info) fx('tap', 0.5);
    };
    this.stage.oncancel = (e) => { if (this.drag?.id === e.id) this.drag = null; };
  }
  take(q) { if (!q || !this.free()) return; const v = { x: Math.trunc(-q.x * q.p * 100), y: Math.trunc(-q.y * q.p * 100) }; if (v.x || v.y) { this.v = v; this.fire.disabled = false; } } // hier zeigt der Finger zum Ziel
  aims() { return needsAim(this.st.b[this.seat].k, this.act); }
  free() { return this.st.b[this.seat].up && !this.done[this.seat] && !this.w && !this.queue.length; }
  apply(d) {
    const nu = this.round !== d.round || this.st?.turn !== d.st.turn;
    if (this.round !== d.round) { this.start = 0; this.look = {}; fx('power', 0.6); }
    this.st = d.st; this.round = d.round; this.done = d.done; this.pick = d.pick; this.deadline = d.deadline; this.setScores(d.score); this.setTimer(d.deadline);
    if (nu) { this.v = null; this.fall = {}; this.info = null; if (!this.can(this.act)) this.act = 1; if (d.st.air?.length) fx('tick', 0.8); }
    this.ui();
  }
  can(a) { return validAct({ a, x: 1, y: 0 }, this.st.b[this.seat]); }
  ui() {
    const me = this.st.b[this.seat], open = this.done.map((q, i) => (q ? -1 : i)).filter((i) => i >= 0);
    this.fire = h('button', { class: 'feuer', 'aria-label': 'Feuern', disabled: this.aims() && !this.v, onclick: () => this.go() }, h('span', { svg: KREUZ }));
    const show = me.up && !this.done[this.seat]; // sonst bleibt der Platz frei, damit das Feld nicht springt
    if (!show) { this.hide(); this.status(!me.up ? 'Du bist raus und schaust zu' : open.length ? `Warten auf ${open.map((i) => this.names[i]).join(', ')}` : ''); return; }
    const W = weapons(me.k), acts = h('div', { class: 'acts' }, W.map((a, i) => { const cd = i > 1 ? me.cd[i - 2] : 0; return h('button', { 'aria-pressed': String(i === this.act), 'aria-label': a.name + (cd ? `, noch ${cd} Züge Pause` : ''), disabled: !this.can(i), onclick: () => { this.act = i; fx('tap'); this.ui(); } }, h('span', { svg: ICON[a.id] }), i < 2 ? h('em', {}, !this.can(i) ? '❄' : '∞') : h('u', {}, Array.from({ length: COOL }, (_, q) => h('i', { class: q < COOL - cd ? 'an' : '' })))); }));
    this.cmd = h('div', { class: 'cmd pult' }, this.pick && this.wahl(me.k), h('div', { class: 'brett' }, acts, this.fire)); this.controls(this.cmd);
    this.status(this.pick && !this.v ? 'Roboter wählen, dann irgendwo ziehen zum Zielen' : `${W[this.act].name}: ${W[this.act].info}`);
  }
  wahl(k) { // ein Roboter groß in der Mitte, Pfeile zum Blättern, rechts seine Werte
    const B = BOTS[k], go = (d) => () => { this.act = 1; this.v = null; this.send({ k: 'pick', b: (k + d + BOTS.length) % BOTS.length }); fx('tap'); }, cv = h('canvas', { width: 330, height: 210, 'aria-hidden': 'true' }), c = cv.getContext('2d');
    c.scale(3, 3); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(52, 61, 34, 5, 0, 0, 7); c.fill(); c.translate(48, 38); c.scale(1.3, 1.3); roboter(c, k, 17, -0.12, this.figs[this.seat], COLORS[this.colors[this.seat]]);
    return h('div', { class: 'wahl' }, h('button', { 'aria-label': 'Voriger Roboter', onclick: go(-1) }, '◀'), h('div', { class: 'bild' }, h('strong', {}, B.name), cv), h('button', { 'aria-label': 'Nächster Roboter', onclick: go(1) }, '▶'),
      h('div', { class: 'werte' }, [['Energie', (B.hp - 90) / 60], ['Gewicht', (B.m - 0.5) / 0.95], ['Genauigkeit', B.aim / 60]].map(([n, v]) => h('label', {}, n, h('u', {}, h('b', { style: `width:${Math.round(v * 100)}%` })))), h('small', {}, B.info)));
  }
  hide() { this.cmd ||= h('div', { class: 'cmd pult' }, h('div', { class: 'brett' })); this.cmd.classList.add('zu'); this.cmd.inert = true; if (!this.cmd.isConnected) this.controls(this.cmd); }
  go() { if (!this.free() || (this.aims() && !this.v)) return; const v = this.aims() ? this.v : { x: 0, y: 0 }; this.send({ k: 'act', a: this.act, ...v }); this.done = this.done.map((q, i) => q || i === this.seat); fx('tap'); this.ui(); }
  on(d) {
    if (d.k === 'pick') { if (!this.w) this.st = d.st; this.ui(); } else if (d.k === 'ready') { this.done = d.done; if (!this.w) this.ui(); } else if (d.k === 'fight' || d.k === 'out') { this.queue.push(d); if (!this.w) this.next(); }
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'out') { this.apply(d); this.next(); return; }
    this.cur = d; this.w = newFight(d.from, d.acts); this.acc = 0; this.info = null; this.hold = d.win === null ? 0.35 : 2; this.hide(); this.status('Alle auf einmal!'); this.setTimer(0); this.deadline = 0;
    d.acts.forEach((a, i) => { if (!a) return; if (a.x || a.y) this.look[i] = Math.atan2(a.y, a.x); const W = weapons(d.from.b[i].k)[a.a]; fx({ rocket: 'shot', jump: 'power', port: 'power' }[W.t] || 'putt', 0.5); });
  }
  run(dt) {
    const w = this.w; this.acc += dt * (this.queue.length ? 3 : 1);
    while (this.acc >= DT && !w.over) {
      this.acc -= DT; stepFight(w);
      for (const e of w.ev) {
        const [k, a, b, r] = e;
        if (k === 'boom') {
          const kind = e[4], col = { gas: ['#8fe05a', '#5fae3a', '#d6ff9a'], ice: ['#d9f4ff', '#8fd4ff', '#fff'], sog: ['#c9b6ff', '#8b6be0', '#fff'], sky: ['#fff7b0', '#ffd23f', '#fff'] }[kind] || ['#ffd23f', '#ff7a1a', '#fff', '#3a2f38'];
          this.rings.push({ x: a, y: b, r, t: 0, kind, s: this.t }); this.sp.add(a, b, 22, col, 60 + r * 3, { life: 0.55, r: 3.6, g: 160 }); fx('crash', r / 48); this.shake = kind === 'gas' ? 0.08 : 0.28;
          if (kind === 'sky') this.strahl = { x: a, y: b, t: 0 };
        }
        if (k === 'port') { const pts = e.length > 4 ? [[a, b], [r, e[4]]] : [[a, b], [r, b]]; for (const [x, y] of pts) { this.sp.add(x, y, 14, ['#7dffb2', '#fff', '#2fcf86'], 100, { life: 0.45, r: 2.6, g: 0 }); this.rings.push({ x, y, r: 26, t: 0, kind: 'port' }); } fx('power', 0.6); }
        if (k === 'item') { this.pops.push({ x: r, y: e[4] - 20, s: ITEMS[b].name, t: 0, good: true }); fx('goal', 0.5); if (a === this.seat) buzz([20, 20, 20], 2); }
        if (k === 'sick') this.pops.push({ x: w.b[a].x, y: w.b[a].y - 44, s: b === 'ice' ? 'Eingefroren' : 'Vergiftet', t: 0, good: true });
        if (k === 'hit') { if (a === this.seat) buzz([60, 30, 40], 3); this.pops.push({ x: w.b[a].x, y: w.b[a].y - 26, s: '−' + b, t: 0, me: a === this.seat }); }
        if (k === 'splash') { this.sp.add(a, b, 14, ['#fff', '#9fd0ff'], 80, { up: 120 }); fx('splash', 0.4); }
        if (k === 'land') { this.sp.add(a, b, 7, ['rgba(255,255,255,.7)', 'rgba(180,170,160,.7)'], 60, { life: 0.35, r: 3, g: -20 }); fx('clack', 0.35); }
        if (k === 'clack') { fx('clack', 0.5); this.sp.add(a, b, 5, ['#fff', '#ffe08a'], 90, { life: 0.3, r: 2, g: 0 }); }
        if (k === 'fall' || k === 'dead') { this.fall[a] = { t: 0, x: w.b[a].x, y: w.b[a].y, dead: k === 'dead' }; fx(k === 'fall' ? 'splash' : 'crash'); this.sp.add(w.b[a].x, Math.min(SEA, w.b[a].y), 34, k === 'fall' ? ['#fff', '#9fd0ff', '#5aa5ee'] : ['#ffd23f', '#ff7a4d', '#2a1f3d'], 170, { up: 120, r: 4 }); }
      }
    }
    if (!w.over) return;
    const { win } = this.cur;
    if (win && !this.msg) { this.msg = { t: 0, s: win.length > 1 ? 'Alle zugleich!' : win[0] === this.seat ? 'Gewonnen!' : `${this.names[win[0]]} gewinnt!` }; if (win.includes(this.seat)) fx('goal'); }
    if ((this.hold -= dt) <= 0) { this.w = null; this.msg = null; this.apply(this.cur); this.next(); }
  }
  frame(dt) {
    const c = this.stage.begin(); this.t += dt; this.shake = Math.max(0, (this.shake || 0) - dt);
    if (this.w) this.run(dt);
    const w = this.w, f = w && !w.over ? (this.acc / DT - 1) * DT : 0, st = this.st, map = w ? w.map : st.map, M = MAPS[map], bots = w ? w.b.map((b) => (f && b.up ? { ...b, x: b.x + b.vx * f, y: b.y + b.vy * f } : b)) : st.b, items = w ? w.items : st.items;
    c.save(); rr(c, 0, 0, AW, AH, 8); c.clip(); c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 22 * this.shake, (Math.random() - 0.5) * 22 * this.shake);
    this.stage.layer('karte' + map, (q) => kulisse(q, map, this.stage.k));
    if (M.tele) for (const x of [0, AW]) { // grüne Teleporter an beiden Rändern
      const d = x ? -1 : 1, g = lin(c, x, 0, x + d * 34, 0, 'rgba(70,255,140,.85)', 'rgba(70,255,140,.22)', 'rgba(70,255,140,0)'); c.fillStyle = g; c.fillRect(x ? AW - 34 : 0, 0, 34, AH); c.strokeStyle = 'rgba(220,255,230,.75)'; c.lineWidth = 2; for (let k = 0; k < 7; k++) { const y = (this.t * 90 + k * 71) % (AH + 60) - 40, X = x + d * (4 + (k * 7) % 17); c.beginPath(); c.moveTo(X, y); c.lineTo(X, y + 34); c.stroke(); } }
    if (!w) for (const x of st.air || []) { // angekündigter Luftangriff
      const y = floor(map, x, 0), a = 0.55 + 0.35 * Math.sin(this.t * 7); c.strokeStyle = `rgba(255,60,40,${a})`; c.lineWidth = 2.5; c.setLineDash([9, 8]); c.lineDashOffset = -this.t * 40; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.save(); c.translate(x, y - 4); c.scale(1, 0.4); c.lineWidth = 3; for (const r of [10, 24]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); } c.restore();
      c.fillStyle = '#ff3c28'; c.beginPath(); c.moveTo(x, 6); c.lineTo(x + 10, 24); c.lineTo(x - 10, 24); c.fill(); c.fillStyle = '#fff'; c.font = '800 13px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', x, 18); }
    for (const q of items) if (!q.got) this.crate(c, q);
    const order = [...bots.keys()].sort((a, b) => (a === this.seat) - (b === this.seat));
    for (const i of order) { const b = bots[i], q = this.fall[i]; if (b.up) this.bot(c, b, i); else if (q && (q.t += dt) < 0.7) { c.save(); c.globalAlpha = 1 - q.t / 0.7; c.translate(0, q.dead ? 0 : q.t * 30); this.bot(c, { ...b, x: q.x, y: q.y, hp: 0, pow: 0, arm: 0, pois: 0, froz: 0, venom: 0, ice: 0 }, i); c.restore(); } }
    for (const o of w?.shots || []) this.schuss(c, o, f);
    wasser(c, M.th, this.t);
    if (!w && this.free()) this.aim(c, bots[this.seat]);
    for (const i of order) if (bots[i].up) this.tafel(c, bots[i], i);
    for (const q of this.rings) { q.t += dt; this.knall(c, q); } this.rings = this.rings.filter((q) => q.t < 0.5);
    if (this.strahl) { const q = this.strahl; q.t += dt; if (q.t > 0.3) this.strahl = null; else { c.globalAlpha = 1 - q.t / 0.3; for (const [col, lw] of [['#ffd23f', 11], ['#fff', 5]]) { c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'round'; c.beginPath(); let k = 0; for (let v = -10; v < q.y; v += 34) c.lineTo(q.x + (k++ % 2 ? 13 : -11), v); c.lineTo(q.x, q.y); c.stroke(); } c.globalAlpha = 1; } }
    this.sp.draw(c, dt);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const q of this.pops) { q.t += dt; c.globalAlpha = Math.max(0, 1 - q.t); c.font = `800 ${q.good ? 16 : 23}px Bricolage, sans-serif`; c.lineWidth = 6; c.strokeStyle = '#17151c'; c.fillStyle = q.good ? '#fff' : q.me ? '#ff8a6a' : '#ffd23f'; const x = Math.max(34, Math.min(AW - 34, q.x)); c.strokeText(q.s, x, q.y - q.t * 34); c.fillText(q.s, x, q.y - q.t * 34); } c.globalAlpha = 1; this.pops = this.pops.filter((q) => q.t < 1);
    c.restore();
    if (!w && this.deadline) { const s = Math.max(0, Math.ceil((this.deadline - this.now()) / 1000)); c.fillStyle = '#23262d'; c.strokeStyle = '#6d747f'; c.lineWidth = 3; c.beginPath(); c.moveTo(CX - 30, -4); c.lineTo(CX + 30, -4); c.lineTo(CX + 22, 26); c.lineTo(CX - 22, 26); c.closePath(); c.fill(); c.stroke(); c.fillStyle = s <= 5 ? '#ff5a3c' : '#fff'; c.font = '800 19px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, CX, 12); }
    if (this.info && !w) this.werte(c, dt);
    if (this.start !== undefined && (this.start += dt) < 2) { shout(c, 'LOS GEHT’S!', CX, 150, this.start, 1.9, 'feuer', 62, 350); c.globalAlpha = Math.min(1, (2 - this.start) * 3); c.font = '700 20px Bricolage, sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = 'rgba(10,10,20,.7)'; c.strokeText(M.name, CX, 196); c.fillStyle = '#fff'; c.fillText(M.name, CX, 196); c.globalAlpha = 1; }
    if (this.msg) { this.msg.t += dt; shout(c, this.msg.s, CX, 160, this.msg.t, 3, 'feuer', 60, 350); }
    c.restore();
  }
  aim(c, b) { // weiße Punkte zeigen genau die Flugbahn; je genauer der Roboter, desto länger
    const v = this.v, W = weapons(b.k)[this.act], B = BOTS[b.k];
    if (!this.aims()) { const R = W.t === 'ring' ? W.R : 32; c.fillStyle = W.t === 'ring' ? 'rgba(255,90,40,.2)' : 'rgba(120,200,255,.22)'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([8, 7]); c.lineDashOffset = -this.t * 30; c.beginPath(); c.arc(b.x, b.y, R, 0, 7); c.fill(); c.stroke(); c.setLineDash([]); return; }
    if (!v) return; this.look[this.seat] = Math.atan2(v.y, v.x); const P = (x, y, r) => { c.fillStyle = '#17151c'; c.beginPath(); c.arc(x, y, r + 1.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    if (W.t === 'sky' || W.t === 'port') { const [x, y] = target(b, W, v), Y = W.t === 'sky' ? floor(this.st.map, x, y) : y, l = Math.hypot(x - b.x, Y - b.y); for (let q = 30; q < l - 14; q += 15) P(b.x + (x - b.x) * q / l, b.y + (Y - b.y) * q / l, 2.6); c.fillStyle = 'rgba(255,220,80,.2)'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, Y, W.R, 0, 7); c.fill(); c.stroke(); c.beginPath(); for (const [p, q] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) { c.moveTo(x + p * 0.35, Y + q * 0.35); c.lineTo(x + p * 1.6, Y + q * 1.6); } c.stroke(); return; }
    const key = [this.st.turn, this.round, b.k, this.act, v.x, v.y].join(); if (this.bahnKey !== key) { this.bahnKey = key; this.bahn = path(this.st, this.seat, { a: this.act, ...v }, W.t === 'jump' ? 110 : B.aim); }
    for (const p of this.bahn) { let rest = 6; for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], l = Math.hypot(x1 - x0, y1 - y0); if (l > 60) { rest = 0; continue; } let q = rest; for (; q < l; q += 15) P(x0 + (x1 - x0) * q / l, y0 + (y1 - y0) * q / l, 3.3); rest = q - l; }
      const [x, y] = p.at(-1), [x0, y0] = p.at(-3) || p[0]; if (W.t === 'jump') { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.setLineDash([5, 5]); c.beginPath(); c.arc(x, y, B.r, 0, 7); c.stroke(); c.setLineDash([]); } else { c.save(); c.translate(x, y); c.rotate(Math.atan2(y - y0, x - x0)); c.fillStyle = '#fff'; c.strokeStyle = '#17151c'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(15, 0); c.quadraticCurveTo(6, -6, -7, -3.6); c.lineTo(-13, -6); c.lineTo(-13, 6); c.lineTo(-7, 3.6); c.quadraticCurveTo(6, 6, 15, 0); c.fill(); c.stroke(); c.restore(); } }
  }
  schuss(c, o, f) {
    const { W } = o, x = o.x + o.vx * f, y = o.y + o.vy * f, T = SHOT[W.pois ? 'gas' : W.ice ? 'ice' : W.pierce ? 'toast' : W.bounce ? 'ball' : W.push < 0 ? 'sog' : ''] || SHOT.std;
    if (W.t === 'sky') { const u = o.n / 48; c.strokeStyle = `rgba(255,230,110,${0.4 + u * 0.6})`; c.lineWidth = 3; c.beginPath(); c.arc(o.x, o.y, W.R * (1.6 - u * 0.6), 0, 7); c.stroke(); return; }
    this.sp.add(x, y, 1, W.pois || W.ice || W.push < 0 ? T : ['rgba(255,255,255,.75)', '#ffb347', 'rgba(120,110,120,.6)'], 14, { r: 4, g: -20, life: 0.5 });
    c.save(); c.translate(x, y); if (W.bounce) { c.rotate(this.t * 9); orb(c, 0, 0, 9, '#c96a1c'); c.strokeStyle = '#17151c'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.moveTo(-9, 0); c.lineTo(9, 0); c.moveTo(0, -9); c.lineTo(0, 9); c.stroke(); c.restore(); return; }
    c.rotate(Math.atan2(o.vy, o.vx)); if (W.pierce) { c.fillStyle = '#7a3d12'; rr(c, -10, -9, 19, 18, 4); c.fill(); c.fillStyle = '#f2bd72'; rr(c, -8, -7, 15, 14, 3); c.fill(); c.restore(); return; }
    const z = o.by < 0 ? 1.7 : W.fan ? 0.85 : W.R > 50 ? 1.45 : 1.1; c.scale(z, z); c.fillStyle = '#ffb01f'; c.beginPath(); c.moveTo(-9, -4); c.lineTo(-20 - Math.random() * 9, 0); c.lineTo(-9, 4); c.fill(); c.fillStyle = '#fff2a8'; c.beginPath(); c.moveTo(-9, -2); c.lineTo(-15, 0); c.lineTo(-9, 2); c.fill();
    c.fillStyle = lin(c, 0, -5, 0, 5, T[2], T[0], '#17151c'); c.strokeStyle = '#17151c'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(13, 0); c.quadraticCurveTo(7, -6, -5, -4.4); c.lineTo(-10, -7); c.lineTo(-10, 7); c.lineTo(-5, 4.4); c.quadraticCurveTo(7, 6, 13, 0); c.fill(); c.stroke(); c.fillStyle = T[1]; c.fillRect(-2, -4.9, 3, 9.8); c.restore();
  }
  knall(c, q) { // Feuerball mit Zacken, Gift und Eis in ihrer Farbe
    const u = q.t / 0.5; if (u >= 1) return; const F = { gas: ['#2f7a1c', '#7fd84a', '#e2ffb0'], ice: ['#2b8fc4', '#a9e8ff', '#ffffff'], sog: ['#4a2a9a', '#a283f0', '#efe6ff'], sky: ['#e8a800', '#ffe14a', '#ffffff'] }[q.kind] || ['#e8380c', '#ffa01a', '#fff6b0'];
    if (q.kind === 'port') { c.strokeStyle = `rgba(110,255,175,${1 - u})`; c.lineWidth = 7 * (1 - u) + 1; c.beginPath(); c.arc(q.x, q.y, q.r * (0.3 + 0.9 * u), 0, 7); c.stroke(); return; }
    c.save(); c.translate(q.x, q.y); c.globalAlpha = Math.min(1, (1 - u) * 2.2); const Z = q.r * (0.45 + 0.65 * Math.sqrt(u)); F.forEach((col, i) => { const R = Z * (1 - i * 0.27); c.fillStyle = col; c.beginPath(); for (let k = 0; k < 22; k++) { const w = k / 22 * 6.2832 + (q.s || 0) + i, z = k % 2 ? R * 0.72 : R * (0.95 + 0.2 * Math.sin(k * 5 + (q.s || 0) * 9)); c.lineTo(Math.cos(w) * z, Math.sin(w) * z); } c.closePath(); c.fill(); }); c.restore();
  }
  crate(c, q) { // Kisten zum Einsammeln, schweben ein wenig
    const y = q.y + Math.sin(this.t * 3 + q.x) * 2.2, [bg, ic] = BOX[q.t]; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(q.x, q.y + 14, 11, 3, 0, 0, 7); c.fill();
    c.fillStyle = '#23262d'; rr(c, q.x - 13, y - 13, 26, 26, 6); c.fill(); c.fillStyle = lin(c, 0, y - 11, 0, y + 11, bg, bg); rr(c, q.x - 11, y - 11, 22, 22, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.28)'; rr(c, q.x - 11, y - 11, 22, 9, 4); c.fill();
    c.save(); c.translate(q.x - 10, y - 10); c.scale(0.83, 0.83); c.strokeStyle = '#fff'; c.lineWidth = 2.8; c.lineCap = c.lineJoin = 'round'; c.stroke(P2(ic)); c.restore();
  }
  bot(c, b, i) {
    const { r } = BOTS[b.k], R = r * 1.12, w = this.look[i] ?? (b.x < CX ? -0.25 : Math.PI + 0.25);
    c.save(); c.translate(b.x, b.y + r - R); if (b.vx && !b.on) c.rotate(Math.max(-0.4, Math.min(0.4, b.vx / 900)));
    if (b.pow) { c.save(); c.shadowColor = '#ff7a1a'; c.shadowBlur = 16 * this.stage.k; }
    roboter(c, b.k, R, w, this.figs[i], COLORS[this.colors[i]]); if (b.pow) c.restore();
    if (b.arm) { c.strokeStyle = 'rgba(214,236,255,.9)'; c.lineWidth = 3; c.beginPath(); for (let q = 0; q <= 6; q++) c.lineTo(Math.cos(q * Math.PI / 3) * (r + 8), Math.sin(q * Math.PI / 3) * (r + 8)); c.stroke(); }
    if (b.froz) { c.fillStyle = 'rgba(170,230,255,.5)'; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); for (const [x, y] of [[-1.1, 1], [-1.2, -0.4], [-0.5, -1.2], [0.4, -1.05], [1.2, -0.5], [1.1, 1]]) c.lineTo(x * R, y * R); c.closePath(); c.fill(); c.stroke(); }
    if ((b.pois || b.venom) && Math.random() < 0.2) this.sp.add(b.x + (Math.random() - 0.5) * r, b.y - 6, 1, ['#8fe05a', '#5fae3a'], 14, { up: 26, g: -30, r: 3.5, life: 0.8 }); if (b.ice && Math.random() < 0.2) this.sp.add(b.x + (Math.random() - 0.5) * r, b.y - 6, 1, ['#d9f4ff', '#fff'], 14, { up: 20, g: -20, r: 3, life: 0.8 });
    if (b.hp > 0 && b.hp < BOTS[b.k].hp * 0.4 && Math.random() < 0.15) this.sp.add(b.x, b.y - 10, 1, ['rgba(50,45,55,.65)'], 14, { up: 30, g: -40, r: 5, life: 0.9 });
    if (b.shield) { const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r + 14); g.addColorStop(0, 'rgba(120,200,255,.05)'); g.addColorStop(1, 'rgba(120,200,255,.6)'); c.fillStyle = g; c.strokeStyle = '#d6ecff'; c.lineWidth = 2.5; c.beginPath(); for (let q = 0; q < 6; q++) c.lineTo(Math.cos(q * Math.PI / 3) * (r + 14), Math.sin(q * Math.PI / 3) * (r + 14)); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  }
  tafel(c, b, i) { // Name und Energie über dem Roboter
    const B = BOTS[b.k], y = Math.max(28, b.y - B.r - 23), x = Math.max(38, Math.min(AW - 38, b.x)), p = Math.max(0, b.hp / B.hp), col = COLORS[this.colors[i]];
    c.fillStyle = '#23262d'; rr(c, x - 14, y - 5, 48, 11, 3); c.fill(); c.fillStyle = '#0d0e12'; c.fillRect(x - 6, y - 2.5, 37, 6); c.fillStyle = col; c.fillRect(x - 6, y - 2.5, 37 * p, 6); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - 6, y - 2.5, 37 * p, 2);
    c.beginPath(); for (const [u, v] of [[-9, -10], [9, -10], [13, -6], [13, 7], [9, 11], [-9, 11], [-13, 7], [-13, -6]]) c.lineTo(x - 20 + u, y + v); c.closePath(); c.fillStyle = '#2b2f37'; c.fill(); c.strokeStyle = i === this.seat ? '#fff' : '#6d747f'; c.lineWidth = 1.6; c.stroke(); c.fillStyle = '#fff'; c.font = '700 12px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Math.max(0, b.hp), x - 20, y + 1);
    c.font = '700 11px Bricolage, sans-serif'; c.textAlign = 'left'; c.lineWidth = 3; c.strokeStyle = 'rgba(10,10,20,.75)'; c.lineJoin = 'round'; const n = this.names[i]; c.strokeText(n, x - 4, y - 11, 50); c.fillText(n, x - 4, y - 11, 50);
    if (!this.w && this.done[i]) { c.fillStyle = '#3fbf4e'; c.beginPath(); c.arc(x + 40, y, 7, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 37, y); c.lineTo(x + 39.4, y + 2.6); c.lineTo(x + 43.4, y - 2.4); c.stroke(); }
  }
  werte(c, dt) { // Antippen zeigt, was ein Roboter kann und was gerade wirkt
    const q = this.info, b = this.st.b[q.i], B = BOTS[b.k]; if ((q.t += dt) > 5 || !b.up) { this.info = null; return; }
    const W = weapons(b.k), t = [`${B.name}, ${b.hp} von ${B.hp} Energie`, `${W[2].name}${b.cd[0] ? ` (${b.cd[0]} Züge Pause)` : ' (bereit)'}`, `${W[3].name}${b.cd[1] ? ` (${b.cd[1]} Züge Pause)` : ' (bereit)'}`, [b.pow && 'mehr Schaden', b.arm && 'gepanzert', b.pois && 'vergiftet', b.froz && 'eingefroren', b.venom && 'Gift dabei', b.ice && 'Eis dabei'].filter(Boolean).join(', ')].filter(Boolean), hh = 14 + t.length * 18, x = Math.max(6, Math.min(AW - 196, b.x - 95)), y = b.y > 200 ? b.y - 62 - hh : b.y + 30;
    c.fillStyle = 'rgba(28,30,38,.95)'; c.strokeStyle = '#6d747f'; c.lineWidth = 2; rr(c, x, y, 190, hh, 7); c.fill(); c.stroke(); c.textAlign = 'left'; c.textBaseline = 'middle'; t.forEach((s, i) => { c.fillStyle = i ? '#d5dae4' : '#ffd21f'; c.font = `${i ? 600 : 800} 13px Bricolage, sans-serif`; c.fillText(s, x + 10, y + 17 + i * 18, 170); });
  }
  destroy() { this.stage.destroy(); }
}
const KREUZ = '<svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="#ffcf3a" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="14"/><path d="M24 4v13M24 31v13M4 24h13M31 24h13"/><circle cx="24" cy="24" r="1.5" fill="#ffcf3a"/></svg>';
const SHOT = { std: ['#5f7a2a', '#ffc21a', '#b9d066'], gas: ['#3f8f2a', '#d6ff9a', '#8fe05a'], ice: ['#4db8f0', '#fff', '#d9f4ff'], sog: ['#6a3fd0', '#e0d0ff', '#b79cff'] };
const paths = {}, P2 = (d) => paths[d] ||= new Path2D(d);
const BOX = [['#e2492f', 'M12 6v12M6 12h12'], ['#2fa8d6', 'M12 6v6l4 3M5 12a7 7 0 1 0 3-6'], ['#f08a2c', 'M13 5l-6 8h5l-1 6 6-8h-5z'], ['#5b7fd6', 'M12 5l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V7z'], ['#5fae3a', 'M10 5h4v4l4 8H6l4-8z'], ['#6cc7f2', 'M12 5v14M6 8.5l12 7M18 8.5l-12 7']];
// Bilder der Waffen: gelb und oliv wie Aufkleber auf dem Pult
const bild = (s) => `<svg viewBox="0 0 24 24" width="34" height="34" fill="#ffc21a" stroke="#1b1710" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${s}</svg>`;
const RAK = (x, y, w, z = 1, f = '#7f9a3a') => `<g transform="translate(${x} ${y}) rotate(${w}) scale(${z})"><path d="M-6-2.2L-11 0l5 2.2z" fill="#ff7a1a"/><path d="M8 0Q4-3.6-3-2.8L-6.5-4.500v9L-3 2.800Q4 3.6 8 0z" fill="${f}"/><path d="M-1-3v6" stroke="#ffc21a" stroke-width="1.6"/></g>`;
const KNALL = '<path d="M12 3l2 5 5-2-2 5 5 1-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-1-2-5 5 2z"';
const ICON = {
  sprung: bild('<ellipse cx="11" cy="19" rx="8" ry="2.6"/><path d="M8 17C7 10 10 6 14.5 6V3l6 5-6 5v-3c-3 0-4 3-3.5 7z"/>'), rakete: bild(RAK(12, 12, -45, 1.25)),
  praller: bild('<path d="M2 21q3-9 6 0 3-6 6 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-dasharray="1.5 2"/><circle cx="16" cy="9" r="6" fill="#d9771f"/><path d="M10 9h12M16 3v12" fill="none"/>'), schild: bild('<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z" fill="#5cc4f5"/><path d="M12 5v13M7 10h10" stroke="#fff" stroke-width="1.8"/>'),
  trio: bild(RAK(12, 6, -28, 0.85) + RAK(13, 12.5, -8, 0.85) + RAK(12, 19, 12, 0.85)), satz: bild('<path d="M3 21l3-4 2 3 4-5 3 5 3-3 3 4z" fill="#ff7a1a"/><path d="M8 14C7 8 10 5 13 5V2l6 4.5-6 4.500V8c-2 0-3 2-2.5 6z"/>'),
  toast: bild('<path d="M2 8h5M1 12h5M2 16h5" stroke="#ff7a1a" stroke-width="1.8"/><path d="M9 7q0-3 3-3h7q3 0 3 3 0 2-1 2.500V18q0 2-2 2h-7q-2 0-2-2V9.500Q9 9 9 7z" fill="#b8692a"/><path d="M11.5 8q0-1.6 1.5-1.600h5q1.5 0 1.5 1.600V17q0 .8-.8.8h-6.400q-.8 0-.8-.8z" fill="#f4c27a" stroke="none"/>'), bombe: bild('<circle cx="11" cy="14" r="8" fill="#3b3f4a"/><path d="M8 11q1-2 3-2" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M16 8l3-3" stroke="#c9a36a" stroke-width="2.2"/><path d="M20 1l.8 2.200L23 4l-2.2.8L20 7l-.8-2.200L17 4l2.2-.8z"/>'),
  blitz: bild('<path d="M14 1L5 13h6l-3 10 11-14h-6z" fill="#ffe14a"/>'), gas: bild('<path d="M6 19a4 4 0 0 1-1-7.5 5 5 0 0 1 8-5 5 5 0 0 1 7 5A4 4 0 0 1 18 19z" fill="#7fd84a"/><path d="M9 12h.01M14 12h.01M9.5 15.500q2-1.5 4 0" stroke-width="2" fill="none"/>'),
  sog: bild('<path d="M12 12a1.5 1.5 0 1 1 1.5 1.500C10 14 8 11 9.5 8.5 12 5 18 6.5 18 12c0 6-8 8.5-12.5 4.500C1 12 4 3 12 3" fill="none" stroke="#b79cff" stroke-width="2.8"/>'), stampfer: bild('<path d="M12 2v7M9 7l3 4 3-4" fill="none" stroke="#ffc21a" stroke-width="2.6"/><path d="M2 20l3-5 3 3 4-6 4 6 3-3 3 5z" fill="#ff7a1a"/>'),
  frost: bild(RAK(12, 12, -45, 1.2, '#8fe0ff') + '<path d="M18 15v7M15 16.700l6 3.500M21 16.700l-6 3.5" stroke="#fff" stroke-width="1.5"/>'), port: bild('<ellipse cx="12" cy="12" rx="7" ry="10" fill="#35e08d"/><ellipse cx="12" cy="12" rx="3.5" ry="6.5" fill="#0f5a3a"/><path d="M12 8v8" stroke="#eafff2" stroke-width="1.6"/>'),
};
