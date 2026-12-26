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
test('Golf: jede Bahn ist lösbar, Ball bleibt immer im Feld', () => {
  LEVELS.forEach((l, li) => {
    // Breitensuche: von den besten Zwischenpositionen viele Schläge probieren
    let front = [l.tee], solved = 0;
    for (let n = 1; n <= MAX_STROKES && !solved; n++) {
      const next = [];
      for (const [x, y] of front) for (let a = 0; a < 60; a++) for (const pw of [0.3, 0.5, 0.75, 1]) {
        const w = (a / 60) * Math.PI * 2, s = runShot(l, x, y, Math.round(Math.cos(w) * pw * VMAX), Math.round(Math.sin(w) * pw * VMAX), a * 37);
        assert.ok(inPoly(l.outline, s.x, s.y), `${l.name}: Ball draußen ${s.x},${s.y}`);
        for (const b of l.blocks || []) assert.ok(!inPoly(b, s.x, s.y), `${l.name}: Ball im Block`);
        if (s.sunk) solved = n;
        else next.push([s.x, s.y]);
      }
      next.sort((p, q) => Math.hypot(p[0] - l.hole[0], p[1] - l.hole[1]) - Math.hypot(q[0] - l.hole[0], q[1] - l.hole[1]));
      // räumlich gestreut weitersuchen: durch Rohre muss man auch mal vom Loch weg
      const cells = new Map();
      for (const p of next) { const k = Math.floor(p[0] / 60) + ',' + Math.floor(p[1] / 60); if (!cells.has(k)) cells.set(k, p); }
      front = [...cells.values()];
    }
    console.log(`  Bahn ${li + 1} ${l.name}: Par ${l.par}, Suche ${solved}`);
    assert.ok(solved && solved <= l.par, l.name);
  });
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
