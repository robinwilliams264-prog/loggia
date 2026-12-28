import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreCard, needsRack, runRoll, validRoll, newRoll, stepRoll, FOUL, QS } from '../shared/bowling.js';
import { land, CUPS, bonuses } from '../shared/rampe.js';
import * as S from '../shared/blech.js';
import * as KB from '../shared/korb.js';
import { Korb, Blech, Bowling, Rampe, Golf, Reversi, Becher } from '../server/games.js';
import * as GG from '../shared/golf.js';
import * as V from '../shared/reversi.js';
import * as C from '../shared/becher.js';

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
test('Bowling: Die Kugel folgt der gewischten Linie genau, danach dreht sie weich weiter', () => {
  const none = Array(10).fill(false), q = Array.from({ length: 22 }, (_, i) => Math.round((100 + 70 * Math.sin((i + 1) / 22 * Math.PI)) * 10)), d = { x: 100, a: -40, v: 600, s: -20, q };
  assert.ok(validRoll(d)); const w = newRoll(d, none); let max = 0, last = null, ruck = 0;
  while (!w.over) { stepRoll(w); const i = (FOUL - w.ball.y) / QS; if (i < 22) max = Math.max(max, Math.abs(w.ball.x - 100 - 70 * Math.sin(i / 22 * Math.PI))); if (last !== null && w.ball.y > 200) ruck = Math.max(ruck, Math.abs(w.ball.vx - last)); last = w.ball.vx; }
  console.log('  Abweichung', max.toFixed(3), 'größter Ruck', ruck.toFixed(1)); assert.ok(max < 0.5); assert.ok(ruck < 15); assert.equal(w.gutter, 0);
  assert.equal(newRoll({ ...d, q: undefined }, none).q, null);
  for (const bad of ['x', [1.5], [null], Array(31).fill(1000), [99999]]) assert.ok(!validRoll({ ...d, q: bad }));
  const g = newRoll({ ...d, q: [1300, 1700, 2100, 2300] }, none); while (!g.over) stepRoll(g); assert.equal(g.gutter, 1, 'neben die Bahn gewischt: Rinne');
});
test('Tischfußball: Anspiel zählt aus jeder Richtung und auch über einen Gegner', () => {
  const far = (k) => [20 + (k % 5) * 40, k < 5 ? 520 : 20];
  for (let w = 0; w < 24; w++) { const c = Math.cos(w / 12 * Math.PI), s = Math.sin(w / 12 * Math.PI), pos = Array.from({ length: 11 }, (_, k) => far(k)); pos[1] = [170, 270]; pos[10] = [170 + c * 70, 270 + s * 70]; pos[0] = [170 + c * 120, 270 + s * 120];
    const r = KK.run(pos, 0, Math.trunc(-c * 700), Math.trunc(-s * 700), { pass: true }); assert.equal(r.stuck?.d, 1, `Richtung ${w}`); assert.ok(r.pos[1][1] > r.pos[10][1] + 25, 'steht hinter dem Ball'); }
  const pos = Array.from({ length: 11 }, (_, k) => far(k)); pos[0] = [100, 420]; pos[10] = [100, 370]; pos[5] = [112, 250]; let n = 0; // Ball prallt am Gegner ab
  for (let x = 20; x < 100; x += 4) for (let y = 260; y < 420; y += 10) { const p = pos.map((q) => [...q]); p[1] = [x, y]; if (Math.hypot(x - 100, y - 420) < 40 || Math.hypot(x - 100, y - 370) < 34 || Math.hypot(x - 112, y - 250) < 40) continue; const sim = KK.newShot(p, 0, 0, -900, { pass: true }); let foe = false; while (!sim.over) { KK.stepShot(sim); if (!sim.stuck && Math.hypot(sim.o[5].vx, sim.o[5].vy) > 0) foe = true; } if (foe && sim.stuck?.d === 1) n++; }
  assert.ok(n > 0, 'Pass über den Gegner'); console.log('  Pässe über den Gegner', n);
});
test('Rampe: jede Tasche erreichbar', () => {
  const s = new Set(); for (let a = -1000; a <= 1000; a += 20) for (let p = 0; p <= 1000; p += 10) s.add(land({ a, p }).pts);
  assert.deepEqual([...s].sort((x, y) => x - y), [0, 10, 20, 30, 40, 50, 100]); assert.equal(CUPS.length, 6);
});
test('Blech: jede Runde endet, Rechnung wiederholbar, Schwerkraft, Waffen und Kisten wirken', () => {
  const t = [], wins = Array(6).fill(0);
  for (let g = 0; g < 300; g++) {
    const n = 2 + (g % 3); let st = S.newRound(Array.from({ length: n }, (_, i) => (i + g + Math.floor(g / 6)) % 6), Array(n).fill(true), g % S.MAPS.length), k = 0, r;
    while (st.b.filter((b) => b.up).length > 1) {
      const acts = st.b.map((b, i) => (b.up ? S.botAct(st, i) : null)); acts.forEach((a, i) => assert.ok(!a || S.validAct(a, st.b[i]), JSON.stringify(a)));
      r = S.runFight(st, acts); if (g < 20) assert.deepEqual(r, S.runFight(structuredClone(st), acts));
      for (const b of r.st.b) if (b.up) assert.ok(S.MAPS[st.map].p.some((p) => Math.abs(b.y + S.BOTS[b.k].r - p[1]) < 1.5 && b.x > p[0] - 6 && b.x < p[0] + p[2] + 6), `steht: ${JSON.stringify(b)} Karte ${st.map}`);
      st = S.spawn(r.st); assert.ok(++k < 40);
    }
    assert.ok(r.live === 1 ? r.win.length === 1 : r.win.length >= 1); if (r.live === 1) wins[st.b[r.win[0]].k]++; t.push(k);
  }
  console.log('  Züge pro Runde', (t.reduce((x, y) => x + y) / 300).toFixed(1), 'höchstens', Math.max(...t), 'Siege', wins);
  assert.ok(Math.min(...wins) > 12);
  const B = (k, x, y, o) => ({ k, x, y: y - S.BOTS[k].r, hp: S.BOTS[k].hp, up: true, cd: [0, 0], pow: 0, arm: 0, pois: 0, froz: 0, venom: 0, ice: 0, ...o }), F = (b, items = [], map = 6, air = []) => ({ map, turn: 0, items, air, b }), run = (b, acts, items, map, air) => S.runFight(F(b, items, map, air), acts).st.b;
  const X = [1, 80, 360], Y = [1, 180, 360], hit = { a: 1, x: 99, y: -8 }, plain = run([B(...X), B(...Y)], [hit, null])[1];
  assert.ok(plain.hp < 112 && plain.x > 182, 'Treffer und Rückstoß'); assert.ok(run([B(...X), B(0, 180, 360)], [hit, { a: 3, x: 0, y: 0 }])[1].hp > 124, 'Schild'); assert.equal(run([B(...X), B(...Y)], [hit, { a: 0, x: 30, y: -90 }])[1].hp, 112, 'ausgewichen');
  const lost = (o, q) => 112 - run([B(...X, o), B(...Y, q)], [hit, null])[1].hp; assert.ok(lost({ pow: 1 }) > lost({}) * 1.4); assert.ok(lost({}, { arm: 1 }) < lost({}) * 0.6);
  assert.ok(!run([B(1, 50, 360), B(...Y)], [{ a: 0, x: -60, y: -60 }, null])[0].up, 'ins Wasser');
  const med = run([B(1, 80, 360, { hp: 50, cd: [2, 3] }), B(1, 320, 360)], [{ a: 0, x: 8, y: -30 }, null], [{ t: 0, x: 90, y: 346 }, { t: 1, x: 84, y: 346 }])[0]; assert.equal(med.hp, 90); assert.deepEqual(med.cd, [0, 0]);
  const tou = run([B(0, 150, 360, { venom: 1, ice: 1 }), B(...Y)], [null, null]); assert.equal(tou[1].hp, 102); assert.equal(tou[1].pois, 2); assert.equal(tou[1].froz, 1); assert.ok(!S.validAct({ a: 0, x: 5, y: 5 }, tou[1]) && S.validAct(hit, tou[1]));
  const boomed = run([B(...X), B(1, 180, 360, { hp: 5 }), B(1, 226, 360)], [hit, null, null]); assert.ok(!boomed[1].up && boomed[2].hp < 112, 'Explosion trifft Nachbarn');
  const tele = S.newFight(F([B(1, 30, 330), B(1, 200, 372)], [], 3), [{ a: 1, x: -70, y: -40 }, null]); let max = 0; while (!tele.over) { S.stepFight(tele); for (const s of tele.shots) max = Math.max(max, s.x); } assert.ok(max > 350, 'Schuss kommt am anderen Rand heraus');
  assert.ok(run([B(...X), B(1, 340, 360)], [null, null], [], 6, [340])[1].hp < 112, 'Luftangriff'); assert.equal(run([B(...X), B(...Y)], [null, null], [], 6, [180])[1].hp, 112, 'Plattform schützt');
  const both = S.runFight(F([B(1, 50, 360), B(1, 350, 360)]), [{ a: 0, x: -60, y: -60 }, { a: 0, x: 60, y: -60 }]); assert.equal(both.live, 0); assert.deepEqual(both.win, [0, 1], 'alle zugleich raus: alle gewinnen');
  // Die Ziellinie zeigt genau die spätere Flugbahn
  for (const [a, d] of [[1, { x: 60, y: -70 }], [0, { x: 40, y: -80 }], [2, { x: 70, y: -50 }]]) { const st = F([B(...X), B(1, 330, 360)]), p = S.path(st, 0, { a, ...d }, 40)[0], w = S.newFight(st, [{ a, ...d }, null]); for (let i = 1; i < p.length; i++) { const o = a ? w.shots[0] : w.b[0]; S.stepFight(w); assert.deepEqual([o.x, o.y], p[i]); } }
  let air = 0; for (let k = 0; k < 40; k++) { const q = S.spawn({ ...F([B(...X), B(...Y)]), turn: 8 }); air += q.air.length; assert.ok(q.air.every((x) => Number.isInteger(x) && x > 0 && x < S.AW)); } assert.ok(air >= 40); assert.equal(S.spawn(F([B(...X), B(...Y)])).air.length, 0);
  for (let m = 0; m < S.MAPS.length; m++) for (const b of S.newRound(Array(4).fill(0), Array(4).fill(1), m).b) assert.equal(S.floor(m, b.x, b.y), b.y + S.BOTS[0].r, `Start ${m}`);
  for (const bad of [{ a: 4, x: 1, y: 1 }, { a: 0, x: 0, y: 0 }, { a: 0, x: 200, y: 0 }, { a: 0, x: 0.5, y: 1 }, { a: 'x', x: 1, y: 1 }]) assert.ok(!S.validAct(bad, B(...X)));
});
test('Klassen: Partien kommen zu genau einem Ergebnis', async () => {
  const ends = [], o = (x) => ({ bot: -1, first: 0, emit() {}, finish: (r) => ends.push(r), ...x });
  const b = new Bowling(o({ mode: 'fuenf', n: 2 }));
  for (let k = 0; k < 40 && b.turn >= 0; k++) { const i = b.turn; b.busy = 0; b.input(i, { k: 'roll', x: i ? 20 : 100, a: i ? -100 : 4, v: 700, s: 0 }); }
  for (const x of b.p) assert.ok(x.done);
  const r = new Rampe(o({ mode: 'eins-mit', n: 3 }));
  for (let k = 0; k < 27; k++) { r.busy = 0; r.input(r.turn, { k: 'roll', a: 0, p: r.turn === 2 ? 0 : 596 }); } assert.equal(r.turn, -1);
  const s = new Blech(o({ mode: 'zwei', n: 3 })); s.forfeit(0); assert.equal(s.over, undefined); s.forfeit(2);
  assert.deepEqual(ends[0].winners, [1]); assert.ok(r.p[0].mi[0] <= 9);
  await new Promise((x) => setTimeout(x, 7500));
  assert.equal(ends.length, 3);
  assert.deepEqual(ends.find((e) => e.scores.length === 2).winners, [0]);
  assert.deepEqual(ends.find((e) => e.scores.length === 3 && e.scores[0] > 5), { winners: [0, 1], scores: r.p.map((x) => x.total), reason: 'meiste Punkte' });
});

