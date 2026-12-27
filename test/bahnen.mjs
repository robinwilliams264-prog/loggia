// Sucht für jede Bahn einen Weg ins Loch. Läuft als Worker, damit alle Kerne helfen.
import assert from 'node:assert/strict';
import { parentPort, workerData } from 'node:worker_threads';
import { LEVELS, VMAX, runShot, inPoly } from '../shared/golf.js';
for (const li of workerData) {
  const l = LEVELS[li];
  // Rest des Wegs: bei langen Bahnen entlang der Strecke, sonst Luftlinie
  const rest = ([x, y]) => { if (!l.path) return Math.hypot(x - l.hole[0], y - l.hole[1]); let best = 1e9, to = 0, d = 1e9; for (let i = l.path.length - 1; i > 0; i--) { const [ax, ay] = l.path[i - 1], [bx, by] = l.path[i], L = Math.hypot(bx - ax, by - ay), t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L / L)), e = Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y); if (e < d) { d = e; best = to + (1 - t) * L; } to += L; } return best; };
  let front = [l.tee], solved = 0;
  for (let n = 1; n <= l.max && !solved; n++) {
    const next = [];
    such: for (const [x, y] of front) for (let a = 0; a < 48; a++) for (const pw of [0.3, 0.5, 0.75, 1]) {
      const w = (a / 48) * Math.PI * 2, s = runShot(l, x, y, Math.round(Math.cos(w) * pw * VMAX), Math.round(Math.sin(w) * pw * VMAX), a * 37);
      assert.ok(inPoly(l.outline, s.x, s.y), `${l.name}: Ball draußen ${s.x},${s.y}`);
      for (const b of l.blocks || []) assert.ok(!inPoly(b, s.x, s.y), `${l.name}: Ball im Block`);
      if (s.sunk) { solved = n; break such; } next.push([s.x, s.y]);
    }
    for (const p of next) p.r = rest(p); next.sort((p, q) => p.r - q.r);
    const cells = new Map(); // räumlich gestreut weitersuchen: durch Rohre muss man auch mal vom Loch weg
    for (const p of next) { const k = Math.floor(p[0] / 60) + ',' + Math.floor(p[1] / 60); if (!cells.has(k)) cells.set(k, p); }
    front = [...cells.values()].slice(0, l.long ? 7 : 24);
  }
  parentPort.postMessage({ li, solved });
}
