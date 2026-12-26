// Kugelrampe: Kugel rollt über die Schanze und landet im Fächer.
export const RAMPE_MODES = {
  kurz: { label: '6 Kugeln', info: 'Schnelle Runde mit 6 Kugeln', balls: 6 },
  normal: { label: '9 Kugeln', info: 'Klassisch mit 9 Kugeln', balls: 9 },
  lang: { label: '15 Kugeln', info: 'Lange Runde mit 15 Kugeln', balls: 15 },
};
// Brett: x -100…100, y 0 (unten) … 260 (oben)
export const CUPS = [
  { x: -72, y: 228, r: 14, pts: 100 }, { x: 72, y: 228, r: 14, pts: 100 }, { x: 0, y: 214, r: 17, pts: 50 },
  { x: 0, y: 168, r: 18, pts: 40 }, { x: 0, y: 122, r: 20, pts: 30 }, { x: 0, y: 112, r: 58, pts: 20 },
];
export const validThrow = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Math.abs(d.a) <= 1000 && d.p >= 0 && d.p <= 1000;
// Pro Kugel leuchtet eine Tasche golden und zählt doppelt; für alle Spieler dieselbe Folge.
export const goldCup = (seed, n) => ((seed + n * 7 + n * n * 3) % 5 + 5) % 5;
export function land({ a, p }, gold = -1) {
  let y = -10 + p * 0.3, x = (a / 1000) * (60 + y * 0.5), wall = false;
  if (y > 252) { y = 504 - y; wall = true; }
  if (Math.abs(x) > 94) { x = (x > 0 ? 1 : -1) * (188 - Math.abs(x)); wall = true; }
  const cup = CUPS.findIndex((c) => (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < c.r * c.r);
  return { x, y, wall, cup, gold: cup >= 0 && cup === gold, pts: y < 8 ? 0 : cup >= 0 ? CUPS[cup].pts * (cup === gold ? 2 : 1) : 10 };
}
export const THROW_MS = 1500;