import { VIER_MODES, newBoard, pullOut, canPull } from '../shared/vier.js';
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
test('Rampe: Bonus bleibt bis zum Treffer, in Runde 3 zwei verschiedene', () => {
  for (let i = 0; i < 300; i++) { assert.equal(bonuses(i, [i % 9, 0], 5).length, 1); const [a, b] = bonuses(i, [i % 9, i % 5], 20); assert.ok(a.cup !== b.cup && [a, b].every((q) => q.cup >= 0 && q.cup < 5 && [2, 3].includes(q.f))); }
  const p = 593; assert.equal(land({ a: 0, p }, [{ cup: 3, f: 3 }]).pts, 120); assert.equal(land({ a: 0, p }, [{ cup: 0, f: 2 }]).pts, 40);
  const g = new Rampe({ mode: 'eins-mit', n: 1, bot: -1, first: 0, emit() {}, finish() {} }), b0 = bonuses(g.seed, [0, 0], 0);
  g.input(0, { k: 'roll', a: 0, p: 0 }); assert.deepEqual(g.p[0].mi, [0, 0]); assert.deepEqual(bonuses(g.seed, g.p[0].mi, 1), b0); g.stop();
});
const mk = (T, x) => { const ev = [], res = []; return { ev, res, g: new T({ n: 2, bot: -1, first: 0, emit: (d) => ev.push(structuredClone(d)), finish: (r) => res.push(r), ...x }) }; };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
test('Tischfußball: nur eigene Korken, nur am Zug, zwei Aufstellungen, genau ein Ergebnis', async () => {
  const { ev, res, g } = mk(Kicker, { mode: '5-0-2', picks: [['raute', 'kette'], ['mauer', '__proto__']] });
  assert.deepEqual(g.forms, [['raute', 'kette'], KK.FORM0]); assert.equal(g.teams.length, 2); assert.notEqual(g.teams[0], g.teams[1]); assert.deepEqual(g.pos, kickoff(['raute', 'mauer'], 2)); // Unsinn vom Handy: Standard
  g.input(0, { k: 'form', w: 0, f: 'sturm' }); assert.deepEqual(g.forms[0], ['raute', 'kette'], 'im Spiel nicht mehr zu ändern'); assert.equal(ev.length, 0);
  for (const bad of [[1, 5, 0, 300], [0, 5, 0, -300], [0, 3, 0, -5000], [0, 3, 1000, 1000], [0, 3, 0.5, 1], [0, 'x', 0, 1]]) g.input(bad[0], { k: 'shot', i: bad[1], vx: bad[2], vy: bad[3] });
  assert.equal(g.shots, 0);
  g.input(0, { k: 'shot', i: 0, vx: 100, vy: 0 }); assert.equal(g.shots, 1); assert.equal(g.turn, 1);
  g.input(1, { k: 'shot', i: 5, vx: 100, vy: 0 }); assert.equal(g.shots, 1); // rollt noch
  g.pause(); g.resume(); g.score = [4, 0]; g.turn = 0; g.busy = 0; g.pos[10] = [170, 60]; g.pos[3] = [170, 110]; g.pos[5] = [40, 40]; g.pos[8] = [40, 300]; g.pos[7] = [80, 300]; g.pos[6] = [300, 300];
  g.input(0, { k: 'shot', i: 3, vx: 0, vy: -900 }); assert.equal(ev.at(-1).goal, 0); assert.equal(ev.at(-1).turn, -1);
  g.forfeit(0); await nap(50); assert.equal(res.length, 1); assert.deepEqual(res[0].winners, [0]); assert.ok(JSON.stringify(ev.at(-1)).length < 2000);
});
test('Tischfußball: Angespielter stellt sich hinter den Ball, gleiche Seite noch mal, dann ist Schluss', () => {
  const set = () => [[60, 500], [100, 500], [240, 500], [170, 400], [170, 250], [30, 40], [70, 40], [270, 40], [310, 40], [310, 90], [170, 360]];
  const { ev, g } = mk(Kicker, { mode: '3-1-1' }); g.pos = set();
  g.input(0, { k: 'shot', i: 3, vx: 0, vy: -700 });
  assert.deepEqual(g.hold, { d: 4, b: 10 }); assert.equal(g.turn, 0); assert.equal(g.passes, 0); assert.equal(g.shots, 0); assert.ok(Math.hypot(g.pos[10][0] - g.pos[4][0], g.pos[10][1] - g.pos[4][1]) < 32 && g.pos[10][1] < g.pos[4][1] - 20, 'steht dahinter');
  g.busy = 0; g.input(0, { k: 'shot', i: 4, vx: 0, vy: -900 }); // Ball geht dorthin, wohin gezielt wird
  assert.equal(ev.at(-1).goal, 0); assert.deepEqual(g.score, [1, 0]); assert.equal(g.turn, 1); assert.equal(g.passes, 1); assert.equal(g.hold, null); g.stop();
  const z = mk(Kicker, { mode: '3-0-1' }).g; z.pos = set(); z.input(0, { k: 'shot', i: 3, vx: 0, vy: -700 }); assert.equal(z.hold, null); assert.equal(z.turn, 1); z.stop();
  const q = mk(Kicker, { mode: '3-2-1' }).g; q.pos = set(); q.pos[9] = [170, 310]; q.input(0, { k: 'shot', i: 3, vx: 0, vy: -700 }); assert.equal(q.turn, 1, 'Gegner war dazwischen'); q.stop();
});
test('Minigolf: wegschießen, Platz besetzt heißt zurück zum Abschlag, sonst zurück auf den alten Platz', () => {
  const l = { tee: [180, 550], outline: [[0, 0], [360, 0], [360, 600], [0, 600]], hole: [20, 20], segs: [[0, 0, 360, 0], [360, 0, 360, 600], [360, 600, 0, 600], [0, 600, 0, 0]], water: [{ x: 100, y: 200, w: 160, h: 60 }] };
  const me = { x: 180, y: 420, on: true }, foe = { x: 180, y: 290, on: true }; let home = 0, back = 0;
  for (let v = 150; v < 600; v += 10) for (const x of [180, 182, 185]) {
    const from = [{ ...me, x }, foe], r = GG.runWorld(l, from, 0, 0, -v, 0), [a, b] = r.balls;
    assert.deepEqual(r, GG.runWorld(l, structuredClone(from), 0, 0, -v, 0));
    if (!b.water) continue;
    const d = Math.hypot(a.x - foe.x, a.y - foe.y);
    if (b.home) { home++; assert.ok(d < GG.BALL * 2 && !b.on); } else { back++; assert.deepEqual([b.x, b.y, b.on], [180, 290, true]); }
  }
  console.log('  ins Wasser geschossen:', home, 'zum Abschlag,', back, 'auf den alten Platz'); assert.ok(home > 0 && back > 0);
  const far = GG.runWorld(l, [{ x: 40, y: 500, on: true }, foe, { x: 180, y: 420, on: false }], 0, 0, -200, 0); assert.deepEqual([far.balls[1].x, far.balls[1].y], [180, 290]); assert.equal(far.balls[2], null);
});
test('Minigolf: reihum, Strafschlag, Zeit um, Punkte pro Loch', async () => {
  assert.deepEqual(Object.keys(GG.GOLF_MODES), ['3', '5']);
  for (const [m, n] of [['3', 3], ['5', 5]]) { const { g } = mk(Golf, { mode: m }); assert.equal(new Set(g.holes).size, n); g.stop(); }
  const { ev, res, g } = mk(Golf, { mode: '3', n: 3 }); clearTimeout(g.timer); g.busy = 0;
  assert.equal(g.turn, 0); g.input(1, { k: 'shot', vx: 0, vy: -200 }); assert.equal(ev.length, 0);
  g.input(0, { k: 'shot', vx: 9999, vy: 0 }); assert.equal(ev.length, 0);
  g.input(0, { k: 'shot', vx: 0, vy: -60, tick: 3 }); assert.equal(g.turn, 1); assert.equal(g.balls[0].strokes, 1); assert.ok(g.balls[0].on);
  g.input(1, { k: 'shot', vx: 0, vy: -200 }); assert.equal(g.balls[1].strokes, 0, 'rollt noch');
  g.skip(); assert.equal(g.balls[1].strokes, 1); assert.equal(g.turn, 2); g.pause(); g.resume();
  g.forfeit(2); assert.equal(g.turn, 0);
  for (let i = 0; i < 40 && g.turn >= 0; i++) g.skip();
  assert.equal(g.turn, -1); assert.deepEqual(g.pts, [0, 0, 0]); assert.deepEqual(g.scores.map((s) => s[0]), [8, 8, 8]);
  g.pts = [2, 2, 5]; g.end(); await nap(20); assert.deepEqual(res[0].winners, [0, 1]); // Gleichstand teilt, wer raus ist zählt nicht
});
test('Blechschaden: Zug bleibt geheim, alle zugleich, genau ein Ergebnis', async () => {
  const { ev, res, g } = mk(Blech, { mode: 'eins' });
  g.input(1, { k: 'pick', b: 0 }); assert.equal(g.st.b[1].k, 0); g.input(1, { k: 'pick', b: 9 }); assert.equal(g.kinds[1], 0);
  g.input(0, { k: 'act', a: 0, x: 0, y: -100 }); assert.deepEqual(ev.at(-1), { k: 'ready', done: [true, false] }); assert.ok(!JSON.stringify(g.snap()).includes('acts'));
  g.input(1, { k: 'act', a: 3, x: 0, y: 0 }); assert.equal(ev.at(-1).k, 'fight'); assert.equal(g.st.b[1].cd[1], g.st.turn ? S.COOL : 0); g.busy = 0; g.input(1, { k: 'act', a: 3, x: 0, y: 0 }); assert.equal(g.done[1], !g.st.b[1].up, 'Waffe braucht Pause');
  for (let i = 0; i < 40 && !g.over; i++) { g.busy = 0; for (const p of [0, 1]) { const a = S.botAct(g.st, p); if (a) g.input(p, { k: 'act', ...a }); } }
  assert.ok(g.over); g.finishNow(); await nap(20); assert.equal(res.length, 1); g.forfeit(0); assert.equal(res.length, 1);
});
test('Reversi: Zugregeln, Aussetzen, ganze Partien enden', async () => {
  assert.deepEqual(V.moves(V.newField(), 0).sort((a, b) => a - b), [19, 26, 37, 44]); assert.deepEqual(V.flips(V.newField(), 0, 0), []); assert.deepEqual(V.flips(V.newField(), 0, 'x'), []);
  for (let k = 0; k < 12; k++) {
    const { res, g } = mk(Reversi, { mode: 'blitz' }); let n = 0;
    while (!g.over) { const old = g.board.join(); g.input(1 - g.turn, { k: 'put', i: V.moves(g.board, 1 - g.turn)[0] }); assert.equal(g.board.join(), old); g.busy = 0; g.input(g.turn, { k: 'put', i: V.reversiBot(g.board, g.turn) }); assert.ok(++n <= 60); }
    g.done(); await nap(5); const [a, b] = V.count(g.board); assert.equal(res.length, 1); assert.deepEqual(res[0].winners, a === b ? [0, 1] : [a > b ? 0 : 1]);
  }
});
test('Becherwurf 5 Runden: gleich viele Würfe, bei Gleichstand geht es weiter', async () => {
  const { res, g } = mk(Becher, { mode: 'zehn' }), miss = (p) => { g.busy = 0; g.input(p, { k: 'toss', a: 0, p: 0 }); }; let n = 0;
  while (g.volle[0] < 5 || g.volle[1] < 5) { const p = g.turn; miss(p); assert.ok(++n < 30); } assert.ok(!g.over, 'Gleichstand'); assert.equal(g.state().round, 6);
  const p = g.turn, q = g.cups[1 - p][0]; g.busy = 0; g.input(p, { k: 'toss', p: Math.round((q[1] - 20) / 0.21), a: Math.round(q[0] / (50 + q[1] * 0.45) * 1000) }); miss(p); assert.ok(!g.over); miss(1 - p); miss(1 - p); assert.ok(g.over); g.finishNow?.(); g.done2?.(); await nap(4000); assert.deepEqual(res[0].winners, [p]);
});
test('Becherwurf: Dreieck, alle Becher erreichbar, beide drin heißt noch mal, Partie endet', async () => {
  for (const n of [6, 10]) { const c = C.rack(n); assert.equal(c.length, n); for (let i = 0; i < n; i++) { let ok = false; for (let a = -1000; a <= 1000 && !ok; a += 20) for (let p = 0; p <= 1000 && !ok; p += 10) ok = C.toss(c, { a, p }).hit === i; assert.ok(ok, `Becher ${i}`); } }
  const aim = ([x, y]) => ({ k: 'toss', p: Math.round((y - 20) / 0.21), a: Math.round(x / (50 + y * 0.45) * 1000) });
  const { ev, res, g } = mk(Becher, { mode: 'sechs' });
  for (let i = 0; i < 2; i++) { g.busy = 0; g.input(0, aim(g.cups[1][0])); } assert.equal(g.turn, 0); assert.ok(g.again); assert.equal(g.cups[1].length, 4);
  g.busy = 0; g.input(0, { k: 'toss', a: 5000, p: 0 }); assert.equal(g.balls, 2); g.input(0, aim(g.cups[1][0])); g.busy = 0; g.input(0, { k: 'toss', a: 0, p: 0 }); assert.equal(g.turn, 1); assert.equal(g.cups[1].length, 3); for (const q of g.cups[1]) assert.ok(C.rack(6).some((z) => z[0] === q[0] && z[1] === q[1]), 'Becher bleiben, wo sie standen');
  g.late(); assert.equal(g.turn, 0);
  for (let i = 0; i < 9 && !g.over; i++) { g.busy = 0; g.input(0, aim(g.cups[1][0])); }
  assert.ok(g.over); assert.equal(ev.at(-1).turn, -1); g.done(); await nap(5); assert.deepEqual(res.map((r) => r.winners), [[0]]);
  let hit = 0; for (let i = 0; i < 2000; i++) { const d = C.tossBot(C.rack(6)); assert.ok(C.validToss(d)); if (C.toss(C.rack(6), d).hit >= 0) hit++; } console.log('  Bot trifft', (hit / 20).toFixed(0), '%');
});

