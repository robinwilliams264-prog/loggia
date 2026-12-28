// Laufende Partien. Jede meldet Ereignisse über emit() und genau einmal finish({winners, scores, reason}).
import { VIER_MODES, newBoard, dropRow, winLine, isFull, botMove, canPull, pullOut } from '../shared/vier.js';
import * as G from '../shared/golf.js';
import * as K from '../shared/kicker.js';
import * as B from '../shared/bowling.js';
import * as R from '../shared/rampe.js';
import * as S from '../shared/blech.js';
import * as V from '../shared/reversi.js';
import * as C from '../shared/becher.js';
import * as H from '../shared/haus.js';
import * as L from '../shared/ludo.js';
import * as KB from '../shared/korb.js';

const int = (v, max) => Number.isInteger(v) && Math.abs(v) <= max;

export class Vier {
  static modes = VIER_MODES; static min = 2; static max = 2;
  constructor(o) {
    Object.assign(this, o);
    this.m = VIER_MODES[this.mode];
    this.board = newBoard(this.m);
    this.turn = this.first % 2;
    this.last = null;
    this.jokers = this.m.joker ? [1, 1] : [0, 0];
    this.next(true);
  }
  next(keep) {
    if (!keep) this.turn = 1 - this.turn;
    clearTimeout(this.timer); clearTimeout(this.botTimer);
    this.arm(this.m.secs * 1000);
    if (this.turn === this.bot) this.botTimer = setTimeout(() => this.play(this.bot, botMove(this.board, this.m, this.bot, this.m.cols > 7 ? 4 : 5)), 900);
  }
  arm(ms) {
    this.deadline = Date.now() + ms;
    // Zeit abgelaufen: es fällt ein zufälliger Stein, die Partie läuft weiter.
    this.timer = setTimeout(() => {
      const free = [...Array(this.m.cols).keys()].filter((c) => dropRow(this.board, this.m, c) >= 0);
      this.play(this.turn, free[Math.floor(Math.random() * free.length)], true);
    }, ms + 400);
  }
  pause() { this.left = Math.max(2000, this.deadline - Date.now()); clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { this.paused = false; this.arm(this.left); }
  input(p, d) { if (d.k === 'drop') this.play(p, d.c); else if (d.k === 'pull') this.pull(p, d.c); }
  pull(p, c) {
    if (this.over || this.paused || p !== this.turn || !this.jokers[p] || !canPull(this.board, this.m, c, p)) return;
    this.jokers[p] = 0;
    this.last = null;
    const [a, b] = pullOut(this.board, this.m, c);
    if (a || b) { // vervollständigt der Zug beide Reihen, ist es unentschieden
      this.stop();
      this.emit({ k: 'pull', p, c, board: this.board, jokers: this.jokers, turn: -1, deadline: 0, line: [...(a || []), ...(b || [])] });
      this.finish({ winners: a && b ? [0, 1] : [a ? 0 : 1], reason: `${this.m.need} in Reihe` });
      return;
    }
    this.next();
    this.emit({ k: 'pull', p, c, board: this.board, jokers: this.jokers, turn: this.turn, deadline: this.deadline });
  }
  play(p, c, auto = false) {
    if (this.over || this.paused || p !== this.turn) return;
    const r = dropRow(this.board, this.m, c);
    if (r < 0) return;
    this.board[r * this.m.cols + c] = p;
    this.last = [c, r];
    const line = winLine(this.board, this.m, c, r);
    if (line || isFull(this.board)) {
      this.stop();
      this.emit({ k: 'drop', p, c, r, auto, turn: -1, deadline: 0, line });
      this.finish({ winners: line ? [p] : [0, 1], reason: line ? `${this.m.need} in Reihe` : 'Brett voll' });
      return;
    }
    this.next();
    this.emit({ k: 'drop', p, c, r, auto, turn: this.turn, deadline: this.deadline });
  }
  forfeit(p) { this.stop(); this.finish({ winners: [1 - p], reason: 'aufgegeben' }); }
  snap() { return { board: this.board, turn: this.turn, deadline: this.deadline, last: this.last, jokers: this.jokers }; }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.botTimer); }
}

