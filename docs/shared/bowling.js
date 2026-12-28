// Bowling-Physik (Draufsicht), auf Server und Client identisch gerechnet.
export const LW = 200, FOUL = 800, BR = 20, PR = 11, BDT = 1 / 240;
export const BOWL_MODES = {
  fuenf: { label: '5 Frames', info: 'Kurzes Spiel, 5 Frames', frames: 5 },
  zehn: { label: '10 Frames', info: 'Volles Spiel wie auf der Bahn', frames: 10 },
};
export const PINS = [];
for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) PINS.push([LW / 2 + (i - row / 2) * 57, 150 - row * 49]);
// q = gewischte Linie: Seitenlage der Kugel alle QS Einheiten nach der Foullinie. Danach rollt sie mit a weiter, s ist der restliche Drall.
export const QS = 20, QMAX = 30;
const validLine = (q) => q === undefined || (Array.isArray(q) && q.length <= QMAX && q.every((x) => Number.isInteger(x) && x >= -300 && x <= 5000));
export const validRoll = (d) => validLine(d.q) && [d.x, d.a, d.v, d.s].every(Number.isInteger) && d.x >= BR && d.x <= LW - BR && Math.abs(d.a) <= 320 && d.v >= 380 && d.v <= 900 && Math.abs(d.s) <= 30; // Drall in Zehnteln

const FLY = 730; // zu hart getroffen: Der Pin springt über die anderen hinweg, statt sie umzuwerfen
export const KIPP = 13, KDAUER = 170; // ab dieser Stärke kippt ein wackelnder Pin um, so viele Schritte später
export function newRoll(d, standing) {
  return { n: 0, over: false, hit: 0, gutter: 0, q: d.q?.length ? [d.x * 10, ...d.q] : null, a: d.a, ball: { x: d.x, y: FOUL, vx: d.a, vy: -d.v, s: d.s, m: 5, r: BR },
    pins: PINS.map(([x, y], i) => ({ x, y, vx: 0, vy: 0, m: 1, r: PR, up: standing[i], gone: !standing[i], wob: 0, fly: 0, kipp: 0, kx: 0, ky: 0 })) };
}
export function stepRoll(w) {
  if (w.over) return;
  w.n++; w.hit = 0;
  const b = w.ball;
  b.y += b.vy * BDT;
  if (w.q && !w.gutter) { // genau auf der gewischten Linie, weich durch alle Punkte
    const { q } = w, n = q.length - 1, u = (FOUL - b.y) / QS, i = Math.floor(u);
    if (i >= n) { b.x = q[n] / 10; b.vx = (q[n] - q[n - 1]) / (10 * QS) * -b.vy; w.q = null; w.frei = true; } else {
      const f = u - i, p0 = q[i], p1 = q[i + 1], m0 = i ? (p1 - q[i - 1]) / 2 : p1 - p0, m1 = i + 2 <= n ? (q[i + 2] - p0) / 2 : p1 - p0, x = (p0 + f * (m0 + f * (3 * (p1 - p0) - 2 * m0 - m1 + f * (m0 + m1 - 2 * (p1 - p0))))) / 10;
      b.vx = (x - b.x) / BDT; b.x = x;
    }
  } else b.x += b.vx * BDT;
  if (!w.gutter) {
    if (w.q) { /* die Linie bestimmt alles */ } else if (w.frei && b.y > 200) { w.a += b.s * 3 * BDT; b.vx += (w.a - b.vx) * 9 * BDT; } // nach der Linie dreht sie weich mit dem Drall weiter
    else if (b.y < 430) b.vx += b.s * (b.y < 260 ? 4.6 : 2.6) * BDT; // Drall greift erst auf dem trockenen Teil, hinten am stärksten
    if (w.q) { /* noch geführt */ } else if (b.x < 10) b.vx -= (10 - b.x) * 14 * BDT; else if (b.x > LW - 10) b.vx += (b.x - LW + 10) * 14 * BDT; // auf der Kante kippt sie langsam zur Rinne
    if (b.x < 4 || b.x > LW - 4) { w.gutter = b.x < 4 ? -1 : 1; b.x = w.gutter < 0 ? -14 : LW + 14; b.vx = 0; }
  }
  const collide = (p, q, rr) => {
    const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr || d2 === 0) return 0;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = rr - d, tm = p.m + q.m;
    p.x -= nx * over * q.m / tm; p.y -= ny * over * q.m / tm;
    q.x += nx * over * p.m / tm; q.y += ny * over * p.m / tm;
    const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
    if (rel >= 0) return 0;
    const j = -1.72 * rel / (1 / p.m + 1 / q.m);
    p.vx -= j / p.m * nx; p.vy -= j / p.m * ny; q.vx += j / q.m * nx; q.vy += j / q.m * ny;
    return -rel;
  };
  let moving = false;
  for (let i = 0; i < 10; i++) {
    const p = w.pins[i];
    if (p.gone) continue;
    if (!w.gutter) { const h = collide(b, p, BR + PR); if (h > 14 || (h && b.y < p.y)) { p.up = false; if (h > FLY) p.fly = (h - FLY) * 0.16; if (h > w.hit) w.hit = h; } }
    for (let k = i + 1; k < 10; k++) {
      const q = w.pins[k];
      if (q.gone || (p.up && q.up) || p.fly > 0 || q.fly > 0) continue;
      // Umgefallene Pins liegen quer und räumen breiter ab.
      const h = collide(p, q, p.up || q.up ? PR + 15 : PR * 1.5);
      if (h > 34) { p.up = q.up = false; if (h > w.hit) w.hit = h; } else if (h > 0) { // nur angetippt: wackelt und bleibt stehen, etwas fester: wackelt und kippt dann doch noch um
        for (const [z, o] of [[p, q], [q, p]]) if (z.up) { z.wob = 1; if (h > KIPP && !z.kipp) { z.kipp = KDAUER; z.kx = (z.x - o.x) * 1.6; z.ky = (z.y - o.y) * 1.6; } } }
    }
    if (p.fly > 0) p.fly--;
    if (p.kipp > 0 && p.up) { moving = true; if (--p.kipp === 0) { p.up = false; p.vx = p.kx; p.vy = p.ky; } }
    p.x += p.vx * BDT; p.y += p.vy * BDT;
    const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (v > 0) { const f = Math.max(0, v - 330 * BDT) / v; p.vx *= f; p.vy *= f; if (v > 6) moving = true; }
    if (p.x < 5 || p.x > LW - 5) { p.x = p.x < 5 ? 5 : LW - 5; p.vx *= -0.55; }
    if (p.y < -55) p.gone = true;
  }
  if ((b.y < -70 && !moving) || w.n > 6 * 240) w.over = true;
}
export function runRoll(d, standing) { const w = newRoll(d, standing); while (!w.over) stepRoll(w); return { n: w.n, standing: w.pins.map((p) => p.up), gutter: w.gutter }; }