globalThis.addEventListener ||= () => {}; const { swipe, Pull, flick } = await import('../public/ui.js');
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

test('Wischen: das Tempo beim Loslassen zählt, Zittern verfälscht die Richtung kaum', () => {
  const st = {}, out = []; swipe(st, { can: () => true, go: (g) => out.push(g) });
  const run = (f, ms, n = 40) => { st.ondown({ id: 1, x: 100, y: 500, t: 0 }); for (let i = 1; i <= n; i++) { const [x, y] = f(i / n); st.onmove({ id: 1, x, y, t: ms * i / n }); } st.onup({ id: 1, x: 100, y: 200, t: ms + 5 }); return out.at(-1); };
  const slow = run((k) => [100, 500 - 200 * k], 300), late = run((k) => [100, 500 - 200 * k ** 3], 300); assert.ok(late.speed > slow.speed * 1.8, `${slow.speed} ${late.speed}`);
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; const a = [];
  for (let i = 0; i < 40; i++) a.push(run((k) => [100 + 40 * k + rnd() * 6, 500 - 200 * k], 200).slope); assert.ok(a.every((v) => Math.abs(v - 0.2) < 0.03), Math.max(...a.map((v) => Math.abs(v - 0.2))));
  assert.equal(flick(100), 0); assert.equal(flick(9999), 1); assert.ok(Math.abs((flick(1100) - flick(1000)) - (flick(2200) - flick(2000))) < 1e-9);
});
test('Ziehen: Abrutschen beim Loslassen ändert den Schuss nicht, schnelles Ziehen schon, Abbrechen geht', () => {
  const go = (pts) => { const q = new Pull({ id: 1, x: 200, y: 200, t: 0 }, 150); let l; for (const [x, y, t] of pts) q.move(l = { id: 1, x, y, t }); return [q, q.end({ ...l, t: l.t + 4 })]; };
  const hold = Array.from({ length: 40 }, (_, i) => [200, 200 + Math.min(100, i * 5), i * 16]), [, a] = go(hold), [, b] = go([...hold, [203, 298, 640], [206, 295, 648]]);
  assert.ok(['x', 'y', 'p'].every((k) => Math.abs(a[k] - b[k]) < 1e-3), JSON.stringify([a, b])); assert.ok(Math.abs(a.y + 1) < 1e-6 && Math.abs(a.x) < 0.01);
  const [, f] = go([[200, 230, 10], [200, 270, 20], [200, 320, 30]]); assert.ok(f.p > 0.7); assert.equal(go([[200, 260, 100], [201, 203, 300], [200, 202, 500]])[1], null);
  const [, m] = go([[200, 500, 100], [200, 500, 300]]); assert.equal(m.p, 1);
});