// Minigolf: reihum ein Schlag. Fremde Bälle darf man wegschießen. Locht einer ein, dürfen alle, die in dieser Runde noch nicht dran waren, nachziehen; erst dann ist das Loch vorbei.
// Punkte pro Loch: als Einziger drin 3, sonst der Erste 2 und alle danach 1, wer nicht trifft 0. Allein zählen die Schläge.
export class Golf {
  static zuletzt = []; static modes = G.GOLF_MODES; static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    // Zufällige Bahnen ohne Wiederholung; was zuletzt dran war, kommt erst wieder, wenn die anderen durch sind
    const m = G.GOLF_MODES[this.mode], alt = Golf.zuletzt, all = G.LEVELS.map((_, i) => i).map((i) => [alt.indexOf(i) + Math.random(), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
    this.holes = all.slice(0, m.holes); Golf.zuletzt = [...alt.filter((i) => !this.holes.includes(i)), ...this.holes].slice(-10);
    this.scores = Array.from({ length: this.n }, () => []);
    this.pts = Array(this.n).fill(0);
    this.out = Array(this.n).fill(false);
    this.hi = -1;
    this.nextHole(true);
  }
  get level() { return G.LEVELS[this.holes[this.hi]]; }
  nextHole(silent) {
    this.hi++; this.adv = null;
    const [x, y] = this.level.tee;
    this.start = Date.now();
    this.rein = []; this.runde = 1; // wer schon drin ist, der Reihe nach; eine Runde = jeder ein Schlag
    this.balls = this.out.map((out) => ({ x, y, on: false, strokes: 0, dran: 0, done: out, sunk: false }));
    this.turn = (this.first + this.hi - 1 + this.n * 2) % this.n;
    this.next(1500);
    if (!silent) this.emit({ k: 'hole', s: this.snap() });
  }
  // Nächster in der Reihe; wait = so lange rollt es noch
  next(wait = 0) {
    for (;;) {
      for (let k = 1; k <= this.n; k++) { const q = (this.turn + k) % this.n, b = this.balls[q]; if (!b.done && b.dran < this.runde) { this.turn = q; this.arm(G.TURN_SECS * 1000, wait); return; } }
      if (this.rein.length || this.balls.every((b) => b.done)) break; // alle gleich oft dran gewesen
      this.runde++;
    }
    this.turn = -1; this.deadline = 0; clearTimeout(this.timer);
    this.balls.forEach((b, i) => this.scores[i].push(this.out[i] ? this.level.max : b.strokes));
    const da = this.rein.filter((i) => !this.out[i]); this.plus = Array(this.n).fill(0);
    da.forEach((i, k) => { this.plus[i] = da.length === 1 ? 3 : k ? 1 : 2; this.pts[i] += this.plus[i]; });
    this.adv = setTimeout(() => this.card(), wait + 700);
  }
  card() {
    this.emit({ k: 'card', hi: this.hi, scores: this.scores, pts: this.pts, plus: this.plus });
    this.adv = setTimeout(() => (this.hi + 1 < this.holes.length ? this.nextHole() : this.end()), 3800);
  }
  arm(ms, wait = 0) {
    clearTimeout(this.timer);
    this.busy = Date.now() + wait; this.deadline = this.busy + ms;
    this.timer = setTimeout(() => this.skip(), wait + ms + 500);
  }
  skip() { // Zeit um: kostet einen Schlag
    if (this.over || this.paused || this.turn < 0) return;
    const p = this.turn, b = this.balls[p];
    b.strokes++; b.dran++; b.done = b.strokes >= this.level.max;
    this.next();
    this.emit({ k: 'skip', p, ...this.state() });
  }
  input(p, d) {
    if (d.k !== 'shot' || this.over || this.paused || this.adv || p !== this.turn) return;
    const now = Date.now();
    if (now < this.busy - 250 || !int(d.vx, G.VMAX) || !int(d.vy, G.VMAX) || d.vx * d.vx + d.vy * d.vy > (G.VMAX + 2) ** 2 || (!d.vx && !d.vy)) return;
    let tick = Math.floor((now - this.start) * G.TICKS_PER_MS);
    if (int(d.tick, 1e7) && Math.abs(d.tick - tick) < 300) tick = Math.max(0, d.tick);
    const from = this.balls.map(({ x, y, on, done }) => ({ x, y, on, done })), r = G.runWorld(this.level, from, p, d.vx, d.vy, tick), me = this.balls[p];
    r.balls.forEach((q, i) => { if (!q) return; const b = this.balls[i]; b.x = q.x; b.y = q.y; b.on = q.on; if (q.sunk) b.sunk = b.done = true; });
    me.strokes = Math.min(this.level.max, me.strokes + (r.balls[p].water ? 2 : 1));
    me.dran++; if (me.strokes >= this.level.max) me.done = true;
    const sunk = r.balls.map((q, i) => (q?.sunk ? i : -1)).filter((i) => i >= 0);
    this.rein.push(...sunk.sort((a, b) => (b === p) - (a === p))); // auch wer hineingeschossen wird, hat eingelocht
    const ids = (k) => r.balls.map((q, i) => (q?.[k] ? i : -1)).filter((i) => i >= 0);
    this.next(r.n / G.TICKS_PER_MS + 150);
    this.emit({ k: 'shot', p, vx: d.vx, vy: d.vy, tick, from, n: r.n, water: ids('water'), home: ids('home'), ...this.state() });
  }
  end() {
    if (this.over) return;
    const t = this.scores.map((s) => s.reduce((a, b) => a + b, 0)), live = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    const top = Math.max(...live.map((i) => this.pts[i])), w = live.filter((i) => this.pts[i] === top);
    this.stop();
    this.finish({ winners: w, scores: this.n > 1 ? this.pts : t, reason: w.length > 1 ? 'gleich viele Punkte' : 'meiste Punkte' });
  }
  forfeit(p) {
    this.out[p] = true;
    const left = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (left.length <= 1) { this.stop(); this.finish({ winners: left, reason: 'aufgegeben' }); return; }
    const b = this.balls[p]; b.done = true; b.on = false;
    if (this.turn === p) this.next();
    this.emit({ k: 'out', p, ...this.state() });
  }
  state() { return { balls: this.balls.map((b) => ({ ...b })), rein: [...this.rein], turn: this.turn, deadline: this.deadline }; }
  snap() { return { holes: this.holes, hi: this.hi, start: this.start, scores: this.scores, pts: this.pts, out: this.out, ...this.state() }; }
  pause() { if (this.over || this.adv) return; this.left = Math.max(4000, this.deadline - Date.now()); clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; if (this.turn >= 0 && !this.adv) this.arm(this.left); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.adv); }
}

export class Kicker {
  static modes = K.KICKER_MODES; static clean = K.cleanForm; static min = 2; static max = 2;
  constructor(o) {
    Object.assign(this, o);
    this.m = K.KICKER_MODES[this.mode];
    this.score = [0, 0]; this.shots = 0; const any = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
    this.forms = [0, 1].map((p) => (p === this.bot ? [any(K.ATTACK), any(K.DEFENSE)] : K.cleanForm(this.picks?.[p])?.slice(0, 2) || K.FORM0)); this.teams = K.teams([0, 1].map((p) => K.cleanForm(this.picks?.[p]))); // je Seite: Angriff, Abwehr. Bleibt das ganze Spiel.
    this.turn = this.first % 2;
    this.kickoff();
    this.arm(this.m.secs * 1000 + 2000);
  }
  kickoff() { this.pos = K.kickoff(this.forms.map((f, p) => f[p === this.turn ? 0 : 1]), this.m.balls); this.newTurn(); }
  newTurn() { this.passes = this.m.passes; this.hold = null; }
  // wait: so lange rollt es auf den Handys noch
  arm(ms, wait = 0) {
    clearTimeout(this.timer); clearTimeout(this.botTimer);
    this.busy = Date.now() + wait;
    this.deadline = this.busy + ms;
    this.timer = setTimeout(() => this.skip(), wait + ms + 500);
    if (this.turn === this.bot) this.botTimer = setTimeout(() => { const s = K.botShot(this.pos, this.bot, { pass: this.passes > 0, hold: this.hold }); this.shoot(this.bot, s.i, s.vx, s.vy); }, wait + 900);
  }
  get golden() { return this.shots >= this.m.shots; }
  skip() {
    if (this.over || this.paused) return;
    this.shots++;
    if (this.decide()) { this.emit({ k: 'skip', ...this.state() }); return; }
    this.turn = 1 - this.turn; this.newTurn(); this.arm(this.m.secs * 1000);
    this.emit({ k: 'skip', ...this.state() });
  }
  input(p, d) {
    if (this.over || this.paused) return;
    if (d.k === 'shot') this.shoot(p, d.i, d.vx, d.vy);
  }
  shoot(p, i, vx, vy) {
    if (this.over || this.paused || p !== this.turn || Date.now() < this.busy - 250) return;
    if (!Number.isInteger(i) || i < p * 5 || i > p * 5 + 4 || !int(vx, K.MAX_V) || !int(vy, K.MAX_V) || vx * vx + vy * vy > (K.MAX_V + 2) ** 2) return;
    const from = this.pos, opt = { pass: this.passes > 0, hold: this.hold }, r = K.run(from, i, vx, vy, opt);
    if (r.stuck) { this.pos = r.pos; this.passes--; this.hold = r.stuck; } // angespielt: gleiche Seite noch mal
    else {
      this.shots++;
      if (r.goal >= 0) { this.score[r.goal]++; this.turn = 1 - r.goal; this.kickoff(); } else { this.turn = 1 - p; this.pos = r.pos; this.newTurn(); }
    }
    const ms = r.ticks * K.DT * 1000 + (r.goal >= 0 ? 1500 : r.stuck ? 450 : 150);
    if (!this.decide(ms)) this.arm(this.m.secs * 1000, ms);
    this.emit({ k: 'shot', p, i, vx, vy, from, opt, goal: r.goal, ...this.state() });
  }
  decide(ms = 0) {
    const [a, b] = this.score, top = Math.max(a, b);
    if (top < this.m.goals && !(this.golden && a !== b) && this.shots < this.m.shots + K.EXTRA) return false;
    this.stop(); this.turn = -1; this.deadline = 0;
    this.res = { winners: a === b ? [0, 1] : [a > b ? 0 : 1], scores: [a, b], reason: top >= this.m.goals ? `${this.m.goals} Tore` : a === b ? 'kein Golden Goal' : 'alle Züge gespielt' };
    this.endTimer = setTimeout(() => this.done(), ms);
    return true;
  }
  done() { clearTimeout(this.endTimer); const r = this.res; this.res = null; if (r) this.finish(r); }
  state() { return { teams: this.teams, pos: this.pos, turn: this.turn, deadline: this.deadline, score: this.score, left: this.m.shots - this.shots, hold: this.hold, passes: this.passes }; }
  pause() { if (this.over) return; this.left = Math.max(3000, this.deadline - Date.now()); clearTimeout(this.timer); clearTimeout(this.botTimer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over) return; this.paused = false; this.arm(this.left); }
  forfeit(p) { if (this.res) { this.done(); return; } if (this.over) return; this.stop(); this.finish({ winners: [1 - p], scores: [...this.score], reason: 'aufgegeben' }); }
  snap() { return { ...this.state(), goals: this.m.goals }; }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.botTimer); clearTimeout(this.endTimer); }
}

