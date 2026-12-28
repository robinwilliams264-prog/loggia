// Basketball: Straßenkorb von vorn, echte Flugbahn in drei Richtungen. Auf Server und Handy identisch gerechnet (nur + - * / und Wurzel).
// x nach rechts, y nach oben, z vom Werfer weg zum Brett. Der Ball startet bei x = 0, z = 0 auf dem Boden.
export const KORB_MODES = {
  drei: { label: '3 Runden', info: 'Korb steht, fährt seitlich, dann auch hoch und runter', runden: 3 },
  fuenf: { label: '5 Runden', info: 'Wie 3 Runden, danach zweimal schneller', runden: 5 },
};
export const SEK = 24, TICKS = 0.24, DT = 1 / 240, WARTE = 108; // Wurfzeit pro Zug, Rechenschritte je ms, Abstand zweier Würfe in Schritten
export const BR = 28, RR = 46, TUBE = 3, ZR = 300, HY = 330; // Ball, Ring, Rohr, Abstand und Höhe des Rings
export const BRETT = { z: ZR + RR + 9, w: 99, h: 65, cy: 47 }; // halbe Breite und Höhe, Mitte über dem Ring
const G = 2000, TF = 1.06, VY = 1345, WAND = 480;
// Weiche Welle ohne Sinus: Lage und Tempo passen genau zusammen
const welle = (t, T) => { let u = t / T; u -= Math.floor(u); const s = u < 0.5 ? 1 : -1; if (u >= 0.5) u -= 0.5; return [s * 16 * u * (0.5 - u), s * 16 * (0.5 - 2 * u) / T]; };
// Runde 1 steht, Runde 2 seitlich, Runde 3 dazu hoch und runter; 4 und 5 werden schneller. Schritte nach Zugbeginn.
const FAHRT = [null, [78, 4.4, 0, 1], [78, 4.6, 40, 3.4], [78, 3.5, 42, 2.6], [78, 2.8, 44, 2.1]];
export function korb(runde, tick) {
  const f = FAHRT[Math.min(runde, 4)], t = Math.max(0, tick) * DT; if (!f) return { x: 0, y: HY, vx: 0, vy: 0 };
  const [a, va] = welle(t, f[1]), [b, vb] = f[2] ? welle(t, f[3]) : [0, 0];
  return { x: a * f[0], y: HY + b * f[2], vx: tick > 0 ? va * f[0] : 0, vy: tick > 0 ? vb * f[2] : 0 };
}
export const PX = 418; // so weit liegt der Ring auf dem Schirm über dem Ball: a = Wischrichtung (seitlich je 1000 nach oben), p = Kraft
export const validWurf = (d) => Number.isInteger(d.a) && Number.isInteger(d.p) && Number.isInteger(d.t) && Math.abs(d.a) <= 900 && d.p >= 0 && d.p <= 1000;
export function newBall({ a, p, t }, runde) {
  const e = (p - 620) / 1000;
  return { runde, t, n: 0, x: 0, y: BR, z: 0, vx: a / 1000 * PX / TF, vy: VY * (1 + e * 0.05), vz: (ZR + e * 250) / TF, drin: 0, netz: false, auf: 0, over: false, ring: 0, brett: 0, boden: 0, traf: 0 };
}
export function stepBall(b) {
  if (b.over) return;
  b.n++; b.ring = b.brett = b.boden = 0;
  const h = korb(b.runde, b.t + b.n), y0 = b.y - h.y;
  b.vy -= G * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  // Stoß gegen einen Punkt in Richtung n; der Korb darf sich dabei bewegen
  const stoss = (nx, ny, nz, tief, e) => {
    b.x += nx * tief; b.y += ny * tief; b.z += nz * tief;
    const v = (b.vx - h.vx) * nx + (b.vy - h.vy) * ny + b.vz * nz; if (v >= 0) return 0;
    b.vx -= (1 + e) * v * nx; b.vy -= (1 + e) * v * ny; b.vz -= (1 + e) * v * nz; b.traf++; return -v;
  };
  const dx = b.x - h.x, dy = b.y - h.y, dz = b.z - ZR, d = Math.sqrt(dx * dx + dz * dz);
  if (!b.netz) {
    const qx = Math.max(-BRETT.w, Math.min(BRETT.w, dx)), qy = Math.max(BRETT.cy - BRETT.h, Math.min(BRETT.cy + BRETT.h, dy)), ex = dx - qx, ey = dy - qy, ez = b.z - BRETT.z, l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (l < BR + 2 && l > 0) b.brett = stoss(ex / l, ey / l, ez / l, BR + 2 - l, 0.55);
    if (d > 0) { const rx = dx - dx / d * RR, rz = dz - dz / d * RR, m = Math.sqrt(rx * rx + dy * dy + rz * rz); if (m < BR + TUBE && m > 0) b.ring = stoss(rx / m, dy / m, rz / m, BR + TUBE - m, 0.5); }
    const y1 = b.y - h.y;
    if (d < RR) { if (y0 < 0 && y1 >= 0) b.auf = 1; else if (y0 >= 0 && y1 < 0 && b.vy < 0) { if (!b.auf) { b.drin = b.n; b.netz = true; } b.auf = 0; } } // von unten hindurch zählt nicht
  } else if (b.y > h.y - 74) { // das Netz bremst und führt den Ball nach unten
    const k = 1 - 9 * DT, m = RR - BR + 4; b.vx = h.vx + (b.vx - h.vx) * k; b.vz *= k; if (b.vy < -420) b.vy += (-420 - b.vy) * 14 * DT;
    if (d > m) { b.x = h.x + dx / d * m; b.z = ZR + dz / d * m; }
  } else b.netz = false;
  if (b.z > WAND - BR && b.vz > 0) { b.z = WAND - BR; b.vz *= -0.5; }
  if (b.y < BR && b.vy < 0) { b.y = BR; b.boden = -b.vy; b.vy *= -0.58; b.vx *= 0.8; b.vz *= 0.8; b.huepf = (b.huepf || 0) + 1; }
  if (b.n > 700 || b.huepf > 2 || Math.abs(b.x) > 900) b.over = true;
}
// Swish: ohne Ring oder Brett zu berühren, zählt doppelt
export const punkte = (traf) => (traf ? 1 : 2);
// Ganzer Wurf auf einmal: Trifft er, und nach wie vielen Schritten?
export function wurf(d, runde) { const b = newBall(d, runde); let stoesse = 0; while (!b.over && !b.drin) stepBall(b); stoesse = b.traf; return { drin: b.drin > 0, n: b.n, glatt: b.drin > 0 && !stoesse, pt: b.drin ? punkte(stoesse) : 0 }; }