import * as L from '../shared/ludo.js';
import { Ludo } from '../server/games.js';
test('Ludo: Brett, Rauskommen, Schlagen, Sterne, genaues Ziel, Partnerhilfe', () => {
  for (let q = 0; q < 4; q++) { const seen = new Set(); let l = null; for (let s = 0; s <= 37; s++) { const c = L.cellXY(q, s, 0); seen.add(c.join()); if (l) assert.ok(Math.max(Math.abs(c[0] - l[0]), Math.abs(c[1] - l[1])) === 1, `Sprung bei ${q}/${s}`); l = c; } assert.equal(seen.size, 38); }
  assert.equal(new Set(Array.from({ length: 36 }, (_, i) => L.ringXY(i).join())).size, 36);
  const E = L.LUDO_MODES['einzeln-lang-stern'], O = L.LUDO_MODES['einzeln-lang-ohne'], D = L.LUDO_MODES['doppel-lang-stern'], H = [-1, -1, -1, -1];
  assert.equal(L.options(E, L.newPos(4), 0, 5).length, 0); for (const r of [1, 6]) assert.equal(L.options(E, L.newPos(4), 0, r)[0].to, 0);
  const a = [[6, -1, -1, -1], H, H, [2, -1, -1, -1]]; assert.deepEqual(L.step(E, a, 0, 0, 0, 5).hit, [[3, 0]]); assert.equal(L.apply(a, L.step(E, a, 0, 0, 0, 5))[3][0], -1); // Feld 11
  const st = [[10, -1, -1, -1], H, H, [5, -1, -1, -1]]; assert.equal(L.ringOf(4, 3, 5), 14); assert.deepEqual(L.step(E, st, 0, 0, 0, 4), null); assert.deepEqual(L.step(O, st, 0, 0, 0, 4).hit, [[3, 0]]);
  assert.deepEqual(L.step(O, [[3, -1, -1, -1], H, H, [0, -1, -1, -1]], 0, 0, 0, 6), null); // eigenes Startfeld ist immer sicher
  assert.equal(L.step(E, [[35, -1, -1, -1], H, H, H], 0, 0, 0, 4), null); assert.equal(L.step(E, [[35, -1, -1, -1], H, H, H], 0, 0, 0, 3).to, 38);
  const d = [[5, -1, -1, -1], H, [35, 20, -1, -1], H]; assert.deepEqual(L.options(D, d, 0, 3).map((s) => [s.o, s.from]), [[0, 5], [2, 35]]); assert.deepEqual(L.options(D, d, 0, 1).map((s) => [s.o, s.from]), [[0, 5], [0, -1], [2, 35], [2, -1]]);
  assert.deepEqual(L.step(D, [[14, -1, -1, -1], H, [-1, -1, -1, -1], H], 0, 0, 0, 6).hit, []); assert.deepEqual(L.step(D, [[16, -1, -1, -1], H, [2, -1, -1, -1], H], 0, 0, 0, 4), null); // Partner wird nie geschlagen, sein Feld ist besetzt
});
test('Ludo: Extrawurf, dritte Sechs, fremde Eingaben, ganze Partien enden, Doppel mit Aussteiger', async () => {
  const { ev, g } = mk(Ludo, { mode: 'einzeln-lang-stern', n: 2 }); const no = () => { clearTimeout(g.timer); g.busy = 0; };
  no(); g.input(1, { k: 'roll' }); assert.equal(ev.length, 0); g.dice = () => 6; g.input(0, { k: 'roll' }); assert.equal(g.r, 6); no(); g.input(0, { k: 'roll' }); assert.equal(ev.length, 1);
  g.input(0, { k: 'move', o: 1, i: 0 }); g.input(0, { k: 'move', o: 0, i: '__proto__' }); assert.equal(ev.length, 1); g.input(0, { k: 'move', o: 0, i: 2 }); assert.equal(g.turn, 0); assert.equal(g.r, 0); assert.deepEqual(g.pos[0].filter((s) => s === 0).length, 1);
  no(); g.input(0, { k: 'roll' }); no(); g.input(0, { k: 'move', o: 0, i: g.opts[0].i }); no(); g.input(0, { k: 'roll' }); assert.ok(ev.at(-1).lost); assert.equal(g.turn, 1); g.pause(); g.resume(); g.stop();
  const cnt = {}, long = {};
  for (let k = 0; k < 160; k++) {
    const mode = Object.keys(L.LUDO_MODES)[k % 8], team = L.LUDO_MODES[mode].team, n = team ? 4 : 2 + (k % 3), { res, g } = mk(Ludo, { mode, n, first: k }); let t = 0;
    while (!g.over) { clearTimeout(g.timer); g.act(); assert.ok(++t < 3000); for (const p of g.pos) for (const s of p) assert.ok(s >= -1 && s <= 38); }
    g.done(); assert.equal(res.length, 1); assert.equal(res[0].winners.length, team ? 2 : 1); if (team) assert.equal(res[0].winners[0] % 2, res[0].winners[1] % 2);
    const key = mode.split('-').slice(0, 2).join('-'); (long[key] ||= []).push(t); if (!team && n === 4) cnt[res[0].winners[0]] = (cnt[res[0].winners[0]] || 0) + 1;
  }
  console.log('  Aktionen pro Partie', Object.fromEntries(Object.entries(long).map(([k, v]) => [k, Math.round(v.reduce((x, y) => x + y) / v.length)])));
  const q = mk(Ludo, { mode: 'doppel-lang-stern', n: 4 }); q.g.forfeit(1); assert.equal(q.res.length, 0); q.g.turn = 1; assert.ok(q.g.auto()); q.g.forfeit(3); assert.deepEqual(q.res[0].winners, [0, 2]);
const f = mk(Ludo, { mode: 'einzeln-lang-stern' }).g, c = Array(7).fill(0); f.stop(); for (let i = 0; i < 60000; i++) c[f.dice()]++; assert.ok(c.slice(1).every((v) => Math.abs(v - 10000) < 500) && !c[0], c.join());
});