// Bowling und Kugelrampe: reihum wie im echten Leben. Einer spielt seinen Zug zu Ende, die anderen sehen jeden Wurf live. Die höchste Punktzahl gewinnt.
class Lanes {
  static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    this.p = Array.from({ length: this.n }, () => ({ ...this.fresh(), total: 0, done: false, out: false }));
    this.turn = this.first % this.n; this.busy = 0; this.arm(this.n > 1 ? 2000 : 0); // Platz für die Begrüßung
  }
  // Wartezeit für den Wurf, der gerade noch zu sehen ist, dann läuft die Uhr
  arm(ms) {
    clearTimeout(this.timer); this.busy = Date.now() + ms; const secs = this.n > 1 ? 25 : 180;
    this.deadline = this.n > 1 ? this.busy + secs * 1000 : 0; this.timer = setTimeout(() => this.werfen(this.turn, this.zufall(), true), ms + secs * 1000 + 500); // Zeit um: Die Kugel rollt von allein los
  }
  input(i, d) {
    if (this.over || this.paused || i !== this.turn) return;
    if (d.k === 'schieb' && this.n > 1 && Number.isInteger(d.x) && d.x >= 0 && d.x <= 200) { this.emit({ k: 'schieb', p: i, x: d.x }, true); return; }
    if (d.k === 'roll' && Date.now() >= this.busy - 250 && this.valid(d)) this.werfen(i, d);
  }
  werfen(i, d, auto = false) {
    if (this.over || this.paused || i !== this.turn) return;
    const x = this.p[i], { roll, ms, zug } = this.roll(x, d);
    if (x.done || zug) this.turn = this.wer(i);
    if (this.turn < 0) this.schluss(ms); else this.arm(ms);
    this.emit({ k: 'roll', p: i, d: roll, s: this.one(x), auto, turn: this.turn, deadline: this.deadline });
  }
  wer(i) { for (let k = 1; k <= this.n; k++) { const q = (i + k) % this.n; if (!this.p[q].done && !this.p[q].out) return q; } return -1; }
  schluss(ms) { clearTimeout(this.timer); this.deadline = 0; this.fin = setTimeout(() => this.end('meiste Punkte'), ms + 1500); }
  end(reason) {
    if (this.over) return;
    this.stop();
    const live = this.p.map((x, i) => (x.out ? -1 : i)).filter((i) => i >= 0), best = Math.max(...live.map((i) => this.p[i].total));
    this.finish({ winners: live.filter((i) => live.length === 1 || this.p[i].total === best), scores: this.p.map((x) => x.total), reason });
  }
  forfeit(i) {
    if (this.over) return;
    this.p[i].out = this.p[i].done = true;
    if (this.p.filter((x) => !x.out).length <= 1) { this.end('aufgegeben'); return; }
    if (i === this.turn) { this.paused = false; this.turn = this.wer(i); if (this.turn < 0) this.schluss(0); else this.arm(600); }
    this.emit({ k: 'out', p: i, turn: this.turn, deadline: this.deadline });
  }
  pause() { if (this.over || this.turn < 0) return; this.left = Math.max(4000, this.deadline - Date.now()); clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.arm(0); if (this.n > 1) { clearTimeout(this.timer); this.deadline = Date.now() + this.left; this.timer = setTimeout(() => this.werfen(this.turn, this.zufall(), true), this.left + 500); } this.emit({ k: 'zug', turn: this.turn, deadline: this.deadline }); }
  snap() { return { turn: this.turn, deadline: this.deadline, p: this.p.map((x) => this.one(x)) }; }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.fin); }
}
export class Bowling extends Lanes {
  static modes = B.BOWL_MODES;
  get frames() { return B.BOWL_MODES[this.mode].frames; }
  zufall() { return { x: 100, a: Math.round((Math.random() - 0.5) * 90), v: 520, s: 0 }; }
  fresh() { return { rolls: [], standing: Array(10).fill(true) }; }
  valid(d) { return B.validRoll(d); }
  roll(x, { x: px, a, v, s, q }) {
    const d = { x: px, a, v, s, ...(q && { q }) }, before = x.standing, r = B.runRoll(d, before);
    const count = (st) => st.filter(Boolean).length, down = count(before) - count(r.standing);
    const voll = () => B.scoreCard(x.rolls, this.frames).frames.filter((f) => f.complete).length, alt = voll(); x.rolls.push(down);
    x.standing = B.needsRack(x.rolls, this.frames) ? Array(10).fill(true) : r.standing;
    const c = B.scoreCard(x.rolls, this.frames);
    x.total = c.total; x.done = c.done;
    return { roll: { ...d, before, down, n: r.n }, ms: (r.n / 240) * 1000 + 1300, zug: voll() > alt }; // Frame fertig: der Nächste ist dran
  }
  one({ rolls, standing, total, done, out }) { return { rolls, standing, total, done, out }; }
}
export class Rampe extends Lanes {
  static modes = R.RAMPE_MODES;
  seed = Math.floor(Math.random() * 1000);
  get balls() { return R.RAMPE_MODES[this.mode].balls; }
  zufall() { return { a: Math.round((Math.random() - 0.5) * 700), p: 250 + Math.floor(Math.random() * 400) }; }
  fresh() { return { pts: [], mi: [0, 0] }; }
  valid(d) { return R.validThrow(d); }
  roll(x, { a, p }) {
    const bon = R.RAMPE_MODES[this.mode].multi ? R.bonuses(this.seed, x.mi, x.pts.length) : [], l = R.land({ a, p }, bon);
    if (l.slot >= 0) x.mi[l.slot]++;
    x.pts.push(l.pts); x.total += l.pts; x.done = x.pts.length >= this.balls;
    return { roll: { a, p, bon, pts: l.pts }, ms: R.throwMs(l), zug: x.pts.length % R.ZUG === 0 };
  }
  one({ pts, total, done, out, mi }) { return { pts, total, done, out, mi }; }
  snap() { return { ...super.snap(), seed: this.seed }; }
}

