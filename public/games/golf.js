import { LEVELS, GW, GH, BALL, HOLE, VMAX, MAX_STROKES, TICKS_PER_MS, moverAt, newShot, stepShot, inPoly } from '../shared/golf.js';
import { Stage, COLORS, fx, rr, orb, lin, grain, tint, drawCap, Sparks } from '../ui.js';
const poly = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const zone = (c, z) => { if (z.r) { c.beginPath(); c.arc(z.x, z.y, z.r, 0, 7); } else rr(c, z.x, z.y, z.w, z.h, 6); };
const THEMES = { // Rasen hell/dunkel, Bande hell/dunkel, Pflaster hell/dunkel
  rasen: ['#63c274', '#3a9150', '#c98552', '#8f5230', '#31504a', '#1d3a34'],
  eis: ['#c5ddeb', '#8fb4cf', '#6d8fc0', '#3f5b91', '#2c4570', '#1c2d50'],
  strand: ['#8fc76a', '#5da04f', '#e0b06c', '#a9763c', '#d3ac6d', '#a67c45'],
  bonbon: ['#b5a1e6', '#8a72c9', '#f08bb4', '#c24f82', '#5a3a78', '#3b2456'],
  nacht: ['#35847c', '#1d5a5c', '#7a5aa8', '#4b3377', '#241a3d', '#15102a'],
};
const TIPS = [['gum', 'Kaugummi klebt und bremst den nächsten Schlag'], ['jumps', 'Trampolin: Der Ball fliegt über Hindernisse am Boden'], ['magnets', 'Magnet: Er zieht rollende Bälle an'], ['ice', 'Eis: Der Ball schlittert weit'], ['pipes', 'Rohr: Rein und woanders wieder raus'], ['boosts', 'Turbofeld: Es schiebt den Ball an'], ['sand', 'Sand: Hier wird der Ball langsam']];
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.stage = new Stage(x.box, GW, GH); this.t = 0; this.sp = new Sparks();
    this.load(snap);
    this.stage.ondown = (p) => { if (this.free()) { this.drag = { id: p.id, x: p.x, y: p.y, dx: 0, dy: 0 }; } };
    this.stage.onmove = (p) => { const d = this.drag; if (d?.id === p.id) { d.dx = d.x - p.x; d.dy = d.y - p.y; } };
    this.stage.onup = (p) => { if (this.drag?.id === p.id) { const v = this.aim(); this.drag = null; if (v && this.free()) this.shoot(v); } };
    this.stage.oncancel = () => { this.drag = null; };
  }
  load(s) {
    this.s = s; this.l = LEVELS[s.holes[s.hi]]; this.drag = null; this.card = null;
    this.b = s.balls.map((b) => ({ ...b, sim: null }));
    this.setTimer(s.ends); this.show();
    const tip = TIPS.find(([k]) => this.l[k]); if (tip && !this.b[this.seat].strokes) this.note?.(tip[1]);
  }
  show() {
    this.setScores(this.s.scores.map((q, i) => q.reduce((a, b) => a + b, 0) + (this.card ? 0 : this.b[i].strokes)));
    const me = this.b[this.seat], n = `Bahn ${this.s.hi + 1}/${this.s.holes.length} „${this.l.name}“, Par ${this.l.par}`;
    this.status(me.done && !me.sim ? `${n}. Du bist fertig.` : me.strokes ? `${n}. Schlag ${me.strokes + 1} von ${MAX_STROKES}` : `${n}. Zieh zurück und lass los.`);
  }
  tick() { return Math.max(0, Math.floor((this.now() - this.s.start) * TICKS_PER_MS)); }
  free() { const b = this.b[this.seat]; return b && !b.done && !b.sim && !this.card && !this.wait; }
  aim() {
    const { dx, dy } = this.drag, l = Math.hypot(dx, dy);
    if (l < 10) return null;
    const p = Math.min(1, l / 150) * (VMAX - 1);
    return { vx: Math.round((dx / l) * p), vy: Math.round((dy / l) * p) };
  }
  shoot({ vx, vy }) {
    const b = this.b[this.seat], tick = this.tick();
    b.sim = newShot(b.x, b.y, vx, vy, tick); b.sim.mine = true;
    fx('putt', Math.hypot(vx, vy) / VMAX + 0.3);
    this.send({ k: 'shot', vx, vy, tick });
    this.wait = true; clearTimeout(this.wt);
    this.wt = setTimeout(() => { this.wait = false; }, 2500);
  }
  on(d) {
    if (d.k === 'hole') this.load(d.s);
    else if (d.k === 'card') { this.s.scores = d.scores; this.card = d; this.show(); }
    else if (d.k === 'out') { this.b[d.p].done = true; this.s.out[d.p] = true; }
    else if (d.k === 'shot') {
      const b = this.b[d.p], mine = d.p === this.seat;
      if (mine) this.wait = false;
      if (!(mine && b.sim?.mine && b.sim.tick === d.tick && b.sim.vx0 === undefined && b.sim.x0 === d.x && b.sim.y0 === d.y)) b.sim = newShot(d.x, d.y, d.vx, d.vy, d.tick);
      b.end = d;
    }
  }
  settle(b, i) {
    const d = b.end; b.sim = null; b.end = null;
    b.x = d.end.x; b.y = d.end.y; b.strokes = d.strokes; b.done = d.done; b.sunk = d.end.sunk;
    if (d.end.water) this.sp.add(b.lx ?? b.x, b.ly ?? b.y, 22, ['#fff', '#9fd0ff', '#5aa5ee'], 110, { up: 70 }); if (d.end.sunk) { this.sp.add(b.x, b.y, 24, ['#f5b82e', '#fff', COLORS[this.colors[i]]], 150, { up: 60 }); fx('sink', i === this.seat ? 1 : 0.2); b.pop = 0.6; } else if (d.end.water) fx('splash', i === this.seat ? 1 : 0.2);
    this.show();
    if (i === this.seat && d.end.water) this.status('Platsch! Ein Strafschlag.');
  }
  frame(dt) {
    const c = this.stage.begin(), l = this.l, tick = this.tick();
    this.t += dt;
    this.b.forEach((b, i) => {
      if (!b.sim) return;
      let guard = 1200;
      while (!b.sim.over && b.sim.tick + b.sim.n < tick && guard--) { stepShot(l, b.sim); if (b.sim.jump) { fx('power', i === this.seat ? 0.8 : 0.15); this.sp.add(b.sim.x, b.sim.y, 10, ['#fff', '#ffd23f'], 90, { g: 0 }); } if (b.sim.stuck) { fx('oops', i === this.seat ? 0.5 : 0.1); this.sp.add(b.sim.x, b.sim.y, 9, ['#ff9ccb', '#ffd3e6'], 60, { g: 0 }); } if (b.sim.pipe) { fx('pipe', i === this.seat ? 1 : 0.2); this.sp.add(b.sim.x, b.sim.y, 8, ['#fff', '#bfe3d6'], 60, { g: 0 }); b.trail = []; } if (b.sim.hit > 90) this.sp.add(b.sim.x, b.sim.y, 3, ['#ffe2b0', '#fff'], 70, { r: 1.8, life: 0.3 }); if (b.sim.hit > 25) fx('clack', i === this.seat ? b.sim.hit / 400 : 0.15); }
      if (!b.sim.over) { b.lx = b.sim.x; b.ly = b.sim.y; }
      b.x = b.sim.x; b.y = b.sim.y; (b.trail ||= []).push([b.x, b.y]); if (b.trail.length > 14) b.trail.shift();
      if (b.sim.over && b.end) this.settle(b, i);
      else if (b.sim.over && !this.wait) b.sim = null;
    });
    this.stage.layer(l.name, (q) => this.ground(q, l));
    this.live(c, l);
    // Eigener Ball oben auf
    const order = this.b.map((_, i) => i).sort((a, b) => (a === this.seat) - (b === this.seat));
    for (const i of order) {
      const b = this.b[i];
      if (this.s.out[i] || (b.sunk && !b.sim && !(b.pop > 0)) || (b.done && !b.sunk && !b.sim)) continue;
      const mine = i === this.seat; let r = BALL;
      if (b.pop > 0) { b.pop -= dt; r = Math.max(0, BALL * b.pop / 0.6); }
      c.globalAlpha = mine ? 1 : 0.6;
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.arc(b.x + 1.5, b.y + 3, r, 0, 7); c.fill();
      if (b.sim) (b.trail || []).forEach(([x, y], k) => { c.fillStyle = `rgba(255,255,255,${k * 0.02})`; c.beginPath(); c.arc(x, y, r * k / 14, 0, 7); c.fill(); }); else b.trail = [];
      const up = b.sim?.air > 0 ? Math.sin(b.sim.air / 100 * Math.PI) : 0; if (up) r *= 1 + up * 0.7; // Flug
      c.save(); c.translate(0, -up * 26);
      orb(c, b.x, b.y, r, '#e9efec');
      c.strokeStyle = COLORS[this.colors[i]]; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, Math.max(0, r - 1), 0, 7); c.stroke();
      if (b.sim?.glued || (!b.sim && (l.gum || []).some((z) => (z.r ? Math.hypot(b.x - z.x, b.y - z.y) < z.r : b.x > z.x && b.x < z.x + z.w && b.y > z.y && b.y < z.y + z.h)))) { c.strokeStyle = '#ff9ccb'; c.lineWidth = 3; for (let q = 0; q < 5; q++) { const w = q * 1.257 + 0.4; c.beginPath(); c.moveTo(b.x + Math.cos(w) * r * 0.8, b.y + Math.sin(w) * r * 0.8); c.lineTo(b.x + Math.cos(w) * (r + 7), b.y + Math.sin(w) * (r + 7)); c.stroke(); } }
      c.restore(); c.globalAlpha = 1;
      if (mine && this.free() && !this.drag) { c.strokeStyle = `rgba(255,255,255,${0.35 + 0.3 * Math.sin(this.t * 4)})`; c.lineWidth = 2.5; c.beginPath(); c.arc(b.x, b.y, 15, 0, 7); c.stroke(); }
    }
    for (const m of l.movers || []) { const x = moverAt(m, tick).x; c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, x, m.y + 5, m.w, m.h, 4); c.fill(); c.fillStyle = '#f4f7f5'; rr(c, x, m.y, m.w, m.h, 4); c.fill(); c.save(); c.clip(); c.fillStyle = '#e2492f'; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(x + k * 24, m.y); c.lineTo(x + k * 24 + 12, m.y); c.lineTo(x + k * 24 + 4, m.y + m.h); c.lineTo(x + k * 24 - 8, m.y + m.h); c.fill(); } c.fillStyle = lin(c, 0, m.y, 0, m.y + m.h, 'rgba(255,255,255,.5)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.25)'); c.fillRect(x, m.y, m.w, m.h); c.restore(); }
    const [hx, hy] = l.hole; // Fahne
    const near = this.b.some((b) => Math.hypot(b.x - hx, b.y - hy) < 45);
    c.globalAlpha = near ? 0.35 : 1; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx, hy - 46); c.stroke();
    c.fillStyle = '#e2492f'; c.beginPath(); c.moveTo(hx, hy - 46); c.lineTo(hx + 25 + Math.sin(this.t * 4) * 2, hy - 38); c.lineTo(hx, hy - 29); c.fill(); c.globalAlpha = 1;

    this.sp.draw(c, dt);
    const v = this.drag && this.aim();
    if (v) {
      const b = this.b[this.seat], p = Math.hypot(v.vx, v.vy) / VMAX, ux = v.vx / (p * VMAX), uy = v.vy / (p * VMAX);
      for (let k = 1; k <= 4 + p * 12; k++) { c.fillStyle = `rgba(255,255,255,${0.95 - k * 0.045})`; c.beginPath(); c.arc(b.x + ux * k * 12, b.y + uy * k * 12, 3, 0, 7); c.fill(); }
      c.strokeStyle = p > 0.8 ? '#e2492f' : p > 0.45 ? '#f5b82e' : '#fff'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.arc(b.x, b.y, 18, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); c.stroke();
    }
    if (this.card) this.drawCard(c);
  }
  // Unbewegter Teil der Bahn: Pflaster, Rasen, Banden, Deko
  ground(c, l) {
    const TH = THEMES[l.theme || 'rasen'];
    c.fillStyle = lin(c, 0, 0, GW, GH, TH[4], TH[5]); rr(c, 0, 0, GW, GH, 18); c.fill(); c.save(); c.clip();
    for (let y = 0; y < GH; y += 26) for (let x = (y / 26) % 2 ? -22 : 0; x < GW; x += 44) { c.fillStyle = `rgba(255,255,255,${0.025 + ((x * 7 + y * 3) % 5) * 0.012})`; rr(c, x + 2, y + 2, 40, 22, 4); c.fill(); }
    for (const [x, y] of [[14, 24], [346, 24], [14, 580], [346, 580]]) { // Kübel in den Ecken
      if (inPoly(l.outline, x, y)) continue;
      orb(c, x, y, 15, '#b5563a'); for (let k = 0; k < 7; k++) orb(c, x + Math.cos(k * 0.9) * 10, y + Math.sin(k * 0.9) * 10, 7, k % 2 ? '#2f8f55' : '#46a868');
    }
    c.lineJoin = 'round';
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 16 * this.stage.k; c.shadowOffsetY = 8 * this.stage.k; poly(c, l.outline); c.strokeStyle = tint(TH[3], -0.1); c.lineWidth = 20; c.stroke(); c.restore();
    poly(c, l.outline); c.strokeStyle = lin(c, 0, 0, GW, GH, TH[2], TH[3]); c.lineWidth = 18; c.stroke(); c.strokeStyle = 'rgba(255,226,180,.35)'; c.lineWidth = 3; c.stroke();
    c.save(); poly(c, l.outline); c.clip();
    c.fillStyle = lin(c, 0, 0, GW, GH, TH[0], TH[1]); c.fillRect(0, 0, GW, GH);
    c.save(); c.translate(GW / 2, GH / 2); c.rotate(0.5); c.fillStyle = 'rgba(255,255,255,.07)'; for (let y = -500; y < 500; y += 56) c.fillRect(-500, y, 1000, 28); c.restore();
    grain(c, 0, 0, GW, GH, 2600, 'rgba(255,255,255,.09)', 'rgba(0,50,20,.13)');
    for (const z of l.ice || []) { zone(c, z); c.fillStyle = lin(c, z.x, z.y, z.x + z.w, z.y + z.h, '#dff4ff', '#a9d8f2', '#d3efff'); c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; for (let y = 0, q = 0; y < z.h + 40; y += 58, q++) for (let k = (q % 3) * 26 - 40; k < z.w; k += 78) { const e = 16 + ((q * 7 + k) % 4) * 6; c.globalAlpha = 0.65; c.beginPath(); c.moveTo(z.x + k, z.y + y); c.lineTo(z.x + k + e, z.y + y - e); c.moveTo(z.x + k + 12, z.y + y + 2); c.lineTo(z.x + k + 12 + e * 0.5, z.y + y + 2 - e * 0.5); c.stroke(); } c.globalAlpha = 1; c.restore(); }
    for (const z of l.slopes || []) { zone(c, z); c.fillStyle = z.ay ? lin(c, 0, z.y, 0, z.y + z.h, 'rgba(255,255,255,.28)', 'rgba(10,50,30,.35)') : lin(c, z.x, 0, z.x + z.w, 0, 'rgba(255,255,255,.28)', 'rgba(10,50,30,.35)'); c.fill(); }
    for (const z of l.boosts || []) { zone(c, z); c.fillStyle = '#263f6e'; c.fill(); c.strokeStyle = '#7fb0ff'; c.lineWidth = 2; c.stroke(); }
    for (const z of l.sand || []) { zone(c, z); c.fillStyle = '#c79f55'; c.fill(); c.save(); c.clip(); c.translate(0, 4); zone(c, z); c.fillStyle = '#efd595'; c.fill(); grain(c, z.r ? z.x - z.r : z.x, z.r ? z.y - z.r : z.y, z.r ? z.r * 2 : z.w, z.r ? z.r * 2 : z.h, z.r ? 420 : z.w * z.h / 22, 'rgba(255,255,255,.4)', 'rgba(140,95,30,.3)'); c.restore(); }
    for (const z of l.water || []) { c.save(); zone(c, z); c.strokeStyle = '#d9cfae'; c.lineWidth = 7; c.stroke(); c.fillStyle = z.r ? lin(c, 0, z.y - z.r, 0, z.y + z.r, '#1f5fa8', '#4a9be8') : lin(c, 0, z.y, 0, z.y + z.h, '#1f5fa8', '#4a9be8'); c.fill(); c.restore(); }
    for (const z of l.gum || []) { // glänzender Klecks mit Fäden
      c.save(); c.shadowColor = 'rgba(80,0,50,.45)'; c.shadowBlur = 6 * this.stage.k; c.shadowOffsetY = 3 * this.stage.k; const X = z.r ? z.x : z.x + z.w / 2, Y = z.r ? z.y : z.y + z.h / 2;
      c.fillStyle = z.r ? lin(c, 0, Y - z.r, 0, Y + z.r, '#ff9ccb', '#ef5f9f') : lin(c, 0, z.y, 0, z.y + z.h, '#ff9ccb', '#ef5f9f'); zone(c, z); c.fill(); c.restore();
      c.save(); zone(c, z); c.clip(); const w = z.r ? z.r * 2 : z.w, hh = z.r ? z.r * 2 : z.h, x0 = X - w / 2, y0 = Y - hh / 2;
      for (let q = 0; q < w * hh / 420; q++) { const x = x0 + ((q * 67) % 97) / 97 * w, y = y0 + ((q * 41) % 89) / 89 * hh, R = 4 + (q % 4) * 2; c.fillStyle = 'rgba(190,40,110,.28)'; c.beginPath(); c.arc(x + 1, y + 1.5, R, 0, 7); c.fill(); c.fillStyle = 'rgba(255,190,220,.7)'; c.beginPath(); c.arc(x, y, R * 0.8, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x - R * 0.3, y - R * 0.3, R * 0.22, 0, 7); c.fill(); } c.restore();
    }
    for (const j of l.jumps || []) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(j.x + 2, j.y + 5, j.r + 2, 0, 7); c.fill(); orb(c, j.x, j.y, j.r + 2, '#2f62c9'); c.fillStyle = lin(c, 0, j.y - j.r, 0, j.y + j.r, '#1b1433', '#46386a'); c.beginPath(); c.arc(j.x, j.y, j.r - 5, 0, 7); c.fill(); c.strokeStyle = '#ffd23f'; c.lineWidth = 3; c.lineCap = 'round'; for (const y of [-1, 6]) { c.beginPath(); c.moveTo(j.x - 6, j.y + y); c.lineTo(j.x, j.y + y - 6); c.lineTo(j.x + 6, j.y + y); c.stroke(); } }
    for (const m of l.magnets || []) { const q = c.createRadialGradient(m.x, m.y, 4, m.x, m.y, m.r); q.addColorStop(0, 'rgba(255,110,110,.5)'); q.addColorStop(1, 'rgba(255,110,110,.06)'); c.fillStyle = q; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 7); c.fill(); c.lineWidth = 9; c.lineCap = 'butt'; c.strokeStyle = '#e2492f'; c.beginPath(); c.arc(m.x, m.y, 11, Math.PI, 0); c.lineTo(m.x + 11, m.y + 7); c.moveTo(m.x - 11, m.y); c.lineTo(m.x - 11, m.y + 7); c.stroke(); c.strokeStyle = '#f4f6fa'; c.beginPath(); c.moveTo(m.x - 11, m.y + 7); c.lineTo(m.x - 11, m.y + 14); c.moveTo(m.x + 11, m.y + 7); c.lineTo(m.x + 11, m.y + 14); c.stroke(); }
    // Schatten der Bande auf dem Rasen
    c.save(); poly(c, l.outline); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 14 * this.stage.k; c.shadowOffsetY = 6 * this.stage.k; c.strokeStyle = tint(TH[3], -0.1); c.lineWidth = 6; c.stroke(); c.restore();
    const [hx, hy] = l.hole, hg = c.createRadialGradient(hx, hy + 5, 1, hx, hy, HOLE); hg.addColorStop(0, '#000'); hg.addColorStop(1, '#17362a'); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(hx, hy + 1.5, HOLE + 1, 0, 7); c.fill(); c.fillStyle = hg; c.beginPath(); c.arc(hx, hy, HOLE, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(l.tee[0], l.tee[1], 13, 0, 7); c.fill();
    for (const b of l.blocks || []) { c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 8 * this.stage.k; c.shadowOffsetY = 7 * this.stage.k; poly(c, b); c.fillStyle = TH[3]; c.fill(); c.restore(); c.save(); c.translate(0, -4); poly(c, b); c.fillStyle = lin(c, 0, 0, GW, GH, tint(TH[2], 0.12), TH[3]); c.fill(); c.strokeStyle = 'rgba(255,230,190,.45)'; c.lineWidth = 2; c.stroke(); c.restore(); }
    (l.pipes || []).forEach((p, i) => { for (const [k, [x, y]] of [p.a, p.b].entries()) { const col = ['#e76ba2', '#1b9c9c'][i % 2]; c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(x, y + 5, 19, 0, 7); c.fill(); orb(c, x, y, 18, col); c.fillStyle = k ? tint(col, -0.5) : '#0b1d17'; c.beginPath(); c.arc(x, y, 12.5, 0, 7); c.fill(); if (k) { c.fillStyle = '#fff'; c.save(); c.translate(x, y); c.rotate(Math.atan2(p.oy, p.ox)); c.beginPath(); c.moveTo(8, 0); c.lineTo(-4, -6); c.lineTo(-4, 6); c.fill(); c.restore(); } } });
    for (const b of l.bumpers || []) { c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(b.x + 2, b.y + 8, b.r, 0, 7); c.fill(); drawCap(c, b.x, b.y, b.r + 1.5, 'gelb'); }
    c.restore(); c.restore();
  }
  live(c, l) {
    c.save(); poly(c, l.outline); c.clip();
    const arrows = (z, col, v) => { c.save(); zone(c, z); c.clip(); c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round'; const w = Math.atan2(z.ay, z.ax), off = (this.t * v) % 36; c.translate(z.x + z.w / 2, z.y + z.h / 2); c.rotate(w); for (let x = -180 + off; x < 180; x += 36) for (let y = -140; y <= 140; y += 35) { c.beginPath(); c.moveTo(x - 6, y - 8); c.lineTo(x + 2, y); c.lineTo(x - 6, y + 8); c.stroke(); } c.restore(); };
    for (const z of l.slopes || []) arrows(z, 'rgba(255,255,255,.4)', 30);
    for (const z of l.boosts || []) arrows(z, '#8fd0ff', 130);
    for (const m of l.magnets || []) for (let q = 0; q < 3; q++) { const f = 1 - ((this.t * 0.5 + q / 3) % 1); c.strokeStyle = `rgba(255,170,170,${0.55 * (1 - f)})`; c.lineWidth = 2; c.beginPath(); c.arc(m.x, m.y, 16 + (m.r - 16) * f, 0, 7); c.stroke(); }
    for (const z of l.water || []) { c.save(); zone(c, z); c.clip(); c.lineWidth = 2; const x0 = z.r ? z.x - z.r : z.x, y0 = z.r ? z.y - z.r : z.y, w = z.r ? z.r * 2 : z.w, hh = z.r ? z.r * 2 : z.h;
      for (let y = y0 + 10, k = 0; y < y0 + hh; y += 15, k++) { c.strokeStyle = `rgba(255,255,255,${0.16 + 0.12 * Math.sin(this.t * 1.7 + k)})`; c.beginPath(); for (let x = x0; x <= x0 + w; x += 6) c.lineTo(x, y + Math.sin(x / 11 + this.t * 2 + k * 2) * 2.5); c.stroke(); } c.restore(); }
    c.restore();
  }
  drawCard(c) {
    const n = this.names.length, hh = 74 + n * 34, y = (GH - hh) / 2;
    c.fillStyle = 'rgba(42,31,61,.94)'; rr(c, 30, y, 300, hh, 18); c.fill();
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '800 20px Bricolage, sans-serif'; c.fillText(this.l.name, 50, y + 32);
    c.font = '600 13px Bricolage, sans-serif'; c.textAlign = 'right'; c.fillText('Bahn', 256, y + 34); c.fillText('Gesamt', 312, y + 34);
    this.names.forEach((nm, i) => {
      const yy = y + 68 + i * 34, s = this.card.scores[i];
      c.fillStyle = COLORS[this.colors[i]]; c.beginPath(); c.arc(58, yy, 8, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = '700 16px Bricolage, sans-serif'; c.textAlign = 'left'; c.fillText(this.s.out[i] ? nm + ' (raus)' : nm, 76, yy, 140);
      c.textAlign = 'right'; c.fillText(s[this.card.hi], 256, yy); c.fillText(s.reduce((a, b) => a + b, 0), 312, yy);
    });
  }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
