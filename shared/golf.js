// Minigolf-Physik. Läuft auf Server (entscheidet) und Client (Animation) identisch:
// fester Zeitschritt und nur + - * / sqrt, damit alle Geräte dieselbe Bahn rechnen.
export const GW = 360, GH = 600, BALL = 7, HOLE = 12;
export const TICKS_PER_MS = 0.24, DT = 1 / 240;
export const VMAX = 640, MAX_STROKES = 8, HOLE_SECS = 120;
const FRICTION = 135, SAND = 760, DRAG = 0.45, CATCH = 360, MAX_TICKS = 20 * 240;

export const GOLF_MODES = {
  kurz: { label: 'Kurz', info: '3 zufällige Bahnen', holes: 3 },
  mittel: { label: 'Mittel', info: '6 zufällige Bahnen', holes: 6 },
  voll: { label: 'Lang', info: '9 zufällige Bahnen aus 27', holes: 9 },
};

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// blocks: Polygone · sand/water: Kreise {x,y,r} oder Rechtecke {x,y,w,h}
// ice: glatte Zonen · boosts: Turbofelder {x,y,w,h,ax,ay} · pipes: Rohr von a nach b, Austritt in Richtung (ox,oy)
// gum: Kaugummi, Ball klebt und der nächste Schlag wird schwächer · jumps: Trampolin, Ball fliegt über Zonen hinweg
// magnets: ziehen rollende Bälle an {x,y,r,f}
// slopes: Rechteck mit Beschleunigung ax/ay · movers: pendelnde Rechtecke
export const LEVELS = [
  { name: 'Gehweg', par: 2, tee: [180, 515], hole: [180, 95], outline: rect(100, 40, 160, 520),
    blocks: [[[180, 270], [212, 302], [180, 334], [148, 302]]] },
  { name: 'Ums Eck', par: 2, tee: [100, 520], hole: [285, 120],
    outline: [[30, 565], [30, 130], [110, 50], [330, 50], [330, 190], [170, 190], [170, 565]] },
  { name: 'Sandkasten', theme: 'strand', par: 2, tee: [180, 515], hole: [180, 100], outline: rect(50, 40, 260, 520),
    sand: [{ x: 180, y: 300, r: 78 }, { x: 95, y: 130, r: 34 }] },
  { name: 'Pfütze', theme: 'strand', par: 3, tee: [180, 515], hole: [180, 100], outline: rect(60, 40, 240, 520),
    water: [{ x: 180, y: 300, r: 66 }] },
  { name: 'Wäscheleine', par: 3, tee: [180, 515], hole: [180, 95], outline: rect(50, 40, 260, 520),
    movers: [{ x: 60, y: 215, w: 100, h: 16, range: 140, period: 760 }, { x: 60, y: 365, w: 100, h: 16, range: 140, period: 1000 }] },
  { name: 'Kronkorken', theme: 'bonbon', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(40, 40, 280, 525),
    bumpers: [{ x: 180, y: 180, r: 22 }, { x: 105, y: 260, r: 22 }, { x: 255, y: 260, r: 22 }, { x: 180, y: 345, r: 22 }, { x: 95, y: 410, r: 18 }, { x: 265, y: 410, r: 18 }] },
  { name: 'Kellerrampe', par: 3, tee: [180, 520], hole: [180, 95],
    outline: [[60, 565], [60, 390], [110, 350], [110, 210], [50, 170], [50, 40], [310, 40], [310, 170], [250, 210], [250, 350], [300, 390], [300, 565]],
    slopes: [{ x: 110, y: 210, w: 140, h: 140, ax: 0, ay: 330 }] },
  { name: 'Durchgang', par: 3, tee: [85, 515], hole: [270, 95], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 390, 180, 16), rect(140, 230, 180, 16)], sand: [{ x: 280, y: 330, r: 30 }] },
  { name: 'Letzte Runde', theme: 'nacht', par: 4, tee: [180, 520], hole: [180, 85], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 300, w: 92, h: 90 }, { x: 228, y: 300, w: 92, h: 90 }],
    movers: [{ x: 60, y: 205, w: 90, h: 16, range: 150, period: 860 }],
    bumpers: [{ x: 90, y: 120, r: 18 }, { x: 270, y: 120, r: 18 }] },
  { name: 'Regenrohr', par: 2, tee: [100, 515], hole: [260, 100], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 290, 280, 18)], pipes: [{ a: [265, 350], b: [95, 245], ox: 0, oy: -1 }] },
  { name: 'Eisfach', theme: 'eis', par: 3, tee: [180, 520], hole: [180, 95], outline: rect(50, 40, 260, 525),
    ice: [{ x: 50, y: 170, w: 260, h: 260 }], blocks: [rect(120, 285, 120, 18)], bumpers: [{ x: 95, y: 200, r: 16 }, { x: 265, y: 200, r: 16 }] },
  { name: 'Turbogasse', theme: 'nacht', par: 3, tee: [80, 520], hole: [275, 110], outline: [[40, 565], [40, 40], [320, 40], [320, 565], [230, 565], [230, 210], [130, 210], [130, 565]],
    boosts: [{ x: 45, y: 330, w: 80, h: 70, ax: 0, ay: -900 }], sand: [{ x: 275, y: 330, r: 32 }], bumpers: [{ x: 180, y: 130, r: 20 }] },
  { name: 'Insel', theme: 'strand', par: 3, tee: [180, 525], hole: [180, 170], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 230, w: 112, h: 150 }, { x: 208, y: 230, w: 112, h: 150 }, { x: 40, y: 60, w: 50, h: 170 }, { x: 270, y: 60, w: 50, h: 170 }], blocks: [rect(140, 84, 80, 14)] },
  { name: 'Flipper', theme: 'bonbon', par: 3, tee: [285, 525], hole: [120, 100], outline: [[40, 480], [40, 90], [90, 40], [320, 40], [320, 565], [250, 565], [250, 440], [180, 520]],
    bumpers: [{ x: 110, y: 230, r: 20 }, { x: 190, y: 180, r: 20 }, { x: 175, y: 300, r: 24 }, { x: 95, y: 350, r: 18 }], boosts: [{ x: 255, y: 330, w: 60, h: 60, ax: 0, ay: -700 }] },
  { name: 'Schleuse', theme: 'nacht', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(60, 40, 240, 525),
    blocks: [rect(60, 290, 80, 18), rect(220, 290, 80, 18)], movers: [{ x: 90, y: 250, w: 80, h: 14, range: 100, period: 620 }, { x: 60, y: 160, w: 70, h: 14, range: 170, period: 900 }] },
  { name: 'Zwei Rohre', par: 3, tee: [180, 520], hole: [85, 95], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 380, 280, 16), rect(40, 215, 280, 16)], pipes: [{ a: [95, 430], b: [265, 340], ox: -1, oy: 0 }, { a: [90, 265], b: [265, 175], ox: 0, oy: -1 }], sand: [{ x: 180, y: 300, r: 26 }] },
  { name: 'Gegenwind', theme: 'eis', par: 4, tee: [180, 525], hole: [180, 85], outline: [[50, 565], [50, 320], [120, 270], [120, 200], [60, 150], [60, 40], [300, 40], [300, 150], [240, 200], [240, 270], [310, 320], [310, 565]],
    slopes: [{ x: 120, y: 200, w: 120, h: 70, ax: 0, ay: 420 }, { x: 50, y: 360, w: 130, h: 70, ax: 160, ay: 0 }], ice: [{ x: 180, y: 360, w: 130, h: 70 }], bumpers: [{ x: 180, y: 320, r: 15 }] },
  { name: 'Meisterbahn', par: 4, tee: [85, 525], hole: [275, 90], outline: rect(40, 40, 280, 525),
    blocks: [rect(150, 330, 16, 235), rect(40, 200, 170, 16)], water: [{ x: 70, y: 260, r: 26 }], boosts: [{ x: 45, y: 400, w: 100, h: 50, ax: 0, ay: -650 }],
    movers: [{ x: 170, y: 270, w: 60, h: 14, range: 85, period: 700 }], pipes: [{ a: [245, 525], b: [80, 120], ox: 1, oy: 0 }], ice: [{ x: 215, y: 150, w: 100, h: 90 }] },
  { name: 'Kaugummi', theme: 'bonbon', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(50, 40, 260, 525),
    gum: [{ x: 180, y: 300, r: 58 }, { x: 92, y: 185, r: 30 }, { x: 268, y: 415, r: 30 }], bumpers: [{ x: 90, y: 400, r: 16 }, { x: 270, y: 190, r: 16 }] },
  { name: 'Klebriges Eck', theme: 'bonbon', par: 3, tee: [285, 520], hole: [80, 130], outline: [[330, 565], [330, 110], [250, 50], [30, 50], [30, 200], [200, 200], [200, 565]],
    gum: [{ x: 262, y: 128, r: 36 }], blocks: [rect(130, 100, 14, 60)], sand: [{ x: 225, y: 380, r: 24 }] },
  { name: 'Gletscher', theme: 'eis', par: 3, tee: [90, 520], hole: [265, 95], outline: rect(40, 40, 280, 525),
    ice: [{ x: 40, y: 40, w: 280, h: 430 }], blocks: [rect(40, 370, 150, 16), rect(190, 215, 130, 16)], water: [{ x: 90, y: 280, r: 30 }] },
  { name: 'Düne', theme: 'strand', par: 3, tee: [100, 520], hole: [180, 95], outline: rect(50, 40, 260, 525),
    sand: [{ x: 145, y: 200, w: 165, h: 250 }, { x: 50, y: 60, w: 60, h: 60 }], boosts: [{ x: 60, y: 380, w: 70, h: 60, ax: 0, ay: -600 }], bumpers: [{ x: 95, y: 170, r: 18 }] },
  { name: 'Trampolin', theme: 'rasen', par: 3, tee: [180, 525], hole: [180, 90], outline: rect(50, 40, 260, 525),
    water: [{ x: 50, y: 230, w: 260, h: 90 }], jumps: [{ x: 90, y: 350, r: 24 }, { x: 180, y: 350, r: 24 }, { x: 270, y: 350, r: 24 }], blocks: [rect(150, 130, 60, 12)] },
  { name: 'Magnetberg', theme: 'nacht', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(50, 40, 260, 525),
    magnets: [{ x: 95, y: 340, r: 85, f: 520 }, { x: 265, y: 210, r: 85, f: 520 }], blocks: [rect(160, 270, 40, 14)] },
  { name: 'Schlittschuh', theme: 'eis', par: 4, tee: [85, 520], hole: [85, 95], outline: [[40, 565], [40, 330], [200, 330], [200, 200], [40, 200], [40, 40], [320, 40], [320, 565]],
    ice: [{ x: 200, y: 180, w: 120, h: 385 }], gum: [{ x: 200, y: 60, w: 34, h: 70 }], bumpers: [{ x: 300, y: 60, r: 18 }] },
  { name: 'Klebefalle', theme: 'bonbon', par: 4, tee: [180, 525], hole: [180, 85], outline: rect(40, 40, 280, 525),
    gum: [{ x: 40, y: 390, w: 180, h: 34 }, { x: 140, y: 260, w: 180, h: 34 }], jumps: [{ x: 90, y: 460, r: 20 }], movers: [{ x: 60, y: 165, w: 90, h: 14, range: 150, period: 900 }] },
  { name: 'Loggia-Finale', theme: 'nacht', par: 4, tee: [85, 525], hole: [270, 85], outline: rect(40, 40, 280, 525),
    blocks: [rect(150, 420, 14, 145), rect(40, 190, 160, 14)], ice: [{ x: 40, y: 290, w: 280, h: 70 }], gum: [{ x: 280, y: 250, r: 28 }], water: [{ x: 40, y: 204, w: 90, h: 40 }],
    magnets: [{ x: 230, y: 490, r: 60, f: 480 }], jumps: [{ x: 85, y: 410, r: 20 }], movers: [{ x: 200, y: 140, w: 50, h: 12, range: 65, period: 700 }], sand: [{ x: 90, y: 110, r: 40 }] },
];
for (const l of LEVELS) {
  l.segs = [];
  for (const poly of [l.outline, ...(l.blocks || [])])
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; l.segs.push([p[0], p[1], q[0], q[1]]); });
}