// Basketball: reihum, jeder Zug dauert 24 Sekunden, jeder Korb zählt einen Punkt, ein Swish zwei.
export class Korb {
  static modes = KB.KORB_MODES; static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    this.runden = KB.KORB_MODES[this.mode].runden; this.pts = Array(this.n).fill(0); this.out = Array(this.n).fill(false);
    this.nr = -1; this.next(4300); // Platz für die Begrüßung
  }
  get runde() { return Math.min(this.runden - 1, Math.floor(this.nr / this.n)); }
  next(vor = 3000) {
    do this.nr++; while (this.nr < this.runden * this.n && this.out[(this.first + this.nr) % this.n]);
    clearTimeout(this.timer);
    if (this.nr >= this.runden * this.n) { this.turn = -1; this.deadline = 0; this.start = 0; this.end(); return; }
    this.turn = (this.first + this.nr) % this.n; this.letzter = -1e6; this.klar = 0; this.start = Date.now() + vor; this.arm();
  }
  arm() { this.deadline = this.start + KB.SEK * 1000; this.timer = setTimeout(() => this.schluss(), this.deadline - Date.now() + 700); }
  // Zeit um: Bälle in der Luft zählen noch, dann ist der Nächste dran
  schluss() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.next(); this.emit({ k: 'zug', ...this.state() }); }, Math.max(500, this.klar - Date.now() + 700)); }
  input(p, d) {
    if (d.k !== 'wurf' || this.over || this.paused || p !== this.turn || !KB.validWurf(d)) return;
    const jetzt = (Date.now() - this.start) * KB.TICKS; // Wurfzeit muss zur Serveruhr passen; etwas Netzverzögerung ist erlaubt
    if (d.t < 0 || d.t > KB.SEK * 1000 * KB.TICKS || d.t > jetzt + 100 || d.t < jetzt - 480 || d.t < this.letzter + KB.WARTE) return;
    const w = { a: d.a, p: d.p, t: d.t }, r = KB.wurf(w, this.runde); this.letzter = d.t; this.pts[p] += r.pt;
    this.klar = this.start + (d.t + r.n) / KB.TICKS;
    this.emit({ k: 'wurf', p, d: w });
  }
  end(reason = 'meiste Punkte') {
    if (this.over) return;
    this.stop();
    const live = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0), best = Math.max(...live.map((i) => this.pts[i]));
    this.fin = setTimeout(() => this.finish({ winners: live.filter((i) => live.length === 1 || this.pts[i] === best), scores: this.pts, reason }), reason === 'aufgegeben' ? 0 : 900);
  }
  forfeit(p) {
    if (this.over) return;
    this.out[p] = true;
    if (this.out.filter((o) => !o).length <= 1) { this.end('aufgegeben'); return; }
    this.emit({ k: 'out', p });
    if (p === this.turn) { this.paused = false; this.next(); this.emit({ k: 'zug', ...this.state() }); }
  }
  state() { return { pts: [...this.pts], out: [...this.out], turn: this.turn, runde: this.runde, start: this.start, deadline: this.deadline }; }
  snap() { return this.state(); }
  pause() { if (this.over) return; this.lief = Date.now() - this.start; clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.start = Date.now() + 1500 - this.lief; this.letzter = -1e6; this.klar = 0; this.arm(); this.emit({ k: 'zug', ...this.state() }); }
  stop() { this.over = true; clearTimeout(this.timer); }
}

