// Bowling-Physik (Draufsicht), auf Server und Client identisch gerechnet.
export const LW = 200, FOUL = 640, BR = 20, PR = 11, BDT = 1 / 240;
export const BOWL_MODES = {
  drei: { label: '3 Frames', info: 'Kurzes Spiel, 3 Frames', frames: 3 },
  fuenf: { label: '5 Frames', info: 'Mittleres Spiel, 5 Frames', frames: 5 },
  zehn: { label: '10 Frames', info: 'Volles Spiel wie auf der Bahn', frames: 10 },
};
export const PINS = [];
for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) PINS.push([LW / 2 + (i - row / 2) * 57, 150 - row * 49]);
export const validRoll = (d) => [d.x, d.a, d.v, d.s].every(Number.isInteger) && d.x >= BR && d.x <= LW - BR && Math.abs(d.a) <= 160 && d.v >= 380 && d.v <= 900 && Math.abs(d.s) <= 30; // Drall in Zehnteln

const FLY = 730; // zu hart getroffen: Der Pin springt über die anderen hinweg, statt sie umzuwerfen
export function newRoll(d, standing) {
  return { n: 0, over: false, hit: 0, gutter: 0, ball: { x: d.x, y: FOUL, vx: d.a, vy: -d.v, s: d.s, m: 5, r: BR },
    pins: PINS.map(([x, y], i) => ({ x, y, vx: 0, vy: 0, m: 1, r: PR, up: standing[i], gone: !standing[i], wob: 0, fly: 0 })) };
}
export function stepRoll(w) {
  if (w.over) return;
  w.n++; w.hit = 0;
  const b = w.ball;
  b.x += b.vx * BDT; b.y += b.vy * BDT;
  if (!w.gutter) {
    if (b.y < 430) b.vx += b.s * (b.y < 260 ? 4.6 : 2.6) * BDT; // Drall greift erst auf dem trockenen Teil, hinten am stärksten
    if (b.x < 10) b.vx -= (10 - b.x) * 14 * BDT; else if (b.x > LW - 10) b.vx += (b.x - LW + 10) * 14 * BDT; // auf der Kante kippt sie langsam zur Rinne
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
      if (h > 34) { p.up = q.up = false; if (h > w.hit) w.hit = h; } else if (h > 0) p.wob = q.wob = 1; // nur angetippt: wackelt und bleibt stehen
    }
    if (p.fly > 0) p.fly--;
    p.x += p.vx * BDT; p.y += p.vy * BDT;
    const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (v > 0) { const f = Math.max(0, v - 330 * BDT) / v; p.vx *= f; p.vy *= f; if (v > 6) moving = true; }
    if (p.x < 5 || p.x > LW - 5) { p.x = p.x < 5 ? 5 : LW - 5; p.vx *= -0.55; }
    if (p.y < -55) p.gone = true;
  }
  if ((b.y < -70 && !moving) || w.n > 5 * 240) w.over = true;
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