// Frames aus der Wurfliste; frames = Anzahl. Letzter Frame mit Bonuswürfen.
export function scoreCard(rolls, frames) {
  const out = []; let i = 0, sum = 0;
  for (let f = 0; f < frames; f++) {
    const lastF = f === frames - 1, a = rolls[i], b = rolls[i + 1], c = rolls[i + 2];
    const strike = a === 10, spare = !strike && a + b === 10;
    let take = strike ? 1 : 2, complete = strike || b !== undefined, val = null;
    if (lastF && (strike || spare)) { take = 3; complete = c !== undefined; }
    if (strike || spare) { if (c !== undefined) val = 10 + (strike ? b + c : c); } else if (b !== undefined) val = a + b;
    if (val !== null) sum += val;
    out.push({ rolls: rolls.slice(i, i + take), total: val === null ? null : sum, complete });
    i += Math.min(take, Math.max(0, rolls.length - i));
    if (!complete) { while (out.length < frames) out.push({ rolls: [], total: null, complete: false }); break; }
  }
  return { frames: out, done: out.every((f) => f.complete), total: sum };
}
// Welche Pins stehen vor dem nächsten Wurf?
export function needsRack(rolls, frames) {
  const { frames: fs } = scoreCard(rolls, frames), cur = fs.find((f) => !f.complete);
  if (!cur) return true;
  const r = cur.rolls;
  return r.length === 0 || r[r.length - 1] === 10 || (r.length === 2 && r[0] !== 10 && r[0] + r[1] === 10);
}