export class Blech {
  static modes = S.BLECH_MODES; static min = 2; static max = 4;
  constructor(o) {
    Object.assign(this, o);
    this.wins = S.BLECH_MODES[this.mode].wins;
    this.rnd ||= Math.random; this.maps = S.MAPS.map((_, i) => i).sort(() => this.rnd() - 0.5); // Felder in zufälliger Reihenfolge
    this.kinds = Array.from({ length: this.n }, (_, i) => (i === this.bot ? Math.floor(this.rnd() * S.BOTS.length) : i));
    this.out = Array(this.n).fill(false);
    this.score = Array(this.n).fill(0);
    this.round = 0;
    this.st = this.board();
    this.plan(0, 12000); // Zeit für die Roboterwahl
  }
  board() { return S.newRound(this.kinds, this.out.map((x) => !x), this.maps[this.round % this.maps.length]); }
  get pick() { return this.round === 0 && this.st.turn === 0; }
  plan(wait = 0, extra = 0) { this.acts = Array(this.n).fill(null); this.done = this.st.b.map((b, i) => !b.up || i === this.bot); this.arm(S.PLAN * 1000 + extra, wait); }
  arm(ms, wait = 0) { clearTimeout(this.timer); this.busy = Date.now() + wait; this.deadline = this.busy + ms; this.timer = setTimeout(() => this.fight(), wait + ms + 500); }
  input(p, d) {
    if (this.over || this.paused || this.done[p] || Date.now() < this.busy - 250) return;
    if (d.k === 'pick' && this.pick && Number.isInteger(d.b) && d.b >= 0 && d.b < S.BOTS.length) {
      this.kinds[p] = d.b; this.st = this.board(); this.emit({ k: 'pick', st: this.st });
    } else if (d.k === 'act' && S.validAct(d, this.st.b[p])) {
      this.acts[p] = { a: d.a, x: d.x, y: d.y }; this.done[p] = true;
      if (this.done.every(Boolean)) this.fight(); else this.emit({ k: 'ready', done: this.done }); // was geplant ist, bleibt geheim
    }
  }
  fight() {
    if (this.over || this.paused) return;
    if (this.bot >= 0 && this.st.b[this.bot].up) this.acts[this.bot] = S.botAct(this.st, this.bot);
    const from = this.st, acts = this.acts, r = S.runFight(from, acts);
    let ms = r.n * S.DT * 1000 + 400, win = null; // win = Liste der Rundensieger
    this.st = S.spawn(r.st, this.rnd);
    if (r.live <= 1) {
      win = r.win; ms += 1900;
      for (const p of win) this.score[p]++; // alle zugleich raus: jeder bekommt den Punkt
      this.round++;
      const live = this.score.map((_, i) => i).filter((i) => !this.out[i]), best = Math.max(...live.map((i) => this.score[i]));
      if (best >= this.wins || this.round >= 15) {
        this.stop(); this.res = { winners: live.filter((i) => this.score[i] === best), scores: this.score, reason: best === 1 ? '1 Runde gewonnen' : `${best} Runden gewonnen` };
        this.endTimer = setTimeout(() => this.finishNow(), ms);
        this.done = this.done.map(() => true); this.deadline = 0;
        this.emit({ k: 'fight', from, acts, win, ...this.state() });
        return;
      }
      this.st = this.board();
    }
    this.plan(ms);
    this.emit({ k: 'fight', from, acts, win, ...this.state() });
  }
  finishNow() { clearTimeout(this.endTimer); const r = this.res; this.res = null; if (r) this.finish(r); }
  state() { return { st: this.st, round: this.round, score: this.score, done: this.done, deadline: this.deadline, pick: this.pick }; }
  snap() { return { ...this.state(), wins: this.wins }; }
  pause() { if (this.over) return; this.left = Math.max(4000, this.deadline - Date.now()); clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.arm(this.left); }
  forfeit(p) {
    if (this.res) { this.finishNow(); return; }
    if (this.over) return;
    this.out[p] = true; this.st = { ...this.st, b: this.st.b.map((b, i) => (i === p ? { ...b, up: false, hp: 0 } : b)) }; this.acts[p] = null; this.done[p] = true;
    const left = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (left.length <= 1) { this.stop(); this.finish({ winners: left, scores: this.score, reason: 'aufgegeben' }); return; }
    this.emit({ k: 'out', p, ...this.state() });
    if (this.done.every(Boolean) || this.st.b.filter((b) => b.up).length <= 1) this.fight();
  }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.endTimer); }
}

// Gemeinsames für Zugspiele zu zweit: Uhr mit Pause, Aufgeben.
class Duel {
  static min = 2; static max = 2;
  constructor(o) { Object.assign(this, o); this.turn = this.first % 2; }
  arm(ms, wait = 0) {
    clearTimeout(this.timer); clearTimeout(this.botTimer);
    this.busy = Date.now() + wait; this.deadline = this.busy + ms;
    this.timer = setTimeout(() => this.late(), wait + ms + 500);
    if (this.turn === this.bot) this.botTimer = setTimeout(() => this.botMove(), wait + 900);
  }
  ok(p) { return !this.over && !this.paused && p === this.turn && Date.now() >= this.busy - 250; }
  pause() { if (this.over) return; this.left = Math.max(3000, this.deadline - Date.now()); clearTimeout(this.timer); clearTimeout(this.botTimer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.arm(this.left); }
  forfeit(p) { if (this.res) { this.done(); return; } if (this.over) return; this.stop(); this.finish({ winners: [1 - p], reason: 'aufgegeben' }); }
  close(res, ms) { this.stop(); this.turn = -1; this.deadline = 0; this.res = res; this.endTimer = setTimeout(() => this.done(), ms); }
  done() { clearTimeout(this.endTimer); const r = this.res; this.res = null; if (r) this.finish(r); }
  snap() { return this.state(); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.botTimer); clearTimeout(this.endTimer); }
}
export class Reversi extends Duel {
  static modes = V.REVERSI_MODES;
  constructor(o) { super(o); this.board = V.newField(); this.secs = V.REVERSI_MODES[this.mode].secs; this.last = null; this.black = this.turn; // Schwarz fängt an
    this.arm(this.secs * 1000); }
  botMove() { this.play(this.bot, V.reversiBot(this.board, this.bot)); }
  late() { const m = V.moves(this.board, this.turn); this.play(this.turn, m[Math.floor(Math.random() * m.length)]); } // Zeit um: zufälliger Zug
  input(p, d) { if (d.k === 'put' && this.ok(p)) this.play(p, d.i); }
  play(p, i) {
    if (this.over || this.paused || !V.flips(this.board, p, i).length) return;
    const flips = V.put(this.board, p, i);
    this.last = i; this.passed = false;
    if (V.moves(this.board, 1 - p).length) this.turn = 1 - p; else if (V.moves(this.board, p).length) this.passed = true;
    else { const [a, b] = V.count(this.board); this.close({ winners: a === b ? [0, 1] : [a > b ? 0 : 1], scores: [a, b], reason: 'meiste Steine' }, 1600); }
    if (!this.over) this.arm(this.secs * 1000, 500);
    this.emit({ k: 'put', p, i, flips, ...this.state() });
  }
  state() { return { board: this.board, turn: this.turn, deadline: this.deadline, last: this.last, passed: !!this.passed, black: this.black }; }
}
export class Becher extends Duel {
  static modes = C.BECHER_MODES;
  constructor(o) { super(o); this.total = C.BECHER_MODES[this.mode].cups; this.cups = [C.rack(this.total), C.rack(this.total)]; this.balls = C.BALLS; this.hits = 0; this.turns = 0; this.volle = [0, 0]; this.rounds = C.BECHER_MODES[this.mode].rounds || 0; this.arm(25000); }
  botMove() { this.throw(this.bot, C.tossBot(this.cups[1 - this.bot])); }
  late() { if (this.over || this.paused) return; this.balls = 1; this.after(0); this.emit({ k: 'skip', ...this.state() }); }
  input(p, d) { if (d.k === 'toss' && this.ok(p) && C.validToss(d)) this.throw(p, { a: d.a, p: d.p }); }
  throw(p, d) {
    if (this.over || this.paused || p !== this.turn) return;
    const from = this.cups[1 - p], l = C.toss(from, d), { ms } = l;
    if (l.hit >= 0) { this.cups[1 - p] = from.filter((_, i) => i !== l.hit); this.hits++; }
    if (!this.cups[1 - p].length) this.close({ winners: [p], scores: this.score(), reason: 'alle Becher getroffen' }, ms + 500); else this.after(ms);
    this.emit({ k: 'toss', p, d, from, ...this.state() });
  }
  after(ms) {
    this.again = false;
    if (--this.balls <= 0) { // beide getroffen: gleich noch mal
      const foe = 1 - this.turn; // getroffene Becher bleiben weg, die übrigen stehen, wo sie standen
      if (this.hits === C.BALLS) this.again = true; else { this.volle[this.turn]++; this.turn = foe; }
      this.balls = C.BALLS; this.hits = 0;
      const [a, b] = this.score(), voll = this.rounds && !this.again && this.volle[0] === this.volle[1] && this.volle[0] >= this.rounds && a !== b; // bei Gleichstand gibt es Zusatzrunden
      if (++this.turns >= C.TURNS || voll) { this.close({ winners: a === b ? [0, 1] : [a > b ? 0 : 1], scores: [a, b], reason: 'meiste Treffer' }, ms + 500); return; }
    }
    this.arm(25000, ms);
  }
  score() { return [this.total - this.cups[1].length, this.total - this.cups[0].length]; }
  state() { return { cups: this.cups, total: this.total, turn: this.turn, balls: this.balls, again: !!this.again, round: Math.min(...this.volle) + 1, rounds: this.rounds, deadline: this.deadline }; }
}

