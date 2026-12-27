// Minigolf-Physik. Läuft auf Server (entscheidet) und Client (Animation) identisch:
// fester Zeitschritt und nur + - * / sqrt, damit alle Geräte dieselbe Bahn rechnen.
export const GW = 360, GH = 600, BALL = 7, HOLE = 12;
export const TICKS_PER_MS = 0.155, DT = 1 / 240;
export const VMAX = 640, MAX_STROKES = 16; // höchstens; jede Bahn hat ihre eigene Grenze l.max
const FRICTION = 135, SAND = 1700, DRAG = 0.45, MAX_TICKS = 10 * 240, CARRY = 125; // CARRY: Tempo der Pfeilfelder

export const GOLF_GROUPS = [{ label: 'Löcher', opts: { 3: '3 Löcher', 5: '5 Löcher' } }, { label: 'Schwierigkeit', opts: { leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' } }];
export const GOLF_MODES = {};
for (const n of [3, 5]) for (const [d, t] of [['leicht', 'Lange Ziellinie, freundliche Bahnen, eine davon richtig lang.'], ['mittel', 'Kürzere Ziellinie, mehr Hindernisse, das Loch verzeiht weniger. Lange Bahnen brauchen oft 6 Schläge.'], ['schwer', 'Fast keine Ziellinie, fiese und sehr lange Bahnen mit 6 bis 8 Schlägen. Nur mit genau der richtigen Kraft fällt der Ball.']]) GOLF_MODES[`${n}-${d}`] = { holes: n, diff: d, label: `${n} Löcher, ${d}`, info: t };
export const TURN_SECS = 25;

// Loch: Über der Öffnung fällt der Ball (GRAV). Erst wenn er so tief ist wie sein Halbmesser, ist er drin.
// Zu schnell heißt: Er ist drüben, bevor er tief genug gefallen ist. Auf Schwer fällt er langsamer, man muss also feiner dosieren.
export const DEEP = BALL;
const GRAV = { leicht: 1050, mittel: 820, schwer: 620 }, TILT = 320, LIP = 1.2;

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// Lange Bahn: Weg als Punktliste, daraus wird ein Korridor mit halber Breite q. Nur + - * / und Wurzel, damit alle Geräte dieselben Banden haben.
export function lane(path, q) {
  const n = path.length, dir = path.slice(1).map(([x, y], i) => { const a = x - path[i][0], b = y - path[i][1], l = Math.sqrt(a * a + b * b); return [a / l, b / l]; }), left = [], right = [];
  path.forEach(([x, y], i) => {
    const a = dir[i - 1] || dir[i], b = dir[i] || a, e = !i ? -q : i === n - 1 ? q : 0, k = q / (1 + a[0] * b[0] + a[1] * b[1]), mx = (a[1] + b[1]) * k, my = -(a[0] + b[0]) * k;
    left.push([x + mx + a[0] * e, y + my + a[1] * e]); right.push([x - mx + a[0] * e, y - my + a[1] * e]);
  });
  return [...left, ...right.reverse()];
}
// Ecken abrunden: Der Ball gleitet herum, statt hängen zu bleiben
export function round(poly, r) {
  const out = [], n = poly.length;
  poly.forEach(([x, y], i) => {
    const [ax, ay] = poly[(i + n - 1) % n], [bx, by] = poly[(i + 1) % n], la = Math.sqrt((ax - x) * (ax - x) + (ay - y) * (ay - y)), lb = Math.sqrt((bx - x) * (bx - x) + (by - y) * (by - y)), q = Math.min(r, la * 0.45, lb * 0.45);
    const px = x + (ax - x) / la * q, py = y + (ay - y) / la * q, qx = x + (bx - x) / lb * q, qy = y + (by - y) / lb * q;
    const m = r > 10 ? 8 : 3; for (let k = 0; k <= m; k++) { const t = k / m, u = 1 - t; out.push([u * u * px + 2 * u * t * x + t * t * qx, u * u * py + 2 * u * t * y + t * t * qy]); }
  });
  return out;
}
// blocks: Polygone · sand/water: Kreise {x,y,r} oder Rechtecke {x,y,w,h}
// ice: glatte Zonen · boosts: Turbofelder {x,y,w,h,ax,ay} · pipes: Rohr von a nach b, Austritt in Richtung (ox,oy)
// gum: Kaugummi, Ball klebt und der nächste Schlag wird schwächer · jumps: Trampolin, Ball fliegt über Zonen hinweg
// spinners: Windmühlenflügel {x,y,r,period}, period in Ticks pro Umdrehung
// magnets: ziehen rollende Bälle an {x,y,r,f}
// slopes: Pfeilfeld mit Richtung und Stärke ax/ay; es trägt den Ball, bis er herunter ist. Endet es an einer Bande, kommt dort von selbst ein Streifen dazu, der ihn aufs Grün zurückbringt · movers: pendelnde Rechtecke
export const LEVELS = [
  { name: 'Gehweg', diff: 'leicht', par: 3, tee: [180, 515], hole: [215, 95], outline: rect(90, 40, 180, 520),
    blocks: [[[180, 270], [212, 302], [180, 334], [148, 302]], rect(90, 400, 100, 14), rect(170, 175, 100, 14)], sand: [{ x: 120, y: 95, r: 26 }] },
  { name: 'Ums Eck', diff: 'leicht', par: 2, tee: [100, 520], hole: [285, 120],
    outline: [[30, 565], [30, 130], [110, 50], [330, 50], [330, 190], [170, 190], [170, 565]], bumpers: [{ x: 235, y: 95, r: 15 }], sand: [{ x: 130, y: 330, r: 28 }] },
  { name: 'Sandkasten', diff: 'leicht', theme: 'strand', par: 2, tee: [180, 515], hole: [180, 100], outline: rect(50, 40, 260, 520),
    sand: [{ x: 180, y: 300, r: 78 }, { x: 95, y: 130, r: 34 }], bumpers: [{ x: 250, y: 165, r: 16 }], blocks: [rect(130, 150, 70, 14)] },
  { name: 'Pfütze', diff: 'leicht', theme: 'strand', par: 3, tee: [180, 515], hole: [180, 100], outline: rect(60, 40, 240, 520),
    water: [{ x: 180, y: 300, r: 62 }, { x: 60, y: 60, w: 54, h: 90 }], movers: [{ x: 66, y: 180, w: 70, h: 14, range: 158, period: 1100 }] },
  { name: 'Wäscheleine', slopes: [{ x: 50, y: 40, w: 260, h: 110, ax: 70, ay: 0 }], diff: 'mittel', par: 3, tee: [180, 515], hole: [180, 95], outline: rect(50, 40, 260, 520),
    movers: [{ x: 60, y: 215, w: 100, h: 16, range: 140, period: 760 }, { x: 60, y: 365, w: 100, h: 16, range: 140, period: 1000 }], bumpers: [{ x: 110, y: 290, r: 16 }, { x: 250, y: 290, r: 16 }] },
  { name: 'Bonbonladen', diff: 'mittel', theme: 'bonbon', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(40, 40, 280, 525),
    bumpers: [{ x: 180, y: 180, r: 22 }, { x: 105, y: 260, r: 22 }, { x: 255, y: 260, r: 22 }, { x: 180, y: 345, r: 22 }, { x: 95, y: 410, r: 18 }, { x: 265, y: 410, r: 18 }], movers: [{ x: 50, y: 130, w: 70, h: 14, range: 190, period: 850 }] },
  { name: 'Kellerrampe', diff: 'mittel', par: 3, tee: [180, 520], hole: [180, 95],
    outline: [[60, 565], [60, 390], [110, 350], [110, 210], [50, 170], [50, 40], [310, 40], [310, 170], [250, 210], [250, 350], [300, 390], [300, 565]],
    slopes: [{ x: 110, y: 210, w: 140, h: 140, ax: 0, ay: 330 }], movers: [{ x: 60, y: 140, w: 70, h: 14, range: 170, period: 900 }] },
  { name: 'Durchgang', slopes: [{ x: 40, y: 40, w: 280, h: 120, ax: -75, ay: 0 }], diff: 'mittel', par: 3, tee: [85, 515], hole: [270, 95], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 390, 180, 16), rect(140, 230, 180, 16)], sand: [{ x: 280, y: 330, r: 30 }], movers: [{ x: 46, y: 310, w: 60, h: 14, range: 130, period: 850 }] },
  { name: 'Letzte Runde', slopes: [{ x: 40, y: 40, w: 280, h: 110, ax: 85, ay: 0 }], diff: 'schwer', theme: 'nacht', par: 4, tee: [180, 520], hole: [180, 85], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 300, w: 92, h: 90 }, { x: 228, y: 300, w: 92, h: 90 }],
    movers: [{ x: 60, y: 232, w: 90, h: 16, range: 150, period: 860 }],
    bumpers: [{ x: 90, y: 188, r: 18 }, { x: 270, y: 188, r: 18 }] },
  { name: 'Regenrohr', diff: 'leicht', par: 2, tee: [100, 515], hole: [260, 100], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 290, 280, 18)], pipes: [{ a: [265, 350], b: [95, 245], ox: 0, oy: -1 }], movers: [{ x: 150, y: 165, w: 60, h: 14, range: 105, period: 1000 }] },
  { name: 'Eisfach', diff: 'leicht', theme: 'eis', par: 3, tee: [180, 520], hole: [180, 95], outline: rect(50, 40, 260, 525),
    ice: [{ x: 50, y: 170, w: 260, h: 260 }], blocks: [rect(120, 285, 120, 18)], bumpers: [{ x: 95, y: 200, r: 16 }, { x: 265, y: 200, r: 16 }], water: [{ x: 50, y: 60, w: 50, h: 70 }, { x: 260, y: 60, w: 50, h: 70 }] },
  { name: 'Turbogasse', diff: 'mittel', theme: 'nacht', par: 3, tee: [80, 520], hole: [275, 110], outline: [[40, 565], [40, 40], [320, 40], [320, 565], [230, 565], [230, 210], [130, 210], [130, 565]],
    boosts: [{ x: 45, y: 330, w: 80, h: 70, ax: 0, ay: -900 }], sand: [{ x: 275, y: 330, r: 32 }], bumpers: [{ x: 180, y: 130, r: 20 }], water: [{ x: 232, y: 420, w: 40, h: 60 }] },
  { name: 'Insel', diff: 'mittel', theme: 'strand', par: 3, tee: [180, 525], hole: [180, 170], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 230, w: 112, h: 150 }, { x: 208, y: 230, w: 112, h: 150 }, { x: 40, y: 60, w: 50, h: 170 }, { x: 270, y: 60, w: 50, h: 170 }], blocks: [rect(140, 84, 80, 14)], movers: [{ x: 100, y: 215, w: 50, h: 12, range: 110, period: 800 }] },
  { name: 'Flipper', diff: 'mittel', theme: 'bonbon', par: 3, tee: [285, 525], hole: [120, 100], outline: [[40, 480], [40, 90], [90, 40], [320, 40], [320, 565], [250, 565], [250, 440], [180, 520]],
    bumpers: [{ x: 110, y: 230, r: 20 }, { x: 190, y: 180, r: 20 }, { x: 175, y: 300, r: 24 }, { x: 95, y: 350, r: 18 }], boosts: [{ x: 255, y: 330, w: 60, h: 60, ax: 0, ay: -700 }], water: [{ x: 262, y: 48, w: 54, h: 90 }] },
  { name: 'Schleuse', slopes: [{ x: 60, y: 40, w: 240, h: 100, ax: -85, ay: 0 }], diff: 'schwer', theme: 'nacht', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(60, 40, 240, 525),
    blocks: [rect(60, 290, 80, 18), rect(220, 290, 80, 18)], movers: [{ x: 90, y: 250, w: 80, h: 14, range: 100, period: 620 }, { x: 60, y: 160, w: 70, h: 14, range: 170, period: 900 }] },
  { name: 'Zwei Rohre', slopes: [{ x: 40, y: 40, w: 280, h: 110, ax: 0, ay: 80 }], diff: 'schwer', par: 3, tee: [180, 520], hole: [85, 95], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 380, 280, 16), rect(40, 215, 280, 16)], pipes: [{ a: [95, 430], b: [265, 340], ox: -1, oy: 0 }, { a: [90, 265], b: [265, 175], ox: 0, oy: -1 }], sand: [{ x: 180, y: 300, r: 26 }] },
  { name: 'Gegenwind', diff: 'schwer', theme: 'eis', par: 4, tee: [180, 525], hole: [180, 85], outline: [[50, 565], [50, 320], [120, 270], [120, 200], [60, 150], [60, 40], [300, 40], [300, 150], [240, 200], [240, 270], [310, 320], [310, 565]],
    slopes: [{ x: 120, y: 200, w: 120, h: 70, ax: 0, ay: 420 }, { x: 50, y: 360, w: 130, h: 70, ax: 160, ay: 0 }], ice: [{ x: 180, y: 360, w: 130, h: 70 }], bumpers: [{ x: 180, y: 320, r: 15 }] },
  { name: 'Meisterbahn', diff: 'schwer', par: 4, tee: [85, 525], hole: [275, 90], outline: rect(40, 40, 280, 525),
    blocks: [rect(150, 330, 16, 235), rect(40, 200, 170, 16)], water: [{ x: 70, y: 260, r: 26 }], boosts: [{ x: 45, y: 400, w: 100, h: 50, ax: 0, ay: -650 }],
    movers: [{ x: 170, y: 270, w: 60, h: 14, range: 85, period: 700 }], pipes: [{ a: [245, 525], b: [80, 120], ox: 1, oy: 0 }], ice: [{ x: 215, y: 150, w: 100, h: 90 }] },
  { name: 'Kaugummi', diff: 'leicht', theme: 'bonbon', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(50, 40, 260, 525),
    gum: [{ x: 180, y: 300, r: 58 }, { x: 92, y: 185, r: 30 }, { x: 268, y: 415, r: 30 }], bumpers: [{ x: 90, y: 400, r: 16 }, { x: 270, y: 190, r: 16 }], movers: [{ x: 60, y: 135, w: 70, h: 14, range: 170, period: 1050 }] },
  { name: 'Klebriges Eck', diff: 'mittel', theme: 'bonbon', par: 3, tee: [285, 520], hole: [80, 130], outline: [[330, 565], [330, 110], [250, 50], [30, 50], [30, 200], [200, 200], [200, 565]],
    gum: [{ x: 262, y: 128, r: 36 }], blocks: [rect(130, 100, 14, 60)], sand: [{ x: 225, y: 380, r: 24 }], movers: [{ x: 206, y: 270, w: 46, h: 14, range: 72, period: 800 }], water: [{ x: 40, y: 58, w: 60, h: 40 }] },
  { name: 'Gletscher', diff: 'schwer', theme: 'eis', par: 3, tee: [90, 520], hole: [265, 95], outline: rect(40, 40, 280, 525),
    ice: [{ x: 40, y: 40, w: 280, h: 430 }], blocks: [rect(40, 370, 150, 16), rect(190, 215, 130, 16)], water: [{ x: 90, y: 280, r: 30 }], movers: [{ x: 50, y: 140, w: 70, h: 14, range: 190, period: 800 }] },
  { name: 'Düne', diff: 'leicht', theme: 'strand', par: 3, tee: [100, 520], hole: [180, 95], outline: rect(50, 40, 260, 525),
    sand: [{ x: 145, y: 200, w: 165, h: 250 }, { x: 50, y: 60, w: 60, h: 60 }], boosts: [{ x: 60, y: 380, w: 70, h: 60, ax: 0, ay: -600 }], bumpers: [{ x: 95, y: 170, r: 18 }], water: [{ x: 258, y: 60, w: 52, h: 100 }] },
  { name: 'Trampolin', diff: 'leicht', theme: 'rasen', par: 3, tee: [180, 525], hole: [180, 90], outline: rect(50, 40, 260, 525),
    water: [{ x: 50, y: 230, w: 260, h: 90 }], jumps: [{ x: 90, y: 350, r: 24 }, { x: 180, y: 350, r: 24 }, { x: 270, y: 350, r: 24 }], blocks: [rect(150, 130, 60, 12)], movers: [{ x: 60, y: 185, w: 70, h: 14, range: 170, period: 1100 }] },
  { name: 'Magnetberg', diff: 'mittel', theme: 'nacht', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(50, 40, 260, 525),
    magnets: [{ x: 95, y: 340, r: 85, f: 520 }, { x: 265, y: 210, r: 85, f: 520 }], blocks: [rect(160, 270, 40, 14)], water: [{ x: 180, y: 420, r: 22 }], sand: [{ x: 90, y: 100, r: 32 }], movers: [{ x: 60, y: 140, w: 70, h: 14, range: 170, period: 850 }] },
  { name: 'Schlittschuh', diff: 'schwer', theme: 'eis', par: 4, tee: [85, 520], hole: [85, 95], outline: [[40, 565], [40, 330], [200, 330], [200, 200], [40, 200], [40, 40], [320, 40], [320, 565]],
    ice: [{ x: 200, y: 180, w: 120, h: 385 }], gum: [{ x: 200, y: 60, w: 34, h: 70 }], bumpers: [{ x: 300, y: 60, r: 18 }] },
  { name: 'Klebefalle', slopes: [{ x: 40, y: 40, w: 280, h: 105, ax: 90, ay: 0 }], diff: 'schwer', theme: 'bonbon', par: 4, tee: [180, 525], hole: [180, 85], outline: rect(40, 40, 280, 525),
    gum: [{ x: 40, y: 390, w: 180, h: 34 }, { x: 140, y: 260, w: 180, h: 34 }], jumps: [{ x: 90, y: 460, r: 20 }], movers: [{ x: 60, y: 212, w: 90, h: 14, range: 150, period: 900 }] },
  { name: 'Loggia-Finale', diff: 'schwer', theme: 'nacht', par: 4, tee: [85, 525], hole: [270, 85], outline: rect(40, 40, 280, 525),
    blocks: [rect(150, 420, 14, 145), rect(40, 190, 160, 14)], ice: [{ x: 40, y: 290, w: 280, h: 70 }], gum: [{ x: 280, y: 250, r: 28 }], water: [{ x: 40, y: 204, w: 90, h: 40 }],
    magnets: [{ x: 230, y: 490, r: 60, f: 480 }], jumps: [{ x: 85, y: 410, r: 20 }], movers: [{ x: 200, y: 140, w: 50, h: 12, range: 65, period: 700 }], sand: [{ x: 90, y: 110, r: 40 }] },
  { name: 'Windmühle', diff: 'leicht', par: 3, tee: [180, 520], hole: [235, 95], outline: rect(60, 40, 240, 525),
    spinners: [{ x: 180, y: 330, r: 62, period: 960 }], blocks: [rect(60, 324, 48, 14), rect(252, 324, 48, 14), rect(160, 180, 140, 14)], sand: [{ x: 105, y: 110, r: 30 }] },
  { name: 'Zuckerguss', diff: 'leicht', theme: 'bonbon', par: 3, tee: [110, 520], hole: [240, 95], outline: rect(50, 40, 260, 525),
    gum: [{ x: 170, y: 270, w: 140, h: 50 }], boosts: [{ x: 60, y: 290, w: 80, h: 70, ax: 0, ay: -500 }], bumpers: [{ x: 110, y: 130, r: 20 }], water: [{ x: 200, y: 400, r: 32 }] },
  { name: 'Strandbar', diff: 'leicht', theme: 'strand', par: 3, tee: [90, 520], hole: [270, 110], outline: [[40, 565], [40, 250], [170, 40], [320, 40], [320, 260], [190, 420], [190, 565]],
    sand: [{ x: 235, y: 220, r: 36 }, { x: 95, y: 330, r: 26 }], bumpers: [{ x: 165, y: 330, r: 15 }], water: [{ x: 262, y: 300, r: 24 }] },
  { name: 'Doppelmühle', slopes: [{ x: 50, y: 40, w: 260, h: 100, ax: 70, ay: 0 }], diff: 'mittel', par: 3, tee: [180, 525], hole: [180, 85], outline: rect(50, 40, 260, 525),
    spinners: [{ x: 115, y: 360, r: 55, period: 900 }, { x: 245, y: 210, r: 55, period: 760 }], blocks: [rect(230, 350, 80, 14), rect(50, 200, 80, 14)], sand: [{ x: 95, y: 450, r: 26 }] },
  { name: 'Rohrpost', diff: 'mittel', theme: 'eis', par: 3, tee: [180, 520], hole: [180, 90], outline: rect(40, 40, 280, 525),
    blocks: [rect(40, 300, 280, 16)], pipes: [{ a: [80, 350], b: [280, 260], ox: 0, oy: -1 }, { a: [280, 350], b: [80, 260], ox: 0, oy: -1 }], ice: [{ x: 40, y: 130, w: 280, h: 100 }], bumpers: [{ x: 180, y: 190, r: 18 }], sand: [{ x: 180, y: 420, r: 30 }], movers: [{ x: 60, y: 125, w: 70, h: 14, range: 170, period: 850 }] },
  { name: 'Eiskanal', diff: 'mittel', theme: 'eis', par: 3, tee: [80, 525], hole: [80, 95], outline: [[40, 565], [40, 40], [150, 40], [150, 170], [320, 250], [320, 400], [150, 480], [150, 565]],
    ice: [{ x: 40, y: 170, w: 280, h: 290 }], slopes: [{ x: 210, y: 230, w: 110, h: 190, ax: -170, ay: 0 }], water: [{ x: 250, y: 325, r: 26 }], movers: [{ x: 44, y: 135, w: 40, h: 12, range: 62, period: 800 }] },
  { name: 'Karussell', slopes: [{ x: 40, y: 40, w: 280, h: 75, ax: -85, ay: 0 }], diff: 'schwer', theme: 'nacht', par: 4, tee: [180, 525], hole: [180, 90], outline: rect(40, 40, 280, 525),
    spinners: [{ x: 180, y: 330, r: 84, period: 700 }], magnets: [{ x: 85, y: 170, r: 75, f: 520 }, { x: 275, y: 170, r: 75, f: 520 }], blocks: [rect(150, 125, 60, 12)] },
  { name: 'Minenfeld', diff: 'schwer', theme: 'bonbon', par: 4, tee: [180, 530], hole: [180, 80], outline: rect(40, 40, 280, 525),
    bumpers: [{ x: 90, y: 440, r: 15 }, { x: 180, y: 410, r: 15 }, { x: 270, y: 440, r: 15 }, { x: 130, y: 260, r: 15 }, { x: 230, y: 260, r: 15 }], gum: [{ x: 90, y: 340, r: 26 }, { x: 180, y: 330, r: 26 }, { x: 270, y: 340, r: 26 }, { x: 90, y: 180, r: 26 }, { x: 180, y: 170, r: 22 }, { x: 270, y: 180, r: 26 }] },
  { name: 'Endgegner', diff: 'schwer', theme: 'nacht', par: 4, tee: [85, 530], hole: [275, 85], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 330, w: 280, h: 70 }], jumps: [{ x: 85, y: 430, r: 20 }, { x: 265, y: 430, r: 20 }], blocks: [rect(170, 440, 16, 125)], spinners: [{ x: 180, y: 235, r: 60, period: 640 }], movers: [{ x: 170, y: 130, w: 60, h: 12, range: 85, period: 620 }], sand: [{ x: 80, y: 90, r: 34 }] },
  { name: 'Kuhweide', diff: 'leicht', par: 3, tee: [90, 520], hole: [265, 95], outline: [[40, 565], [40, 330], [150, 260], [150, 40], [320, 40], [320, 330], [170, 420], [170, 565]],
    water: [{ x: 175, y: 360, r: 22 }], sand: [{ x: 285, y: 250, r: 32 }], blocks: [rect(150, 165, 80, 14)], bumpers: [{ x: 235, y: 235, r: 14 }] },
  { name: 'Fließband', diff: 'mittel', par: 4, tee: [180, 525], hole: [180, 80], outline: rect(40, 40, 280, 525),
    slopes: [{ x: 40, y: 370, w: 280, h: 62, ax: 80, ay: 0 }, { x: 40, y: 200, w: 280, h: 62, ax: -80, ay: 0 }], bumpers: [{ x: 120, y: 316, r: 15 }, { x: 240, y: 316, r: 15 }], movers: [{ x: 50, y: 140, w: 70, h: 14, range: 130, period: 850 }], sand: [{ x: 80, y: 95, r: 30 }], water: [{ x: 262, y: 70, w: 58, h: 70 }] },
  { name: 'Mühlbach', diff: 'schwer', par: 4, tee: [85, 525], hole: [275, 85], outline: rect(40, 40, 280, 525),
    water: [{ x: 40, y: 330, w: 110, h: 56 }, { x: 205, y: 330, w: 115, h: 56 }], spinners: [{ x: 178, y: 235, r: 56, period: 700 }], slopes: [{ x: 150, y: 420, w: 170, h: 60, ax: -95, ay: 0 }], blocks: [rect(200, 135, 120, 14)], gum: [{ x: 90, y: 150, r: 28 }], sand: [{ x: 180, y: 75, r: 24 }] },
  // ---------- Lange Bahnen: Kamera folgt dem Ball ----------
  { name: 'Radweg', diff: 'leicht', par: 5, w: 400, h: 1480, q: 62, path: [[110, 1390], [110, 960], [290, 740], [290, 360], [110, 130]],
    sand: [{ x: 60, y: 1130, r: 34 }, { x: 330, y: 560, r: 34 }], bumpers: [{ x: 110, y: 1010, r: 16 }, { x: 290, y: 440, r: 16 }], boosts: [{ x: 262, y: 640, w: 56, h: 60, ax: 0, ay: -420 }], movers: [{ x: 52, y: 240, w: 48, h: 14, range: 66, period: 900 }], water: [{ x: 60, y: 1250, r: 26 }] },
  { name: 'Promenade', diff: 'leicht', theme: 'strand', par: 6, w: 540, h: 1340, q: 60, path: [[110, 1240], [110, 940], [430, 940], [430, 540], [110, 540], [110, 120]],
    water: [{ x: 270, y: 885, r: 34 }, { x: 485, y: 740, r: 36 }], sand: [{ x: 280, y: 590, r: 34 }, { x: 60, y: 330, r: 34 }], bumpers: [{ x: 110, y: 1090, r: 14 }], movers: [{ x: 374, y: 640, w: 50, h: 14, range: 66, period: 900 }] },
  { name: 'Zuckerstange', diff: 'leicht', theme: 'bonbon', par: 5, w: 520, h: 1300, q: 62, path: [[410, 1200], [410, 130], [120, 130], [120, 560]],
    gum: [{ x: 372, y: 800, r: 30 }, { x: 450, y: 620, r: 30 }], bumpers: [{ x: 410, y: 960, r: 16 }, { x: 260, y: 130, r: 16 }], boosts: [{ x: 382, y: 380, w: 56, h: 70, ax: 0, ay: -420 }], spinners: [{ x: 120, y: 330, r: 36, period: 1000 }] },
  { name: 'Rodelbahn', diff: 'leicht', theme: 'eis', par: 5, w: 460, h: 1500, q: 62, path: [[110, 1410], [110, 1060], [340, 830], [340, 470], [110, 250], [110, 120]],
    ice: [{ x: 48, y: 1070, w: 124, h: 160 }, { x: 278, y: 480, w: 124, h: 230 }], bumpers: [{ x: 225, y: 945, r: 15 }], spinners: [{ x: 340, y: 760, r: 36, period: 1100 }], water: [{ x: 64, y: 300, r: 20 }] },
  { name: 'Stadtring', diff: 'mittel', par: 8, w: 700, h: 1200, q: 56, path: [[100, 1110], [100, 110], [600, 110], [600, 960], [340, 960], [340, 380]],
    movers: [{ x: 44, y: 800, w: 48, h: 14, range: 64, period: 800 }, { x: 544, y: 420, w: 48, h: 14, range: 64, period: 700 }], spinners: [{ x: 100, y: 420, r: 40, period: 900 }], bumpers: [{ x: 350, y: 110, r: 16 }, { x: 600, y: 700, r: 16 }],
    sand: [{ x: 470, y: 990, r: 28 }], slopes: [{ x: 284, y: 330, w: 112, h: 130, ax: 75, ay: 0 }], blocks: [rect(284, 640, 62, 14)] },
  { name: 'Leinekurve', diff: 'mittel', theme: 'strand', par: 7, w: 520, h: 1720, q: 55, path: [[110, 1620], [110, 1380], [400, 1160], [110, 920], [400, 680], [110, 440], [300, 130]],
    water: [{ x: 255, y: 1230, r: 24 }, { x: 260, y: 760, r: 24 }, { x: 62, y: 1500, r: 28 }], sand: [{ x: 390, y: 1130, r: 26 }, { x: 118, y: 900, r: 26 }], bumpers: [{ x: 255, y: 1040, r: 13 }, { x: 255, y: 560, r: 13 }], spinners: [{ x: 205, y: 285, r: 34, period: 820 }], movers: [{ x: 60, y: 1440, w: 44, h: 14, range: 56, period: 800 }] },
  { name: 'Nachtbus', diff: 'mittel', theme: 'nacht', par: 8, w: 600, h: 1480, q: 56, path: [[100, 1390], [100, 1080], [490, 1080], [490, 700], [100, 700], [100, 330], [490, 330], [490, 120]],
    boosts: [{ x: 240, y: 1052, w: 80, h: 56, ax: 520, ay: 0 }], magnets: [{ x: 300, y: 770, r: 70, f: 420 }], movers: [{ x: 434, y: 900, w: 46, h: 14, range: 66, period: 760 }], pipes: [{ a: [64, 1042], b: [490, 1010], ox: 0, oy: -1 }], spinners: [{ x: 100, y: 520, r: 38, period: 800 }], bumpers: [{ x: 300, y: 330, r: 16 }], slopes: [{ x: 434, y: 64, w: 112, h: 110, ax: -75, ay: 0 }] },
  { name: 'Kaugummiband', diff: 'mittel', theme: 'bonbon', par: 7, w: 600, h: 1400, q: 57, path: [[490, 1310], [490, 900], [110, 900], [110, 500], [490, 500], [490, 120]],
    gum: [{ x: 433, y: 1090, w: 72, h: 40 }, { x: 260, y: 900, w: 60, h: 57 }, { x: 53, y: 660, w: 70, h: 40 }], jumps: [{ x: 460, y: 1170, r: 18 }], bumpers: [{ x: 380, y: 880, r: 14 }, { x: 240, y: 480, r: 14 }, { x: 330, y: 525, r: 14 }], movers: [{ x: 433, y: 330, w: 46, h: 14, range: 68, period: 780 }] },
  { name: 'Brockenabfahrt', diff: 'schwer', theme: 'eis', par: 8, w: 620, h: 1760, q: 53, path: [[100, 1670], [100, 1300], [510, 1300], [510, 940], [260, 940], [100, 760], [100, 440], [420, 440], [420, 120]],
    ice: [{ x: 47, y: 1360, w: 106, h: 200 }, { x: 160, y: 1247, w: 250, h: 106 }, { x: 457, y: 1000, w: 106, h: 180 }, { x: 160, y: 387, w: 200, h: 106 }], water: [{ x: 540, y: 1250, r: 24 }, { x: 47, y: 560, w: 44, h: 80 }], bumpers: [{ x: 290, y: 1300, r: 14 }, { x: 380, y: 915, r: 14 }], spinners: [{ x: 100, y: 700, r: 34, period: 700 }], slopes: [{ x: 367, y: 230, w: 106, h: 70, ax: 0, ay: 300 }, { x: 367, y: 67, w: 106, h: 110, ax: 85, ay: 0 }] },
  { name: 'Bermudadreieck', diff: 'schwer', theme: 'strand', par: 8, w: 660, h: 1500, q: 54, path: [[110, 1410], [110, 1050], [540, 1050], [540, 640], [300, 640], [110, 450], [110, 130], [430, 130]],
    water: [{ x: 56, y: 1220, w: 60, h: 50 }, { x: 270, y: 996, w: 90, h: 58 }, { x: 494, y: 800, r: 26 }, { x: 200, y: 545, r: 22 }, { x: 56, y: 280, w: 108, h: 62 }], jumps: [{ x: 110, y: 392, r: 20 }], movers: [{ x: 486, y: 900, w: 44, h: 14, range: 64, period: 640 }], bumpers: [{ x: 420, y: 615, r: 14 }, { x: 250, y: 150, r: 14 }], sand: [{ x: 460, y: 1085, r: 24 }], slopes: [{ x: 380, y: 76, w: 100, h: 108, ax: 0, ay: 85 }] },
  { name: 'Ihmezentrum', diff: 'schwer', theme: 'nacht', par: 8, w: 680, h: 1440, q: 54, path: [[100, 1350], [100, 100], [330, 100], [330, 1080], [580, 1080], [580, 420]],
    boosts: [{ x: 72, y: 940, w: 56, h: 60, ax: 0, ay: -520 }, { x: 302, y: 560, w: 56, h: 60, ax: 0, ay: 520 }], movers: [{ x: 46, y: 1130, w: 46, h: 14, range: 62, period: 620 }, { x: 46, y: 480, w: 46, h: 14, range: 62, period: 520 }, { x: 276, y: 760, w: 46, h: 14, range: 62, period: 560 }], spinners: [{ x: 100, y: 800, r: 38, period: 640 }, { x: 330, y: 420, r: 38, period: 700 }, { x: 580, y: 760, r: 36, period: 600 }], magnets: [{ x: 60, y: 250, r: 60, f: 480 }], pipes: [{ a: [375, 1115], b: [330, 170], ox: 0, oy: 1 }], bumpers: [{ x: 455, y: 1080, r: 15 }], slopes: [{ x: 526, y: 366, w: 108, h: 120, ax: -85, ay: 0 }] },
  { name: 'Marathon', diff: 'schwer', theme: 'rasen', par: 9, w: 640, h: 1900, q: 54, path: [[110, 1810], [110, 1500], [530, 1500], [530, 1180], [320, 1180], [110, 990], [110, 640], [530, 640], [530, 330], [300, 330], [300, 110]],
    sand: [{ x: 156, y: 1640, r: 30 }, { x: 420, y: 1465, r: 30 }, { x: 66, y: 820, r: 32 }], water: [{ x: 250, y: 1500, w: 60, h: 54 }, { x: 487, y: 1320, r: 26 }, { x: 330, y: 586, w: 70, h: 52 }], bumpers: [{ x: 210, y: 1080, r: 13 }, { x: 530, y: 500, r: 14 }], gum: [{ x: 110, y: 910, r: 26 }], spinners: [{ x: 110, y: 730, r: 36, period: 680 }], movers: [{ x: 246, y: 230, w: 44, h: 14, range: 64, period: 600 }], boosts: [{ x: 400, y: 302, w: 60, h: 56, ax: -420, ay: 0 }, { x: 340, y: 1472, w: 60, h: 56, ax: 520, ay: 0 }], slopes: [{ x: 246, y: 56, w: 108, h: 110, ax: 80, ay: 0 }] },
];
for (const l of LEVELS) {
  if (l.path) { l.long = true; l.tee = l.path[0]; l.hole = l.path[l.path.length - 1]; l.outline = lane(l.path, l.q); }
  l.w ||= GW; l.h ||= GH; l.max = Math.min(MAX_STROKES, Math.max(8, l.par + (l.path ? 7 : 5)));
  l.outline = round(l.outline, l.long ? 40 : 26); l.blocks = (l.blocks || []).map((b) => round(b, 6));
  l.segs = [];
  for (const m of [...(l.movers || []), ...(l.spinners || [])]) m.period = Math.round(m.period * 0.78);
  for (const z of [...(l.slopes || [])]) { // Wand am Ende? Dann führt dort ein zweiter Pfeilstreifen vom Feld herunter
    const mx = z.x + z.w / 2, my = z.y + z.h / 2, frei = (x, y) => inPoly(l.outline, x, y) && !(l.blocks || []).some((b) => inPoly(b, x, y)), S = 34, G = 14;
    if (z.ax && !frei(z.ax > 0 ? z.x + z.w + G : z.x - G, my)) {
      const x = z.ax > 0 ? z.x + z.w - S : z.x, d = frei(x + S / 2, z.y + z.h + G) ? 1 : -1;
      l.slopes.push({ x, y: z.y, w: S, h: z.h, ax: 0, ay: 90 * d, rand: true }); z.w -= S; if (z.ax < 0) z.x += S;
    } else if (z.ay && !frei(mx, z.ay > 0 ? z.y + z.h + G : z.y - G)) {
      const y = z.ay > 0 ? z.y + z.h - S : z.y, d = frei(z.x + z.w + G, y + S / 2) ? 1 : -1;
      l.slopes.push({ x: z.x, y, w: z.w, h: S, ax: 90 * d, ay: 0, rand: true }); z.h -= S; if (z.ay < 0) z.y += S;
    }
  }
  for (const z of l.slopes || []) if (!z.ay && !z.rand) l.wind = z.wind = true; // seitlicher Schub ist Wind, sonst ist es eine Schräge
  for (const poly of [l.outline, ...l.blocks])
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; if (p[0] !== q[0] || p[1] !== q[1]) l.segs.push([p[0], p[1], q[0], q[1]]); });
}