const inZone = (z, x, y) => z.r ? (x - z.x) * (x - z.x) + (y - z.y) * (y - z.y) < z.r * z.r
  : x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
export function inPoly(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
export function moverAt(m, tick) {
  const t = tick / m.period, f = t - Math.floor(t);
  const up = f < 0.5;
  return { x: m.x + m.range * (up ? 2 * f : 2 - 2 * f), v: ((up ? 2 : -2) * m.range / m.period) * 240 };
}

export const newShot = (x, y, vx, vy, tick) => ({ x, y, x0: x, y0: y, vx, vy, tick, n: 0, over: false, sunk: false, water: false, hit: 0, air: 0, loose: false });

// Ein Zeitschritt. s.hit > 0 meldet einen Aufprall (für Ton/Vibration).
export function stepShot(l, s) {
  if (s.over) return;
  s.n++;
  s.hit = 0;
  s.jump = false; s.stuck = false;
  if (s.n === 1) for (const z of l.gum || []) if (inZone(z, s.x, s.y)) { s.vx *= 0.6; s.vy *= 0.6; s.loose = true; break; } // losreißen kostet Kraft
  s.x += s.vx * DT; s.y += s.vy * DT;
  s.pipe = false;

  const bounce = (nx, ny, depth, wallV, rest) => {
    s.x += nx * depth; s.y += ny * depth;
    const rel = (s.vx - wallV) * nx + s.vy * ny;
    if (rel < 0) {
      s.vx -= (1 + rest) * rel * nx; s.vy -= (1 + rest) * rel * ny;
      if (-rel > s.hit) s.hit = -rel;
    }
  };
  const circle = (cx, cy, r, wallV, rest) => {
    const dx = s.x - cx, dy = s.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r || d2 === 0) return;
    const d = Math.sqrt(d2);
    bounce(dx / d, dy / d, r - d, wallV, rest);
  };

  let sweeping = false;
  for (const m of l.movers || []) {
    const p = moverAt(m, s.tick + s.n);
    const cx = Math.min(Math.max(s.x, p.x), p.x + m.w), cy = Math.min(Math.max(s.y, m.y), m.y + m.h);
    if (cx === s.x && cy === s.y) { // Ball steckt im Brett: nach oben/unten hinausschieben
      const up = s.y < m.y + m.h / 2;
      bounce(0, up ? -1 : 1, up ? s.y - m.y + BALL : m.y + m.h - s.y + BALL, 0, 0.5);
    } else circle(cx, cy, BALL, p.v, 0.7);
    if (s.y > m.y - BALL && s.y < m.y + m.h + BALL) sweeping = true;
  }
  for (const b of l.bumpers || []) circle(b.x, b.y, b.r + BALL, 0, 1.05);
  for (const [ax, ay, bx, by] of l.segs) {
    const ex = bx - ax, ey = by - ay;
    let t = ((s.x - ax) * ex + (s.y - ay) * ey) / (ex * ex + ey * ey);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    circle(ax + ex * t, ay + ey * t, BALL, 0, 0.78);
  }

  for (const p of l.pipes || []) {
    const dx = s.x - p.a[0], dy = s.y - p.a[1];
    if (dx * dx + dy * dy < 169) { // Austritt immer mit etwas Schwung
      let q = Math.sqrt(s.vx * s.vx + s.vy * s.vy) * 0.8;
      if (q < 160) q = 160; if (q > 420) q = 420;
      s.x = p.b[0] + p.ox * 18; s.y = p.b[1] + p.oy * 18; s.vx = p.ox * q; s.vy = p.oy * q; s.pipe = true;
    }
  }
  if (s.air > 0) { s.air--; if (s.n < MAX_TICKS) return; } // fliegt: weder Boden noch Loch
  for (const j of l.jumps || []) if (inZone(j, s.x, s.y)) {
    const q = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (q > 90) { const k = q < 330 ? 330 / q : 1; s.vx *= k; s.vy *= k; s.air = 100; s.jump = true; return; }
  }
  for (const m of l.magnets || []) {
    const dx = m.x - s.x, dy = m.y - s.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < m.r && d > 6) { s.vx += dx / d * m.f * DT; s.vy += dy / d * m.f * DT; }
  }
  let fr = FRICTION, slope = false, gum = false;
  for (const z of l.gum || []) if (inZone(z, s.x, s.y)) gum = true;
  if (!gum) s.loose = false;
  for (const z of l.ice || []) if (inZone(z, s.x, s.y)) fr = 26;
  for (const z of l.boosts || []) if (inZone(z, s.x, s.y)) { slope = true; s.vx += z.ax * DT; s.vy += z.ay * DT; }
  for (const z of l.sand || []) if (inZone(z, s.x, s.y)) fr = SAND;
  if (gum && !s.loose) { fr = 3200; if (!s.glued) { s.glued = true; s.stuck = true; } } else s.glued = false;
  for (const z of l.slopes || []) if (inZone(z, s.x, s.y)) { slope = true; s.vx += z.ax * DT; s.vy += z.ay * DT; }
  let v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  const hx = l.hole[0] - s.x, hy = l.hole[1] - s.y, hd = Math.sqrt(hx * hx + hy * hy);
  if (hd < HOLE - 1 && v < CATCH) {
    s.x = l.hole[0]; s.y = l.hole[1]; s.vx = s.vy = 0; s.sunk = s.over = true; return;
  }
  for (const z of l.water || []) if (inZone(z, s.x, s.y)) {
    s.wx = s.x; s.wy = s.y; s.x = s.x0; s.y = s.y0; s.vx = s.vy = 0; s.water = s.over = true; return;
  }
  if (v > 0) {
    let nv = v - (fr + v * DRAG) * DT;
    if (nv < 0) nv = 0;
    if (nv > 900) nv = 900;
    s.vx *= nv / v; s.vy *= nv / v; v = nv;
  }
  if ((v < 4 && !slope && !sweeping) || s.n >= MAX_TICKS) {
    s.vx = s.vy = 0; s.over = true;
    if (!inPoly(l.outline, s.x, s.y)) { s.x = s.x0; s.y = s.y0; }
  }
}
export function runShot(l, x, y, vx, vy, tick) {
  const s = newShot(x, y, vx, vy, tick);
  while (!s.over) stepShot(l, s);
  return s;
}
