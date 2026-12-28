// Minigolf-Physik. Läuft auf Server (entscheidet) und Client (Animation) identisch:
// fester Zeitschritt und nur + - * / sqrt, damit alle Geräte dieselbe Bahn rechnen.
export const GW = 360, GH = 650, BALL = 7, HOLE = 12;
export const TICKS_PER_MS = 0.155, DT = 1 / 240;
export const VMAX = 640, MAX_STROKES = 8; // danach ist für diese Bahn Schluss
const FRICTION = 135, SAND = 1700, DRAG = 0.45, MAX_TICKS = 10 * 240, CARRY = 125; // CARRY: Tempo der Pfeilfelder

export const GOLF_MODES = {};
for (const n of [3, 5]) GOLF_MODES[n] = { holes: n, label: `${n} Löcher`, info: 'Zufällige Bahnen, mal leicht, mal knifflig' };
export const TURN_SECS = 25;

// Loch: z = wie tief der Ball unter der Grasfläche ist (negativ: er hüpft). Über der Öffnung fällt er frei, an der runden Kante liegt er auf.
// Daraus ergibt sich alles Weitere von selbst: Wer langsam und am Rand kommt, kreist auf der Kante und dreht sich hinein oder kullert wieder heraus,
// wer schnell kommt, schlägt an die hintere Kante und hüpft drüber. Drin ist er, wenn seine Mitte unter der Kante liegt.
export const DEEP = BALL;
const GRAV = 1500, ROLL = 0.62, KIPP = 34, LIP = 1.2, MULDE = 5; // ROLL: rollend zieht es ihn langsamer hinein; MULDE: rund ums Loch ist das Grün leicht eingedrückt

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
// Bogen aus Vierteln q0…q1 im Uhrzeigersinn: 0 rechts, 1 unten, 2 links, 3 oben. Ohne Winkelfunktionen, damit alle Geräte dieselben Banden haben.
export function bogen(cx, cy, rx, ry, q0, q1, m = 8) {
  const out = [];
  for (let q = q0; q < q1; q++) for (let k = 0; k <= m; k++) {
    if (k === m && q < q1 - 1) continue;
    const t = k / m, n = 1 + t * t, c = (1 - t * t) / n, s = 2 * t / n, [x, y] = [[c, s], [-s, c], [-c, -s], [s, -c]][q % 4];
    out.push([cx + rx * x, cy + ry * y]);
  }
  return out;
}
const kreis = (cx, cy, rx, ry = rx) => bogen(cx, cy, rx, ry, 0, 4).slice(0, -1), zurueck = (a) => [...a].reverse();
const achteck = (x, y, w, h, e) => [[x + e, y], [x + w - e, y], [x + w, y + e], [x + w, y + h - e], [x + w - e, y + h], [x + e, y + h], [x, y + h - e], [x, y + e]];
// Ecken abrunden: Der Ball gleitet herum, statt hängen zu bleiben
export function round(poly, r) {
  const out = [], n = poly.length;
  poly.forEach(([x, y], i) => {
    const [ax, ay] = poly[(i + n - 1) % n], [bx, by] = poly[(i + 1) % n], la = Math.sqrt((ax - x) * (ax - x) + (ay - y) * (ay - y)), lb = Math.sqrt((bx - x) * (bx - x) + (by - y) * (by - y)), q = Math.min(r, la * 0.45, lb * 0.45);
    if (la < 13 || lb < 13) { out.push([x, y]); return; } // Teil eines Bogens
    const px = x + (ax - x) / la * q, py = y + (ay - y) / la * q, qx = x + (bx - x) / lb * q, qy = y + (by - y) / lb * q;
    const m = r > 10 ? 8 : 3; for (let k = 0; k <= m; k++) { const t = k / m, u = 1 - t; out.push([u * u * px + 2 * u * t * x + t * t * qx, u * u * py + 2 * u * t * y + t * t * qy]); }
  });
  return out;
}
// Jede Bahn passt auf einen Bildschirm und hat ihre eigene Form.
// blocks: Mauern · teiche: ummauertes Wasser, an dem der Ball abprallt · figs: Zwerge, Bäume und Tiere stehen im Weg {k,x,y}
// frei: keine Bande ringsum, wer über den Rand rollt, landet im Wasser · holes: mehrere Löcher, jedes zählt
// sand/ice/gum/water: Kreise {x,y,r}, Ovale {…,ry}, Ringe {…,i = innerer Radius} oder Rechtecke {x,y,w,h}
// boosts: Turbofelder {x,y,w,h,ax,ay} · pipes: Portal von a nach b, Austritt in Richtung (ox,oy)
// gum: Schlamm, bremst stark und kostet Kraft beim nächsten Schlag · jumps: Trampolin, Ball fliegt über Zonen hinweg
// spinners: Windmühlenflügel {x,y,r,period}, period in Ticks pro Umdrehung · magnets: ziehen rollende Bälle an {x,y,r,f}
// slopes: Pfeilfeld mit Richtung und Stärke ax/ay; es trägt den Ball, bis er herunter ist. Endet es an einer Bande, kommt dort von selbst ein Streifen dazu, der ihn aufs Grün zurückbringt · movers: pendelnde Rechtecke
const zw = (...a) => a.map(([x, y, k = 'zwerg']) => ({ x, y, k })), FIGR = { zwerg: 9, baum: 13, gelb: 12, herbst: 12, kuh: 17, schaf: 14, stein: 11 };
export const LEVELS = [
  { name: 'Ententeich', par: 3, tee: [72, 565], hole: [288, 560], outline: [[30, 605], ...bogen(180, 190, 150, 150, 2, 4), [330, 605], [246, 605], ...zurueck(bogen(180, 190, 66, 66, 2, 4)), [114, 605]],
    see: [[114, 800], ...bogen(180, 190, 66, 66, 2, 4), [246, 800]], figs: zw([112, 118], [196, 88]), sand: [{ x: 290, y: 245, r: 38, ry: 52 }, { x: 50, y: 400, r: 24, ry: 44 }] },
  { name: 'Zebrainsel', theme: 'strand', frei: true, par: 3, tee: [180, 580], hole: [165, 68], holes: [[165, 68], [112, 274]], outline: rect(24, 30, 312, 590),
    ice: [{ x: 24, y: 118, w: 312, h: 58 }, { x: 24, y: 248, w: 312, h: 52 }, { x: 24, y: 310, w: 312, h: 58 }, { x: 24, y: 430, w: 312, h: 62 }],
    gum: [{ x: 24, y: 108, w: 312, h: 10 }, { x: 24, y: 176, w: 312, h: 10 }, { x: 24, y: 300, w: 312, h: 10 }, { x: 24, y: 492, w: 312, h: 10 }], sand: [{ x: 24, y: 238, w: 312, h: 10 }, { x: 24, y: 368, w: 312, h: 10 }, { x: 24, y: 420, w: 312, h: 10 }],
    slopes: [{ x: 24, y: 186, w: 156, h: 52, ax: -70, ay: 0 }, { x: 180, y: 186, w: 156, h: 52, ax: 70, ay: 0 }, { x: 24, y: 378, w: 156, h: 42, ax: -70, ay: 0 }, { x: 180, y: 378, w: 156, h: 42, ax: 70, ay: 0 }],
    figs: zw([60, 140], [225, 172, 'herbst'], [140, 222, 'baum'], [150, 288], [272, 270], [205, 345], [128, 402, 'gelb'], [236, 412, 'baum']) },
  { name: 'Rundkurs', par: 3, tee: [180, 575], hole: [250, 72], outline: achteck(28, 32, 304, 588, 56), teiche: [achteck(112, 118, 136, 400, 30)], slopes: [{ x: 58, y: 200, w: 24, h: 200, ax: 0, ay: -90 }], sand: [{ x: 74, y: 118, r: 24 }, { x: 290, y: 330, r: 26, ry: 44 }], figs: zw([290, 190]) },
  { name: 'Zielscheibe', par: 2, tee: [180, 570], hole: [180, 235], outline: rect(28, 32, 304, 588), gum: [132, 100, 68, 36].map((r) => ({ x: 180, y: 235, r, i: r - 9 })), pipes: [{ a: [62, 470], b: [180, 95], ox: 0, oy: 1 }], figs: zw([205, 300], [300, 470, 'baum'], [60, 80, 'gelb']) },
  { name: 'Bonbonfeld', theme: 'bonbon', par: 2, tee: [180, 72], hole: [92, 572], outline: rect(28, 32, 304, 588), slopes: [{ x: 28, y: 120, w: 304, h: 350, ax: 0, ay: 60 }],
    bumpers: [0, 1, 2, 3, 4].flatMap((r) => (r % 2 ? [105, 180, 255] : [68, 142, 218, 292]).map((x) => ({ x, y: 160 + r * 66, r: 11 }))), figs: zw([140, 560, 'herbst']) },
  { name: 'Eissee', theme: 'eis', par: 2, tee: [280, 580], hole: [122, 190], outline: rect(28, 32, 304, 588), ice: [{ x: 28, y: 130, w: 304, h: 390 }], water: [{ x: 178, y: 235, r: 46, ry: 32 }, { x: 104, y: 420, r: 36, ry: 24 }, { x: 290, y: 350, r: 28, ry: 40 }], gum: [{ x: 78, y: 88, r: 26, ry: 18 }], figs: zw([84, 330], [214, 400]) },
  { name: 'Alte Mühle', par: 2, tee: [180, 575], hole: [180, 80], outline: [[60, 620], [60, 420], [120, 370], [120, 260], [50, 200], [50, 32], [310, 32], [310, 200], [240, 260], [240, 370], [300, 420], [300, 620]], spinners: [{ x: 180, y: 315, r: 50, period: 1000 }], sand: [{ x: 82, y: 72, r: 26 }], figs: zw([260, 130, 'schaf']) },
  { name: 'Kreuzung', par: 2, tee: [180, 520], hole: [285, 285], outline: [[130, 570], [130, 335], [30, 335], [30, 235], [130, 235], [130, 90], [230, 90], [230, 235], [330, 235], [330, 335], [230, 335], [230, 570]], bumpers: [{ x: 180, y: 285, r: 17 }], water: [{ x: 58, y: 285, r: 20 }], slopes: [{ x: 130, y: 90, w: 100, h: 70, ax: 0, ay: 80 }] },
  { name: 'Schnecke', theme: 'strand', par: 4, tee: [70, 455], hole: [182, 215], outline: rect(28, 70, 304, 430), blocks: [[[112, 500], [112, 152], [252, 152], [252, 405], [240, 405], [240, 164], [124, 164], [124, 500]]], boosts: [{ x: 45, y: 250, w: 52, h: 60, ax: 0, ay: -420 }], bumpers: [{ x: 306, y: 98, r: 16 }] },
  { name: 'Zwei Inseln', theme: 'strand', frei: true, par: 2, tee: [180, 530], hole: [180, 130], outline: [...bogen(180, 150, 128, 108, 1, 4), ...bogen(180, 150, 128, 108, 4, 5).slice(1, 7), [212, 262], [212, 400], ...bogen(180, 510, 128, 108, 3, 4).slice(2), ...bogen(180, 510, 128, 108, 4, 7).slice(1, 23), [148, 400], [148, 262]].slice(2), sand: [{ x: 98, y: 130, r: 26 }], figs: zw([240, 120, 'baum'], [80, 510, 'gelb'], [286, 540, 'kuh']) },
  { name: 'Herzbahn', theme: 'bonbon', par: 2, tee: [180, 530], hole: [106, 175], outline: [[180, 600], [40, 300], [30, 235], ...bogen(105, 170, 75, 75, 2, 4), ...bogen(255, 170, 75, 75, 2, 4), [330, 235], [320, 300]], blocks: [rect(174, 180, 12, 130)], gum: [{ x: 106, y: 260, r: 34, ry: 20 }], bumpers: [{ x: 255, y: 230, r: 17 }] },
  { name: 'Einmal rum', par: 3, tee: [215, 485], hole: [145, 485], outline: kreis(180, 330, 152, 200), teiche: [kreis(180, 330, 66, 108)], blocks: [rect(174, 428, 12, 112)], sand: [{ x: 68, y: 330, r: 26, ry: 40 }], figs: zw([180, 178]) },
  { name: 'Portalzimmer', theme: 'nacht', par: 2, tee: [105, 545], hole: [262, 90], outline: rect(28, 32, 304, 578), blocks: [rect(174, 32, 12, 578), rect(28, 314, 304, 12)], pipes: [{ a: [70, 370], b: [262, 560], ox: 0, oy: -1 }, { a: [140, 370], b: [262, 270], ox: 0, oy: -1 }, { a: [262, 370], b: [100, 270], ox: 0, oy: -1 }, { a: [100, 85], b: [300, 180], ox: -1, oy: 0 }], sand: [{ x: 215, y: 150, r: 22 }], figs: zw([60, 180]) },
  { name: 'Förderbänder', par: 2, tee: [70, 565], hole: [290, 90], outline: rect(28, 40, 304, 570), slopes: [{ x: 28, y: 400, w: 304, h: 60, ax: 90, ay: 0 }, { x: 28, y: 280, w: 304, h: 60, ax: -90, ay: 0 }, { x: 28, y: 160, w: 304, h: 60, ax: 90, ay: 0 }], figs: zw([180, 372, 'baum'], [110, 250], [250, 250]) },
  { name: 'Flipper', theme: 'bonbon', par: 2, tee: [300, 570], hole: [142, 500], outline: [[272, 610], [272, 250], [262, 250], [262, 480], [180, 560], [104, 560], [28, 480], [28, 160], ...bogen(180, 184, 152, 152, 2, 4), [332, 610]], boosts: [{ x: 276, y: 380, w: 52, h: 80, ax: 0, ay: -620 }],
    bumpers: [{ x: 95, y: 210, r: 19 }, { x: 195, y: 210, r: 19 }, { x: 145, y: 285, r: 19 }, { x: 75, y: 350, r: 13 }, { x: 215, y: 350, r: 13 }], slopes: [{ x: 28, y: 390, w: 234, h: 50, ax: 0, ay: 60 }] },
  { name: 'Sanduhr', theme: 'nacht', par: 2, tee: [180, 565], hole: [180, 85], outline: [[40, 610], [40, 520], [148, 330], [40, 140], [40, 40], [320, 40], [320, 140], [212, 330], [320, 520], [320, 610]], sand: [{ x: 110, y: 100, r: 34 }, { x: 250, y: 100, r: 34 }, { x: 180, y: 175, r: 20 }], figs: zw([180, 455]) },
  { name: 'Hafenschranke', theme: 'strand', par: 2, tee: [70, 330], hole: [290, 330], outline: rect(28, 210, 304, 240), blocks: [rect(120, 210, 12, 90), rect(228, 360, 12, 90)], movers: [{ x: 140, y: 268, w: 44, h: 13, range: 36, period: 700 }, { x: 140, y: 380, w: 44, h: 13, range: 36, period: 900 }], water: [{ x: 180, y: 240, r: 18 }] },
  { name: 'Kuhweide', par: 2, tee: [180, 520], hole: [180, 290], outline: [[180, 40], [335, 320], [180, 600], [25, 320]], blocks: [[[116, 268], [166, 222], [174, 231], [125, 277]], [[244, 268], [194, 222], [186, 231], [235, 277]]], sand: [{ x: 180, y: 380, r: 30, ry: 18 }], figs: zw([120, 420, 'kuh'], [240, 430, 'schaf'], [180, 140, 'baum']) },
  { name: 'Übers Eck', par: 2, tee: [82, 560], hole: [285, 110], outline: [[36, 610], [36, 120], [110, 46], [330, 46], [330, 170], [150, 170], [150, 610]], figs: zw([60, 330], [122, 330]), ice: [{ x: 36, y: 380, w: 114, h: 90 }], sand: [{ x: 210, y: 70, r: 22 }] },
  { name: 'Trampolinsee', theme: 'strand', frei: true, par: 3, tee: [180, 580], hole: [240, 80], outline: rect(60, 480, 240, 145), plates: [rect(40, 232, 280, 175), rect(60, 30, 240, 130)], jumps: [{ x: 180, y: 505, r: 24 }, { x: 180, y: 258, r: 24 }],
    sand: [{ x: 180, y: 345, r: 60, ry: 34 }, { x: 180, y: 95, r: 40, ry: 28 }], figs: zw([80, 285, 'gelb'], [282, 380]) },
  { name: 'Magnetfeld', theme: 'nacht', par: 2, tee: [180, 560], hole: [180, 95], outline: achteck(36, 40, 288, 570, 70), magnets: [{ x: 95, y: 370, r: 82, f: 480 }, { x: 265, y: 240, r: 82, f: 480 }], figs: zw([180, 310, 'stein'], [130, 150]) },
  { name: 'Treppe', par: 3, tee: [75, 560], hole: [285, 90], outline: [[30, 605], [30, 420], [125, 420], [125, 240], [225, 240], [225, 45], [330, 45], [330, 330], [230, 330], [230, 510], [130, 510], [130, 605]], figs: zw([180, 375]), slopes: [{ x: 225, y: 150, w: 105, h: 60, ax: 0, ay: 110 }] },
  { name: 'Schlammschlacht', theme: 'bonbon', par: 3, tee: [70, 90], hole: [290, 560], outline: rect(28, 40, 304, 570), gum: [{ x: 230, y: 130, r: 58, ry: 40 }, { x: 90, y: 260, r: 50, ry: 58 }, { x: 250, y: 330, r: 54, ry: 44 }, { x: 120, y: 470, r: 60, ry: 42 }], figs: zw([170, 200], [190, 420, 'herbst'], [240, 520]) },
  { name: 'Slalom', theme: 'eis', par: 4, tee: [80, 575], hole: [80, 85], outline: rect(28, 40, 304, 580), blocks: [rect(28, 470, 205, 12), rect(127, 330, 205, 12), rect(28, 190, 205, 12)], ice: [{ x: 28, y: 202, w: 304, h: 128 }], bumpers: [{ x: 308, y: 64, r: 16 }], figs: zw([180, 405]) },
  { name: 'Windkanal', par: 2, tee: [180, 570], hole: [100, 90], outline: [[110, 615], [110, 480], [40, 430], [40, 40], [320, 40], [320, 430], [250, 480], [250, 615]], slopes: [{ x: 40, y: 200, w: 280, h: 180, ax: 60, ay: 0 }], blocks: [rect(160, 130, 100, 12)], figs: zw([80, 160], [180, 420, 'stein']) },
  { name: 'Doppelteich', par: 3, tee: [180, 330], hole: [180, 78], outline: [...bogen(180, 180, 145, 145, 2, 4), [325, 480], ...bogen(180, 480, 145, 145, 0, 2)], teiche: [kreis(180, 180, 58), kreis(180, 480, 58)], sand: [{ x: 70, y: 330, r: 26 }], figs: zw([275, 330], [270, 110]), pipes: [{ a: [180, 592], b: [90, 110], ox: 1, oy: 0 }] },
];
export const imGruen = (l, x, y) => inPoly(l.outline, x, y) || !!l.plates?.some((p) => inPoly(p, x, y));
for (const l of LEVELS) {
  l.w = GW; l.h = GH; l.max = MAX_STROKES; l.holes ||= [l.hole];
  l.outline = round(l.outline, 26); if (l.plates) l.plates = l.plates.map((p) => round(p, 26)); l.blocks = (l.blocks || []).map((b) => round(b, 6));
  for (const t of l.teiche || []) l.blocks.push(Object.assign(round(t, 14), { teich: true }));
  for (const f of l.figs ||= []) f.r = FIGR[f.k];
  l.segs = [];
  for (const z of l.frei ? [] : [...(l.slopes || [])]) { // Wand am Ende? Dann führt dort ein zweiter Pfeilstreifen vom Feld herunter
    const mx = z.x + z.w / 2, my = z.y + z.h / 2, frei = (x, y) => inPoly(l.outline, x, y) && !(l.blocks || []).some((b) => inPoly(b, x, y)), S = 34, G = 14;
    if (z.ax && !frei(z.ax > 0 ? z.x + z.w + G : z.x - G, my)) {
      const x = z.ax > 0 ? z.x + z.w - S : z.x, d = frei(x + S / 2, z.y + z.h + G) ? 1 : -1;
      l.slopes.push({ x, y: z.y, w: S, h: z.h, ax: 0, ay: 90 * d, rand: true }); z.w -= S; if (z.ax < 0) z.x += S;
    } else if (z.ay && !frei(mx, z.ay > 0 ? z.y + z.h + G : z.y - G)) {
      const y = z.ay > 0 ? z.y + z.h - S : z.y, d = frei(z.x + z.w + G, y + S / 2) ? 1 : -1;
      l.slopes.push({ x: z.x, y, w: z.w, h: S, ax: 90 * d, ay: 0, rand: true }); z.h -= S; if (z.ay < 0) z.y += S;
    }
  }
  for (const z of l.slopes || []) if (l.name === 'Windkanal' && !z.ay && !z.rand) l.wind = z.wind = true; // seitlicher Schub ist Wind, sonst ist es eine Schräge
  for (const poly of l.frei ? l.blocks : [l.outline, ...l.blocks])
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
const inZone = (z, x, y) => {
  if (!z.r) return x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h;
  const dx = x - z.x, dy = (y - z.y) * (z.ry ? z.r / z.ry : 1), q = dx * dx + dy * dy;
  return q < z.r * z.r && (!z.i || q > z.i * z.i);
};
export { inZone };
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

export const newShot = (x, y, vx, vy, tick) => ({ x, y, x0: x, y0: y, vx, vy, tick, n: 0, over: false, sunk: false, water: false, hit: 0, air: 0, loose: false, fresh: true, reset: false, z: 0, vz: 0, lip: 0, rum: 0, raus: 0, zeit: 0, innen: false });

// Ein Zeitschritt. s.hit > 0 meldet einen Aufprall (für Ton/Vibration).
export function stepShot(l, s) {
  if (s.over) return;
  s.n++;
  s.hit = 0;
  s.jump = false; s.stuck = false; s.lip = 0; s.raus = 0;
  if (s.innen && s.rum > 0.7) { s.zeit += s.rum > 2.2 ? 0.48 : (s.rum - 0.7) * 0.32; if (s.zeit >= 1) { s.zeit -= 1; return; } } // dreht er auf der Kante, wird es spannend langsam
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
  for (const f of l.figs || []) circle(f.x, f.y, f.r + BALL, 0, 0.62);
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
  let loch = l.hole, hx = loch[0] - s.x, hy = loch[1] - s.y;
  for (const q of l.holes || []) { const a = q[0] - s.x, b = q[1] - s.y; if (a * a + b * b < hx * hx + hy * hy) { loch = q; hx = a; hy = b; } } // das nächste Loch zählt
  const hd = Math.sqrt(hx * hx + hy * hy);
  if (hd < HOLE && s.n < MAX_TICKS + 720) {
    const e = HOLE - hd, nx = hd > 0 ? hx / hd : 0, ny = hd > 0 ? hy / hd : 0; // e: so weit ragt die Mitte über die Kante, n zeigt zur Lochmitte
    s.vz += GRAV * DT; s.z += s.vz * DT; s.innen = true;
    const h = e < BALL ? Math.sqrt(BALL * BALL - e * e) : 0;
    if (e < BALL && s.z >= BALL - h) { // liegt auf der Kante auf
      const a = e / BALL, b = h / BALL, vn = (s.vx * nx + s.vy * ny) * a - s.vz * b; // Tempo von der Kante weg
      s.z = BALL - h;
      if (vn < 0) { const k = (vn < -60 ? 1.18 : 1) * -vn; s.vx += nx * a * k; s.vy += ny * a * k; s.vz -= b * k; if (vn < -45) s.lip = -vn; }
      s.vx -= nx * GRAV * a * b * (1 - ROLL) * DT; s.vy -= ny * GRAV * a * b * (1 - ROLL) * DT;
      s.vx += nx * KIPP * DT; s.vy += ny * KIPP * DT;
      const vt = s.vx * ny - s.vy * nx; s.rum += (vt < 0 ? -vt : vt) * DT / (hd > 4 ? hd : 4);
      const w = Math.sqrt(s.vx * s.vx + s.vy * s.vy); if (w > 0) { const k = 1 - (16 / w + 0.35) * DT; s.vx *= k > 0 ? k : 0; s.vy *= k > 0 ? k : 0; } // rollt auf der Kante fast ungebremst
    }
    if (s.z >= DEEP) { s.vx = s.vy = 0; s.sunk = s.over = true; }
    return;
  }
  if (s.innen) { s.innen = false; s.raus = v > 1 ? v : 1; s.gedreht = s.rum; s.rum = s.zeit = 0; } // wieder draußen
  if (s.z !== 0 || s.vz !== 0) { // hüpft noch
    s.vz += GRAV * DT; s.z += s.vz * DT;
    if (s.z >= 0) { s.z = 0; s.vz = s.vz > 70 ? -0.3 * s.vz : 0; }
    if (s.z < -0.6) return;
  }
  if (hd < HOLE + MULDE && fr <= FRICTION) {
    const k = (hd < HOLE + LIP ? 210 : 150 * (HOLE + MULDE - hd) / MULDE) * DT; s.vx += hx / hd * k; s.vy += hy / hd * k;
    if (hd < HOLE + LIP) slope = true; v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); // liegt auf der Kante und kippt
  }
  const platsch = l.frei && !imGruen(l, s.x, s.y) ? [1] : (l.water || []).filter((z) => inZone(z, s.x, s.y));
  if (platsch.length) {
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
    if (!imGruen(l, s.x, s.y)) { s.x = s.x0; s.y = s.y0; s.reset = true; }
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
  for (const s of b) if (s) { s.hit = 0; s.pipe = s.jump = s.stuck = false; s.lip = s.raus = 0; if (!s.over) { s.n = w.n; stepShot(w.l, s); } }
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
