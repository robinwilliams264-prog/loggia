// Kugelrampe: Kugel rollt über die Schanze und landet im Fächer.
export const ROUND = 9, ZUG = 3; // neun Kugeln pro Runde, immer drei am Stück, dann ist der Nächste dran
export const RAMPE_GROUPS = [{ label: 'Runden', opts: { eins: '1', zwei: '2', drei: '3' } }, { label: 'Multiplikatoren', opts: { mit: 'an', ohne: 'aus' } }];
export const RAMPE_MODES = {};
['eins', 'zwei', 'drei'].forEach((k, i) => { for (const m of ['mit', 'ohne']) { const n = i + 1, multi = m === 'mit', name = n > 1 ? `${n} Runden` : '1 Runde'; RAMPE_MODES[`${k}-${m}`] = { label: name, name: name + (multi ? '' : ', ohne Multiplikatoren'), info: `${n > 1 ? n + ' × ' : ''}9 Kugeln${!multi ? ', jede Tasche zählt einfach' : n > 2 ? ', in Runde 3 mit zwei Multiplikatoren' : ', mit ×2 und ×3'}`, balls: 9 * n, multi }; } });
// Brett: x -100…100, y 0 (unten) … 260 (oben)
export const CUPS = [
  { x: -72, y: 228, r: 14, pts: 100 }, { x: 72, y: 228, r: 14, pts: 100 }, { x: 0, y: 214, r: 17, pts: 50 },
  { x: 0, y: 168, r: 18, pts: 40 }, { x: 0, y: 122, r: 20, pts: 30 }, { x: 0, y: 112, r: 58, pts: 20 },
];
export const validThrow = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Math.abs(d.a) <= 1000 && d.p >= 0 && d.p <= 1000;
// Über einer Tasche leuchtet ×2 oder ×3, bis man sie trifft; dann wandert der Bonus weiter. In Runde 3 gibt es zwei. In den Einstellungen abschaltbar.
// Die Reihenfolge hängt nur an seed, ist also für alle gleich. mi = Zähler der getroffenen Boni.
const bonus = (seed, n) => { const h = (seed * 31 + n * 17 + n * n * 7) % 1009; return { cup: h % 5, f: h % 3 === 0 ? 3 : 2 }; };
export function bonuses(seed, mi, balls) {
  const a = [bonus(seed, mi[0])];
  if (balls >= ROUND * 2) { const b = bonus(seed + 400, mi[1]); if (b.cup === a[0].cup) b.cup = (b.cup + 1) % 5; a.push(b); }
  return a;
}
// Nach dem Aufschlag rechnet eine kleine Physik weiter: Das Brett ist schräg, die Ringe stehen vor, die Kugel hüpft und rollt ab.
// Sauber getroffen fällt sie rein. Auf dem Ring entscheidet sich, ob sie reinkullert oder abprallt.
const DT = 1 / 240, PULL = 330, RIM = 5, BIG = CUPS[5], EVERY = 4, STEP_MS = DT * 1000 / 1.4; // läuft etwas schneller ab, damit niemand lange wartet
export function land({ a, p }, bon = []) {
  let y = -10 + p * 0.3, x = (a / 1000) * (60 + y * 0.5), wall = false;
  if (y > 252) { y = 504 - y; wall = true; }
  if (Math.abs(x) > 94) { x = (x > 0 ? 1 : -1) * (188 - Math.abs(x)); wall = true; }
  const x0 = x, y0 = y, path = [[x, y]], hits = [];
  let cup = -1, vx = a * 0.05 * (wall ? -0.6 : 1), vy = wall ? -150 : 30 + p * 0.09, deep = 0, n = 0, hop = wall ? 40 : 0; // Zu fest geworfen: Sie prallt hinten ab und hüpft über die oberen Taschen zurück
  const cx = (c) => Math.sqrt((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y));
  // Aufschlag genau auf einem Ring: Die Kugel springt zur Seite weg, zu der sie näher liegt
  for (const c of CUPS) { const d = cx(c), o = d - c.r; if (!wall && d > 0 && o > -RIM && o < RIM) { const k = o * (c === BIG ? 7 : 13); vx = vx * 0.5 + (x - c.x) / d * k; vy = vy * 0.5 + (y - c.y) / d * k; hits.push([0, 1]); break; } }
  let inside = cx(BIG) < BIG.r;
  if (y >= 8) for (n = 1; n < 700; n++) {
    vy -= PULL * DT; const f = 1 - 1.1 * DT; vx *= f; vy *= f;
    x += vx * DT; y += vy * DT;
    let hole = null;
    if (hop > 0) hop--; else for (let i = 0; i < 5; i++) {
      const c = CUPS[i], d = cx(c);
      if (d >= c.r + RIM || d === 0) continue;
      const nx = (x - c.x) / d, ny = (y - c.y) / d, v = vx * nx + vy * ny;
      if (d < c.r) { hole = c; if (deep > 0 || n < 3) continue; }
      if (v < 0 && deep === 0 && n > 2) { // von außen gegen den Ring gerollt
        if (d < c.r) { x = c.x + nx * c.r; y = c.y + ny * c.r; }
        vx -= 1.45 * v * nx; vy -= 1.45 * v * ny; if (-v > 25) hits.push([n, Math.min(1, -v / 160)]); hole = null;
      }
    }
    if (hole) { // über der Tasche: fallen, bis sie tief genug ist
      deep += 1; const d = cx(hole), nx = d ? (x - hole.x) / d : 0, ny = d ? (y - hole.y) / d : 0;
      vx -= nx * 500 * DT; vy -= ny * 500 * DT;
      if (deep >= 15) { cup = CUPS.indexOf(hole); path.push([x, y]); break; }
    } else if (deep > 0) { deep = 0; vx *= 0.6; vy *= 0.6; hits.push([n, 0.6]); } // über den Rand hinausgekullert
    const d = cx(BIG);
    if (inside && d > BIG.r - 4 && !hole) { const nx = (x - BIG.x) / d, ny = (y - BIG.y) / d, v = vx * nx + vy * ny; x = BIG.x + nx * (BIG.r - 4); y = BIG.y + ny * (BIG.r - 4); if (v > 0) { if (v > 30) hits.push([n, Math.min(1, v / 200)]); vx -= 1.25 * v * nx; vy -= 1.25 * v * ny; } if (ny < -0.9 && vx * vx + vy * vy < 900) { cup = 5; path.push([x, y]); break; } }
    else if (!inside && d < BIG.r + 4 && d > 0) { const nx = (x - BIG.x) / d, ny = (y - BIG.y) / d, v = vx * nx + vy * ny; if (v < 0) { x = BIG.x + nx * (BIG.r + 4); y = BIG.y + ny * (BIG.r + 4); if (v < -30) hits.push([n, Math.min(1, -v / 200)]); vx -= 1.3 * v * nx; vy -= 1.3 * v * ny; } }
    if (Math.abs(x) > 96) { x = x > 0 ? 96 : -96; if (vx * x > 0) { if (Math.abs(vx) > 25) hits.push([n, 0.4]); vx *= -0.45; } }
    if (y > 254) { y = 254; if (vy > 0) vy *= -0.4; }
    if (n % EVERY === 0) path.push([x, y]);
    if (y < 2) break;
  }
  if (cup < 0 && inside && y > 40) cup = 5; // liegt noch im großen Ring
  const slot = cup >= 0 ? bon.findIndex((b) => b.cup === cup) : -1, f = slot >= 0 ? bon[slot].f : 1;
  return { x: x0, y: y0, wall, cup, slot, f, path, hits, ms: Math.round(n * STEP_MS), pts: y0 < 8 ? 0 : cup >= 0 ? CUPS[cup].pts * f : 10 };
}
export const PATH_MS = EVERY * STEP_MS; // Abstand zweier Punkte im Weg
export const FLY_MS = 900; // Anlauf und Flug; danach die Rollzeit aus land().ms und ein kurzer Ausklang
export { STEP_MS };
export const throwMs = (l) => FLY_MS + l.ms + 450;
