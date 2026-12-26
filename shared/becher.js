// Becherwurf: Wirf den Ball in die Becher gegenüber. Wer zuerst alle trifft, gewinnt.
export const BECHER_MODES = {
  sechs: { label: '6 Becher', info: 'Schnelles Spiel, zwei Würfe pro Zug', cups: 6 },
  zehn: { label: '10 Becher', info: 'Volles Dreieck, zwei Würfe pro Zug', cups: 10 },
};
export const CUP_R = 17, FLY = 0.9, BALLS = 2, TURNS = 60;
// Tisch: x -100…100, y 0 (vorn) … 230 (hinten). Dreieck mit der Spitze nach vorn.
export function rack(n) {
  const o = [], rows = n >= 10 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : 1;
  for (let r = 0; r < rows; r++) for (let i = 0; i <= r; i++) o.push([(i - r / 2) * 37, 176 - (rows - 1 - r) * 32]);
  return o;
}
export const validToss = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Math.abs(d.a) <= 1000 && d.p >= 0 && d.p <= 1000;
export function toss(cups, { a, p }) {
  const y = 20 + p * 0.21, x = (a / 1000) * (50 + y * 0.45);
  let hit = -1, rim = -1, best = 1e9;
  cups.forEach(([cx, cy], i) => { const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)); if (d < best) { best = d; if (d < CUP_R - 3) hit = i; else if (d < CUP_R + 5) rim = i; } });
  return { x, y, hit, rim: hit < 0 ? rim : -1 };
}
export function tossBot(cups) {
  const [cx, cy] = cups[Math.floor(Math.random() * cups.length)], y = cy + (Math.random() - 0.5) * 46, x = cx + (Math.random() - 0.5) * 42;
  return { a: Math.round(Math.max(-1000, Math.min(1000, x / (50 + y * 0.45) * 1000))), p: Math.round(Math.max(0, Math.min(1000, (y - 20) / 0.21))) };
}
