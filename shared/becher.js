// Becherwurf: Wirf den Ball in die Becher gegenüber. Wer zuerst alle trifft, gewinnt.
export const BECHER_MODES = {
  zehn: { label: '5 Runden', info: '10 Becher, 5 Runden mit je zwei Würfen. Wer mehr trifft, gewinnt. Beide drin heißt zwei Bonuswürfe.', cups: 10, rounds: 5 },
  sechs: { label: '6 Becher', info: 'Ohne Rundenlimit: Wer zuerst alle 6 Becher trifft, gewinnt', cups: 6 },
  alle: { label: '10 Becher', info: 'Ohne Rundenlimit: Wer zuerst alle 10 Becher trifft, gewinnt', cups: 10 },
};
export const CUP_R = 17, FLY = 0.9, BALLS = 2, TURNS = 60;
// Tisch: x -100…100, y 0 (vorn) … 230 (hinten). Dreieck mit der Spitze nach vorn.
export function rack(n) {
  const o = [], rows = n >= 10 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : 1;
  for (let r = 0; r < rows; r++) for (let i = 0; i <= r; i++) o.push([(i - r / 2) * 37, 176 - (rows - 1 - r) * 32]);
  return o;
}
export const validToss = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Math.abs(d.a) <= 1000 && d.p >= 0 && d.p <= 1000;
// Sauber in die Öffnung: drin. Auf dem Rand springt der Ball weiter und kann noch reinfallen, auch in den Nachbarbecher.
// Zu kurz geworfen hüpft er einmal auf dem Tisch auf; fällt er danach genau in einen Becher, zählt das auch.
// Trifft er den Rand innen, läuft er erst im Kreis darauf herum (kreis = Weg im Bogenmaß) und fällt dann hinein: Je knapper, desto länger.
export const HOP = 0.38, KREIS = 0.95, OPEN = 11.5;
export function toss(cups, { a, p }) {
  const y = 20 + p * 0.21, x = (a / 1000) * (50 + y * 0.45);
  let hit = -1, rim = -1, best = 1e9, x2 = x, y2 = y, table = false;
  cups.forEach(([cx, cy], i) => { const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)); if (d < best) { best = d; hit = d < OPEN ? i : -1; rim = d >= OPEN && d < CUP_R + 5 ? i : -1; } });
  if (hit < 0) {
    if (rim >= 0) { const [cx, cy] = cups[rim], k = (best - 15.5) * 2.6; x2 = x + (x - cx) / best * k; y2 = y + (y - cy) / best * k + 5 + p * 0.007; }
    else { table = true; x2 = x * 1.12; y2 = y + 26 + p * 0.02; }
    cups.forEach(([cx, cy], i) => { if (hit < 0 && (x2 - cx) * (x2 - cx) + (y2 - cy) * (y2 - cy) < (table ? 81 : 110)) hit = i; });
  }
  const hop = rim >= 0 || (table && hit >= 0);
  const kreis = rim >= 0 && hit === rim ? 5 + (best - OPEN) * 1.6 : 0;
  return { x, y, hit, rim, x2, y2, table, hop, kreis, ms: (FLY + (kreis ? KREIS : hop ? HOP : 0) + 0.65) * 1000 };
}
export function tossBot(cups) {
  const [cx, cy] = cups[Math.floor(Math.random() * cups.length)], y = cy + (Math.random() - 0.5) * 38, x = cx + (Math.random() - 0.5) * 34;
  return { a: Math.round(Math.max(-1000, Math.min(1000, x / (50 + y * 0.45) * 1000))), p: Math.round(Math.max(0, Math.min(1000, (y - 20) / 0.21))) };
}