// Zufall aus dem Betriebssystem, ohne schiefe Verteilung
const dice = () => { const a = new Uint8Array(1); do crypto.getRandomValues(a); while (a[0] > 251); return 1 + (a[0] % 6); };
export class Ludo {
  static modes = L.LUDO_MODES; static min = 2; static max = 4; static bots = 3;
  constructor(o) {
    Object.assign(this, o);
    this.m = L.LUDO_MODES[this.mode]; this.bots ||= []; this.dice ||= dice;
    this.pos = L.newPos(this.n); this.out = Array(this.n).fill(false);
    this.turn = this.first % this.n; this.fresh(); this.plan(600);
  }
  fresh() { this.sixes = 0; this.tries = 0; this.r = 0; this.opts = []; }
  next() { do this.turn = (this.turn + 1) % this.n; while (this.out[this.turn] && !this.m.team); this.fresh(); }
  auto() { return this.bots.includes(this.turn) || this.out[this.turn]; } // im Doppel spielt für Ausgestiegene der Computer weiter
  plan(wait = 0) {
    clearTimeout(this.timer);
    this.busy = Date.now() + wait; this.deadline = this.busy + 20000;
    this.timer = setTimeout(() => this.act(), wait + (this.auto() ? 550 : this.opts.length === 1 ? 150 : 20500));
  }
  act() { if (this.over || this.paused) return; if (!this.r) this.roll(); else this.move(L.ludoBot(this.m, this.pos, this.turn, this.opts)); }
  input(p, d) {
    if (this.over || this.paused || p !== this.turn || this.out[p] || Date.now() < this.busy - 250) return;
    if (d.k === 'roll' && !this.r) this.roll();
    else if (d.k === 'move' && this.r) { const s = this.opts.find((q) => q.o === d.o && (q.i === d.i || (Number.isInteger(d.i) && this.pos[q.o][d.i] === q.from))); if (s) this.move(s); }
  }
  roll() {
    const p = this.turn, r = this.dice();
    this.sixes = r === 6 ? this.sixes + 1 : 0;
    const lost = this.sixes === 3, opts = lost ? [] : L.options(this.m, this.pos, p, r);
    const again = !opts.length && !lost && r !== 6 && L.stuckHome(this.pos, p) && ++this.tries < L.TRIES; // alle im Häuschen: bis zu drei Versuche
    if (opts.length) { this.r = r; this.opts = opts; } else if ((r === 6 && !lost) || again) { this.r = 0; this.opts = []; } else this.next(); // auch ohne Zug bringt die 6 einen neuen Wurf
    this.plan(L.ROLL_MS + (opts.length ? 0 : again ? 300 : 650));
    this.emit({ k: 'roll', p, n: r, lost, again, none: !opts.length, ...this.state() });
  }
  move(s) {
    const p = this.turn, r = this.r, ms = L.moveMs(s);
    this.pos = L.apply(this.pos, s);
    if (L.teamHome(this.m, this.pos, s.o) >= this.m.need) this.win(s.o, `${this.m.need} Figuren im Ziel`, ms + 900);
    else { if (r === 6 || s.hit.length || s.to === L.GOAL) { this.r = 0; this.opts = []; } else this.next(); this.plan(ms); }
    this.emit({ k: 'move', p, s, ...this.state() });
  }
  win(o, reason, ms) {
    this.stop(); this.turn = -1; this.deadline = 0; this.opts = []; this.r = 0;
    this.res = { winners: [o, L.mate(this.m, o)].filter((q) => q >= 0 && !this.out[q]).sort(), scores: this.pos.map((_, q) => L.home(this.pos, q)), reason };
    this.endTimer = setTimeout(() => this.done(), ms);
  }
  done() { clearTimeout(this.endTimer); const r = this.res; this.res = null; if (r) this.finish(r); }
  forfeit(p) {
    if (this.res) { this.done(); return; }
    if (this.over) return;
    this.out[p] = true;
    const live = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (this.m.team ? live.every((q) => q % 2 !== p % 2) : live.length <= 1) { this.stop(); this.finish({ winners: live, scores: this.pos.map((_, q) => L.home(this.pos, q)), reason: 'aufgegeben' }); return; }
    if (!this.m.team) this.pos[p] = [-1, -1, -1, -1];
    if (this.turn === p) { if (!this.m.team) this.next(); this.plan(300); }
    else if (this.r) this.opts = L.options(this.m, this.pos, this.turn, this.r);
    this.emit({ k: 'out', p, ...this.state() });
  }
  state() { return { pos: this.pos, turn: this.turn, r: this.r, opts: this.opts, left: this.turn >= 0 && L.stuckHome(this.pos, this.turn) ? L.TRIES - this.tries : 0, deadline: this.deadline, out: this.out }; }
  snap() { return this.state(); }
  pause() { if (this.over) return; clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.plan(300); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.endTimer); }
}