// Banden nach Kacheln sortiert: pro Schritt zählen nur die in der Nähe
const CELL = 40, REACH = BALL + 16, NONE = [];
function nearSegs(l, x, y) {
  const g = l.grid ||= new Map(), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), key = cx * 4096 + cy; let q = g.get(key);
  if (!q) {
    const x0 = cx * CELL - REACH, x1 = x0 + CELL + REACH * 2, y0 = cy * CELL - REACH, y1 = y0 + CELL + REACH * 2;
    q = l.segs.filter(([a, b, c, d]) => Math.max(a, c) >= x0 && Math.min(a, c) <= x1 && Math.max(b, d) >= y0 && Math.min(b, d) <= y1); g.set(key, q.length ? q : NONE);
  }
  return q;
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

// Flügelstellung und Drehtempo (rad/s), ohne Winkelfunktionen und damit überall gleich
export function spinAt(m, tick) {
  const f = tick / m.period, g = (f - Math.floor(f)) * 4, q = Math.floor(g), t = g - q, n = 1 + t * t, c = (1 - t * t) / n, s = 2 * t / n;
  const [x, y] = q === 0 ? [c, s] : q === 1 ? [-s, c] : q === 2 ? [-c, -s] : [s, -c];
  return { x, y, w: 2 / n * 960 / m.period };
}

