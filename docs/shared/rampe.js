// Kugelrampe: Kugel rollt über die Schanze und landet im Fächer.
export const ROUND = 9;
export const RAMPE_MODES = {
  eins: { label: '1', name: '1 Runde', info: '9 Kugeln', balls: 9 },
  zwei: { label: '2', name: '2 Runden', info: '2 × 9 Kugeln', balls: 18 },
  drei: { label: '3', name: '3 Runden', info: '3 × 9 Kugeln, zum Schluss mit zwei Multiplikatoren', balls: 27 },
};
// Brett: x -100…100, y 0 (unten) … 260 (oben)
export const CUPS = [
  { x: -72, y: 228, r: 14, pts: 100 }, { x: 72, y: 228, r: 14, pts: 100 }, { x: 0, y: 214, r: 17, pts: 50 },
  { x: 0, y: 168, r: 18, pts: 40 }, { x: 0, y: 122, r: 20, pts: 30 }, { x: 0, y: 112, r: 58, pts: 20 },
];
export const validThrow = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Math.abs(d.a) <= 1000 && d.p >= 0 && d.p <= 1000;
// Über einer Tasche leuchtet ×2 oder ×3, bis man sie trifft; dann wandert der Bonus weiter. In Runde 3 gibt es zwei.
// Die Reihenfolge hängt nur an seed, ist also für alle gleich. mi = Zähler der getroffenen Boni.
const bonus = (seed, n) => { const h = (seed * 31 + n * 17 + n * n * 7) % 1009; return { cup: h % 5, f: h % 3 === 0 ? 3 : 2 }; };
export function bonuses(seed, mi, balls) {
  const a = [bonus(seed, mi[0])];
  if (balls >= ROUND * 2) { const b = bonus(seed + 400, mi[1]); if (b.cup === a[0].cup) b.cup = (b.cup + 1) % 5; a.push(b); }
  return a;
}
export function land({ a, p }, bon = []) {
  let y = -10 + p * 0.3, x = (a / 1000) * (60 + y * 0.5), wall = false;
  if (y > 252) { y = 504 - y; wall = true; }
  if (Math.abs(x) > 94) { x = (x > 0 ? 1 : -1) * (188 - Math.abs(x)); wall = true; }
  const cup = CUPS.findIndex((c) => (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < c.r * c.r), slot = cup >= 0 ? bon.findIndex((b) => b.cup === cup) : -1, f = slot >= 0 ? bon[slot].f : 1;
  return { x, y, wall, cup, slot, f, pts: y < 8 ? 0 : cup >= 0 ? CUPS[cup].pts * f : 10 };
}
export const THROW_MS = 1500;
