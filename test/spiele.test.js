import os from 'node:os';
import { Worker } from 'node:worker_threads';
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIER_MODES, newBoard, dropRow, winLine, botMove } from '../shared/vier.js';
import { LEVELS, runShot, VMAX, inPoly, MAX_STROKES } from '../shared/golf.js';
import * as K from '../shared/kicker.js';

test('Vier: Gewinn in allen Richtungen, volle Spalte', () => {
  const m = VIER_MODES.klassisch;
  for (const cells of [[[0, 0], [1, 0], [2, 0], [3, 0]], [[6, 2], [6, 3], [6, 4], [6, 5]], [[0, 0], [1, 1], [2, 2], [3, 3]], [[3, 0], [2, 1], [1, 2], [0, 3]]]) {
    const b = newBoard(m);
    cells.forEach(([c, r], i) => { b[r * 7 + c] = 0; if (i < 3) assert.equal(winLine(b, m, c, r), null); });
    for (const [c, r] of cells) assert.equal(winLine(b, m, c, r).length, 4);
  }
  // Kein Umbruch über den Rand
  const b = newBoard(m); for (const i of [5, 6, 7, 8]) b[i] = 0;
  assert.equal(winLine(b, m, 5, 0), null);
  for (let r = 0; r < 6; r++) b[r * 7] = 1;
  assert.equal(dropRow(b, m, 0), -1);
  for (const bad of [-1, 7, 1.5, '1', null]) assert.equal(dropRow(b, m, bad), -1);
});
test('Vier: Bot gewinnt und blockt', () => {
  const m = VIER_MODES.klassisch, b = newBoard(m);
  b[0] = b[1] = b[2] = 0;
  assert.equal(botMove(b, m, 1), 3); assert.equal(botMove(b, m, 0), 3);
});
test('Golf: jede Bahn ist lösbar, Ball bleibt immer im Feld', async () => {
  const n = Math.max(1, Math.min(4, os.availableParallelism())), got = [];
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(new URL('./bahnen.mjs', import.meta.url), { workerData: LEVELS.map((_, i) => i).filter((i) => i % n === k) });
    w.on('message', (m) => { got[m.li] = m; }); w.on('error', no); w.on('exit', ok);
  })));
  LEVELS.forEach((l, i) => console.log(`  Bahn ${i + 1} ${l.name}: Par ${l.par}, Suche ${got[i].solved}, Mensch ${got[i].schnitt.toFixed(1)}, drin ${Math.round(got[i].rein * 100)} %`));
  LEVELS.forEach((l, i) => { assert.ok(got[i].solved && got[i].solved <= l.par, l.name); assert.ok(got[i].rein >= 0.85 && got[i].schnitt <= 5.5, `${l.name}: zu schwer`); });
  const m = got.reduce((a, q) => a + q.schnitt, 0) / got.length; console.log('  Schläge im Schnitt', m.toFixed(2)); assert.ok(m < 3.5); assert.equal(MAX_STROKES, 8);
});
test('Tischfußball: Bots spielen, Tore fallen, nichts verlässt das Feld, Rechnung ist wiederholbar', () => {
  const score = [0, 0], names = Object.keys(K.FORMS); let longest = 0, shots = 0;
  for (const f of names) for (const g of names) { // Aufstellungen ohne Überlappung
    const q = K.kickoff([f, g], 2);
    q.forEach((a, i) => q.forEach((b, j) => { if (j > i) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= (i < 10 ? K.DR : K.BR) + (j < 10 ? K.DR : K.BR), `${f}/${g} ${i}-${j}`); }));
  }
  let pos = K.kickoff(['zwei', 'raute']), p = 0;
  for (; shots < 240; shots++) {
    const b = K.botShot(pos, p), r = K.run(pos, b.i, b.vx, b.vy);
    assert.deepEqual(r, K.run(JSON.parse(JSON.stringify(pos)), b.i, b.vx, b.vy));
    longest = Math.max(longest, r.ticks);
    if (r.goal >= 0) { score[r.goal]++; p = 1 - r.goal; pos = K.kickoff([names[shots % 5], names[(shots * 3) % 5]]); continue; }
    r.pos.forEach(([x, y], i) => { const q = (i < 10 ? K.DR : K.BR) - 3; assert.ok(x >= q && x <= K.KW - q && y >= (i < 10 ? q : 0) && y <= K.KH - (i < 10 ? q : 0), `${i}: ${x},${y}`); });
    pos = r.pos; p = 1 - p;
  }
  console.log('  240 Züge Bot gegen Bot:', score, 'längster Zug', (longest / 120).toFixed(1), 's');
  assert.ok(score[0] > 5 && score[1] > 5); assert.ok(longest < K.MAX_TICKS);
});