import * as H from '../shared/haus.js';
import { Haus } from '../server/games.js';
test('Wiehberg: Brett, Miete, Bauen, Verkaufen, Tauschen', () => {
  assert.equal(H.BOARD.length, 28); assert.equal(H.BOARD.filter((f) => f.t === 'stadt').length, 20); assert.equal(H.BOARD.filter((f) => f.t === 'amt').length, 4);
  assert.deepEqual([0, 7, 14, 21].map((i) => H.BOARD[i].t), ['start', 'karte', 'knast', 'tausch']); assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((g) => H.groupOf(g).length), [2, 3, 3, 2, 3, 2, 3, 2]);
  const pr = H.BOARD.filter((f) => f.t === 'stadt').map((f) => f.price); assert.deepEqual(pr, [...pr].sort((a, b) => a - b)); for (let g = 0; g < 8; g++) assert.equal(new Set(H.groupOf(g).map((i) => Math.floor(i / 7))).size, 1); // immer teurer, jede Farbe auf einer Seite
  const S = { cash: [1000, 1000], own: H.BOARD.map(() => -1), h: H.BOARD.map(() => 0) };
  S.own[4] = S.own[5] = 0; assert.equal(H.rent(S, 4), 20); assert.ok(!H.canBuild(S, 0, 4)); S.own[6] = 0; assert.equal(H.rent(S, 4), 40); assert.ok(H.canBuild(S, 0, 4)); assert.ok(!H.canBuild(S, 1, 4));
  assert.equal(H.sellPrice(S, 0, 4), 80); S.h[5] = 3; assert.ok(!H.canBuild(S, 0, 5)); assert.equal(H.rent(S, 5), 260); assert.equal(H.sellPrice(S, 0, 5), 40); assert.equal(H.sellPrice(S, 0, 4), 0); assert.ok(!H.canSwap(S, 4));
  S.own[3] = S.own[11] = 1; assert.equal(H.rent(S, 3), 100); assert.equal(H.net(S, 0), 1000 + 320 + 150); assert.equal(H.sellPrice(S, 1, 4), 0);
});
test('Wiehberg: Züge, Gehalt, Extrawurf, Gefängnis, Tauschfeld, Schulden, Pleite, fremde Eingaben, viele Partien', () => {
  const game = (o) => { const m = mk(Haus, o); m.g.dice = () => 3; m.go = (p, d) => { m.g.busy = 0; m.g.input(p, d); }; return m; };
  let { ev, g, go } = game({ mode: '3000-30', n: 2 }); assert.deepEqual(g.S.cash, [1000, 1100]);
  go(1, { k: 'roll' }); go(0, { k: 'buy', on: true }); go(0, { k: 'build', i: 1 }); go(0, { k: 'sell', i: '__proto__' }); assert.equal(g.S.at[0], 0);
  go(0, { k: 'roll' }); assert.equal(g.S.ph, 'buy'); go(0, { k: 'buy', on: true }); assert.deepEqual([g.S.own[3], g.S.cash[0], g.S.turn], [0, 800, 1]);
  go(1, { k: 'roll' }); assert.deepEqual(g.S.cash, [850, 1050]); assert.equal(g.S.turn, 0); // 50 $ Miete für ein Stadtwerk
  g.dice = () => 6; g.S.at[0] = 24; go(0, { k: 'roll' }); assert.equal(g.S.at[0], 2); assert.equal(g.S.cash[0], 1050); go(0, { k: 'buy', on: false }); assert.equal(g.S.turn, 0); assert.equal(g.S.ph, 'roll'); // Gehalt und Extrawurf
  g.S.at[0] = 8; go(0, { k: 'roll' }); assert.equal(g.S.ph, 'jail'); go(0, { k: 'bail', on: false }); assert.equal(g.S.turn, 1); assert.equal(g.S.jail[0], 3); // keine Extrarunde im Gefängnis
  g.dice = () => 1; for (let k = 0; k < 3; k++) { g.S.at[1] = 1; g.S.own[2] = 1; go(1, { k: 'roll' }); if (g.S.ph === 'jail' && g.S.turn === 0) go(0, { k: 'bail', on: false }); } assert.equal(g.S.jail[0], 0); assert.equal(g.S.turn, 1); go(1, { k: 'roll' }); go(1, { k: 'buy', on: false }); assert.equal(g.S.turn, 0); g.stop();
  ({ ev, g, go } = game({ mode: '7000-offen', n: 3 })); Object.assign(g.S, { at: [18, 0, 0] }); g.S.own[1] = 0; g.S.own[5] = 1; g.S.own[6] = 2; go(0, { k: 'roll' }); assert.equal(g.S.ph, 'offer');
  go(0, { k: 'offer', i: 5 }); assert.equal(g.S.ph, 'offer'); go(0, { k: 'offer', i: 1 }); go(1, { k: 'bid', i: 6 }); assert.equal(g.S.bids[1], -2); go(1, { k: 'bid', i: 5 }); go(2, { k: 'bid', i: -1 }); assert.equal(g.S.ph, 'pick'); go(0, { k: 'pick', i: 2 }); assert.equal(g.S.ph, 'pick');
  const c = [...g.S.cash]; go(0, { k: 'pick', i: 1 }); assert.deepEqual([g.S.own[1], g.S.own[5]], [1, 0]); assert.deepEqual(g.S.cash, [c[0] + 100, c[1] + 100, c[2]]); g.stop();
  ({ ev, g, go } = game({ mode: '7000-offen', n: 2 })); for (const i of [26, 27]) g.S.own[i] = 1; g.S.h[27] = 3; g.S.at[0] = 24; g.S.cash[0] = 300; g.S.own[22] = g.S.own[23] = g.S.own[24] = 0; go(0, { k: 'roll' }); assert.equal(g.S.ph, 'debt'); go(0, { k: 'roll' }); assert.equal(g.S.ph, 'debt');
  let sold = 0; while (g.S.ph === 'debt' && sold < 5) { go(0, { k: 'sell', i: [22, 23, 24][sold++] }); } assert.equal(sold, 1); assert.deepEqual([g.S.out[0], g.S.cash[0], g.S.turn], [false, -500, 1]); g.stop(); // genau −500 $ ist noch erlaubt
  const p = game({ mode: '7000-offen', n: 2 }); for (const i of [26, 27]) p.g.S.own[i] = 1; p.g.S.h[27] = 3; p.g.S.at[0] = 24; p.g.S.cash[0] = 0; p.go(0, { k: 'roll' }); p.g.done(); assert.deepEqual(p.res[0].winners, [1]); assert.match(p.res[0].reason, /pleite/);
  const ends = H.CARDS.map((_, c) => { const q = game({ mode: '7000-offen', n: 2 }); q.g.S.at[0] = 4; q.g.S.again = false; q.g.deck = [c]; q.go(0, { k: 'roll' }); const S = q.g.S, r = [H.CARDS[c][0], S.at[0], S.cash[0]]; q.g.stop(); return r; });
  assert.deepEqual(ends, [['Lottogewinn', 7, 1200], ['Erbschaft', 7, 1100], ['Steuer zurück', 7, 1150], ['Geburtstag', 7, 1050], ['Zinsen', 7, 1050], ['Strafzettel', 7, 950], ['Arztrechnung', 7, 900], ['Runde ausgeben', 7, 950], ['Steuerprüfung', 7, 900], ['Reparaturen', 7, 1000], ['Vor auf Los', 0, 1200], ['Ab in den Knast', 14, 1000], ['Ab zum Bahnhof', 3, 1200], ['Wiehbergstraße', 27, 1000], ['3 Felder vor', 10, 1000], ['3 Felder zurück', 4, 1000], ['Traden', 21, 1000], ['Schnäppchen', 8, 1000]]);
  for (let k = 0; k < 120; k++) {
    const n = 2 + (k % 3), mode = Object.keys(H.HAUS_MODES)[k % 9], m = mk(Haus, { mode, n, first: k, bots: k % 2 ? [...Array(n).keys()] : [0] }), G = m.g; let t = 0;
    while (!G.over) { clearTimeout(G.timer); clearTimeout(G.botT); if (k % 5 === 0 && t === 90 && n > 2) G.forfeit(1); else if (Math.random() < 0.3 && G.S.ph === 'bids') G.botBids(); else G.act(); if (!(k % 2) && ++t > 1500) { G.forfeit(0); if (n > 2) G.forfeit(1); if (n > 3) G.forfeit(2); break; } assert.ok(++t < 12000);
      const S = G.S; for (let q = 0; q < n; q++) assert.ok(Number.isInteger(S.cash[q])); S.own.forEach((o, i) => { assert.ok(o === -1 || !S.out[o]); assert.ok(!S.h[i] || (H.hasSet(S, i) && S.h[i] <= 3)); }); if (!G.over && S.ph === 'roll') assert.ok(!S.out[S.turn] && !S.jail[S.turn]); }
    G.done(); assert.equal(m.res.length, 1); assert.ok(m.res[0].winners.length >= 1);
  }
});