// Wiehberg: ein Zug besteht aus Schritten, S.ph sagt, worauf gewartet wird.
export class Haus {
  static modes = H.HAUS_MODES; static min = 2; static max = 4; static bots = 3;
  constructor(o) {
    Object.assign(this, o);
    this.m = H.HAUS_MODES[this.mode]; this.bots ||= []; this.dice ||= dice; this.rnd ||= Math.random;
    const n = this.n, first = this.first % n;
    // Wer später dran ist, startet mit etwas mehr Geld
    this.S = { cash: Array.from({ length: n }, (_, p) => H.START_CASH + ((p - first + n) % n) * 100), at: Array(n).fill(0), own: H.BOARD.map(() => -1), h: H.BOARD.map(() => 0), jail: Array(n).fill(0), out: Array(n).fill(false), turn: first, ph: 'roll', round: 1, item: -1, bids: null, again: false };
    this.start = first; this.deck = []; this.busy = Date.now() + 700; this.wait('roll');
  }
  auto(p) { return this.bots.includes(p); }
  say(d) { const S = this.S; this.busy = Math.max(this.busy, Date.now()) + H.evMs(d); this.deadline = 0; this.emit({ ...d, ...this.state() }); this.check(S); }
  check(S) { if (this.over) return; const p = S.turn; for (const q of [p, ...S.cash.keys()]) if (!S.out[q] && H.net(S, q) >= this.m.goal) { this.win([q], `Vermögen ${H.usd(H.net(S, q))}`); return; } }
  wait(ph) { // auf die nächste Eingabe warten
    if (this.over) return;
    const S = this.S, w = Math.max(0, this.busy - Date.now()), all = ph === 'bids', bot = !all && this.auto(S.turn), t = { roll: 25, buy: 20, jail: 15, offer: 30, bids: 20, pick: 25, debt: 40 }[ph] * 1000;
    S.ph = ph; clearTimeout(this.timer); this.deadline = Date.now() + w + t;
    if (all) { clearTimeout(this.botT); this.botT = setTimeout(() => this.botBids(), w + 1100); }
    this.timer = setTimeout(() => this.act(), w + (bot ? 650 : t + 400));
    this.emit({ k: 'ph', ...this.state() });
  }
  botBids() { const S = this.S; if (this.over || this.paused || S.ph !== 'bids') return; for (const p of S.cash.keys()) if (this.auto(p) && S.ph === 'bids' && S.bids[p] === -2) this.bid(p, H.bot.bid(S, p, S.item)); }
  act() { // Computerzug oder Zeit abgelaufen; für Menschen wird nichts gekauft und nichts gebaut
    if (this.over || this.paused) return;
    const S = this.S, p = S.turn, b = this.auto(p);
    if (S.ph === 'roll') { const i = b ? H.bot.build(S, p) : -1; if (i >= 0) this.build(p, i); else this.roll(); }
    else if (S.ph === 'buy') this.buy(b && H.bot.buy(S, p, S.at[p]));
    else if (S.ph === 'jail') this.bail(b && S.cash[p] > 450);
    else if (S.ph === 'offer') this.offer(b ? H.bot.offer(S, p) : -1);
    else if (S.ph === 'bids') { for (const q of S.cash.keys()) if (S.ph === 'bids' && S.bids[q] === -2) this.bid(q, this.auto(q) ? H.bot.bid(S, q, S.item) : -1); }
    else if (S.ph === 'pick') this.pick(b ? H.bot.pick(S, p, S.item, S.bids) : -1);
    else if (S.ph === 'debt') this.sell(p, H.bot.sell(S, p));
  }
  input(p, d) {
    const S = this.S, i = d.i;
    if (this.over || this.paused || S.out[p] || Date.now() < this.busy - 250) return;
    if (d.k === 'bid') { if (S.ph === 'bids' && S.bids[p] === -2 && (i === -1 || (Number.isInteger(i) && S.own[i] === p && H.canSwap(S, i)))) this.bid(p, i); return; }
    if (p !== S.turn) return;
    if (d.k === 'roll' && S.ph === 'roll') this.roll();
    else if (d.k === 'buy' && S.ph === 'buy') this.buy(d.on === true);
    else if (d.k === 'bail' && S.ph === 'jail') this.bail(d.on === true);
    else if (d.k === 'offer' && S.ph === 'offer') { if (i === -1 || (Number.isInteger(i) && S.own[i] === p && H.canSwap(S, i))) this.offer(i); }
    else if (d.k === 'pick' && S.ph === 'pick') { if (i === -1 || (Number.isInteger(i) && S.bids[i] >= 0)) this.pick(i); }
    else if (d.k === 'build' && S.ph === 'roll' && Number.isInteger(i) && H.canBuild(S, p, i)) this.build(p, i);
    else if (d.k === 'sell' && (S.ph === 'roll' || S.ph === 'debt') && Number.isInteger(i) && H.sellPrice(S, p, i) > 0) this.sell(p, i);
  }
  roll() {
    const S = this.S, p = S.turn, r = this.dice(); S.again = r === 6;
    const pass = this.go(p, r); this.say({ k: 'roll', p, n: r, steps: r, pass }); if (!this.over) this.land();
  }
  go(p, steps) { const S = this.S, to = S.at[p] + steps, pass = to >= H.N; S.at[p] = (to + H.N) % H.N; if (pass) S.cash[p] += H.SALARY; return pass; }
  land(depth = 0) {
    const S = this.S, p = S.turn, i = S.at[p], f = H.BOARD[i], o = S.own[i];
    if (f.price && o < 0) { if (S.cash[p] >= f.price) { this.wait('buy'); return; } }
    else if (f.price && o !== p) { const c = H.rent(S, i); S.cash[p] -= c; S.cash[o] += c; this.say({ k: 'rent', p, to: o, i, c }); }
    else if (f.t === 'knast') { this.jail(p); return; }
    else if (f.t === 'tausch') { if (H.mine(S, p).some((k) => H.canSwap(S, k)) && S.own.some((q, k) => q >= 0 && q !== p && H.canSwap(S, k))) { this.wait('offer'); return; } }
    else if (f.t === 'karte' && depth < 3) { this.card(p, depth); return; }
    this.settle();
  }
  jail(p) { const S = this.S; S.at[p] = H.JAIL_AT; S.jail[p] = 3; S.again = false; this.say({ k: 'jail', p }); if (this.over) return; if (S.cash[p] >= H.BAIL) this.wait('jail'); else this.end(); }
  bail(yes) { const S = this.S, p = S.turn; if (yes) { S.jail[p] = 0; S.cash[p] -= H.BAIL; this.say({ k: 'cash', p, c: -H.BAIL }); } this.end(); }
  card(p, depth) {
    const S = this.S; if (!this.deck.length) { this.deck = H.CARDS.map((_, i) => i); for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; } }
    const c = this.deck.pop(), e = H.CARDS[c][2], live = [...S.cash.keys()].filter((q) => q !== p && !S.out[q]);
    let d = 0, steps = 0;
    if (e.cash) d = e.cash;
    if (e.tax) d = -Math.max(0, Math.round((S.cash[p] * e.tax) / 10) * 10);
    if (e.repair) d = -e.repair * S.own.reduce((a, o, i) => a + (o === p ? S.h[i] : 0), 0);
    if (e.each) { d = e.each * live.length; for (const q of live) S.cash[q] -= e.each; }
    S.cash[p] += d; this.say({ k: 'card', p, c, d }); if (this.over) return;
    if (e.jail) { this.jail(p); return; }
    if (e.step) steps = e.step;
    if (e.to !== undefined) steps = (e.to - S.at[p] + H.N) % H.N;
    if (e.free) { for (let k = 1; k < H.N && !steps; k++) { const i = (S.at[p] + k) % H.N; if (H.BOARD[i].price && S.own[i] < 0) steps = k; } }
    if (steps) { const pass = this.go(p, steps); this.say({ k: 'move', p, steps, pass }); if (this.over) return; this.land(depth + 1); return; }
    this.settle();
  }
  buy(yes) { const S = this.S, p = S.turn, i = S.at[p]; if (yes) { S.cash[p] -= H.BOARD[i].price; S.own[i] = p; this.say({ k: 'buy', p, i }); } this.settle(); }
  build(p, i) { const S = this.S; S.cash[p] -= H.BOARD[i].house; S.h[i]++; this.say({ k: 'build', p, i }); this.wait('roll'); }
  sell(p, i) {
    const S = this.S, c = H.sellPrice(S, p, i), ph = S.ph;
    S.cash[p] += c; if (S.h[i]) S.h[i]--; else S.own[i] = -1;
    this.say({ k: 'sell', p, i, c }); if (this.over) return;
    if (ph === 'debt') this.settle(); else if (H.net(S, p) <= 0) { this.bust(p); this.end(); } else this.wait('roll');
  }
  offer(i) { const S = this.S; if (i < 0) { this.end(); return; } S.item = i; S.bids = S.cash.map((_, q) => (q !== S.turn && !S.out[q] && H.mine(S, q).some((k) => H.canSwap(S, k)) ? -2 : -1)); this.wait('bids'); }
  bid(p, i) { const S = this.S; S.bids[p] = i; if (S.bids.includes(-2)) { this.emit({ k: 'ph', ...this.state() }); return; } if (S.bids.some((b) => b >= 0)) this.wait('pick'); else { this.say({ k: 'nodeal', p: S.turn }); this.end(); } }
  pick(o) { const S = this.S, p = S.turn; if (o >= 0) { const a = S.item, b = S.bids[o]; S.own[a] = o; S.own[b] = p; S.cash[p] += H.BONUS; S.cash[o] += H.BONUS; S.item = -1; S.bids = null; this.say({ k: 'deal', p, o, a, b }); } this.end(); }
  // Nach jedem Schritt: Wer unter −500 $ liegt, muss verkaufen; reicht das nicht, ist er pleite.
  settle() {
    if (this.over) return;
    const S = this.S, p = S.turn;
    for (const q of S.cash.keys()) if (!S.out[q] && q !== p) { // kann nur durch Geburtstagsgeschenke passieren: dann wird das Günstigste verkauft
      for (let i; S.cash[q] < H.FLOOR && (i = H.bot.sell(S, q)) >= 0 && !this.over;) { const c = H.sellPrice(S, q, i); S.cash[q] += c; if (S.h[i]) S.h[i]--; else S.own[i] = -1; this.say({ k: 'sell', p: q, i, c }); }
      if (!this.over && (S.cash[q] < H.FLOOR || H.net(S, q) <= 0)) this.bust(q);
    }
    if (this.over) return;
    if (H.net(S, p) <= 0) this.bust(p);
    else if (S.cash[p] < H.FLOOR) { if (H.bot.sell(S, p) >= 0) { this.wait('debt'); return; } this.bust(p); }
    this.end();
  }
  bust(p) {
    const S = this.S; S.out[p] = true; S.jail[p] = 0; S.own.forEach((o, i) => { if (o === p) { S.own[i] = -1; S.h[i] = 0; } });
    if (S.turn === p) S.again = false;
    this.say({ k: 'out', p });
    const live = [...S.cash.keys()].filter((q) => !S.out[q]); if (live.length <= 1 && !this.over) this.win(live, 'alle anderen pleite');
  }
  end() {
    if (this.over) return;
    const S = this.S, n = this.n; S.item = -1; S.bids = null;
    if (S.again && !S.out[S.turn] && !S.jail[S.turn]) { S.again = false; this.wait('roll'); return; }
    S.again = false;
    for (;;) {
      S.turn = (S.turn + 1) % n;
      if (S.turn === this.start) { if (this.m.rounds && S.round >= this.m.rounds) { this.count(); return; } S.round++; }
      if (S.out[S.turn]) continue;
      if (!S.jail[S.turn]) break;
      S.jail[S.turn]--; this.say({ k: 'sit', p: S.turn, left: S.jail[S.turn] }); // eine Runde ausgesetzt
      this.busy += 900;
      if (S.jail[S.turn] && S.cash[S.turn] >= H.BAIL) { this.wait('jail'); return; }
    }
    this.wait('roll');
  }
  count() { const S = this.S, v = S.cash.map((_, p) => (S.out[p] ? -1e9 : H.net(S, p))), max = Math.max(...v); this.win([...v.keys()].filter((p) => v[p] === max), `${this.m.rounds} Runden vorbei, ${H.usd(max)}`); }
  scores() { return this.S.cash.map((_, p) => (this.S.out[p] ? 'pleite' : H.usd(H.net(this.S, p)))); }
  win(winners, reason) {
    if (this.over) return;
    this.stop(); this.deadline = 0; this.res = { winners, scores: this.scores(), reason };
    this.emit({ k: 'ph', ...this.state(), ph: 'ende' });
    this.endTimer = setTimeout(() => this.done(), Math.max(0, this.busy - Date.now()) + 1200);
  }
  done() { clearTimeout(this.endTimer); const r = this.res; this.res = null; if (r) this.finish(r); }
  forfeit(p) {
    if (this.res) { this.done(); return; }
    if (this.over || this.S.out[p]) return;
    const S = this.S, turn = S.turn === p, ph = S.ph;
    S.out[p] = true; const live = [...S.cash.keys()].filter((q) => !S.out[q]);
    if (live.length <= 1) { this.stop(); this.finish({ winners: live, scores: this.scores(), reason: 'aufgegeben' }); return; }
    S.out[p] = false; this.bust(p); if (this.over) return;
    if (turn) this.end(); else if (ph === 'bids' && S.bids[p] === -2) this.bid(p, -1); else if (S.bids && S.bids[p] >= 0) { S.bids[p] = -1; if (ph === 'pick' && !S.bids.some((b) => b >= 0)) this.end(); else this.wait(ph); } else this.wait(ph);
  }
  state() { return { ...this.S, cash: [...this.S.cash], at: [...this.S.at], own: [...this.S.own], h: [...this.S.h], jail: [...this.S.jail], out: [...this.S.out], bids: this.S.bids && [...this.S.bids], deadline: this.deadline || 0 }; }
  snap() { return this.state(); }
  pause() { if (this.over) return; clearTimeout(this.timer); clearTimeout(this.botT); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.wait(this.S.ph); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.botT); clearTimeout(this.endTimer); }
}

export const GAMES = { golf: Golf, kicker: Kicker, ludo: Ludo, haus: Haus, becher: Becher, bowling: Bowling, korb: Korb, rampe: Rampe, blech: Blech, vier: Vier, reversi: Reversi };
