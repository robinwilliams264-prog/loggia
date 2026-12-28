// Spielt jede Bahn: erst die Suche nach dem kürzesten Weg, dann ein Mensch mit unruhiger Hand. Läuft als Worker, damit alle Kerne helfen.
import assert from 'node:assert/strict';
import { parentPort, workerData } from 'node:worker_threads';
import { LEVELS, GW, GH, BALL, VMAX, runShot, inPoly, inZone, imGruen } from '../shared/golf.js';
const R = 10, W = GW / R, H = GH / R;
// Weg bis zum nächsten Loch um alle Mauern herum, auch durch Portale und über Trampoline
export function wege(l) {
  const d = new Float64Array(W * H).fill(1e9), frei = (x, y) => imGruen(l, x, y) && !l.blocks.some((b) => inPoly(b, x, y)) && !(l.water || []).some((z) => inZone(z, x, y));
  const ok = Array.from({ length: W * H }, (_, i) => { const x = (i % W + 0.5) * R, y = (Math.floor(i / W) + 0.5) * R; return frei(x, y); });
  const an = ([x, y]) => Math.floor(y / R) * W + Math.floor(x / R); let q = l.holes.map(an); q.forEach((i) => { d[i] = 0; });
  while (q.length) {
    const n = new Set();
    for (const i of q) {
      const x = i % W, y = Math.floor(i / W), auf = (j, k) => { if (ok[j] && d[i] + k < d[j]) { d[j] = d[i] + k; n.add(j); } };
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) if (x + a >= 0 && x + a < W && y + b >= 0 && y + b < H) auf(i + a + b * W, a && b ? 14 : 10);
      for (const p of l.pipes || []) if (Math.hypot((x + 0.5) * R - p.b[0] - p.ox * 18, (y + 0.5) * R - p.b[1] - p.oy * 18) < 15) auf(an(p.a), 20);
      for (const j of l.jumps || []) if (Math.hypot((x + 0.5) * R - j.x, (y + 0.5) * R - j.y) < 230) auf(an([j.x, j.y]), 200);
    }
    q = [...n];
  }
  return (x, y) => d[an([Math.max(0, Math.min(GW - 1, x)), Math.max(0, Math.min(GH - 1, y))])];
}
for (const li of workerData) {
  const l = LEVELS[li], rest = wege(l);
  let front = [l.tee], solved = 0;
  for (let n = 1; n <= l.max && !solved; n++) {
    const next = [];
    such: for (const [x, y] of front) for (let a = 0; a < 72; a++) for (const pw of [0.3, 0.45, 0.6, 0.8, 1]) {
      const w = (a / 72) * Math.PI * 2, s = runShot(l, x, y, Math.round(Math.cos(w) * pw * VMAX), Math.round(Math.sin(w) * pw * VMAX), a * 37);
      assert.ok(imGruen(l, s.x, s.y), `${l.name}: Ball draußen ${s.x},${s.y}`);
      for (const b of l.blocks) assert.ok(!inPoly(b, s.x, s.y), `${l.name}: Ball im Block`);
      if (s.sunk) { solved = n; break such; } next.push([s.x, s.y]);
    }
    for (const p of next) p.r = rest(...p); next.sort((p, q) => p.r - q.r);
    const cells = new Map(); for (const p of next) { const k = Math.floor(p[0] / 60) + ',' + Math.floor(p[1] / 60); if (!cells.has(k)) cells.set(k, p); }
    front = [...cells.values()].slice(0, 16);
  }
  // Mensch: sucht den besten Schlag aus 70 Ideen, trifft ihn aber nur ungefähr
  let sd = li * 77 + 5, summe = 0, rein = 0, ass = 0; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, z = () => rnd() + rnd() + rnd() - 1.5, N = 24;
  for (let q = 0; q < N; q++) {
    let [x, y] = l.tee, n = 0, drin = false;
    while (n < l.max && !drin) {
      const T = Math.floor(rnd() * 5000); let best = null;
      for (let k = 0; k < 70; k++) { const w = k < 12 ? Math.atan2(l.hole[1] - y, l.hole[0] - x) + z() * 0.2 : rnd() * 6.2832, p = (0.15 + 0.85 * rnd()) * VMAX, e = runShot(l, x, y, Math.cos(w) * p, Math.sin(w) * p, T), v = e.sunk ? -50 : e.reset ? 2000 : rest(e.x, e.y); if (!best || v < best.v) best = { v, w, p }; }
      const w = best.w + z() * 0.05, p = Math.min(VMAX, best.p * (1 + z() * 0.1)), e = runShot(l, x, y, Math.cos(w) * p, Math.sin(w) * p, T + Math.round(z() * 60));
      n += e.water ? 2 : 1; x = e.x; y = e.y; drin = e.sunk;
    }
    summe += Math.min(n, l.max); if (drin) rein++; if (n === 1) ass++;
  }
  parentPort.postMessage({ li, solved, schnitt: summe / N, rein: rein / N, ass });
}
