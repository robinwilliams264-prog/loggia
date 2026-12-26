// Wendekorken (Reversi): Eingeschlossene Korken wechseln die Farbe, am Ende zählt die Mehrheit.
export const REVERSI_MODES = {
  klassisch: { label: 'Klassisch', info: '30 Sekunden pro Zug', secs: 30 },
  blitz: { label: 'Blitz', info: 'Nur 8 Sekunden pro Zug', secs: 8 },
};
export function newField() { const b = Array(64).fill(-1); b[27] = b[36] = 1; b[28] = b[35] = 0; return b; }
export function flips(b, p, i) {
  if (!Number.isInteger(i) || i < 0 || i > 63 || b[i] !== -1) return [];
  const out = [], x0 = i % 8, y0 = (i - x0) / 8;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const line = [];
    let x = x0 + dx, y = y0 + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === 1 - p) { line.push(y * 8 + x); x += dx; y += dy; }
    if (line.length && x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === p) out.push(...line);
  }
  return out;
}
export const moves = (b, p) => [...b.keys()].filter((i) => flips(b, p, i).length);
export const put = (b, p, i) => { const f = flips(b, p, i); b[i] = p; for (const k of f) b[k] = p; return f; };
export const count = (b) => [0, 1].map((p) => b.filter((v) => v === p).length);
const W = [90, -20, 10, 5, 5, 10, -20, 90, -20, -40, 1, 1, 1, 1, -40, -20, 10, 1, 4, 2, 2, 4, 1, 10, 5, 1, 2, 1, 1, 2, 1, 5];
const weight = (i) => W[i < 32 ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8)];
// Übungsgegner: schaut drei Züge voraus und mag Ecken und viele eigene Möglichkeiten; am Ende zählt er genau
export function reversiBot(b, p) {
  const left = b.filter((v) => v < 0).length, rate = (n, q) => { if (left <= 8) { const [x, y] = count(n); return (q ? y - x : x - y) * 10; } let v = 0; for (let i = 0; i < 64; i++) if (n[i] >= 0) v += n[i] === q ? weight(i) : -weight(i); return v + (moves(n, q).length - moves(n, 1 - q).length) * 6; };
  const search = (n, q, d, al, be) => {
    if (!d) return rate(n, q);
    const m = moves(n, q); if (!m.length) return moves(n, 1 - q).length ? -search(n, 1 - q, d - 1, -be, -al) : rate(n, q);
    for (const i of m) { const k = [...n]; put(k, q, i); const v = -search(k, 1 - q, d - 1, -be, -al); if (v > al) al = v; if (al >= be) break; }
    return al;
  };
  let best = -1, top = -1e9;
  for (const i of moves(b, p)) { const n = [...b]; put(n, p, i); const v = -search(n, 1 - p, 2, -1e9, 1e9) + Math.random() * 6; if (v > top) { top = v; best = i; } }
  return best;
}
