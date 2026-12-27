import { LEVELS, GOLF_MODES, BALL, HOLE, DEEP, VMAX, TICKS_PER_MS, moverAt, spinAt, newWorld, stepWorld, inPoly } from '../shared/golf.js';
import { Pull, aimLine, meter, heat, sternRoller, starBall, star, shout, rolling, Stage, COLORS, fx, rr, orb, lin, tint, Sparks } from '../ui.js';
import { deko, wolken, punkte } from './golf-bilder.js';
const poly = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const zone = (c, z) => { if (z.r) { c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); } else rr(c, z.x, z.y, z.w, z.h, 6); };
// Sichtbarer Ausschnitt in Bahn-Einheiten, oben verdeckt die Kopfzeile OBEN davon; RAND = Landschaft rund um die Bahn
let GW = 332, GH = 640, OBEN = 90, PX = 1; const ZUG = 92, RAND = 150; // ZUG: so viele Pixel ziehen heißt volle Kraft
const GRAS = '#86ba16', TIEF = '#5f8f10', PFEIL = '#a9cf52', ZIEGEL = '#d9812a', FUGE = '#b2601a';
// Umgebung der Bahn: Farbe und was dort herumsteht
const THEMES = { rasen: ['#7cae14', ['baum', 'kuh', 'herbst', 'schaf', 'baum', 'huhn']], eis: ['#c5e4f5', ['baum', 'zwerg', 'stein', 'baum']], strand: ['#1fa4fa', ['ente']], bonbon: ['#f0b6c8', ['zwerg', 'gelb', 'schaf', 'herbst']], nacht: ['#ecc986', ['herbst', 'gelb', 'stein', 'kuh', 'herbst']] };
const TIPS = [['slopes', 'Pfeilfeld: Es trägt den Ball in Pfeilrichtung, bis er wieder herunter ist'], ['spinners', 'Windmühle: Pass den richtigen Moment ab'], ['gum', 'Kaugummi klebt und bremst den nächsten Schlag'], ['jumps', 'Trampolin: Der Ball fliegt über Hindernisse am Boden'], ['magnets', 'Magnet: Er zieht rollende Bälle an'], ['ice', 'Eis: Der Ball schlittert weit'], ['pipes', 'Portal: Rein und woanders wieder raus'], ['boosts', 'Turbofeld: Es schiebt den Ball an'], ['sand', 'Sand: Hier wird der Ball langsam']];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, GW, GH, (w, hh) => this.ansicht(w, hh)); this.t = 0; this.sp = new Sparks(); this.queue = [];
    this.sight = { leicht: [260, 34], mittel: [170, 26], schwer: [110, 18] }[GOLF_MODES[x.mode].diff]; // Ziellinie: Rechenschritte und wie weit ein Abpraller angedeutet wird
    this.load(snap);
    this.stage.fit(); this.stage.ondown = (p) => {
      this.intro = 0; const m = this.map; // Karte antippen oder, wenn man nicht dran ist, ziehen: umschauen
      if (m && p.x > m.x - 6 && p.x < m.x + m.w + 6 && p.y > m.y - 6 && p.y < m.y + m.h + 6) { this.look = { id: p.id, map: { ...m } }; this.peek(p); fx('tap', 0.4); return; }
      if (!this.free() && this.big()) { this.look = { id: p.id, x: p.x, y: p.y, cx: this.cx, cy: this.cy, to: [this.cx, this.cy] }; return; }
      if (this.free() && !this.drag) { this.drag = new Pull(p, ZUG / PX, 1.2); fx('tap', 0.5); }
    };
    this.stage.onmove = (p) => { if (this.look?.id === p.id) { this.peek(p); return; } if (this.drag?.id === p.id) this.drag.move(p); };
    this.stage.onup = (p) => { if (this.look?.id === p.id) { this.look = null; return; } if (this.drag?.id === p.id) { this.drag.end(p); const v = this.aim(); this.drag = null; if (v && this.free()) this.shoot(v); } };
    this.stage.oncancel = () => { this.drag = null; this.look = null; };
  }
  big() { return !!this.l.long; }
  // Kurze Bahnen füllen den Bildschirm ganz aus, bei langen ist man näher dran und die Kamera fährt mit
  ansicht(w, hh) {
    const st = this.box.parentElement?.querySelector('.status')?.getBoundingClientRect(), top = st ? st.bottom - this.box.getBoundingClientRect().top + 4 : 0, l = this.l; if (!l) return [GW, GH];
    const [x0, y0, x1, y1] = this.mass(); PX = this.big() ? Math.min(w / 292, hh / 480) : Math.min(w / (x1 - x0), (hh - top - 4) / (y1 - y0), 1.6);
    GW = w / PX; GH = hh / PX; OBEN = top / PX; return [GW, GH];
  }
  mass() { const xs = this.l.outline.map((q) => q[0]), ys = this.l.outline.map((q) => q[1]); return [Math.min(...xs) - 15, Math.min(...ys) - 15, Math.max(...xs) + 15, Math.max(...ys) + 17]; }
  peek(p) { const q = this.look; q.to = q.map ? [(p.x - q.map.x) / q.map.k - GW / 2, (p.y - q.map.y) / q.map.k - GH / 2] : [q.cx + q.x - p.x, q.cy + q.y - p.y]; }
  // Kamera: folgt weich dem Ball, schaut beim Zielen in Schussrichtung voraus und zeigt am Anfang einmal das Loch
  camera(dt, v) {
    const l = this.l, [bx0, by0, bx1, by1] = this.mass(), lim = (x, lo, hi) => (lo >= hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, x))); let to, k = 7;
    const w = this.w, i = w ? (w.b[w.p] && !w.b[w.p].over ? w.p : Math.max(0, w.b.findIndex((s) => s && !s.over))) : this.turn >= 0 ? this.turn : this.last ?? 0; this.last = w ? w.p : i;
    const [x, y] = this.spot(w && w.over ? w.p : i), up = this.free() ? 90 : 20;
    if (this.intro > 0) { this.intro -= dt; to = this.intro > 1.5 ? [l.hole[0] - GW / 2, l.hole[1] - GH / 2] : [x - GW / 2, y - GH / 2 - up]; k = this.intro > 1.5 ? 99 : 3.2; }
    else if (this.look) { to = this.look.to; k = 14; }
    else if (v) { const p = Math.hypot(v.vx, v.vy) / VMAX; to = [x - GW / 2 + v.vx / VMAX / p * (50 + 60 * p), y - GH / 2 + v.vy / VMAX / p * (90 + 110 * p)]; k = 5; }
    else if (this.drag) return;
    else { const s = w?.b[i]; to = [x - GW / 2 + (s ? s.vx * 0.12 : 0), y - GH / 2 - (s ? 0 : up) + (s ? s.vy * 0.12 : 0)]; k = s ? 9 : 5; }
    const f = this.cx === undefined ? 1 : 1 - Math.exp(-k * dt), a = lim(to[0], bx0, bx1 - GW), b = lim(to[1], by0 - OBEN, by1 - GH); this.cx = (this.cx ?? a) + (a - (this.cx ?? a)) * f; this.cy = (this.cy ?? b) + (b - (this.cy ?? b)) * f;
  }
  // Die ganze Bahn wird einmal gemalt, danach nur der sichtbare Ausschnitt kopiert
  scene(c) {
    const l = this.l, B = l.w + RAND * 2, T = l.h + RAND * 2, k = Math.min(this.stage.k, 3, Math.sqrt(8e6 / B / T)), id = l.name + k; let b = this.bg;
    if (b?.id !== id) { b = this.bg ||= { cv: document.createElement('canvas') }; b.id = id; b.k = k; b.cv.width = Math.round(B * k); b.cv.height = Math.round(T * k); const q = b.cv.getContext('2d'); q.setTransform(k, 0, 0, k, RAND * k, RAND * k); this.gk = k; this.ground(q, l); }
    c.fillStyle = THEMES[l.theme || 'rasen'][0]; c.fillRect(0, 0, GW, GH); c.drawImage(b.cv, -this.cx - RAND, -this.cy - RAND, B, T);
  }
  // Übersicht mit Ausschnitt, Bällen und Loch; dazu am Rand ein Fähnchen Richtung Loch
  overview(c) {
    const l = this.l; this.map = null; if (!this.big() || this.card) return;
    const [bx] = this.spot(this.turn >= 0 ? this.turn : this.last ?? 0), k = Math.min(84 / l.w, 128 / l.h), w = l.w * k, hh = l.h * k, side = bx - this.cx > GW / 2 ? 0 : 1; if (this.sideT === undefined || !this.drag) this.sideT = side;
    const m = this.map = { x: this.sideT ? GW - w - 12 : 12, y: OBEN + 46, w, h: hh, k };
    c.save(); c.globalAlpha = this.drag ? 0.55 : 0.92; c.fillStyle = 'rgba(24,16,40,.82)'; rr(c, m.x - 6, m.y - 6, w + 12, hh + 12, 10); c.fill(); c.translate(m.x, m.y); c.scale(k, k); poly(c, l.outline); c.fillStyle = GRAS; c.fill();
    for (const z of l.water || []) { zone(c, z); c.fillStyle = '#1fa4fa'; c.fill(); } for (const z of l.sand || []) { zone(c, z); c.fillStyle = '#ecc986'; c.fill(); }
    c.fillStyle = '#e2492f'; c.beginPath(); c.arc(...l.hole, 5 / k, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.6 / k; c.stroke();
    this.b.forEach((b, i) => { if (this.s.out[i] || b.sunk || b.done || (!b.on && i !== this.turn)) return; c.fillStyle = COLORS[this.colors[i]]; c.beginPath(); c.arc(...this.spot(i), 4 / k, 0, 7); c.fill(); c.stroke(); });
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.strokeRect(this.cx, this.cy, GW, GH); c.restore();
    const hx = l.hole[0] - this.cx, hy = l.hole[1] - this.cy; if (hx > 8 && hx < GW - 8 && hy > OBEN && hy < GH) return;
    const a = Math.atan2(hy - GH / 2, hx - GW / 2), f = Math.min((GW / 2 - 28) / Math.abs(Math.cos(a) || 1e-6), (GH / 2 - 60) / Math.abs(Math.sin(a) || 1e-6)), x = GW / 2 + Math.cos(a) * f; let y = Math.max(OBEN + 66, GH / 2 + Math.sin(a) * f);
    if (x > m.x - 32 && x < m.x + w + 32 && y < m.y + hh + 36) y = m.y + hh + 36; // nie über der Karte
    c.save(); c.translate(x, y); c.fillStyle = 'rgba(24,16,40,.85)'; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill(); c.save(); c.rotate(a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(25, 0); c.lineTo(17, -6); c.lineTo(17, 6); c.fill(); c.restore(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, 9); c.lineTo(-4, -9); c.stroke(); c.fillStyle = '#ff5a3c'; c.beginPath(); c.moveTo(-4, -9); c.lineTo(8, -5); c.lineTo(-4, 0); c.fill(); c.restore();
  }
  load(s) {
    this.s = s; this.l = LEVELS[s.holes[s.hi]]; this.drag = null; this.card = null; this.w = null; this.queue = [];
    this.stage.fit(); this.apply(s); this.cx = this.cy = undefined; this.look = null; this.intro = this.big() && !this.b.some((b) => b.strokes) ? 2.9 : 0;
    const tip = TIPS.find(([k]) => this.l[k]); if (tip && !this.b[this.seat].strokes) this.tip = { t: 0, s: tip[1] };
  }
  apply(d) {
    this.b = d.balls.map((b, i) => ({ ...b, trail: [], sp: this.b?.[i]?.sp || sternRoller() })); this.turn = d.turn; this.w = null;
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
        if (s.sunk && !was[i]) { fx('sink'); this.rein = { t: 0, s: this.b[i].strokes <= 1 ? 'Ass!' : 'Drin!' }; this.b[i].pop = 0.6; this.sp.add(s.x, s.y, 26, ['#f5b82e', '#fff', COLORS[this.colors[i]]], 150, { up: 60 }); }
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
    c.translate(-this.cx, -this.cy); this.live(c, l);
    if (v) this.sightline(c, l, v, tick);
    const order = this.b.map((_, i) => i).sort((a, b) => (a === this.seat) - (b === this.seat));
    for (const i of order) this.ball(c, l, i, dt);
    this.moving(c, l, tick);
    this.sp.draw(c, dt); c.restore(); this.overview(c);
    c.fillStyle = lin(c, 0, 0, 0, OBEN + 10, 'rgba(0,25,0,.5)', 'rgba(0,25,0,.32)', 'rgba(0,25,0,0)'); c.fillRect(0, 0, GW, OBEN + 10); // Kopfzeile bleibt lesbar
    if (this.drag && this.free()) meter(c, 10, OBEN + 2, GW - 20, v ? Math.hypot(v.vx, v.vy) / VMAX : null);
    if (this.tip && (this.tip.t += dt) < 3.4 && !this.card && !this.drag) { const q = this.tip, a = Math.min(1, q.t * 5, (3.4 - q.t) * 3); c.globalAlpha = a; c.font = '700 14px Bricolage, sans-serif'; const w = Math.min(GW - 16, c.measureText(q.s).width + 28); c.fillStyle = 'rgba(42,31,61,.9)'; rr(c, (GW - w) / 2, OBEN + 4, w, 30, 15); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.s, GW / 2, OBEN + 20, w - 16); c.globalAlpha = 1; }
    if (this.rein) { this.rein.t += dt; if (!this.card) shout(c, this.rein.s, GW / 2, OBEN + 130, this.rein.t, 1.2, 'feuer', 66); }
    if (this.card) { const s = Math.min(1, GW / 336); c.save(); c.translate(GW / 2 - 180 * s, 0); c.scale(s, s); this.drawCard(c, GH / s); c.restore(); }
  }
  spot(i) { const b = this.b[i]; return b.on ? [b.x, b.y] : this.l.tee; }
  // Zielhilfe: hinten das gespannte Gummiband, vorne der echte Weg des Balls. Er stammt aus derselben Rechnung wie der Schlag.
  sightline(c, l, v, tick) {
    const w = newWorld(l, this.b, this.seat, v.vx, v.vy, tick), s = w.b[this.seat], p = Math.hypot(v.vx, v.vy) / VMAX, ux = v.vx / VMAX / p, uy = v.vy / VMAX / p, col = heat(p), x0 = s.x, y0 = s.y;
    c.lineCap = 'round'; for (const [q, z] of [['rgba(18,12,31,.4)', 9], ['rgba(255,255,255,.75)', 5]]) { c.strokeStyle = q; c.lineWidth = z; c.beginPath(); c.moveTo(x0 - ux * 11, y0 - uy * 11); c.lineTo(x0 - ux * (13 + 44 * p), y0 - uy * (13 + 44 * p)); c.stroke(); }
    const [max, stub] = this.sight, parts = [[[x0 + ux * 11, y0 + uy * 11]]], hits = [], ab = []; let x = x0, y = y0, end = '', weg = 0;
    for (let n = 0; n < max && !w.over; n++) {
      stepWorld(w); const d = Math.hypot(s.x - x, s.y - y); if (d > 25 && !ab.length) parts.push([]); x = s.x; y = s.y;
      if (ab.length) { ab.push([x, y]); if (d > 25 || w.knock || s.sunk || s.reset || s.hit > 3 || (weg += d) > stub) break; continue; } // nach der ersten Bande nur noch ein kurzer Ansatz
      if (Math.hypot(x - x0, y - y0) > 11 || n > 60) parts.at(-1).push([x, y]);
      if (w.knock) { end = 'ball'; break; }
      if (s.sunk) { end = 'loch'; break; }
      if (s.reset) { end = 'wasser'; break; }
      if (s.hit > 3) { hits.push([x, y]); ab.push([x, y]); end = 'bande'; }
    }
    if (w.over && !end) end = 'liegt';
    parts.forEach((q, i) => aimLine(c, q, col, 3.6, i === parts.length - 1 && !['ball', 'loch', 'bande', 'liegt'].includes(end)));
    for (let i = 1; i < ab.length; i++) { c.strokeStyle = `rgba(255,255,255,${0.6 * (1 - i / ab.length)})`; c.lineWidth = 3; c.beginPath(); c.moveTo(...ab[i - 1]); c.lineTo(...ab[i]); c.stroke(); }
    c.lineWidth = 2; for (const [a, b] of hits) { c.fillStyle = 'rgba(255,255,255,.35)'; c.strokeStyle = '#fff'; c.beginPath(); c.arc(a, b, BALL, 0, 7); c.fill(); c.stroke(); } // hier berührt der Ball die Bande
    const leicht = GOLF_MODES[this.mode].diff === 'leicht'; if (end === 'liegt' && leicht) { c.fillStyle = 'rgba(255,255,255,.4)'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, BALL, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(x, y, BALL + 6, 0, 7); c.stroke(); }
    if (end === 'loch' && leicht) { c.strokeStyle = '#7ee08a'; c.lineWidth = 4; c.beginPath(); c.arc(l.hole[0], l.hole[1], HOLE + 6 + Math.sin(this.t * 8) * 1.5, 0, 7); c.stroke(); }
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
  skin(c, b, x, y, r, col) { c.fillStyle = tint(col, -0.45); c.beginPath(); c.arc(x, y, r + 0.9, 0, 7); c.fill(); starBall(c, x, y, r, col, b.sp); }
  moving(c, l, tick) {
    for (const m of l.movers || []) { const x = moverAt(m, tick).x, d = Math.sign(moverAt(m, tick + 4).x - x) || 1; // rot-weiße Schranke, eine Ente schiebt sie
      c.fillStyle = 'rgba(30,60,0,.3)'; rr(c, x + 2, m.y + 6, m.w, m.h, 3); c.fill(); c.fillStyle = '#b8b2a4'; rr(c, x, m.y, m.w, m.h, 3); c.fill(); c.fillStyle = '#fff'; rr(c, x, m.y - 5, m.w, m.h, 3); c.fill(); c.save(); c.clip(); c.fillStyle = '#e8402a'; for (let k = 0; k < 8; k++) { c.beginPath(); for (const [a, e] of [[0, 0], [11, 0], [3, m.h], [-8, m.h]]) c.lineTo(x + k * 22 + a, m.y - 5 + e); c.fill(); } c.restore();
      c.save(); c.translate(x + m.w / 2, m.y); if (d < 0) c.scale(-1, 1); deko(c, 'ente', 0, 0, 0.85, 'rgba(0,0,0,0)'); c.restore(); }
    for (const m of l.spinners || []) { // Windmühle: Flügel mit Holzgitter
      const a = spinAt(m, tick), w = Math.atan2(a.y, a.x);
      c.save(); c.translate(m.x + 3, m.y + 9); c.rotate(w); c.fillStyle = 'rgba(30,60,0,.3)'; rr(c, -m.r, -5, m.r * 2, 10, 2); c.fill(); c.restore();
      c.save(); c.translate(m.x, m.y); c.rotate(w); c.fillStyle = '#8a5a38'; rr(c, -m.r, -5, m.r * 2, 10, 2); c.fill(); c.fillStyle = '#f6eedb'; for (const s of [-1, 1]) { rr(c, s > 0 ? 13 : -m.r + 1, -3.8, m.r - 14, 7.6, 1.5); c.fill(); } c.strokeStyle = '#b98a5e'; c.lineWidth = 1.2; for (let q = 18; q < m.r - 2; q += 7) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * q, -3.8); c.lineTo(s * q, 3.8); c.stroke(); } c.beginPath(); c.moveTo(-m.r + 2, 0); c.lineTo(m.r - 2, 0); c.stroke(); c.restore();
      orb(c, m.x, m.y, 12, '#c0392b'); orb(c, m.x, m.y - 1, 6.5, '#e9b66a'); }
    const [hx, hy] = l.hole, near = this.b.some((b) => b.on && Math.hypot(b.x - hx, b.y - hy) < 45); // Fahne an gelb-roter Stange
    c.globalAlpha = near ? 0.4 : 1; c.save(); c.translate(hx, hy); c.strokeStyle = 'rgba(30,60,0,.3)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(22, 9); c.stroke(); for (let q = 0; q < 8; q++) { c.fillStyle = q % 2 ? '#e8402a' : '#ffc928'; c.fillRect(-1.8, -6 - q * 6, 3.6, 6); } const f = Math.sin(this.t * 4) * 1.6; c.fillStyle = '#e8402a'; c.beginPath(); c.moveTo(1.8, -54); c.lineTo(25, -46 + f); c.lineTo(1.8, -37); c.fill(); c.fillStyle = '#c32f1c'; c.beginPath(); c.moveTo(1.8, -46); c.lineTo(25, -46 + f); c.lineTo(1.8, -37); c.fill(); c.restore(); c.globalAlpha = 1;
  }
  // Unbewegter Teil der Bahn: Pflaster, Rasen, Banden, Deko
  ground(c, l) {
    const [um, dinge] = THEMES[l.theme || 'rasen'], K = this.gk, O = l.outline, n = O.length, A = -RAND, B = l.w + RAND * 2, T = l.h + RAND * 2;
    c.fillStyle = um; c.fillRect(A, A, B, T);
    if (l.theme === 'strand') wolken(c, A, A, B, T, 'rgba(255,255,255,.85)'); else if (l.theme === 'eis') punkte(c, A, A, B, T); else if (l.theme === 'bonbon') wolken(c, A, A, B, T, 'rgba(255,255,255,.4)', 1.6);
    else for (let q = 0; q < B * T / 1500; q++) { const x = A + (q * 97.3) % B, y = A + (q * 61.7 + q * q * 0.13) % T; c.fillStyle = l.theme === 'nacht' ? '#c79f5b' : q % 3 ? 'rgba(170,210,70,.55)' : 'rgba(70,110,5,.4)'; if (l.theme === 'nacht') { c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.fill(); } else { c.fillRect(x, y, 3.4, 1.8); c.fillRect(x + 2.4, y - 1.8, 1.8, 1.8); } }
    const near = (x, y, d) => O.some(([ax, ay], k) => { const [bx, by] = O[(k + 1) % n], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(ax + ex * t - x, ay + ey * t - y) < d; }), set = []; let m = 0;
    for (let y = A + 60; y < l.h + RAND; y += 19) for (let x = A + 24; x < l.w + RAND; x += 17) { const px = x + (y * 7) % 11, py = y + (x * 5) % 13; if (!inPoly(O, px, py) && !inPoly(O, px, py - 26) && !near(px, py - 14, 38) && !near(px, py - 34, 26) && set.every(([a, b]) => Math.hypot(a - px, (b - py) * 1.2) > 74)) { set.push([px, py]); deko(c, dinge[m++ % dinge.length], px, py, 0.95); } }
    c.lineJoin = 'round';
    // Ziegelbande
    c.save(); c.shadowColor = 'rgba(30,50,0,.5)'; c.shadowBlur = 7 * K; c.shadowOffsetY = 4 * K; poly(c, O); c.strokeStyle = FUGE; c.lineWidth = 27; c.stroke(); c.restore(); poly(c, O); c.strokeStyle = ZIEGEL; c.lineWidth = 24; c.stroke();
    this.fugen(c, O, 11);
    c.save(); poly(c, O); c.clip(); c.fillStyle = GRAS; c.fillRect(0, 0, l.w, l.h);
    for (let q = 0; q < l.w * l.h / 5200; q++) { const x = (q * 113.7 + 31) % l.w, y = (q * 71.3 + q * q * 0.31) % l.h; for (const [a, e] of [[0, 0], [5, -2], [9, 1], [3, 4]]) { c.fillStyle = (q + a) % 2 ? 'rgba(180,215,80,.7)' : 'rgba(105,150,15,.6)'; c.save(); c.translate(x + a, y + e); c.rotate(0.785); c.fillRect(-1.2, -1.2, 2.4, 2.4); c.restore(); } }
    const box = (z) => (z.r ? [z.x - z.r, z.y - z.r, z.r * 2, z.r * 2] : [z.x, z.y, z.w, z.h]);
    for (const z of l.ice || []) { c.save(); zone(c, z); c.fillStyle = '#c5e4f5'; c.fill(); c.clip(); punkte(c, ...box(z)); c.restore(); }
    for (const z of [...(l.slopes || []), ...(l.boosts || [])]) { zone(c, z); c.fillStyle = TIEF; c.fill(); }
    for (const z of l.gum || []) { c.save(); zone(c, z); c.fillStyle = '#eda9bf'; c.fill(); c.clip(); wolken(c, ...box(z), 'rgba(255,255,255,.55)', 3); c.restore(); zone(c, z); c.strokeStyle = '#e08fab'; c.lineWidth = 1.6; c.stroke(); }
    for (const z of l.sand || []) { c.save(); zone(c, z); c.fillStyle = '#dcb468'; c.fill(); c.clip(); c.translate(0, 2.5); zone(c, z); c.fillStyle = '#ecc986'; c.fill(); c.translate(0, -2.5); const [x, y, w, hh] = box(z); for (let q = 0, a = y + 9; a < y + hh; a += 15, q++) for (let e = x + (q % 2 ? 8 : 18); e < x + w; e += 21) { c.fillStyle = '#c99c55'; c.beginPath(); c.arc(e + (a * 3) % 5, a, 1.7, 0, 7); c.fill(); } c.restore(); }
    for (const z of l.water || []) { c.save(); zone(c, z); c.strokeStyle = FUGE; c.lineWidth = 9; c.stroke(); c.strokeStyle = ZIEGEL; c.lineWidth = 6.5; c.stroke(); c.fillStyle = '#1fa4fa'; c.fill(); c.clip(); c.strokeStyle = 'rgba(10,80,150,.55)'; c.lineWidth = 4; c.save(); c.translate(0, 3); zone(c, z); c.stroke(); c.restore(); wolken(c, ...box(z), '#fff'); const [x, y, w, hh] = box(z); if (w > 70 && hh > 60) deko(c, 'ente', x + w * 0.62, y + hh * 0.7, 1, 'rgba(0,60,130,.35)'); c.restore(); }
    for (const j of l.jumps || []) { c.fillStyle = 'rgba(30,60,0,.35)'; c.beginPath(); c.arc(j.x + 2, j.y + 5, j.r + 2, 0, 7); c.fill(); orb(c, j.x, j.y, j.r + 2, '#1a87ec'); c.fillStyle = '#17324f'; c.beginPath(); c.arc(j.x, j.y, j.r - 4, 0, 7); c.fill(); c.strokeStyle = '#ffd21f'; c.lineWidth = 3; c.lineCap = 'round'; for (const y of [-1, 6]) { c.beginPath(); c.moveTo(j.x - 6, j.y + y); c.lineTo(j.x, j.y + y - 6); c.lineTo(j.x + 6, j.y + y); c.stroke(); } }
    for (const m of l.magnets || []) { const q = c.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r); q.addColorStop(0, 'rgba(255,90,70,.45)'); q.addColorStop(1, 'rgba(255,90,70,.05)'); c.fillStyle = q; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fill(); c.lineWidth = 9; c.lineCap = 'butt'; c.strokeStyle = '#e8402a'; c.beginPath(); c.arc(m.x, m.y, 11, Math.PI, 0); c.lineTo(m.x + 11, m.y + 7); c.moveTo(m.x - 11, m.y); c.lineTo(m.x - 11, m.y + 7); c.stroke(); c.strokeStyle = '#f4f6fa'; c.beginPath(); c.moveTo(m.x - 11, m.y + 7); c.lineTo(m.x - 11, m.y + 14); c.moveTo(m.x + 11, m.y + 7); c.lineTo(m.x + 11, m.y + 14); c.stroke(); }
    // Innenkante der Bande mit schmalem Schatten auf dem Rasen
    c.save(); c.translate(0, 3.5); poly(c, O); c.strokeStyle = 'rgba(60,95,0,.55)'; c.lineWidth = 5; c.stroke(); c.restore(); poly(c, O); c.strokeStyle = FUGE; c.lineWidth = 4; c.stroke(); c.strokeStyle = ZIEGEL; c.lineWidth = 2; c.stroke();
    // Abschlagmatte und Loch
    const [tx, ty] = l.tee; c.save(); c.beginPath(); c.rect(tx - 21, ty - 16, 42, 32); c.clip(); for (let a = 0; a < 6; a++) for (let e = 0; e < 5; e++) { c.fillStyle = (a + e) % 2 ? '#3f6b0c' : '#537f12'; c.fillRect(tx - 21 + a * 7, ty - 16 + e * 7, 7, 7); } c.restore(); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.strokeRect(tx - 21, ty - 16, 42, 32); c.strokeStyle = '#ff9a5a'; c.lineWidth = 2; c.beginPath(); c.arc(tx, ty, 12, 0, 7); c.stroke();
    const [hx, hy] = l.hole; c.fillStyle = 'rgba(60,95,0,.5)'; c.beginPath(); c.arc(hx, hy + 1, HOLE + 2, 0, 7); c.fill(); c.fillStyle = '#4b3f38'; c.beginPath(); c.arc(hx, hy, HOLE, 0, 7); c.fill(); c.save(); c.clip(); c.fillStyle = '#231c19'; c.beginPath(); c.arc(hx, hy + 2.5, HOLE, 0, 7); c.fill(); c.restore();
    for (const b of l.blocks || []) { // Ziegelmauern; auf kleinen Klötzen steht ein Zwerg oder Baum
      const xs = b.map((q) => q[0]), ys = b.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs), hh = Math.max(...ys) - Math.min(...ys);
      c.save(); c.shadowColor = 'rgba(30,50,0,.55)'; c.shadowBlur = 5 * K; c.shadowOffsetY = 5 * K; poly(c, b); c.fillStyle = FUGE; c.fill(); c.restore(); for (let q = 1; q < 5; q++) { c.save(); c.translate(0, -q); poly(c, b); c.fillStyle = FUGE; c.fill(); c.restore(); }
      c.save(); c.translate(0, -5); poly(c, b); c.fillStyle = ZIEGEL; c.fill(); c.save(); c.clip(); c.strokeStyle = FUGE; c.lineWidth = 1; const x0 = Math.min(...xs), y0 = Math.min(...ys), v = hh > w; for (let r = 0; r * 6 < (v ? w : hh) + 6; r++) { c.beginPath(); if (v) { c.moveTo(x0 + r * 6, y0); c.lineTo(x0 + r * 6, y0 + hh); } else { c.moveTo(x0, y0 + r * 6); c.lineTo(x0 + w, y0 + r * 6); } for (let a = r % 2 ? 6 : 0; a < (v ? hh : w); a += 13) if (v) { c.moveTo(x0 + r * 6, y0 + a); c.lineTo(x0 + r * 6 + 6, y0 + a); } else { c.moveTo(x0 + a, y0 + r * 6); c.lineTo(x0 + a, y0 + r * 6 + 6); } c.stroke(); } c.restore(); poly(c, b); c.strokeStyle = tint(ZIEGEL, 0.3); c.lineWidth = 1.3; c.stroke(); c.restore();
      if (w > 24 && w < 78 && hh > 24 && hh < 78) deko(c, w > 44 && hh > 44 ? 'baum' : 'zwerg', x0 + w / 2, y0 + hh / 2 + 4, 0.95, 'rgba(90,40,0,.3)');
    }
    for (const b of l.bumpers || []) { // Bonbons
      c.fillStyle = 'rgba(30,60,0,.35)'; c.beginPath(); c.arc(b.x + 2, b.y + 6, b.r, 0, 7); c.fill(); c.save(); c.translate(b.x, b.y); c.fillStyle = '#b3261a'; c.beginPath(); c.arc(0, 2.5, b.r, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.fill(); for (let q = 0; q < 6; q++) { const w = q * 1.047; c.fillStyle = q % 2 ? '#ff8a1f' : '#e8402a'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(w - 0.5) * b.r * 0.55, Math.sin(w - 0.5) * b.r * 0.55, Math.cos(w) * b.r, Math.sin(w) * b.r); c.arc(0, 0, b.r, w, w + 0.55); c.quadraticCurveTo(Math.cos(w + 0.05) * b.r * 0.55, Math.sin(w + 0.05) * b.r * 0.55, 0, 0); c.fill(); } c.strokeStyle = 'rgba(120,20,10,.5)'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, b.r - 0.7, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(-b.r * 0.35, -b.r * 0.45, b.r * 0.3, b.r * 0.16, -0.7, 0, 7); c.fill(); c.restore(); }
    c.restore();
  }
  // Mauerfugen entlang der Bande, zwei Reihen versetzt
  fugen(c, O, half) {
    c.strokeStyle = FUGE; c.lineWidth = 1.1; poly(c, O); c.stroke(); let rest = 0; const n = O.length; c.beginPath();
    for (let k = 0; k < n; k++) { const [ax, ay] = O[k], [bx, by] = O[(k + 1) % n], L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L; let d = rest; for (; d < L; d += 6.5) { const s = Math.round((d - rest) / 6.5 + (this.fz || 0)) % 2 ? 1 : -1, x = ax + ux * d, y = ay + uy * d; c.moveTo(x, y); c.lineTo(x - uy * half * s, y + ux * half * s); } this.fz = ((this.fz || 0) + Math.ceil((L - rest) / 6.5)) % 2; rest = d - L; }
    c.stroke(); this.fz = 0;
  }
  wind(c, z) { // Ventilator am Rand, Luftzüge über der Bahn
    const d = Math.sign(z.ax), x0 = d > 0 ? z.x : z.x + z.w; c.save(); zone(c, z); c.clip(); c.lineCap = 'round';
    for (let q = 0; q < Math.ceil(z.h / 14); q++) { const y = z.y + 8 + q * 14, L = 34 + (q * 37) % 40, s = (this.t * (90 + Math.abs(z.ax) + (q * 23) % 50) + q * 97) % (z.w + L * 2), x = x0 + d * (s - L), f = Math.sin(Math.PI * Math.min(1, s / (z.w + L * 2))); c.strokeStyle = `rgba(255,255,255,${0.75 * f})`; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - d * L, y); c.quadraticCurveTo(x - d * L * 0.4, y - 5, x, y + Math.sin(this.t * 3 + q) * 3); c.stroke(); }
    c.restore();
    c.save(); c.translate(x0 + d * 11, z.y + z.h / 2); c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(2, 5, 15, 0, 7); c.fill(); c.fillStyle = '#fff'; c.strokeStyle = '#2a1f3d'; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 14.5, 0, 7); c.fill(); c.stroke(); c.rotate(this.t * 13); c.fillStyle = '#e8402a'; for (let q = 0; q < 3; q++) { c.rotate(Math.PI * 2 / 3); c.beginPath(); c.ellipse(6.5, 0, 6, 3.6, 0.4, 0, 7); c.fill(); } c.fillStyle = '#2a1f3d'; c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); c.restore();
  }
  live(c, l) {
    c.save(); poly(c, l.outline); c.clip();
    const arrows = (z, col, v, g = 1) => { c.save(); zone(c, z); c.clip(); c.strokeStyle = col; c.lineWidth = 2.6 * g; c.lineCap = 'butt'; c.lineJoin = 'miter'; const w = Math.atan2(z.ay, z.ax), off = (this.t * v) % 24, D = Math.hypot(z.w, z.h) / 2 + 24; c.translate(z.x + z.w / 2, z.y + z.h / 2); c.rotate(w); c.beginPath(); for (let x = Math.ceil(-D / 24) * 24 + off; x < D; x += 24) for (let y = Math.ceil(-D / 17) * 17; y <= D; y += 17) { c.moveTo(x - 6, y); c.lineTo(x + 5, y); c.moveTo(x + 1, y - 4.6); c.lineTo(x + 6, y); c.lineTo(x + 1, y + 4.6); } c.stroke(); c.restore(); }; // Pfeilteppich wie auf dem Rasen aufgemalt
    for (const z of l.slopes || []) { arrows(z, PFEIL, 34); if (z.wind) this.wind(c, z); }
    for (const z of l.boosts || []) arrows(z, '#ffe14a', 110, 1.25);
    for (const m of l.magnets || []) for (let q = 0; q < 3; q++) { const f = 1 - ((this.t * 0.5 + q / 3) % 1); c.strokeStyle = `rgba(255,170,170,${0.55 * (1 - f)})`; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 16 + (m.r - 16) * f, 0, 7); c.stroke(); }
    (l.pipes || []).forEach((p, i) => [p.a, p.b].forEach(([x, y], k) => { // Portale: drehende Regenbogenringe, das zweite zeigt die Ausgangsrichtung
      const H = i % 2 ? 150 : 0; c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(x, y + 3, 20, 0, 7); c.fill(); c.lineCap = 'butt'; c.lineWidth = 7;
      for (let q = 0; q < 12; q++) { const w = q / 12 * 6.2832 + this.t * (k ? -2 : 2); c.strokeStyle = `hsl(${H + q * 30} 90% 62%)`; c.beginPath(); c.arc(x, y, 16, w, w + 0.56); c.stroke(); }
      c.fillStyle = k ? '#f7f2ff' : '#1a1030'; c.beginPath(); c.arc(x, y, 12.6, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 20, 0, 7); c.stroke();
      if (k) { c.fillStyle = '#2a1f3d'; c.save(); c.translate(x, y); c.rotate(Math.atan2(p.oy, p.ox)); c.beginPath(); c.moveTo(8, 0); c.lineTo(-4, -6); c.lineTo(-4, 6); c.fill(); c.restore(); } else { c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.6; const f = 1 - (this.t * 0.8) % 1; c.beginPath(); c.arc(x, y, 12 * f, 0, 7); c.stroke(); }
    }));
    for (const z of l.water || []) { c.save(); zone(c, z); c.clip(); const x0 = z.r ? z.x - z.r : z.x, y0 = z.r ? z.y - z.r : z.y, w = z.r ? z.r * 2 : z.w, hh = z.r ? z.r * 2 : z.h; c.fillStyle = 'rgba(255,255,255,.22)'; for (let k = 0; k < 2 + hh / 60; k++) { const L = 22 + (k * 17) % 20, x = x0 - L + (this.t * (7 + k * 2) + k * 71) % (w + L * 2), y = y0 + 12 + (k * 47) % Math.max(10, hh - 18); rr(c, x, y, L, 3.4, 1.7); c.fill(); } c.restore(); } // ziehende Spiegelungen
    c.restore();
  }
  drawCard(c, GH) {
    const n = this.names.length, hh = 84 + n * 38, y = (GH - hh) / 2, solo = n === 1;
    c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 24; c.fillStyle = '#35313d'; rr(c, 24, y, 312, hh, 12); c.fill(); c.restore();
    c.fillStyle = '#ffd23f'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '800 21px Bricolage, sans-serif'; c.fillText(this.l.name, 44, y + 32, 150);
    c.fillStyle = '#d8cfe6'; c.font = '600 13px Bricolage, sans-serif'; c.textAlign = 'right'; c.fillText('Schläge', 252, y + 34); c.fillText(solo ? 'Gesamt' : 'Punkte', 316, y + 34);
    this.names.forEach((nm, i) => {
      const yy = y + 76 + i * 38, s = this.card.scores[i], win = !solo && i === this.card.win;
      if (win) { c.fillStyle = 'rgba(255,210,63,.16)'; rr(c, 34, yy - 17, 292, 34, 10); c.fill(); }
      starBall(c, 58, yy, 12, this.colors[i], sternRoller());
      c.fillStyle = '#fff'; c.font = '700 16px Bricolage, sans-serif'; c.textAlign = 'left'; c.fillText(this.s.out[i] ? nm + ' (raus)' : nm, 80, yy, 126);
      c.textAlign = 'right'; c.fillText(s[this.card.hi], 246, yy); c.fillStyle = win ? '#ffd23f' : '#fff'; c.fillText(solo ? s.reduce((a, b) => a + b, 0) : `${this.card.pts[i]}${win ? '  +1' : ''}`, 316, yy);
    });
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