export const newShot = (x, y, vx, vy, tick) => ({ x, y, x0: x, y0: y, vx, vy, tick, n: 0, over: false, sunk: false, water: false, hit: 0, air: 0, loose: false, fresh: true, reset: false, z: 0, vz: 0, lip: 0 });

// Ein Zeitschritt. s.hit > 0 meldet einen Aufprall (für Ton/Vibration).
export function stepShot(l, s) {
  if (s.over) return;
  s.n++;
  s.hit = 0;
  s.jump = false; s.stuck = false; s.lip = 0;
  if (s.fresh) for (const z of l.gum || []) if (inZone(z, s.x, s.y)) { s.vx *= 0.6; s.vy *= 0.6; s.loose = true; break; } // losreißen kostet Kraft
  s.fresh = false;
  s.x += s.vx * DT; s.y += s.vy * DT;
  s.pipe = false;

  const bounce = (nx, ny, depth, wallV, rest, wallY = 0) => {
    s.x += nx * depth; s.y += ny * depth;
    const rel = (s.vx - wallV) * nx + (s.vy - wallY) * ny;
    if (rel < 0) {
      const k = rest > 1 ? rest : rest * (1 + rel * 0.0002); // harte Treffer schlucken etwas mehr Schwung
      s.vx -= (1 + k) * rel * nx; s.vy -= (1 + k) * rel * ny;
      if (rest < 1) { const q = (s.vy * nx - s.vx * ny) * 0.03; s.vx += q * ny; s.vy -= q * nx; } // Reibung an der Bande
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
    if (s.y > m.y - BALL && s.y < m.y + m.h + BALL && s.x > m.x - BALL + 0.5 && s.x < m.x + m.range + m.w + BALL - 0.5) sweeping = true; // nur warten, wenn das Brett ihn wirklich erreicht
  }
  for (const m of l.spinners || []) {
    const a = spinAt(m, s.tick + s.n), dx = s.x - m.x, dy = s.y - m.y;
    if (dx * dx + dy * dy < (m.r + BALL + 5) * (m.r + BALL + 5)) sweeping = true;
    let t = dx * a.x + dy * a.y; t = t < -m.r ? -m.r : t > m.r ? m.r : t;
    const ex = dx - a.x * t, ey = dy - a.y * t, d2 = ex * ex + ey * ey, q = BALL + 5;
    if (d2 < q * q && d2 > 0) { const d = Math.sqrt(d2); bounce(ex / d, ey / d, q - d, -a.w * a.y * t, 0.6, a.w * a.x * t); }
    circle(m.x, m.y, 11 + BALL, 0, 0.8);
  }
  for (const b of l.bumpers || []) circle(b.x, b.y, b.r + BALL, 0, 1.05);
  for (const [ax, ay, bx, by] of nearSegs(l, s.x, s.y)) {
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
  for (const z of l.sand || []) if (!slope && inZone(z, s.x, s.y)) fr = SAND; // auf einem Pfeilfeld bremst Sand nicht
  if (gum && !s.loose) { fr = 3200; if (!s.glued) { s.glued = true; s.stuck = true; } } else s.glued = false;
  for (const z of l.slopes || []) if (inZone(z, s.x, s.y)) { // drückt ständig in Pfeilrichtung, bis der Ball vom Feld herunter ist
    s.vx += z.ax * DT; s.vy += z.ay * DT;
    if (gum && !s.loose) continue;
    slope = true; const a = Math.sqrt(z.ax * z.ax + z.ay * z.ay), ux = z.ax / a, uy = z.ay / a, q = s.vx * ux + s.vy * uy; // q: Tempo in Pfeilrichtung
    if (q < CARRY) { const k = (q > CARRY - 30 ? (CARRY - q) / 30 : 1) * (fr + 170) * DT; s.vx += ux * k; s.vy += uy * k; }
  }
  let v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  const hx = l.hole[0] - s.x, hy = l.hole[1] - s.y, hd = Math.sqrt(hx * hx + hy * hy);
  if (hd < HOLE && s.n < MAX_TICKS) { // über dem Loch: fallen und zur Mitte kippen
    s.vz += (GRAV[l.diff] || GRAV.mittel) * DT; s.z += s.vz * DT;
    s.vx += hx / HOLE * TILT * DT; s.vy += hy / HOLE * TILT * DT;
    if (s.z >= DEEP) { s.vx = s.vy = 0; s.sunk = s.over = true; }
    return;
  }
  if (s.z > 0) { // an der hinteren Kante: herausspringen kostet Schwung, wer zu tief ist, prallt zurück
    const nx = -hx / hd, ny = -hy / hd, out = s.vx * nx + s.vy * ny, sl = s.vx * ny - s.vy * nx, e = out * out + 0.45 * sl * sl - 2 * (GRAV[l.diff] || GRAV.mittel) * s.z; // wer nur streift, rutscht leichter wieder heraus
    s.lip = out > 1 ? out : 1;
    const to = e > 0 ? Math.min(0.92 * out, Math.sqrt(e)) : -0.35 * out;
    s.vx += (to - out) * nx; s.vy += (to - out) * ny;
    if (e > 0) s.z = s.vz = 0; else { s.x = l.hole[0] + nx * (HOLE - 0.2); s.y = l.hole[1] + ny * (HOLE - 0.2); }
    v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
  } else if (hd < HOLE + LIP && fr <= FRICTION) { s.vx += hx / hd * 210 * DT; s.vy += hy / hd * 210 * DT; slope = true; v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); } // liegt auf der Kante und kippt
  for (const z of l.water || []) if (inZone(z, s.x, s.y)) {
    s.wx = s.x; s.wy = s.y; s.x = s.x0; s.y = s.y0; s.vx = s.vy = 0; s.water = s.reset = s.over = true; return;
  }
  if (v > 0) {
    let nv = v - (fr + v * DRAG) * DT;
    if (nv < 0) nv = 0;
    if (nv > 900) nv = 900;
    s.vx *= nv / v; s.vy *= nv / v; v = nv;
  }
  if ((v < 4 && !slope && !sweeping) || s.n >= MAX_TICKS) {
    s.vx = s.vy = 0; s.over = true;
    if (!inPoly(l.outline, s.x, s.y)) { s.x = s.x0; s.y = s.y0; s.reset = true; }
  }
}
export function runShot(l, x, y, vx, vy, tick) {
  const s = newShot(x, y, vx, vy, tick);
  while (!s.over) stepShot(l, s);
  return s;
}

// ---------- Alle Bälle auf der Bahn ----------
// balls: {x, y, on, done}; on = liegt schon auf der Bahn. Ball p schlägt, getroffene Bälle rollen mit.
export function newWorld(l, balls, p, vx, vy, tick) {
  return { l, p, n: 0, tick, over: false, knock: 0, b: balls.map((q, i) => {
    if (i === p) return newShot(q.on ? q.x : l.tee[0], q.on ? q.y : l.tee[1], vx, vy, tick);
    return q.on && !q.done ? { ...newShot(q.x, q.y, 0, 0, tick), over: true } : null;
  }) };
}
export function stepWorld(w) {
  if (w.over) return;
  const { b } = w;
  w.knock = 0;
  for (const s of b) if (s) { s.hit = 0; s.pipe = s.jump = s.stuck = false; s.lip = 0; if (!s.over) { s.n = w.n; stepShot(w.l, s); } }
  w.n++;
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    const p = b[i], q = b[j];
    if (!p || !q || p.sunk || q.sunk || p.reset || q.reset || p.air > 0 || q.air > 0 || p.z > 2 || q.z > 2) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy, R = BALL * 2;
    if (d2 >= R * R) continue;
    const d = Math.sqrt(d2), nx = d > 0 ? dx / d : 0, ny = d > 0 ? dy / d : -1, o = (R - d) / 2 + 0.01;
    p.x -= nx * o; p.y -= ny * o; q.x += nx * o; q.y += ny * o;
    const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
    for (const s of [p, q]) if (s.over) { s.over = false; s.fresh = true; s.glued = false; }
    if (rel > 0) { const k = 0.97 * rel; p.vx -= k * nx; p.vy -= k * ny; q.vx += k * nx; q.vy += k * ny; if (rel > w.knock) { w.knock = rel; w.kx = p.x + nx * BALL; w.ky = p.y + ny * BALL; } }
  }
  if (b.every((s) => !s || s.over) || w.n > MAX_TICKS + 200) w.over = true;
}
// Wer im Wasser landet, kommt dorthin zurück, wo er lag. Liegt da inzwischen jemand, geht es zurück zum Abschlag (home).
export function settleWorld(w, balls) {
  const free = (x, y) => out.every((o) => !o || !o.on || o.sunk || (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) >= BALL * BALL * 4 - 1);
  const out = w.b.map((s) => (s && !s.reset ? { x: s.x, y: s.y, on: true, sunk: s.sunk } : null)), order = w.b.map((_, i) => i).sort((a, b) => (a === w.p) - (b === w.p));
  for (const i of order) {
    const s = w.b[i];
    if (!s?.reset) continue;
    const was = balls[i].on, ok = was && free(s.x0, s.y0);
    out[i] = { x: ok ? s.x0 : w.l.tee[0], y: ok ? s.y0 : w.l.tee[1], on: ok, sunk: false, water: s.water, home: was && !ok };
  }
  return out;
}
export function runWorld(l, balls, p, vx, vy, tick) {
  const w = newWorld(l, balls, p, vx, vy, tick);
  while (!w.over) stepWorld(w);
  return { n: w.n, balls: settleWorld(w, balls) };
}
