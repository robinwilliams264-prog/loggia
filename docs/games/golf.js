import { LEVELS, GOLF_MODES, GW, GH, BALL, HOLE, DEEP, VMAX, TICKS_PER_MS, moverAt, spinAt, newWorld, stepWorld, inPoly } from '../shared/golf.js';
import { Pull, aimLine, meter, heat, Roller, DIMPLES, rolling, Stage, COLORS, fx, rr, orb, lin, grain, tint, drawCap, Sparks } from '../ui.js';
const poly = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const zone = (c, z) => { if (z.r) { c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); } else rr(c, z.x, z.y, z.w, z.h, 6); };
const THEMES = { // Rasen hell/dunkel, Bande hell/dunkel, Umgebung hell/dunkel, Bandenfarbe
  rasen: ['#86d96f', '#74cc60', '#ffffff', '#c9d3c4', '#2f9e7a', '#23856a', '#ff7a4d'],
  eis: ['#e2f5ff', '#cbe9fa', '#ffffff', '#a9c4e6', '#5b93d8', '#4179c2', '#3f7fe0'],
  strand: ['#a9e070', '#98d35f', '#fffaf0', '#dcc7a0', '#f3d596', '#e8c27b', '#1fa7a0'],
  bonbon: ['#dccbff', '#ccb6fb', '#ffffff', '#e3b8d6', '#ff9fc8', '#f486b6', '#e2478f'],
  nacht: ['#4a9dab', '#3d8c9b', '#ffe9a8', '#b98a45', '#2b2558', '#211b46', '#8f5fe0'],
};
const TIPS = [['slopes', 'Schräge: Die Pfeile zeigen, wohin der Ball driftet'], ['spinners', 'Windmühle: Pass den richtigen Moment ab'], ['gum', 'Kaugummi klebt und bremst den nächsten Schlag'], ['jumps', 'Trampolin: Der Ball fliegt über Hindernisse am Boden'], ['magnets', 'Magnet: Er zieht rollende Bälle an'], ['ice', 'Eis: Der Ball schlittert weit'], ['pipes', 'Portal: Rein und woanders wieder raus'], ['boosts', 'Turbofeld: Es schiebt den Ball an'], ['sand', 'Sand: Hier wird der Ball langsam']];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, GW, GH); this.t = 0; this.sp = new Sparks(); this.queue = [];
    this.sight = { leicht: [2400, 2], mittel: [200, 1], schwer: [110, 0] }[GOLF_MODES[x.mode].diff]; // Ziellinie: Rechenschritte und wie viele Banden sie zeigt
    this.load(snap);
    this.stage.ondown = (p) => {
      this.intro = 0; const m = this.map; // Karte antippen oder, wenn man nicht dran ist, ziehen: umschauen
      if (m && p.x > m.x - 6 && p.x < m.x + m.w + 6 && p.y > m.y - 6 && p.y < m.y + m.h + 6) { this.look = { id: p.id, map: { ...m } }; this.peek(p); fx('tap', 0.4); return; }
      if (!this.free() && this.big()) { this.look = { id: p.id, x: p.x, y: p.y, cx: this.cx, cy: this.cy, to: [this.cx, this.cy] }; return; }
      if (this.free() && !this.drag) { this.drag = new Pull(p, 175, 1.35); fx('tap', 0.5); }
    };
    this.stage.onmove = (p) => { if (this.look?.id === p.id) { this.peek(p); return; } if (this.drag?.id === p.id) this.drag.move(p); };
    this.stage.onup = (p) => { if (this.look?.id === p.id) { this.look = null; return; } if (this.drag?.id === p.id) { this.drag.end(p); const v = this.aim(); this.drag = null; if (v && this.free()) this.shoot(v); } };
    this.stage.oncancel = () => { this.drag = null; this.look = null; };
  }
  big() { return this.l.w > GW || this.l.h > GH; }
  peek(p) { const q = this.look; q.to = q.map ? [(p.x - q.map.x) / q.map.k - GW / 2, (p.y - q.map.y) / q.map.k - GH / 2] : [q.cx + q.x - p.x, q.cy + q.y - p.y]; }
  // Kamera: folgt weich dem Ball, schaut beim Zielen in Schussrichtung voraus und zeigt am Anfang einmal das Loch
  camera(dt, v) {
    const l = this.l, lim = (x, m, s) => (m <= s ? (m - s) / 2 : Math.max(0, Math.min(m - s, x))); let to, k = 7;
    if (!this.big()) { this.cx = this.cy = 0; return; }
    const w = this.w, i = w ? (w.b[w.p] && !w.b[w.p].over ? w.p : Math.max(0, w.b.findIndex((s) => s && !s.over))) : this.turn >= 0 ? this.turn : this.last ?? 0; this.last = w ? w.p : i;
    const [x, y] = this.spot(w && w.over ? w.p : i), up = this.free() ? 90 : 20;
    if (this.intro > 0) { this.intro -= dt; to = this.intro > 1.5 ? [l.hole[0] - GW / 2, l.hole[1] - GH / 2] : [x - GW / 2, y - GH / 2 - up]; k = this.intro > 1.5 ? 99 : 3.2; }
    else if (this.look) { to = this.look.to; k = 14; }
    else if (v) { const p = Math.hypot(v.vx, v.vy) / VMAX; to = [x - GW / 2 + v.vx / VMAX / p * (50 + 60 * p), y - GH / 2 + v.vy / VMAX / p * (90 + 110 * p)]; k = 5; }
    else if (this.drag) return;
    else { const s = w?.b[i]; to = [x - GW / 2 + (s ? s.vx * 0.12 : 0), y - GH / 2 - (s ? 0 : up) + (s ? s.vy * 0.12 : 0)]; k = s ? 9 : 5; }
    const f = this.cx === undefined ? 1 : 1 - Math.exp(-k * dt), a = lim(to[0], l.w, GW), b = lim(to[1], l.h, GH); this.cx = (this.cx ?? a) + (a - (this.cx ?? a)) * f; this.cy = (this.cy ?? b) + (b - (this.cy ?? b)) * f;
  }
  // Die ganze Bahn wird einmal gemalt, danach nur der sichtbare Ausschnitt kopiert
  scene(c) {
    const l = this.l, k = Math.min(this.stage.k, this.big() ? 2.2 : 3), id = l.name + k; let b = this.bg;
    if (b?.id !== id) { b = this.bg ||= { cv: document.createElement('canvas') }; b.id = id; b.k = k; b.cv.width = Math.round(l.w * k); b.cv.height = Math.round(l.h * k); const q = b.cv.getContext('2d'); q.setTransform(k, 0, 0, k, 0, 0); this.gk = k; this.ground(q, l); }
    c.save(); rr(c, 0, 0, GW, GH, 18); c.clip(); c.drawImage(b.cv, this.cx * k, this.cy * k, GW * k, GH * k, 0, 0, GW, GH); c.restore();
  }
  // Übersicht mit Ausschnitt, Bällen und Loch; dazu am Rand ein Fähnchen Richtung Loch
  overview(c) {
    const l = this.l; this.map = null; if (!this.big() || this.card) return;
    const [bx] = this.spot(this.turn >= 0 ? this.turn : this.last ?? 0), k = Math.min(84 / l.w, 128 / l.h), w = l.w * k, hh = l.h * k, side = bx - this.cx > GW / 2 ? 0 : 1; if (this.sideT === undefined || !this.drag) this.sideT = side;
    const m = this.map = { x: this.sideT ? GW - w - 12 : 12, y: 50, w, h: hh, k };
    c.save(); c.globalAlpha = this.drag ? 0.55 : 0.92; c.fillStyle = 'rgba(24,16,40,.82)'; rr(c, m.x - 6, m.y - 6, w + 12, hh + 12, 10); c.fill(); c.translate(m.x, m.y); c.scale(k, k); poly(c, l.outline); c.fillStyle = THEMES[l.theme || 'rasen'][0]; c.fill();
    for (const z of l.water || []) { zone(c, z); c.fillStyle = '#3d8fe0'; c.fill(); } for (const z of l.sand || []) { zone(c, z); c.fillStyle = '#efd595'; c.fill(); }
    c.fillStyle = '#e2492f'; c.beginPath(); c.arc(...l.hole, 5 / k, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.6 / k; c.stroke();
    this.b.forEach((b, i) => { if (this.s.out[i] || b.sunk || b.done || (!b.on && i !== this.turn)) return; c.fillStyle = COLORS[this.colors[i]]; c.beginPath(); c.arc(...this.spot(i), 4 / k, 0, 7); c.fill(); c.stroke(); });
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.strokeRect(this.cx, this.cy, GW, GH); c.restore();
    const hx = l.hole[0] - this.cx, hy = l.hole[1] - this.cy; if (hx > 8 && hx < GW - 8 && hy > 0 && hy < GH) return;
    const a = Math.atan2(hy - GH / 2, hx - GW / 2), f = Math.min(150 / Math.abs(Math.cos(a) || 1e-6), 262 / Math.abs(Math.sin(a) || 1e-6)), x = GW / 2 + Math.cos(a) * f; let y = Math.max(74, GH / 2 + Math.sin(a) * f);
    if (x > m.x - 32 && x < m.x + w + 32 && y < m.y + hh + 36) y = m.y + hh + 36; // nie über der Karte
    c.save(); c.translate(x, y); c.fillStyle = 'rgba(24,16,40,.85)'; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill(); c.save(); c.rotate(a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(25, 0); c.lineTo(17, -6); c.lineTo(17, 6); c.fill(); c.restore(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, 9); c.lineTo(-4, -9); c.stroke(); c.fillStyle = '#ff5a3c'; c.beginPath(); c.moveTo(-4, -9); c.lineTo(8, -5); c.lineTo(-4, 0); c.fill(); c.restore();
  }
  load(s) {
    this.s = s; this.l = LEVELS[s.holes[s.hi]]; this.drag = null; this.card = null; this.w = null; this.queue = [];
    this.apply(s); this.cx = this.cy = undefined; this.look = null; this.intro = this.big() && !this.b.some((b) => b.strokes) ? 2.9 : 0;
    const tip = TIPS.find(([k]) => this.l[k]); if (tip && !this.b[this.seat].strokes) this.tip = { t: 0, s: tip[1] };
  }
  apply(d) {
    this.b = d.balls.map((b, i) => ({ ...b, trail: [], sp: this.b?.[i]?.sp || new Roller(DIMPLES) })); this.turn = d.turn; this.w = null;
    this.setTurn(d.turn); this.setTimer(d.deadline); this.scoresUp();
    const me = this.b[this.seat], n = `${this.l.name} (${this.s.hi + 1}/${this.s.holes.length}), Par ${this.l.par}`;
    this.status(d.turn === this.seat ? `${n}. Dein ${me.strokes + 1}. Schlag von ${this.l.max}` : d.turn < 0 ? n : `${n}. ${this.names[d.turn]} ist dran`);
  }
  // Zu mehreren zählen Punkte pro Loch, allein die Schläge
  scoresUp() { this.setScores(this.names.length > 1 ? this.s.pts : this.s.scores.map((q, i) => q.reduce((a, b) => a + b, 0) + (this.card ? 0 : this.b[i].strokes))); }
  tick() { return Math.max(0, Math.floor(this.vt ?? this.real())); }
  real() { return (this.now() - this.s.start) * TICKS_PER_MS; }
  // Eigene Uhr: läuft gleichmäßig mit den Bildern und zieht sanft zur Serverzeit. So ruckelt nichts, auch wenn das Netz schwankt.
  clock(dt) {
    const goal = this.real(); if (this.vt === undefined || Math.abs(goal - this.vt) > 700) { this.vt = goal; return; }
    this.vt += dt * 1000 * TICKS_PER_MS; this.vt += (goal - this.vt) * Math.min(1, dt * 3);
  }
  free() { return this.turn === this.seat && !this.w && !this.card && !this.queue.length && !this.b[this.seat].done; }
  aim() {
    const v = this.drag.look(), p = v && v.p * (VMAX - 1);
    return v && { vx: Math.round(v.x * p), vy: Math.round(v.y * p) || (Math.round(v.x * p) ? 0 : 1) };
  }
  shoot({ vx, vy }) { // sofort losrollen, der Server bestätigt gleich
    const tick = this.tick();
    this.w = newWorld(this.l, this.b, this.seat, vx, vy, tick); this.mine = { vx, vy, tick }; this.end = null; this.over = false;
    fx('putt', Math.hypot(vx, vy) / VMAX); this.setTimer(0);
    this.send({ k: 'shot', vx, vy, tick });
    clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.mine && !this.end) { this.w = null; this.mine = null; } }, 4000);
  }
  on(d) {
    if (d.k === 'shot' && this.mine && d.p === this.seat && d.vx === this.mine.vx && d.vy === this.mine.vy && d.tick === this.mine.tick) { this.mine = null; this.end = d; return; }
    if (d.k === 'shot') this.mine = null;
    this.queue.push(d); if (!this.w || this.mine) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k === 'shot') { this.w = newWorld(this.l, d.from, d.p, d.vx, d.vy, d.tick); this.vt = d.tick; this.over = false; this.end = d; this.drag = null; this.setTimer(0); fx('putt', 0.6 * Math.hypot(d.vx, d.vy) / VMAX); return; }
    if (d.k === 'hole') { this.vt = undefined; this.load(d.s); }
    else if (d.k === 'card') { this.s.scores = d.scores; this.s.pts = d.pts; this.card = d; this.scoresUp(); fx('goal', 0.6); }
    else { if (d.k === 'out') this.s.out[d.p] = true; this.apply(d); if (d.k === 'skip') { fx('oops', 0.4); if (d.p === this.seat) this.status('Zeit um, das kostet einen Schlag'); } }
    this.next();
  }
  run(tick) {
    const w = this.w; let guard = 1400;
    while (!w.over && w.tick + w.n < tick && guard--) {
      const was = w.b.map((s) => s && (s.sunk || s.reset));
      stepWorld(w);
      if (w.knock > 12) { fx('clack', w.knock / 300); if (w.knock > 220) this.shake = 0.12; this.sp.add(w.kx, w.ky, 7, ['#fff', '#ffd23f'], 100, { r: 2.2, life: 0.35, g: 0 }); }
      w.b.forEach((s, i) => {
        if (!s) return;
        if (s.lip && !s.sunk) {
          if (s.z > 0) fx('rattle'); else { fx('lip', s.lip / 300); this.sp.add(s.x, s.y, 5, ['#fff', '#d9f2dc'], 60, { r: 1.6, life: 0.3 }); }
          if (!s.z && !this.over && i === w.p) { this.over = true; this.tip = { t: 0, s: s.lip > 150 ? (i === this.seat ? 'Zu fest, drüber gerollt!' : 'Drüber gerollt!') : 'Knapp! Von der Kante abgelenkt' }; }
        }
        if (s.sunk && !was[i]) { fx('sink'); this.b[i].pop = 0.6; this.sp.add(s.x, s.y, 26, ['#f5b82e', '#fff', COLORS[this.colors[i]]], 150, { up: 60 }); }
        if (s.reset && !was[i]) { fx('splash'); this.sp.add(s.wx ?? s.x, s.wy ?? s.y, 24, ['#fff', '#9fd0ff', '#5aa5ee'], 110, { up: 70 }); }
        if (s.over || was[i]) return;
        if (s.jump) { fx('power', 0.8); this.sp.add(s.x, s.y, 10, ['#fff', '#ffd23f'], 90, { g: 0 }); }
        if (s.stuck) { fx('oops', 0.5); this.sp.add(s.x, s.y, 9, ['#ff9ccb', '#ffd3e6'], 60, { g: 0 }); }
        if (s.pipe) { fx('pipe'); this.sp.add(s.x, s.y, 8, ['#fff', '#bfe3d6'], 60, { g: 0 }); this.b[i].trail = []; }
        if (s.hit > 90) this.sp.add(s.x, s.y, 3, ['#ffe2b0', '#fff'], 70, { r: 1.8, life: 0.3 });
        if (s.hit > 12) fx('wall', s.hit / 420);
      });
    }
    const f = Math.max(0, Math.min(1, this.vt - w.tick - w.n)) / 240; // zwischen zwei Rechenschritten weiterschieben
    w.b.forEach((s, i) => { const b = this.b[i]; if (!s) return; const x = s.x + (s.over ? 0 : s.vx * f), y = s.y + (s.over ? 0 : s.vy * f); if (b.on) b.sp.roll(x - b.x, y - b.y, BALL * 1.6); b.x = x; b.y = y; b.on = true; b.sim = s; b.gone = s.reset || s.sunk; if (!s.over) { b.trail.push([s.x, s.y]); if (b.trail.length > 16) b.trail.shift(); } });
    const me = w.b[w.p]; if (me && !me.over && !(me.air > 0)) { // Untergrund hören und spüren
      const v = Math.hypot(me.vx, me.vy), on = (k) => (this.l[k] || []).some((z) => (z.r ? Math.hypot(me.x - z.x, me.y - z.y) < z.r : me.x > z.x && me.x < z.x + z.w && me.y > z.y && me.y < z.y + z.h)), sand = on('sand');
      rolling(v / 500, sand ? 2600 : on('ice') ? 1500 : 380); if (sand && v > 30 && w.n - (this.gr || 0) > 14) { this.gr = w.n; fx('grit'); this.sp.add(me.x, me.y, 2, ['#efd595', '#c79f55'], 50, { r: 1.7, life: 0.35 }); } else if (w.n < (this.gr || 0)) this.gr = 0;
    }
    if (!w.over || !this.end) return;
    const d = this.end; this.end = null; clearTimeout(this.wt); this.apply(d);
    const nm = (i) => (i === this.seat ? 'Du' : this.names[i]);
    if (d.home.length) this.tip = { t: 0, s: d.home.map((i) => `${nm(i)}: Platz besetzt, zurück zum Abschlag`).join(' · ') };
    else if (d.water.includes(d.p)) this.tip = { t: 0, s: `${nm(d.p)}: Platsch, ein Strafschlag` };
    else if (d.water.length) this.tip = { t: 0, s: `${nm(d.water[0])}: ins Wasser geschossen!` };
    this.next();
  }
  frame(dt) {
    this.clock(dt); const c = this.stage.begin(), l = this.l, tick = this.tick();
    this.t += dt;
    if (this.w) this.run(tick);
    const v = this.drag && this.free() && this.aim(); this.camera(dt, v); this.scene(c);
    this.shake = Math.max(0, (this.shake || 0) - dt); c.save(); if (this.shake) c.translate((Math.random() - 0.5) * 20 * this.shake, (Math.random() - 0.5) * 20 * this.shake);
    rr(c, 0, 0, GW, GH, 18); c.clip(); c.translate(-this.cx, -this.cy); this.live(c, l);
    if (v) this.sightline(c, l, v, tick);
    const order = this.b.map((_, i) => i).sort((a, b) => (a === this.seat) - (b === this.seat));
    for (const i of order) this.ball(c, l, i, dt);
    this.moving(c, l, tick);
    this.sp.draw(c, dt); c.restore(); this.overview(c);
    if (this.drag && this.free()) meter(c, 10, 8, GW - 20, v ? Math.hypot(v.vx, v.vy) / VMAX : null);
    if (this.tip && (this.tip.t += dt) < 3.4 && !this.card && !this.drag) { const q = this.tip, a = Math.min(1, q.t * 5, (3.4 - q.t) * 3); c.globalAlpha = a; c.font = '700 14px Bricolage, sans-serif'; const w = Math.min(340, c.measureText(q.s).width + 28); c.fillStyle = 'rgba(42,31,61,.9)'; rr(c, 180 - w / 2, 8, w, 30, 15); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.s, 180, 24, w - 16); c.globalAlpha = 1; }
    if (this.card) this.drawCard(c);
  }
  spot(i) { const b = this.b[i]; return b.on ? [b.x, b.y] : this.l.tee; }
  // Zielhilfe: hinten das gespannte Gummiband, vorne der echte Weg des Balls. Er stammt aus derselben Rechnung wie der Schlag.
  sightline(c, l, v, tick) {
    const w = newWorld(l, this.b, this.seat, v.vx, v.vy, tick), s = w.b[this.seat], p = Math.hypot(v.vx, v.vy) / VMAX, ux = v.vx / VMAX / p, uy = v.vy / VMAX / p, col = heat(p), x0 = s.x, y0 = s.y;
    c.lineCap = 'round'; for (const [q, z] of [['rgba(18,12,31,.4)', 9], ['rgba(255,255,255,.75)', 5]]) { c.strokeStyle = q; c.lineWidth = z; c.beginPath(); c.moveTo(x0 - ux * 11, y0 - uy * 11); c.lineTo(x0 - ux * (13 + 44 * p), y0 - uy * (13 + 44 * p)); c.stroke(); }
    const [max, walls] = this.sight, parts = [[[x0 + ux * 11, y0 + uy * 11]]], hits = []; let x = x0, y = y0, bounce = 0, end = '', cool = 0;
    for (let n = 0; n < max && !w.over; n++) {
      stepWorld(w); const d = Math.hypot(s.x - x, s.y - y); if (d > 25) parts.push([]); x = s.x; y = s.y;
      if (Math.hypot(x - x0, y - y0) > 11 || n > 60) parts.at(-1).push([x, y]);
      if (w.knock) { end = 'ball'; break; }
      if (s.sunk) { end = 'loch'; break; }
      if (s.reset) { end = 'wasser'; break; }
      if (s.hit > 3 && n - cool > 4) { cool = n; hits.push([x, y]); if (bounce++ >= walls) { end = 'bande'; break; } }
    }
    if (w.over && !end) end = 'liegt';
    parts.forEach((q, i) => aimLine(c, q, col, 3.6, i === parts.length - 1 && !['ball', 'loch', 'bande', 'liegt'].includes(end)));
    c.lineWidth = 2; for (const [a, b] of hits) { c.fillStyle = 'rgba(255,255,255,.35)'; c.strokeStyle = '#fff'; c.beginPath(); c.arc(a, b, BALL, 0, 7); c.fill(); c.stroke(); } // hier berührt der Ball die Bande
    if (end === 'liegt' && this.sight[1]) { c.fillStyle = 'rgba(255,255,255,.4)'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, BALL, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y, BALL + 6, 0, 7); c.stroke(); }
    if (end === 'loch' && this.sight[1]) { c.strokeStyle = '#7ee08a'; c.lineWidth = 4; c.beginPath(); c.arc(l.hole[0], l.hole[1], HOLE + 6 + Math.sin(this.t * 8) * 1.5, 0, 7); c.stroke(); }
    if (end === 'ball') {
      c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, BALL, 0, 7); c.stroke();
      w.b.forEach((q, i) => { if (q && i !== this.seat && !q.over) { const u = Math.hypot(q.vx, q.vy) || 1, z = 20 + 40 * Math.min(1, u / 400); aimLine(c, [[q.x, q.y], [q.x + q.vx / u * z, q.y + q.vy / u * z]], '#fff', 3); } });
    }
  }
  ball(c, l, i, dt) {
    const b = this.b[i], mine = i === this.seat, turn = i === this.turn && !this.w, sim = this.w?.b[i], col = COLORS[this.colors[i]];
    let r = BALL;
    if (this.s.out[i]) return;
    if (b.pop > 0) b.pop -= dt; else if (b.sunk || (this.w && b.gone) || (b.done && !sim)) return;
    if (!b.on && !turn) return; // wartet noch neben der Bahn
    let [x, y] = this.spot(i);
    const z = b.pop > 0 ? 1 : Math.min(1, (sim?.z || 0) / DEEP); // im Loch: rutscht zur Mitte, wird kleiner und dunkler
    if (z > 0) {
      const [hx, hy] = l.hole, u = b.pop > 0 ? 1 - b.pop / 0.6 : 0, k = Math.min(1, u * 2.4), R = BALL * (1 - 0.12 * z - 0.45 * u), px = x + (hx - x) * k, py = y + (hy - y) * k + 3 * u;
      c.save(); if (z > 0.3) { c.beginPath(); c.arc(hx, hy, HOLE + (1 - z) * 9, 0, 7); c.clip(); } this.skin(c, b, px, py, R, col); c.fillStyle = `rgba(0,0,0,${0.35 * z + 0.6 * u})`; c.beginPath(); c.arc(px, py, R + 1.4, 0, 7); c.fill(); c.restore(); return;
    }
    b.trail.forEach(([p, q], k) => { c.globalAlpha = k * 0.03; c.fillStyle = tint(col, 0.5); c.beginPath(); c.arc(p, q, r * k / 16, 0, 7); c.fill(); }); c.globalAlpha = 1;
    const up = sim?.air > 0 ? Math.sin(sim.air / 100 * Math.PI) : 0; if (up) r *= 1 + up * 0.7;
    c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.arc(x + 2, y + 3.5, r, 0, 7); c.fill();
    if (turn && !this.drag) { const q = 13 + 3 * Math.sin(this.t * 5); c.strokeStyle = mine ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.45)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, q, 0, 7); c.stroke(); }
    c.save(); c.translate(0, -up * 26); this.skin(c, b, x, y, r, col);
    if ((l.gum || []).some((z) => (z.r ? Math.hypot(x - z.x, y - z.y) < z.r : x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h)) && (!sim || sim.glued)) { c.strokeStyle = '#ff9ccb'; c.lineWidth = 3; for (let q = 0; q < 5; q++) { const w = q * 1.257 + 0.4; c.beginPath(); c.moveTo(x + Math.cos(w) * r * 0.8, y + Math.sin(w) * r * 0.8); c.lineTo(x + Math.cos(w) * (r + 7), y + Math.sin(w) * (r + 7)); c.stroke(); } }
    c.restore();
  }
  skin(c, b, x, y, r, col) {
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r + 1.2, 0, 7); c.fill(); orb(c, x, y, r, col);
    b.sp.draw(c, x, y, r, 0.15, 'rgba(0,0,0,.2)'); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.42, r * 0.26, r * 0.17, -0.7, 0, 7); c.fill();
  }
  moving(c, l, tick) {
    for (const m of l.movers || []) { const x = moverAt(m, tick).x; c.fillStyle = 'rgba(0,0,0,.3)'; rr(c, x + 2, m.y + 7, m.w, m.h, 4); c.fill(); c.fillStyle = '#b9b3c6'; rr(c, x, m.y + 2, m.w, m.h, 4); c.fill(); c.fillStyle = '#f4f7f5'; rr(c, x, m.y - 3, m.w, m.h, 4); c.fill(); c.save(); c.clip(); c.fillStyle = '#e2492f'; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(x + k * 24, m.y - 3); c.lineTo(x + k * 24 + 12, m.y - 3); c.lineTo(x + k * 24 + 4, m.y - 3 + m.h); c.lineTo(x + k * 24 - 8, m.y - 3 + m.h); c.fill(); } c.restore(); }
    for (const m of l.spinners || []) {
      const a = spinAt(m, tick), w = Math.atan2(a.y, a.x);
      for (const [dy, dark] of [[8, 1], [0, 0]]) { c.save(); c.translate(m.x + dy * 0.3, m.y + dy); c.rotate(w); if (dark) c.fillStyle = 'rgba(0,0,0,.3)'; else c.fillStyle = lin(c, 0, -6, 0, 6, '#fff', '#e3dcec', '#a79fb8'); rr(c, -m.r, -5, m.r * 2, 10, 5); c.fill(); if (!dark) { c.fillStyle = '#e2492f'; for (const q of [-1, 1]) { rr(c, q > 0 ? m.r - 20 : -m.r, -5, 20, 10, 5); c.fill(); rr(c, q > 0 ? m.r * 0.45 : -m.r * 0.45 - 10, -5, 10, 10, 1); c.fill(); } } c.restore(); }
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(m.x + 2, m.y + 6, 12, 0, 7); c.fill(); drawCap(c, m.x, m.y, 13, 'gelb');
    }
    const [hx, hy] = l.hole, near = this.b.some((b) => b.on && Math.hypot(b.x - hx, b.y - hy) < 45);
    c.globalAlpha = near ? 0.35 : 1; c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 20, hy + 9); c.stroke(); c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx, hy - 46); c.stroke();
    c.fillStyle = '#e2492f'; c.beginPath(); c.moveTo(hx, hy - 46); c.quadraticCurveTo(hx + 13, hy - 48 + Math.sin(this.t * 5) * 3, hx + 27, hy - 38 + Math.sin(this.t * 4) * 2); c.lineTo(hx, hy - 29); c.fill(); c.globalAlpha = 1;
  }
  // Deko rund um die Bahn, je nach Welt
  deco(c, kind, x, y) {
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x + 3, y + 10, 14, 6, 0, 0, 7); c.fill();
    if (kind === 'eis') { for (const [d, w] of [[8, 15], [-2, 12], [-11, 8]]) { c.fillStyle = '#2f7a6a'; c.beginPath(); c.moveTo(x - w, y + d); c.lineTo(x, y + d - 15); c.lineTo(x + w, y + d); c.fill(); c.fillStyle = '#f3fbff'; c.beginPath(); c.moveTo(x - w * 0.5, y + d - 7); c.lineTo(x, y + d - 15); c.lineTo(x + w * 0.5, y + d - 7); c.lineTo(x + 2, y + d - 9); c.fill(); } } else if (kind === 'strand') { c.strokeStyle = '#8f5a34'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 9); c.quadraticCurveTo(x - 4, y, x + 2, y - 9); c.stroke(); for (let k = 0; k < 6; k++) { const w = k * 1.047 + 0.3; c.strokeStyle = k % 2 ? '#3f9a57' : '#58b86c'; c.lineWidth = 4.5; c.beginPath(); c.moveTo(x + 2, y - 9); c.quadraticCurveTo(x + 2 + Math.cos(w) * 10, y - 15 + Math.sin(w) * 7, x + 2 + Math.cos(w) * 17, y - 7 + Math.sin(w) * 12); c.stroke(); } orb(c, x + 3, y - 6, 3, '#8f5a34'); } else if (kind === 'bonbon') { c.strokeStyle = '#fff'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x, y - 6); c.stroke(); orb(c, x, y - 9, 12, '#ff7ab0'); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); for (let q = 0; q < 14; q += 0.4) c.lineTo(x + Math.cos(q) * q * 0.72, y - 9 + Math.sin(q) * q * 0.72); c.stroke(); } else if (kind === 'nacht') { const g = c.createRadialGradient(x, y - 9, 1, x, y - 9, 26); g.addColorStop(0, 'rgba(255,225,140,.75)'); g.addColorStop(1, 'rgba(255,225,140,0)'); c.fillStyle = g; c.fillRect(x - 26, y - 35, 52, 52); c.strokeStyle = '#120c1f'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x, y - 4); c.stroke(); orb(c, x, y - 9, 7, '#ffdf8a'); } else { orb(c, x, y + 4, 12, '#b5563a'); for (let k = 0; k < 7; k++) orb(c, x + Math.cos(k * 0.9) * 9, y - 3 + Math.sin(k * 0.9) * 8, 6.5, k % 2 ? '#2f8f55' : '#46a868'); orb(c, x - 3, y - 6, 3, '#ff7ab0'); orb(c, x + 5, y, 3, '#ffd23f'); }
  }
  // Unbewegter Teil der Bahn: Pflaster, Rasen, Banden, Deko
  ground(c, l) {
    const TH = THEMES[l.theme || 'rasen'];
    c.fillStyle = TH[4]; if (this.big()) c.fillRect(0, 0, l.w, l.h); else { rr(c, 0, 0, l.w, l.h, 18); c.fill(); } c.save(); if (!this.big()) c.clip();
    c.fillStyle = TH[5]; c.save(); c.globalAlpha = 0.55; for (let y = 0, k = 0; y < l.h + 40; y += 40, k++) for (let x = k % 2 ? 40 : 0; x < l.w + 40; x += 80) { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fill(); } c.restore(); // ruhiges Punktmuster
    const near = (x, y) => l.outline.some(([ax, ay], k) => { const [bx, by] = l.outline[(k + 1) % l.outline.length], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(ax + ex * t - x, ay + ey * t - y) < 34; }), set = [];
    for (let y = 30; y < l.h; y += 34) for (let x = 20; x < l.w; x += 31) { const px = x + (y * 7) % 11, py = y + (x * 5) % 13; if (px < l.w - 14 && py < l.h - 16 && !inPoly(l.outline, px, py) && !near(px, py) && set.every(([a, b]) => Math.hypot(a - px, b - py) > 96)) { set.push([px, py]); this.deco(c, l.theme, px, py); } }
    c.lineJoin = 'round'; const K = this.gk;
    // Bande: weicher Schatten, farbige Kante, heller runder Rand
    c.save(); c.shadowColor = 'rgba(0,0,0,.42)'; c.shadowBlur = 14 * K; c.shadowOffsetY = 9 * K; poly(c, l.outline); c.strokeStyle = tint(TH[6], -0.35); c.lineWidth = 26; c.stroke(); c.restore();
    c.save(); c.translate(0, 5); poly(c, l.outline); c.strokeStyle = tint(TH[6], -0.3); c.lineWidth = 25; c.stroke(); c.restore();
    poly(c, l.outline); c.strokeStyle = TH[6]; c.lineWidth = 25; c.stroke(); c.strokeStyle = TH[3]; c.lineWidth = 15; c.stroke(); c.strokeStyle = TH[2]; c.lineWidth = 12; c.stroke();
    c.save(); poly(c, l.outline); c.clip();
    c.fillStyle = TH[0]; c.fillRect(0, 0, l.w, l.h); c.fillStyle = TH[1]; for (let y = 0; y < l.h; y += 36) for (let x = (y / 36) % 2 ? 36 : 0; x < l.w; x += 72) c.fillRect(x, y, 36, 36); // Karomuster
    for (const z of l.ice || []) { zone(c, z); c.fillStyle = lin(c, z.x, z.y, z.x + z.w, z.y + z.h, '#dff4ff', '#a9d8f2', '#d3efff'); c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; for (let y = 0, q = 0; y < z.h + 40; y += 58, q++) for (let k = (q % 3) * 26 - 40; k < z.w; k += 78) { const e = 16 + ((q * 7 + k) % 4) * 6; c.globalAlpha = 0.65; c.beginPath(); c.moveTo(z.x + k, z.y + y); c.lineTo(z.x + k + e, z.y + y - e); c.moveTo(z.x + k + 12, z.y + y + 2); c.lineTo(z.x + k + 12 + e * 0.5, z.y + y + 2 - e * 0.5); c.stroke(); } c.globalAlpha = 1; c.restore(); }
    for (const z of l.slopes || []) { zone(c, z); c.fillStyle = z.ay ? lin(c, 0, z.y, 0, z.y + z.h, 'rgba(255,255,255,.28)', 'rgba(10,50,30,.35)') : lin(c, z.x, 0, z.x + z.w, 0, 'rgba(255,255,255,.28)', 'rgba(10,50,30,.35)'); c.fill(); }
    for (const z of l.boosts || []) { zone(c, z); c.fillStyle = '#263f6e'; c.fill(); c.strokeStyle = '#7fb0ff'; c.lineWidth = 2; c.stroke(); }
    for (const z of l.sand || []) { zone(c, z); c.fillStyle = '#c79f55'; c.fill(); c.save(); c.clip(); c.translate(0, 4); zone(c, z); c.fillStyle = '#efd595'; c.fill(); grain(c, z.r ? z.x - z.r : z.x, z.r ? z.y - z.r : z.y, z.r ? z.r * 2 : z.w, z.r ? z.r * 2 : z.h, z.r ? 420 : z.w * z.h / 22, 'rgba(255,255,255,.4)', 'rgba(140,95,30,.3)'); c.restore(); }
    for (const z of l.water || []) { c.save(); zone(c, z); c.strokeStyle = '#d9cfae'; c.lineWidth = 7; c.stroke(); c.fillStyle = z.r ? lin(c, 0, z.y - z.r, 0, z.y + z.r, '#1f5fa8', '#4a9be8') : lin(c, 0, z.y, 0, z.y + z.h, '#1f5fa8', '#4a9be8'); c.fill(); c.restore(); }
    for (const z of l.gum || []) { // glänzender Klecks mit Fäden
      c.save(); c.shadowColor = 'rgba(80,0,50,.45)'; c.shadowBlur = 6 * K; c.shadowOffsetY = 3 * K; const X = z.r ? z.x : z.x + z.w / 2, Y = z.r ? z.y : z.y + z.h / 2;
      c.fillStyle = z.r ? lin(c, 0, Y - z.r, 0, Y + z.r, '#ff9ccb', '#ef5f9f') : lin(c, 0, z.y, 0, z.y + z.h, '#ff9ccb', '#ef5f9f'); zone(c, z); c.fill(); c.restore();
      c.save(); zone(c, z); c.clip(); const w = z.r ? z.r * 2 : z.w, hh = z.r ? z.r * 2 : z.h, x0 = X - w / 2, y0 = Y - hh / 2;
      for (let q = 0; q < w * hh / 420; q++) { const x = x0 + ((q * 67) % 97) / 97 * w, y = y0 + ((q * 41) % 89) / 89 * hh, R = 4 + (q % 4) * 2; c.fillStyle = 'rgba(190,40,110,.28)'; c.beginPath(); c.arc(x + 1, y + 1.5, R, 0, 7); c.fill(); c.fillStyle = 'rgba(255,190,220,.7)'; c.beginPath(); c.arc(x, y, R * 0.8, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x - R * 0.3, y - R * 0.3, R * 0.22, 0, 7); c.fill(); } c.restore();
    }
    for (const j of l.jumps || []) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(j.x + 2, j.y + 5, j.r + 2, 0, 7); c.fill(); orb(c, j.x, j.y, j.r + 2, '#2f62c9'); c.fillStyle = lin(c, 0, j.y - j.r, 0, j.y + j.r, '#1b1433', '#46386a'); c.beginPath(); c.arc(j.x, j.y, j.r - 5, 0, 7); c.fill(); c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.lineCap = 'round'; for (const y of [-1, 6]) { c.beginPath(); c.moveTo(j.x - 6, j.y + y); c.lineTo(j.x, j.y + y - 6); c.lineTo(j.x + 6, j.y + y); c.stroke(); } }
    for (const m of l.magnets || []) { const q = c.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r); q.addColorStop(0, 'rgba(255,110,110,.5)'); q.addColorStop(1, 'rgba(255,110,110,.06)'); c.fillStyle = q; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fill(); c.lineWidth = 9; c.lineCap = 'butt'; c.strokeStyle = '#e2492f'; c.beginPath(); c.arc(m.x, m.y, 11, Math.PI, 0); c.lineTo(m.x + 11, m.y + 7); c.moveTo(m.x - 11, m.y); c.lineTo(m.x - 11, m.y + 7); c.stroke(); c.strokeStyle = '#f4f6fa'; c.beginPath(); c.moveTo(m.x - 11, m.y + 7); c.lineTo(m.x - 11, m.y + 14); c.moveTo(m.x + 11, m.y + 7); c.lineTo(m.x + 11, m.y + 14); c.stroke(); }
    // Schatten der Bande auf dem Rasen
    c.save(); poly(c, l.outline); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 14 * K; c.shadowOffsetY = 6 * K; c.strokeStyle = tint(TH[6], -0.3); c.lineWidth = 6; c.stroke(); c.restore(); poly(c, l.outline); c.strokeStyle = TH[3]; c.lineWidth = 5; c.stroke(); c.strokeStyle = TH[2]; c.lineWidth = 2.6; c.stroke();
    const [hx, hy] = l.hole, hg = c.createRadialGradient(hx, hy, HOLE, hx, hy, 40); hg.addColorStop(0, 'rgba(255,255,255,.2)'); hg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = hg; c.beginPath(); c.arc(hx, hy, 40, 0, 7); c.fill(); // kurz gemähtes Grün
    c.fillStyle = 'rgba(0,30,15,.35)'; c.beginPath(); c.arc(hx, hy - 0.8, HOLE + 2.2, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(hx, hy + 1.6, HOLE + 1, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(hx, hy, HOLE, 0, 7); c.clip(); c.fillStyle = lin(c, 0, hy - HOLE, 0, hy + HOLE, '#0a0d10', '#3b4148', '#aeb4bb'); c.fillRect(hx - HOLE, hy - HOLE, HOLE * 2, HOLE * 2); const hd = c.createRadialGradient(hx, hy - 2, 2, hx, hy - 2.5, HOLE); hd.addColorStop(0, '#000'); hd.addColorStop(0.8, '#05070a'); hd.addColorStop(1, 'rgba(5,7,10,0)'); c.fillStyle = hd; c.fillRect(hx - HOLE, hy - HOLE - 3, HOLE * 2, HOLE * 2); c.restore();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(l.tee[0], l.tee[1], 13, 0, 7); c.fill();
    for (const b of l.blocks || []) { c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8 * K; c.shadowOffsetY = 7 * K; poly(c, b); c.fillStyle = TH[6]; c.fill(); c.restore(); for (let q = 1; q < 7; q++) { c.save(); c.translate(0, -q); poly(c, b); c.fillStyle = tint(TH[6], -0.22); c.fill(); c.restore(); } c.save(); c.translate(0, -7); poly(c, b); c.fillStyle = TH[2]; c.fill(); c.strokeStyle = TH[6]; c.lineWidth = 2; c.stroke(); c.restore(); }
    for (const b of l.bumpers || []) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(b.x + 2, b.y + 8, b.r, 0, 7); c.fill(); drawCap(c, b.x, b.y, b.r + 1.5, 'gelb'); }
    c.restore(); c.restore();
  }
  live(c, l) {
    c.save(); poly(c, l.outline); c.clip();
    const arrows = (z, col, v) => { c.save(); zone(c, z); c.clip(); c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round'; const w = Math.atan2(z.ay, z.ax), off = (this.t * v) % 36; c.translate(z.x + z.w / 2, z.y + z.h / 2); c.rotate(w); for (let x = -180 + off; x < 180; x += 36) for (let y = -140; y <= 140; y += 35) { c.beginPath(); c.moveTo(x - 6, y - 8); c.lineTo(x + 2, y); c.lineTo(x - 6, y + 8); c.stroke(); } c.restore(); };
    for (const z of l.slopes || []) arrows(z, 'rgba(255,255,255,.4)', 30);
    for (const z of l.boosts || []) arrows(z, '#8fd0ff', 130);
    for (const m of l.magnets || []) for (let q = 0; q < 3; q++) { const f = 1 - ((this.t * 0.5 + q / 3) % 1); c.strokeStyle = `rgba(255,170,170,${0.55 * (1 - f)})`; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 16 + (m.r - 16) * f, 0, 7); c.stroke(); }
    (l.pipes || []).forEach((p, i) => [p.a, p.b].forEach(([x, y], k) => { // Portale: drehende Regenbogenringe, das zweite zeigt die Ausgangsrichtung
      const H = i % 2 ? 150 : 0; c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(x, y + 3, 20, 0, 7); c.fill(); c.lineCap = 'butt'; c.lineWidth = 7;
      for (let q = 0; q < 12; q++) { const w = q / 12 * 6.2832 + this.t * (k ? -2 : 2); c.strokeStyle = `hsl(${H + q * 30} 90% 62%)`; c.beginPath(); c.arc(x, y, 16, w, w + 0.56); c.stroke(); }
      c.fillStyle = k ? '#f7f2ff' : '#1a1030'; c.beginPath(); c.arc(x, y, 12.6, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 20, 0, 7); c.stroke();
      if (k) { c.fillStyle = '#2a1f3d'; c.save(); c.translate(x, y); c.rotate(Math.atan2(p.oy, p.ox)); c.beginPath(); c.moveTo(8, 0); c.lineTo(-4, -6); c.lineTo(-4, 6); c.fill(); c.restore(); } else { c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.6; const f = 1 - (this.t * 0.8) % 1; c.beginPath(); c.arc(x, y, 12 * f, 0, 7); c.stroke(); }
    }));
    for (const z of l.water || []) { c.save(); zone(c, z); c.clip(); c.lineWidth = 2; const x0 = z.r ? z.x - z.r : z.x, y0 = z.r ? z.y - z.r : z.y, w = z.r ? z.r * 2 : z.w, hh = z.r ? z.r * 2 : z.h;
      for (let y = y0 + 10, k = 0; y < y0 + hh; y += 15, k++) { c.strokeStyle = `rgba(255,255,255,${0.16 + 0.12 * Math.sin(this.t * 1.7 + k)})`; c.beginPath(); for (let x = x0; x <= x0 + w; x += 6) c.lineTo(x, y + Math.sin(x / 11 + this.t * 2 + k * 2) * 2.5); c.stroke(); } c.restore(); }
    c.restore();
  }
  drawCard(c) {
    const n = this.names.length, hh = 84 + n * 38, y = (GH - hh) / 2, solo = n === 1;
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 24; c.fillStyle = 'rgba(42,31,61,.96)'; rr(c, 24, y, 312, hh, 20); c.fill(); c.restore();
    c.fillStyle = '#ffd23f'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '800 21px Bricolage, sans-serif'; c.fillText(this.l.name, 44, y + 32, 150);
    c.fillStyle = '#d8cfe6'; c.font = '600 13px Bricolage, sans-serif'; c.textAlign = 'right'; c.fillText('Schläge', 252, y + 34); c.fillText(solo ? 'Gesamt' : 'Punkte', 316, y + 34);
    const min = Math.min(...this.card.scores.filter((_, i) => !this.s.out[i]).map((s) => s[this.card.hi]));
    this.names.forEach((nm, i) => {
      const yy = y + 76 + i * 38, s = this.card.scores[i], win = !solo && !this.s.out[i] && s[this.card.hi] === min;
      if (win) { c.fillStyle = 'rgba(255,210,63,.16)'; rr(c, 34, yy - 17, 292, 34, 10); c.fill(); }
      drawCap(c, 58, yy, 13, this.colors[i], this.letters[i]);
      c.fillStyle = '#fff'; c.font = '700 16px Bricolage, sans-serif'; c.textAlign = 'left'; c.fillText(this.s.out[i] ? nm + ' (raus)' : nm, 80, yy, 126);
      c.textAlign = 'right'; c.fillText(s[this.card.hi], 246, yy); c.fillStyle = win ? '#ffd23f' : '#fff'; c.fillText(solo ? s.reduce((a, b) => a + b, 0) : `${this.card.pts[i]}${win ? '  +1' : ''}`, 316, yy);
    });
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