import * as KK from '../shared/kicker.js';
import { throwMs } from '../shared/rampe.js';
test('Minigolf: nur mit richtiger Kraft ins Loch, am Rand wird es enger, jedes von zwei Löchern zählt', () => {
  const l = { tee: [180, 550], hole: [180, 300], outline: [[0, 0], [360, 0], [360, 600], [0, 600]], segs: [[0, 0, 360, 0], [360, 0, 360, 600], [360, 600, 0, 600], [0, 600, 0, 0]] };
  const rein = (off, b = l) => { let n = 0; for (let v = 100; v <= 600; v += 5) if (GG.runShot(b, 180 + off, 400, 0, -v, 0).sunk) n++; return n; };
  assert.ok(GG.runShot(l, 180, 400, 0, -200, 0).sunk); const s = GG.runShot(l, 180, 400, 0, -600, 0); assert.ok(!s.sunk && s.n > 100, 'zu fest rollt drüber');
  // am Rand: mal gleich drin, mal kreist er sich hinein, mal dreht er sich wieder heraus
  const rand = { rein: 0, kreis: 0, raus: 0 }; for (let off = 0; off <= 12; off++) for (let v = 160; v <= 420; v += 5) { const q = GG.newShot(180 + off, 340, 0, -v, 0); let raus = false; while (!q.over) { GG.stepShot(l, q); assert.ok(Number.isFinite(q.x + q.y + q.z)); if (q.raus) raus = true; } if (q.sunk) rand[q.rum > 2.4 ? 'kreis' : 'rein']++; else if (raus) rand.raus++; }
  assert.ok(rand.rein > 60 && rand.kreis > 20 && rand.raus > 60, JSON.stringify(rand));
  assert.ok(rein(11) < rein(0) && rein(11) > 0); assert.equal(rein(16), 0);
  const zwei = { ...l, holes: [[180, 300], [280, 300]] }; assert.ok(rein(0, zwei) > 0 && rein(100, zwei) > 0); assert.equal(rein(100), 0);
});
test('Minigolf: Figuren stehen im Weg, neben der Insel ist Wasser, der Schlammring bremst nur auf dem Ring', () => {
  const z = GG.LEVELS.find((l) => l.frei), s = GG.runShot(z, z.tee[0], z.tee[1], 600, 0, 0); assert.ok(s.water && s.reset);
  const l = { tee: [180, 550], hole: [20, 20], outline: [[0, 0], [360, 0], [360, 600], [0, 600]], segs: [], figs: [{ k: 'zwerg', x: 180, y: 300, r: 9 }] }; assert.ok(GG.runShot(l, 180, 400, 0, -300, 0).y > 315, 'prallt ab');
  const g = { x: 100, y: 100, r: 50, i: 40 }; assert.ok(GG.inZone(g, 145, 100) && !GG.inZone(g, 100, 100) && !GG.inZone(g, 160, 100)); const o = { x: 100, y: 100, r: 50, ry: 20 }; assert.ok(GG.inZone(o, 145, 100) && !GG.inZone(o, 100, 130));
});
test('Tischfußball: Tor erst ganz hinter der Linie, Pfosten wirft zurück', () => {
  const weg = [[40, 500], [100, 500], [240, 500], [300, 500], [170, 120], [30, 300], [70, 300], [270, 300], [310, 300], [310, 250]];
  const s = KK.newShot([...weg, [170, 60]], 4, 0, -700); let linie = 0; while (!s.over) { KK.stepShot(s); if (s.o[10].y < 0 && !s.over) linie++; }
  assert.equal(s.goal, 0); assert.ok(linie > 0 && s.o[10].y < -KK.BR);
  let post = 0; for (let x = 108; x < 126; x++) { const q = KK.newShot([...weg.slice(0, 4), [x, 140], ...weg.slice(5), [x, 100]], 4, 0, -900); let hit = false; while (!q.over) { KK.stepShot(q); if (q.post > 50) hit = true; } if (hit && q.goal < 0) post++; } assert.ok(post > 0);
});
test('Bowling: volle Kraft räumt schlechter ab als ein guter Wurf, angetippte Pins können stehen bleiben', () => {
  const all = Array(10).fill(true), avg = (v) => { let s = 0, n = 0; for (let x = 90; x <= 120; x++) for (let a = -10; a <= 10; a += 4) { s += 10 - runRoll({ x, a, v, s: 0 }, all).standing.filter(Boolean).length; n++; } return s / n; };
  assert.ok(avg(720) > avg(890) + 0.4, `${avg(720)} ${avg(890)}`); assert.ok(!validRoll({ x: 100, a: 0, v: 700, s: 31 }));
});
test('Rampe und Becher: Ringe und Ränder entscheiden, alles bleibt wiederholbar und endet', () => {
  let ring = 0; for (let a = -1000; a <= 1000; a += 37) for (let p = 0; p <= 1000; p += 13) { const l = land({ a, p }); assert.deepEqual(l, land({ a, p })); assert.ok(throwMs(l) < 4000 && l.path.every(([x, y]) => Math.abs(x) <= 100 && y <= 260 && y > -20), `${a} ${p}`); if (l.hits.length) ring++; } assert.ok(ring > 100);
  assert.ok(land({ a: 0, p: 1000 }).pts <= 10); // viel zu fest
  const c = C.rack(6), n = { sauber: 0, rand: 0, tisch: 0, raus: 0 }; for (let a = -600; a <= 600; a += 11) for (let p = 200; p <= 900; p += 7) { const l = C.toss(c, { a, p }); assert.ok(l.hit < c.length); if (l.hit >= 0) n[l.table ? 'tisch' : l.rim >= 0 ? 'rand' : 'sauber']++; else if (l.rim >= 0) n.raus++; } console.log('  Becher', JSON.stringify(n)); assert.ok(Object.values(n).every((v) => v > 0) && n.sauber > n.rand);
});
test('Tischfußball: vier Aufstellungen je Seite, nichts überlappt, Angespielter steht hinter dem Ball', () => {
  assert.equal(Object.keys(KK.ATTACK).length, 4); assert.equal(Object.keys(KK.DEFENSE).length, 4);
  for (const f of [null, 'x', ['sturm'], ['mauer', 'sturm'], ['constructor', 'mauer'], [['sturm'], 'mauer'], ['raute', 'mauer', 'xx'], ['raute', 'mauer', 'constructor']]) assert.equal(KK.cleanForm(f), undefined);
  for (const a of Object.keys(KK.FORMS)) for (const b of Object.keys(KK.FORMS)) { const p = kickoff([a, b], 2); p.forEach(([x, y], i) => p.forEach(([u, v], k) => { if (k > i) assert.ok(Math.hypot(x - u, y - v) >= (i < 10 ? KK.DR : KK.BR) + (k < 10 ? KK.DR : KK.BR), `${a} ${b} ${i} ${k}`); })); }
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let passes = 0, back = 0;
  for (let n = 0; n < 4000; n++) {
    const pos = kickoff([Object.keys(KK.FORMS)[n % 8], Object.keys(KK.FORMS)[(n >> 3) % 8]]), side = n % 2; pos[10] = [20 + rnd() * 300, 20 + rnd() * 500];
    const i = side * 5 + Math.floor(rnd() * 5), dx = pos[10][0] - pos[i][0], dy = pos[10][1] - pos[i][1], l = Math.hypot(dx, dy) || 1, r = KK.run(pos, i, Math.trunc(dx / l * 900), Math.trunc(dy / l * 900), { pass: true });
    if (!r.stuck) continue; passes++;
    const [x, y] = r.pos[r.stuck.d], [u, v] = r.pos[r.stuck.b]; assert.ok(x >= KK.DR && x <= KK.KW - KK.DR && y >= KK.DR && y <= KK.KH - KK.DR && u >= KK.BR && u <= KK.KW - KK.BR && v >= KK.BR && v <= KK.KH - KK.BR);
    const zum = (KK.KW / 2 - u) * (u - x) + ((side ? KK.KH : 0) - v) * (v - y); if (zum >= 0.7 * Math.hypot(KK.KW / 2 - u, (side ? KK.KH : 0) - v) * Math.hypot(u - x, v - y)) back++; // Ball liegt Richtung Tor
    if (Math.hypot(u - x, v - y) < 32) { const q = KK.newShot(r.pos, r.stuck.d, (u - x) * 20, (v - y) * 20, { hold: r.stuck }); assert.equal(q.o[r.stuck.b].x, u); assert.equal(q.o[r.stuck.b].y, v); assert.ok(q.o[r.stuck.b].vx * (u - x) + q.o[r.stuck.b].vy * (v - y) > 0); }
  }
  console.log('  Pässe', passes, 'dahinter', back); assert.ok(passes > 50 && back >= passes * 0.98);
});
test('Ludo: alle im Häuschen heißt drei Versuche, 1 und 6 bringen raus', () => {
  const { ev, g } = mk(Ludo, { mode: 'einzeln-lang-stern' }), go = (n) => { clearTimeout(g.timer); g.busy = 0; g.dice = () => n; g.input(g.turn, { k: 'roll' }); };
  assert.equal(g.state().left, 3); go(3); assert.equal(g.turn, 0); assert.ok(ev.at(-1).again); assert.equal(ev.at(-1).left, 2); go(4); assert.equal(g.turn, 0); go(5); assert.equal(g.turn, 1); assert.ok(!ev.at(-1).again);
  go(2); go(1); assert.equal(g.r, 1); assert.equal(g.opts[0].to, 0); g.busy = 0; g.input(1, { k: 'move', o: 1, i: 0 }); assert.equal(g.pos[1][0], 0); assert.equal(g.turn, 0);
  g.pos[0] = [38, -1, -1, -1]; g.fresh(); go(2); assert.equal(g.turn, 0, 'einer im Ziel, Rest im Haus'); g.pos[0] = [10, -1, -1, -1]; g.fresh(); go(2); assert.equal(g.r, 2);
  g.pos[0] = [36, -1, -1, -1]; g.turn = 0; g.fresh(); go(5); assert.equal(g.turn, 1, 'einer steht noch draußen: nur ein Wurf'); g.stop();
});
test('Zielen: Geschossen wird genau das, was zuletzt zu sehen war, und die Vorschau trifft den Endpunkt', () => {
  const q = new Pull({ id: 1, x: 200, y: 200, t: 0 }, 88, 1.2); for (let i = 1; i <= 12; i++) q.move({ id: 1, x: 200 - i * 3, y: 200 + i * 8, t: i * 16 });
  const seen = q.look(); q.move({ id: 1, x: 150, y: 312, t: 200 }); assert.deepEqual(q.end({ id: 1, x: 150, y: 312, t: 203 }), seen);
  for (let n = 0; n < GG.LEVELS.length; n++) { // Vorschau und Server rechnen denselben Weg
    const l = GG.LEVELS[n], b = [{ x: 0, y: 0, on: false, done: false }], v = [((n * 97) % 500) - 250, -300 + ((n * 31) % 120)], w = GG.newWorld(l, b, 0, v[0], v[1], n * 50); while (!w.over) GG.stepWorld(w);
    const r = GG.runWorld(l, b, 0, v[0], v[1], n * 50); assert.equal(r.n, w.n); if (!w.b[0].reset) assert.deepEqual([r.balls[0].x, r.balls[0].y], [w.b[0].x, w.b[0].y]);
  }
});
test('Minigolf: Auf Pfeilfeldern bleibt kein Ball liegen, an der Wand führt ein zweiter Streifen heraus', () => {
  const on = (z, x, y) => x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h; let s = 11, n = 0, lang = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const l of GG.LEVELS) { const Z = [...(l.slopes || []), ...(l.boosts || [])]; for (const z of Z) for (let i = 0; i < 90; i++) {
    const x = z.x + rnd() * z.w, y = z.y + rnd() * z.h; if (!GG.imGruen(l, x, y) || l.figs.some((f) => Math.hypot(x - f.x, y - f.y) < f.r + 7) || (l.blocks || []).some((b) => GG.inPoly(b, x, y))) continue;
    const v = i % 3 ? rnd() * 300 : 0, w = rnd() * 6.283, q = GG.newShot(x, y, Math.cos(w) * v, Math.sin(w) * v, i * 13); while (!q.over) GG.stepShot(l, q); n++;
    if (q.n >= 2400) { lang++; continue; } if (!q.sunk && !q.reset) assert.ok(!Z.some((k) => on(k, q.x, q.y)), `${l.name}: liegt auf dem Feld ${q.x | 0},${q.y | 0}`);
  } }
  console.log('  Bälle auf Pfeilfeldern', n, 'bis zum Zeitlimit', lang); assert.ok(n > 1500 && lang < n * 0.01);
});
test('Minigolf: zufällige Bahnen ohne schnelle Wiederholung, alle Löcher frei, höchstens acht Schläge', () => {
  let alt = []; const da = new Set(); for (let i = 0; i < 60; i++) { const m = i % 2 ? '5' : '3', { g } = mk(Golf, { mode: m }); assert.equal(new Set(g.holes).size, +m); assert.ok(!g.holes.some((h) => alt.includes(h))); alt = g.holes; g.holes.forEach((h) => da.add(h)); g.stop(); clearTimeout(g.adv); } assert.equal(da.size, GG.LEVELS.length);
  for (const l of GG.LEVELS) { assert.equal(l.max, 8); for (const p of [l.tee, ...l.holes]) assert.ok(GG.imGruen(l, ...p) && !l.blocks.some((b) => GG.inPoly(b, ...p)) && !(l.water || []).some((z) => GG.inZone(z, ...p)) && l.figs.every((f) => Math.hypot(f.x - p[0], f.y - p[1]) > f.r + 12), l.name); assert.ok([l.outline, ...(l.plates || [])].flat().every(([x, y]) => x > 12 && x < GG.GW - 12 && y > 12 && y < GG.GH - 12), l.name + ' ragt heraus'); }
  const { g, ev } = mk(Golf, { mode: '3', n: 1 }); while (g.balls[0].strokes < g.level.max) { clearTimeout(g.timer); g.skip(); } assert.ok(g.balls[0].done && ev.length === g.level.max); g.stop(); clearTimeout(g.adv);
});
test('Regeln wie bei Plato: Ludo ein Korken je Feld, Minigolf mit Nachziehen, Rampe ohne Bonus', () => {
  const E = L.LUDO_MODES['einzeln-lang-stern'], H = [-1, -1, -1, -1];
  assert.equal(L.step(E, [[3, 8, -1, -1], H], 0, 0, 0, 5), null); assert.equal(L.step(E, [[0, -1, -1, -1], H], 0, 0, 1, 6), null, 'Start belegt'); assert.equal(L.step(E, [[35, 37, -1, -1], H], 0, 0, 0, 2), null); assert.equal(L.step(E, [[37, 38, -1, -1], H], 0, 0, 0, 1).to, 38);
  const { g, ev } = mk(Golf, { mode: '3', n: 3 }), hole = g.hi; clearTimeout(g.timer); const l = g.level, [hx, hy] = l.hole;
  g.balls[0].x = hx; g.balls[0].y = hy + 22; g.balls[0].on = true; let v = 0; for (let q = 40; q < 300 && !v; q += 5) if (GG.runWorld(l, [{ x: hx, y: hy + 22, on: true }], 0, 0, -q, 0).balls[0].sunk) v = q;
  assert.ok(v); g.busy = 0; g.input(0, { k: 'shot', vx: 0, vy: -v, tick: 0 }); assert.equal(g.turn, 1, 'die anderen ziehen nach'); assert.deepEqual(ev.at(-1).rein, [0]);
  clearTimeout(g.timer); g.skip(); assert.equal(g.turn, 2); clearTimeout(g.timer); g.skip(); assert.equal(g.turn, -1, 'alle gleich oft dran'); assert.deepEqual(g.pts, [3, 0, 0]); clearTimeout(g.adv); g.card(); assert.deepEqual(ev.at(-1).plus, [3, 0, 0]); clearTimeout(g.adv); g.nextHole(); assert.equal(g.hi, hole + 1); assert.deepEqual(g.rein, []); g.stop(); clearTimeout(g.adv);
  const r = new Rampe({ mode: 'eins-ohne', n: 1, bot: -1, first: 0, emit(d) { r0 = d; }, finish() {} }); let r0; r.input(0, { k: 'roll', a: 0, p: 593 }); assert.deepEqual(r0.d.bon, []); r.stop();
});

