// Sucht für jede Bahn einen Weg ins Loch. Läuft als Worker, damit alle Kerne helfen.
import assert from 'node:assert/strict';
import { parentPort, workerData } from 'node:worker_threads';
import { LEVELS, VMAX, MAX_STROKES, runShot, inPoly } from '../shared/golf.js';
for (const li of workerData) {
  const l = LEVELS[li];
  let front = [l.tee], solved = 0;
  for (let n = 1; n <= MAX_STROKES && !solved; n++) {
    const next = [];
    for (const [x, y] of front) for (let a = 0; a < 48; a++) for (const pw of [0.3, 0.5, 0.75, 1]) {
      const w = (a / 48) * Math.PI * 2, s = runShot(l, x, y, Math.round(Math.cos(w) * pw * VMAX), Math.round(Math.sin(w) * pw * VMAX), a * 37);
      assert.ok(inPoly(l.outline, s.x, s.y), `${l.name}: Ball draußen ${s.x},${s.y}`);
      for (const b of l.blocks || []) assert.ok(!inPoly(b, s.x, s.y), `${l.name}: Ball im Block`);
      if (s.sunk) solved = n; else next.push([s.x, s.y]);
    }
    next.sort((p, q) => Math.hypot(p[0] - l.hole[0], p[1] - l.hole[1]) - Math.hypot(q[0] - l.hole[0], q[1] - l.hole[1]));
    const cells = new Map(); // räumlich gestreut weitersuchen: durch Rohre muss man auch mal vom Loch weg
    for (const p of next) { const k = Math.floor(p[0] / 60) + ',' + Math.floor(p[1] / 60); if (!cells.has(k)) cells.set(k, p); }
    front = [...cells.values()].slice(0, 24);
  }
  parentPort.postMessage({ li, solved });
}
