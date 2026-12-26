import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreCard, needsRack, runRoll, validRoll } from '../shared/bowling.js';
import { land, CUPS } from '../shared/rampe.js';
import { newArena, stepArena, botDrive } from '../shared/blech.js';
import { Blech, Bowling, Rampe } from '../server/games.js';

test('Bowling: Punkte nach Regel', () => {
  assert.equal(scoreCard(Array(12).fill(10), 10).total, 300);
  assert.equal(scoreCard(Array(21).fill(5), 10).total, 150);
  assert.equal(scoreCard([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1], 10).total, 167);
  assert.equal(scoreCard([10, 10, 10, 10, 10], 3).total, 90);
  assert.ok(!scoreCard([1, 2, 3, 4, 10], 3).done); assert.ok(!scoreCard([1, 2, 3, 4, 10, 3], 3).done);
  assert.ok(scoreCard([1, 2, 3, 4, 10, 3, 4], 3).done); assert.ok(scoreCard([1, 2, 3, 4, 5, 4], 3).done);
  assert.ok(needsRack([], 3)); assert.ok(!needsRack([4], 3)); assert.ok(needsRack([0, 10], 3)); assert.ok(needsRack([10], 3));
  assert.ok(!needsRack([1, 2, 3, 4, 10, 3], 3)); assert.ok(needsRack([1, 2, 3, 4, 7, 3], 3)); assert.ok(needsRack([1, 2, 3, 4, 10, 10], 3));
});
test('Bowling: Physik ist plausibel', () => {
  const all = Array(10).fill(true), cnt = {}; let sum = 0, n = 0;
  for (let x = 60; x <= 140; x += 2) for (let a = -30; a <= 30; a += 6) for (const s of [-2, 0, 2]) {
    const d = { x, a, v: 700, s }; assert.ok(validRoll(d));
    const k = 10 - runRoll(d, all).standing.filter(Boolean).length; cnt[k] = (cnt[k] || 0) + 1; sum += k; n++;
  }
  console.log('  Pins pro Wurf:', JSON.stringify(cnt), 'Schnitt', (sum / n).toFixed(1));
  assert.ok(cnt[10] / n > 0.05 && cnt[10] / n < 0.45); assert.ok(sum / n > 5);
  assert.deepEqual(runRoll({ x: 20, a: -100, v: 600, s: 0 }, all).standing, all);
});
test('Rampe: jede Tasche erreichbar', () => {
  const s = new Set(); for (let a = -1000; a <= 1000; a += 20) for (let p = 0; p <= 1000; p += 10) s.add(land({ a, p }).pts);
  assert.deepEqual([...s].sort((x, y) => x - y), [0, 10, 20, 30, 40, 50, 100]); assert.equal(CUPS.length, 6);
});
test('Blech: jede Runde endet', () => {
  const t = [];
  for (let r = 0; r < 60; r++) {
    const n = 2 + (r % 3), a = newArena(n, Array.from({ length: n }, (_, i) => (i + r) % 3), Array(n).fill(true), r); let i = 0;
    while (a.b.filter((b) => b.up).length > 1) { for (let k = 0; k < n; k++) botDrive(a, k); stepArena(a, 1 / 60); assert.ok(++i < 60 * 75); }
    t.push(i / 60);
  }
  console.log('  Rundendauer Schnitt', (t.reduce((x, y) => x + y) / 60).toFixed(1), 's, längste', Math.max(...t).toFixed(1));
});
test('Klassen: Partien kommen zu genau einem Ergebnis', async () => {
  const ends = [], o = (x) => ({ bot: -1, first: 0, emit() {}, finish: (r) => ends.push(r), ...x });
  const b = new Bowling(o({ mode: 'drei', n: 2 }));
  for (const i of [0, 1]) for (let k = 0; k < 9; k++) { b.p[i].busy = 0; b.input(i, { k: 'roll', x: i ? 20 : 100, a: i ? -100 : 4, v: 700, s: 0 }); }
  for (const x of b.p) { assert.ok(x.done); x.busy = 0; }
  const r = new Rampe(o({ mode: 'kurz', n: 3 }));
  for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) { r.p[i].busy = 0; r.input(i, { k: 'roll', a: 0, p: i === 2 ? 0 : 596 }); }
  const s = new Blech(o({ mode: 'zwei', n: 3 })); s.forfeit(0); assert.equal(s.over, undefined); s.forfeit(2);
  assert.deepEqual(ends[0].winners, [1]);
  await new Promise((x) => setTimeout(x, 4500));
  assert.equal(ends.length, 3);
  assert.deepEqual(ends.find((e) => e.scores.length === 2).winners, [0]);
  assert.deepEqual(ends.find((e) => e.scores.length === 3 && e.scores[0] > 5), { winners: [0, 1], scores: r.p.map((x) => x.total), reason: 'meiste Punkte' });
});