test('Basketball: Korb steht, fährt seitlich, dann auch hoch und runter', () => {
  const weg = (r) => { const p = Array.from({ length: 5760 }, (_, t) => KB.korb(r, t)); return ['x', 'y'].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k]))); };
  assert.deepEqual(weg(0), [0, 0]); assert.ok(weg(1)[0] > 140 && weg(1)[1] === 0);
  for (const r of [2, 3, 4]) assert.ok(weg(r)[0] > 140 && weg(r)[1] > 70);
  for (const r of [1, 2, 3, 4]) for (let t = 1; t < 5760; t++) { const a = KB.korb(r, t), b = KB.korb(r, t + 1); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 2, 'ruckelfrei'); assert.ok(Math.abs((b.x - a.x) / KB.DT - a.vx) < 12, 'Tempo passt zur Lage'); }
});
test('Basketball: Würfe', () => {
  assert.ok(KB.wurf({ a: 0, p: 620, t: 0 }, 0).glatt); assert.ok(!KB.wurf({ a: 0, p: 0, t: 0 }, 0).drin); assert.ok(!KB.wurf({ a: 400, p: 620, t: 0 }, 0).drin);
  let gleich = 0; for (let p = 0; p <= 1000; p += 25) for (let a = -120; a <= 120; a += 15) for (const r of [0, 2, 4]) {
    const d = { a, p, t: 700 }; if (KB.wurf(d, r).drin) gleich++; const b = KB.newBall(d, r); let n = 0;
    while (!b.over && n++ < 800) { KB.stepBall(b); assert.ok(Number.isFinite(b.x + b.y + b.z) && b.y >= KB.BR - 0.01, 'Ball bleibt im Bild'); } assert.ok(b.over); }
  assert.ok(gleich > 100); // aus jeder Lage des Korbs ist ein Treffer möglich
  for (const r of [1, 2, 3, 4]) for (let t = 0; t < 5760; t += 180) { let ok = false; for (let a = -240; a <= 240 && !ok; a += 20) for (const p of [540, 620, 700, 800]) if (KB.wurf({ a, p, t }, r).drin) { ok = true; break; } assert.ok(ok, `Runde ${r} Zeit ${t}`); }
});
test('Basketball: Regeln, Reihenfolge, Pause und Aufgeben', () => {
  const ev = []; let res; const neu = (n, mode) => { ev.length = 0; res = null; return new Korb({ n, mode, first: 1, solo: n < 2, emit: (e) => ev.push(e), finish: (r) => { res = r; } }); };
  let g = neu(3, 'drei'); const folge = []; const auf = () => { g.start = Date.now() - 1000; };
  assert.equal(g.input(1, { k: 'wurf', a: 0, p: 620, t: 0 }), undefined); assert.equal(g.pts[1], 0, 'vor dem Start zählt nichts');
  auf(); g.input(0, { k: 'wurf', a: 0, p: 620, t: 200 }); assert.equal(g.pts[0], 0, 'nicht dran');
  g.input(1, { k: 'wurf', a: 0, p: 620, t: 200 }); g.input(1, { k: 'wurf', a: 0, p: 620, t: 230 }); assert.equal(g.pts[1], 2, 'zu schnell hintereinander');
  g.input(1, { k: 'wurf', a: 0, p: 620, t: 2000 }); g.input(1, { k: 'wurf', a: 'x', p: 1, t: 240 }); assert.equal(g.pts[1], 2);
  g.pause(); g.input(1, { k: 'wurf', a: 0, p: 620, t: 330 }); assert.equal(g.pts[1], 2); g.resume(); assert.equal(ev.at(-1).k, 'zug'); assert.equal(ev.at(-1).turn, 1);
  while (!g.over) { folge.push([g.turn, g.runde]); if (folge.length === 5) { g.forfeit(g.turn); } else g.next(); }
  assert.deepEqual(folge.map((f) => f.join('')).join(' '), '10 20 00 11 21 01 12 02'); clearTimeout(g.fin); assert.ok(!res);
  g = neu(2, 'fuenf'); for (let i = 0; i < 9; i++) g.next(); assert.equal(g.runde, 4); g.forfeit(0); assert.ok(g.over); clearTimeout(g.fin);
  g = neu(1, 'drei'); assert.equal(g.turn, 0); g.stop();
});

test('Basketball: Swish zählt 2, mit Ring oder Brett 1, daneben 0', () => {
  const n = { 0: 0, 1: 0, 2: 0 };
  for (let p = 0; p <= 1000; p += 10) for (let a = -120; a <= 120; a += 10) for (const r of [0, 1, 2]) {
    const d = { a, p, t: 500 }, w = KB.wurf(d, r), b = KB.newBall(d, r); let beruehrt = false;
    while (!b.over && !b.drin) { KB.stepBall(b); if (b.ring || b.brett) beruehrt = true; }
    assert.equal(w.pt, b.drin ? (beruehrt ? 1 : 2) : 0); assert.equal(w.glatt, w.pt === 2); n[w.pt]++;
  }
  assert.ok(n[2] > 50 && n[1] > n[2], JSON.stringify(n));
  const g = new Korb({ n: 1, mode: 'drei', first: 0, solo: true, emit() {}, finish() {} }); g.start = Date.now() - 1500;
  const eins = Array.from({ length: 100 }, (_, i) => i * 10).find((p) => KB.wurf({ a: 0, p, t: 200 }, 0).pt === 1);
  g.input(0, { k: 'wurf', a: 0, p: 620, t: 50 }); assert.equal(g.pts[0], 2); g.input(0, { k: 'wurf', a: 0, p: eins, t: 200 }); assert.equal(g.pts[0], 3); g.input(0, { k: 'wurf', a: 800, p: 620, t: 340 }); assert.equal(g.pts[0], 3); g.stop();
});

test('Becherwurf: knapp am Rand kreist der Ball und fällt dann hinein', () => {
  const cups = C.rack(10); let kreis = 0; for (let a = -1000; a <= 1000; a += 20) for (let p = 400; p <= 1000; p += 10) { const l = C.toss(cups, { a, p }); if (l.kreis) { kreis++; assert.ok(l.hit === l.rim && l.kreis >= 5 && l.kreis < 15); } } assert.ok(kreis > 20);
});
test('Bowling: angetippte Pins wackeln und kippen manchmal nach', () => {
  const all = Array(10).fill(true); let nach = 0; for (let x = 30; x <= 170; x += 2) for (const a of [-50, -25, 0, 25, 50]) { const w = newRoll({ x, a, v: 640, s: 0 }, all); let k = false; while (!w.over) { stepRoll(w); if (w.pins.some((p) => p.kipp === 1)) k = true; } if (k) nach++; assert.ok(w.pins.every((p) => !(p.up && p.kipp))); } assert.ok(nach > 15 && nach < 120, String(nach));
});

test('Bowling und Kugelrampe: reihum, nur wer dran ist wirft, alle bekommen jeden Wurf', async () => {
  const { g, ev } = mk(Bowling, { mode: 'fuenf', n: 3, first: 1 }), rinne = { k: 'roll', x: 20, a: -300, v: 700, s: 0 }, wurf = (i, d = rinne) => { g.busy = 0; g.input(i, d); };
  assert.equal(g.turn, 1); wurf(0); wurf(2); assert.equal(ev.length, 0, 'nicht dran'); wurf(1); assert.equal(g.turn, 1, 'zweiter Wurf'); g.input(1, rinne); assert.equal(ev.length, 1, 'Kugel rollt noch'); wurf(1); assert.equal(g.turn, 2); assert.deepEqual(ev.map((e) => [e.k, e.p, e.turn]), [['roll', 1, 1], ['roll', 1, 2]]); assert.ok(ev[1].deadline > Date.now() + 25000);
  g.input(2, { k: 'schieb', x: 60 }); g.input(0, { k: 'schieb', x: 60 }); g.input(2, { k: 'schieb', x: 'x' }); assert.equal(ev.filter((e) => e.k === 'schieb').length, 1);
  g.pause(); wurf(2); assert.equal(ev.filter((e) => e.k === 'roll').length, 2, 'Pause'); g.resume(); assert.equal(ev.at(-1).k, 'zug'); g.forfeit(2); assert.equal(g.turn, 0); assert.deepEqual([ev.at(-1).k, ev.at(-1).turn], ['out', 0]);
  for (let k = 0; k < 60 && g.turn >= 0; k++) wurf(g.turn); assert.ok(g.p[0].done && g.p[1].done && g.p[0].rolls.length === 10); g.stop();
  const s = mk(Bowling, { mode: 'fuenf', n: 2 }).g; let alt; for (let k = 0; k < 400 && s.turn >= 0; k++) { alt = s.turn; const n = s.p[alt].rolls.length; s.busy = 0; s.werfen(alt, s.zufall(), true); if (s.p[alt].rolls[n] === 10 && !s.p[alt].done && scoreCard(s.p[alt].rolls, 5).frames.filter((f) => f.complete).length < 5 && n === 0) assert.notEqual(s.turn, alt, 'Strike: gleich der Nächste'); } assert.equal(s.turn, -1); s.stop();
  const r = mk(Rampe, { mode: 'eins-mit', n: 2 }), folge = []; for (let k = 0; k < 18; k++) { folge.push(r.g.turn); r.g.busy = 0; r.g.input(r.g.turn, { k: 'roll', a: 0, p: 500 }); } assert.equal(folge.join(''), '000111000111000111'); assert.equal(r.g.turn, -1); r.g.stop();
  const solo = mk(Bowling, { mode: 'fuenf', n: 1 }).g; for (let k = 0; k < 30 && solo.turn >= 0; k++) { solo.busy = 0; solo.input(0, rinne); } assert.ok(solo.p[0].done); assert.equal(solo.deadline, 0); solo.stop();
});

test('Minigolf: 3 für den Einzigen, 2 für den Ersten, 1 für alle danach, 0 ohne Treffer; jeder hat gleich viele Schläge', () => {
  const spiel = (n, plan) => { // plan[Runde] = wer in dieser Runde trifft
    const { g, ev } = mk(Golf, { mode: '3', n }), [hx, hy] = g.level.hole, folge = []; let v = 0;
    for (let q = 40; q < 300 && !v; q += 5) if (GG.runWorld(g.level, [{ x: hx, y: hy + 22, on: true }], 0, 0, -q, 0).balls[0].sunk) v = q;
    for (let k = 0; k < 60 && g.turn >= 0; k++) { const p = g.turn, b = g.balls[p]; folge.push(p); clearTimeout(g.timer);
      if (plan[b.dran]?.includes(p)) { Object.assign(b, { x: hx, y: hy + 22, on: true }); g.balls.forEach((q, i) => { if (i !== p && !q.done) q.on = false; }); g.busy = 0; g.input(p, { k: 'shot', vx: 0, vy: -v, tick: 0 }); assert.ok(b.sunk); } else g.skip(); }
    const o = { pts: [...g.pts], folge: folge.join(''), dran: g.balls.map((b) => b.dran), ev }; g.stop(); return o; };
  let q = spiel(4, { 4: [1] }); assert.deepEqual(q.pts, [0, 3, 0, 0]); assert.deepEqual(q.dran, [5, 5, 5, 5], 'trifft einer mit dem 5., haben alle 5');
  q = spiel(4, { 1: [1, 3] }); assert.deepEqual(q.pts, [0, 2, 0, 1]); assert.equal(q.folge, '01230123');
  assert.deepEqual(spiel(3, { 0: [0, 1, 2] }).pts, [2, 1, 1]); assert.deepEqual(spiel(2, { 0: [1] }).pts, [0, 3]); assert.deepEqual(spiel(2, { 0: [0, 1] }).pts, [2, 1]); assert.deepEqual(spiel(3, {}).pts, [0, 0, 0]);
  const { g } = mk(Golf, { mode: '3', n: 3 }); clearTimeout(g.timer); g.rein = [0]; g.balls[0].done = g.balls[0].sunk = true; g.balls[0].dran = 1; g.turn = 1; g.forfeit(1); assert.equal(g.turn, 2); clearTimeout(g.timer); g.skip(); assert.equal(g.turn, -1); assert.deepEqual(g.pts, [3, 0, 0]); g.stop();
});