import { VIER_MODES, newBoard, pullOut, canPull } from '../shared/vier.js';
import { goldCup } from '../shared/rampe.js';
import { kickoff } from '../shared/kicker.js';
import { Vier, Kicker } from '../server/games.js';
test('Joker: Spalte rutscht, Reihe zählt, nur einmal', () => {
  const m = VIER_MODES.joker, b = newBoard(m);
  b[0] = 0; b[7] = 1; b[1] = b[2] = b[3] = 1;
  assert.ok(canPull(b, m, 0, 0)); assert.ok(!canPull(b, m, 0, 1));
  const [x, y] = pullOut(b, m, 0); assert.equal(x, null); assert.equal(y.length, 4);
  const g = new Vier({ mode: 'joker', n: 2, bot: -1, first: 0, emit() {}, finish() {} });
  g.input(0, { k: 'drop', c: 0 }); g.input(1, { k: 'drop', c: 1 }); g.input(0, { k: 'pull', c: 0 });
  assert.equal(g.board[0], -1); assert.equal(g.turn, 1); assert.deepEqual(g.jokers, [0, 1]); g.stop();
});
test('Goldtasche: nur echte Taschen, zählt doppelt', () => {
  for (let i = 0; i < 200; i++) assert.ok(goldCup(i, i % 15) in [0, 1, 2, 3, 4]);
  const p = 593; assert.equal(land({ a: 0, p }, 3).pts, 80); assert.equal(land({ a: 0, p }, 0).pts, 40);
});
test('Tischfußball: nur eigene Korken, nur am Zug, Aufstellung, genau ein Ergebnis', async () => {
  const ev = [], res = [], g = new Kicker({ mode: 'chaos', n: 2, bot: -1, first: 0, emit: (d) => ev.push(structuredClone(d)), finish: (r) => res.push(r) });
  g.input(1, { k: 'form', f: 'sturm' }); assert.deepEqual(g.pos, kickoff(['zwei', 'sturm'], 2)); g.input(1, { k: 'form', f: '__proto__' }); assert.equal(g.forms[1], 'sturm');
  for (const bad of [[1, 5, 0, 300], [0, 5, 0, -300], [0, 3, 0, -5000], [0, 3, 1000, 1000], [0, 3, 0.5, 1], [0, 'x', 0, 1]]) g.input(bad[0], { k: 'shot', i: bad[1], vx: bad[2], vy: bad[3] });
  assert.equal(g.shots, 0);
  g.input(0, { k: 'shot', i: 0, vx: 100, vy: 0 }); assert.equal(g.shots, 1); assert.equal(g.turn, 1);
  g.input(1, { k: 'shot', i: 5, vx: 100, vy: 0 }); assert.equal(g.shots, 1); // rollt noch
  g.pause(); g.resume(); g.score = [4, 0]; g.turn = 0; g.busy = 0; g.pos[10] = [170, 60]; g.pos[3] = [170, 110]; g.pos[5] = [40, 40]; g.pos[8] = [40, 300]; g.pos[7] = [80, 300]; g.pos[6] = [300, 300];
  g.input(0, { k: 'shot', i: 3, vx: 0, vy: -900 }); assert.equal(ev.at(-1).goal, 0); assert.equal(ev.at(-1).turn, -1);
  g.forfeit(0); await new Promise((r) => setTimeout(r, 50)); assert.equal(res.length, 1); assert.deepEqual(res[0].winners, [0]); assert.ok(JSON.stringify(ev.at(-1)).length < 2000);
});

import * as GG from '../shared/golf.js';
globalThis.addEventListener ||= () => {}; const { swipe } = await import('../public/ui.js');
test('Untergründe: Eis weit, Sand kurz, Kaugummi klebt und schwächt, Trampolin fliegt, Magnet lenkt', () => {
  const lv = (x) => ({ outline: [[0, 0], [360, 0], [360, 600], [0, 600]], hole: [20, 20], segs: [[0, 0, 360, 0], [360, 0, 360, 600], [360, 600, 0, 600], [0, 600, 0, 0]], ...x });
  const all = [{ x: 0, y: 0, w: 360, h: 600 }], go = (x, v = -250) => 550 - GG.runShot(lv(x), 180, 550, 0, v, 0).y;
  const gras = go({}), eis = go({ ice: all }), sand = go({ sand: all });
  assert.ok(eis > gras * 1.4 && sand < gras * 0.4, `${gras} ${eis} ${sand}`);
  const zone = [{ x: 100, y: 380, w: 160, h: 80 }], y = GG.runShot(lv({ gum: zone }), 180, 550, 0, -500, 0).y; assert.ok(y > 380 && y < 460);
  assert.ok(420 - GG.runShot(lv({ gum: zone }), 180, 420, 0, -300, 0).y < (420 - GG.runShot(lv({}), 180, 420, 0, -300, 0).y) * 0.7);
  const w = { water: [{ x: 0, y: 330, w: 360, h: 80 }] }; assert.ok(GG.runShot(lv(w), 180, 550, 0, -400, 0).water); assert.ok(!GG.runShot(lv({ ...w, jumps: [{ x: 180, y: 440, r: 20 }] }), 180, 550, 0, -400, 0).water);
  assert.ok(GG.runShot(lv({ magnets: [{ x: 230, y: 400, r: 85, f: 520 }] }), 180, 550, 0, -300, 0).x > 185);
});
test('Wischen: feine Bewegungen, Richtung, Tempo, Drall, zu zaghaft', () => {
  const st = {}, out = []; let weak = 0, moved = 0;
  swipe(st, { can: () => true, go: (g) => out.push(g), weak: () => weak++, move: (d) => { moved += d; } });
  const run = (f, ms, n = 30) => { st.ondown({ id: 1, x: 100, y: 500, t: 0 }); for (let i = 1; i <= n; i++) { const [x, y] = f(i / n); st.onmove({ id: 1, x, y, t: ms * i / n }); } const [x, y] = f(1); st.onup({ id: 1, x, y, t: ms }); };
  run((k) => [100 + 40 * k, 500 - 200 * k], 200); assert.ok(Math.abs(out[0].slope - 0.2) < 0.03 && out[0].speed > 850 && out[0].speed < 1300, JSON.stringify(out[0])); assert.ok(Math.abs(out[0].curve) < 0.1);
  run((k) => [100 + 60 * k * k, 500 - 200 * k], 200); assert.ok(out[1].curve > 0.2);
  run((k) => [100 + 50 * k, 500], 200); assert.equal(out.length, 2); assert.ok(moved > 45);
  run((k) => [100, 500 - 25 * k], 200); assert.equal(out.length, 2); assert.ok(weak >= 1);
});
