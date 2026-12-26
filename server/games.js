// Laufende Partien. Jede meldet Ereignisse über emit() und genau einmal finish({winners, scores, reason}).
import { VIER_MODES, newBoard, dropRow, winLine, isFull, botMove, canPull, pullOut } from '../shared/vier.js';
import * as G from '../shared/golf.js';
import * as K from '../shared/kicker.js';
import * as B from '../shared/bowling.js';
import * as R from '../shared/rampe.js';
import * as S from '../shared/blech.js';
import * as V from '../shared/reversi.js';
import * as C from '../shared/becher.js';
import * as L from '../shared/ludo.js';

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
    if (this.turn === this.bot) this.botTimer = setTimeout(() => this.play(this.bot, botMove(this.board, this.m, this.bot)), 900);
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

// Minigolf: reihum ein Schlag. Fremde Bälle darf man wegschießen. Pro Loch bekommt einen Punkt, wer am wenigsten Schläge brauchte.
export class Golf {
  static modes = G.GOLF_MODES; static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    const m = G.GOLF_MODES[this.mode], all = G.LEVELS.map((_, i) => i).filter((i) => G.LEVELS[i].diff === m.diff);
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    this.holes = all.slice(0, m.holes);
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
    this.balls = this.out.map((out) => ({ x, y, on: false, strokes: 0, done: out, sunk: false }));
    this.turn = (this.first + this.hi - 1 + this.n * 2) % this.n;
    this.next(1500);
    if (!silent) this.emit({ k: 'hole', s: this.snap() });
  }
  // Nächster in der Reihe; wait = so lange rollt es noch
  next(wait = 0) {
    for (let k = 0; k < this.n; k++) { this.turn = (this.turn + 1) % this.n; if (!this.balls[this.turn].done) { this.arm(G.TURN_SECS * 1000, wait); return; } }
    this.turn = -1; this.deadline = 0; clearTimeout(this.timer);
    const min = Math.min(...this.balls.filter((_, i) => !this.out[i]).map((b) => b.strokes));
    this.balls.forEach((b, i) => { const s = this.out[i] ? G.MAX_STROKES : b.strokes; this.scores[i].push(s); if (!this.out[i] && s === min) this.pts[i]++; });
    this.adv = setTimeout(() => this.card(), wait + 700);
  }
  card() {
    this.emit({ k: 'card', hi: this.hi, scores: this.scores, pts: this.pts });
    this.adv = setTimeout(() => (this.hi + 1 < this.holes.length ? this.nextHole() : this.end()), 3200);
  }
  arm(ms, wait = 0) {
    clearTimeout(this.timer);
    this.busy = Date.now() + wait; this.deadline = this.busy + ms;
    this.timer = setTimeout(() => this.skip(), wait + ms + 500);
  }
  skip() { // Zeit um: kostet einen Schlag
    if (this.over || this.paused || this.turn < 0) return;
    const p = this.turn, b = this.balls[p];
    b.strokes++; b.done = b.strokes >= G.MAX_STROKES;
    this.next();
    this.emit({ k: 'skip', p, ...this.state() });
  }
  input(p, d) {
    if (d.k !== 'shot' || this.over || this.paused || this.adv || p !== this.turn) return;
    const now = Date.now();
    if (now < this.busy - 250 || !int(d.vx, G.VMAX) || !int(d.vy, G.VMAX) || d.vx * d.vx + d.vy * d.vy > (G.VMAX + 2) ** 2 || (!d.vx && !d.vy)) return;
    let tick = Math.floor((now - this.start) * G.TICKS_PER_MS);
    if (int(d.tick, 1e7) && Math.abs(d.tick - tick) < 120) tick = Math.max(0, d.tick);
    const from = this.balls.map(({ x, y, on, done }) => ({ x, y, on, done })), r = G.runWorld(this.level, from, p, d.vx, d.vy, tick), me = this.balls[p];
    r.balls.forEach((q, i) => { if (!q) return; const b = this.balls[i]; b.x = q.x; b.y = q.y; b.on = q.on; if (q.sunk) b.sunk = b.done = true; });
    me.strokes = Math.min(G.MAX_STROKES, me.strokes + (r.balls[p].water ? 2 : 1));
    if (me.strokes >= G.MAX_STROKES) me.done = true;
    const ids = (k) => r.balls.map((q, i) => (q?.[k] ? i : -1)).filter((i) => i >= 0);
    this.next(r.n / G.TICKS_PER_MS + 150);
    this.emit({ k: 'shot', p, vx: d.vx, vy: d.vy, tick, from, n: r.n, water: ids('water'), home: ids('home'), ...this.state() });
  }
  end() {
    if (this.over) return;
    const t = this.scores.map((s) => s.reduce((a, b) => a + b, 0)), live = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    const top = Math.max(...live.map((i) => this.pts[i])), a = live.filter((i) => this.pts[i] === top), min = Math.min(...a.map((i) => t[i])), w = a.filter((i) => t[i] === min);
    this.stop();
    this.finish({ winners: w, scores: this.n > 1 ? this.pts : t, reason: a.length > w.length ? 'gleich viele Punkte, aber weniger Schläge' : 'meiste Punkte' });
  }
  forfeit(p) {
    this.out[p] = true;
    const left = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (left.length <= 1) { this.stop(); this.finish({ winners: left, reason: 'aufgegeben' }); return; }
    const b = this.balls[p]; b.done = true; b.on = false;
    if (this.turn === p) this.next();
    this.emit({ k: 'out', p, ...this.state() });
  }
  state() { return { balls: this.balls.map((b) => ({ ...b })), turn: this.turn, deadline: this.deadline }; }
  snap() { return { holes: this.holes, hi: this.hi, start: this.start, scores: this.scores, pts: this.pts, out: this.out, ...this.state() }; }
  pause() { if (this.over || this.adv) return; this.left = Math.max(4000, this.deadline - Date.now()); clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; if (this.turn >= 0 && !this.adv) this.arm(this.left); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.adv); }
}

export class Kicker {
  static modes = K.KICKER_MODES; static min = 2; static max = 2;
  constructor(o) {
    Object.assign(this, o);
    this.m = K.KICKER_MODES[this.mode];
    this.score = [0, 0]; this.shots = 0; this.forms = [['zwei', 'mauer'], ['zwei', 'mauer']]; // je Seite: eigener Anstoß, fremder Anstoß
    this.turn = this.first % 2;
    this.kickoff();
    this.arm(this.m.secs * 1000 + 6000); // Zeit für die Aufstellung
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
    if (d.k === 'form' && (d.w === 0 || d.w === 1) && Object.hasOwn(K.FORMS, d.f)) { // gilt ab dem nächsten Anstoß, vor dem ersten Schuss sofort
      this.forms[p][d.w] = d.f;
      if (!this.shots && !this.touched) this.kickoff();
      this.emit({ k: 'form', forms: this.forms, pos: this.shots || this.touched ? null : this.pos });
    } else if (d.k === 'shot') this.shoot(p, d.i, d.vx, d.vy);
  }
  shoot(p, i, vx, vy) {
    if (this.over || this.paused || p !== this.turn || Date.now() < this.busy - 250) return;
    if (!Number.isInteger(i) || i < p * 5 || i > p * 5 + 4 || !int(vx, K.MAX_V) || !int(vy, K.MAX_V) || vx * vx + vy * vy > (K.MAX_V + 2) ** 2) return;
    const from = this.pos, opt = { pass: this.passes > 0, hold: this.hold }, r = K.run(from, i, vx, vy, opt);
    this.touched = true;
    if (r.stuck) { this.pos = r.pos; this.passes--; this.hold = r.stuck; } // angespielt: gleiche Seite noch mal
    else {
      this.shots++;
      if (r.goal >= 0) { this.score[r.goal]++; this.turn = 1 - r.goal; this.kickoff(); } else { this.turn = 1 - p; this.pos = r.pos; this.newTurn(); }
    }
    const ms = r.ticks * K.DT * 1000 + (r.goal >= 0 ? 1500 : 150);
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
  state() { return { pos: this.pos, turn: this.turn, deadline: this.deadline, score: this.score, left: this.m.shots - this.shots, hold: this.hold, passes: this.passes }; }
  pause() { if (this.over) return; this.left = Math.max(3000, this.deadline - Date.now()); clearTimeout(this.timer); clearTimeout(this.botTimer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over) return; this.paused = false; this.arm(this.left); }
  forfeit(p) { if (this.res) { this.done(); return; } if (this.over) return; this.stop(); this.finish({ winners: [1 - p], scores: [...this.score], reason: 'aufgegeben' }); }
  snap() { return { ...this.state(), forms: this.forms, goals: this.m.goals }; }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.botTimer); clearTimeout(this.endTimer); }
}

// Bowling und Kugelrampe: alle spielen gleichzeitig auf der eigenen Bahn, die höchste Punktzahl gewinnt.
class Lanes {
  static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    this.p = Array.from({ length: this.n }, () => ({ ...this.fresh(), total: 0, done: false, out: false, busy: 0 }));
    this.ends = Date.now() + this.secs() * 1000;
    this.timer = setTimeout(() => { this.p.forEach((x) => { x.done = true; }); this.emit({ k: 'time' }); this.check(); }, this.secs() * 1000 + 300);
  }
  input(i, d) {
    const x = this.p[i];
    if (d.k !== 'roll' || this.over || !x || x.done || Date.now() < x.busy - 250 || !this.valid(d)) return;
    const { roll, ms } = this.roll(x, d);
    x.busy = Date.now() + ms;
    this.emit({ k: 'roll', p: i, d: roll, s: this.one(x) });
    this.check();
  }
  check() {
    if (this.over || this.fin || !this.p.every((x) => x.done)) return;
    clearTimeout(this.timer);
    this.fin = setTimeout(() => this.end('meiste Punkte'), Math.max(0, ...this.p.map((x) => x.busy - Date.now())) + 1500);
  }
  end(reason) {
    if (this.over) return;
    this.stop();
    const live = this.p.map((x, i) => (x.out ? -1 : i)).filter((i) => i >= 0), best = Math.max(...live.map((i) => this.p[i].total));
    this.finish({ winners: live.filter((i) => live.length === 1 || this.p[i].total === best), scores: this.p.map((x) => x.total), reason });
  }
  forfeit(i) {
    this.p[i].out = this.p[i].done = true;
    if (this.p.filter((x) => !x.out).length <= 1) { this.end('aufgegeben'); return; }
    this.emit({ k: 'out', p: i });
    this.check();
  }
  snap() { return { ends: this.ends, p: this.p.map((x) => this.one(x)) }; }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.fin); }
}
export class Bowling extends Lanes {
  static modes = B.BOWL_MODES;
  get frames() { return B.BOWL_MODES[this.mode].frames; }
  secs() { return this.frames * 40; }
  fresh() { return { rolls: [], standing: Array(10).fill(true) }; }
  valid(d) { return B.validRoll(d); }
  roll(x, { x: px, a, v, s }) {
    const d = { x: px, a, v, s }, before = x.standing, r = B.runRoll(d, before);
    const count = (st) => st.filter(Boolean).length, down = count(before) - count(r.standing);
    x.rolls.push(down);
    x.standing = B.needsRack(x.rolls, this.frames) ? Array(10).fill(true) : r.standing;
    const c = B.scoreCard(x.rolls, this.frames);
    x.total = c.total; x.done = c.done;
    return { roll: { ...d, before, down, n: r.n }, ms: (r.n / 240) * 1000 + 700 };
  }
  one({ rolls, standing, total, done, out }) { return { rolls, standing, total, done, out }; }
}
export class Rampe extends Lanes {
  static modes = R.RAMPE_MODES;
  seed = Math.floor(Math.random() * 1000);
  get balls() { return R.RAMPE_MODES[this.mode].balls; }
  secs() { return this.balls * 12; }
  fresh() { return { pts: [], mi: [0, 0] }; }
  valid(d) { return R.validThrow(d); }
  roll(x, { a, p }) {
    const bon = R.bonuses(this.seed, x.mi, x.pts.length), l = R.land({ a, p }, bon);
    if (l.slot >= 0) x.mi[l.slot]++;
    x.pts.push(l.pts); x.total += l.pts; x.done = x.pts.length >= this.balls;
    return { roll: { a, p, bon, pts: l.pts }, ms: R.THROW_MS };
  }
  one({ pts, total, done, out, mi }) { return { pts, total, done, out, mi }; }
  snap() { return { ...super.snap(), seed: this.seed }; }
}

export class Blech {
  static modes = S.BLECH_MODES; static min = 2; static max = 4;
  constructor(o) {
    Object.assign(this, o);
    this.wins = S.BLECH_MODES[this.mode].wins;
    this.kinds = Array.from({ length: this.n }, (_, i) => i % 3);
    this.out = Array(this.n).fill(false);
    this.score = Array(this.n).fill(0);
    this.round = 0;
    this.st = S.newRound(this.kinds, this.out.map((x) => !x), 0);
    this.plan(0, 8000); // Zeit für die Roboterwahl
  }
  get pick() { return this.round === 0 && this.st.turn === 0; }
  plan(wait = 0, extra = 0) { this.acts = Array(this.n).fill(null); this.done = this.st.b.map((b, i) => !b.up || i === this.bot); this.arm(S.PLAN * 1000 + extra, wait); }
  arm(ms, wait = 0) { clearTimeout(this.timer); this.busy = Date.now() + wait; this.deadline = this.busy + ms; this.timer = setTimeout(() => this.fight(), wait + ms + 500); }
  input(p, d) {
    if (this.over || this.paused || this.done[p] || Date.now() < this.busy - 250) return;
    if (d.k === 'pick' && this.pick && Number.isInteger(d.b) && d.b >= 0 && d.b < S.BOTS.length) {
      this.kinds[p] = d.b; this.st = S.newRound(this.kinds, this.out.map((x) => !x), 0); this.emit({ k: 'pick', st: this.st });
    } else if (d.k === 'act' && S.validAct(d)) {
      this.acts[p] = { a: d.a, x: d.x, y: d.y }; this.done[p] = true;
      if (this.done.every(Boolean)) this.fight(); else this.emit({ k: 'ready', done: this.done }); // was geplant ist, bleibt geheim
    }
  }
  fight() {
    if (this.over || this.paused) return;
    if (this.bot >= 0 && this.st.b[this.bot].up) this.acts[this.bot] = S.botAct(this.st, this.bot);
    const from = this.st, acts = this.acts, r = S.runFight(from, acts), up = r.st.b.map((b, i) => (b.up ? i : -1)).filter((i) => i >= 0);
    let ms = r.n * S.DT * 1000 + 400, win = null;
    this.st = r.st;
    if (up.length <= 1) { // alle gleichzeitig raus: kein Punkt
      win = up.length ? up[0] : -1; ms += 1900;
      if (win >= 0) this.score[win]++;
      this.round++;
      const live = this.score.map((_, i) => i).filter((i) => !this.out[i]), best = Math.max(...live.map((i) => this.score[i]));
      if (best >= this.wins || this.round >= 15) {
        this.stop(); this.res = { winners: live.filter((i) => this.score[i] === best), scores: this.score, reason: best === 1 ? '1 Runde gewonnen' : `${best} Runden gewonnen` };
        this.endTimer = setTimeout(() => this.finishNow(), ms);
        this.done = this.done.map(() => true); this.deadline = 0;
        this.emit({ k: 'fight', from, acts, win, ...this.state() });
        return;
      }
      this.st = S.newRound(this.kinds, this.out.map((x) => !x), this.round);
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
  constructor(o) { super(o); this.board = V.newField(); this.secs = V.REVERSI_MODES[this.mode].secs; this.last = null; this.arm(this.secs * 1000); }
  botMove() { this.play(this.bot, V.reversiBot(this.board, this.bot)); }
  late() { const m = V.moves(this.board, this.turn); this.play(this.turn, m[Math.floor(Math.random() * m.length)]); } // Zeit um: zufälliger Zug
  input(p, d) { if (d.k === 'put' && this.ok(p)) this.play(p, d.i); }
  play(p, i) {
    if (this.over || this.paused || !V.flips(this.board, p, i).length) return;
    const flips = V.put(this.board, p, i);
    this.last = i; this.passed = false;
    if (V.moves(this.board, 1 - p).length) this.turn = 1 - p; else if (V.moves(this.board, p).length) this.passed = true;
    else { const [a, b] = V.count(this.board); this.close({ winners: a === b ? [0, 1] : [a > b ? 0 : 1], scores: [a, b], reason: 'meiste Korken' }, 1600); }
    if (!this.over) this.arm(this.secs * 1000, 500);
    this.emit({ k: 'put', p, i, flips, ...this.state() });
  }
  state() { return { board: this.board, turn: this.turn, deadline: this.deadline, last: this.last, passed: !!this.passed }; }
}
export class Becher extends Duel {
  static modes = C.BECHER_MODES;
  constructor(o) { super(o); this.total = C.BECHER_MODES[this.mode].cups; this.cups = [C.rack(this.total), C.rack(this.total)]; this.balls = C.BALLS; this.hits = 0; this.turns = 0; this.arm(25000); }
  botMove() { this.throw(this.bot, C.tossBot(this.cups[1 - this.bot])); }
  late() { if (this.over || this.paused) return; this.balls = 1; this.after(0); this.emit({ k: 'skip', ...this.state() }); }
  input(p, d) { if (d.k === 'toss' && this.ok(p) && C.validToss(d)) this.throw(p, { a: d.a, p: d.p }); }
  throw(p, d) {
    if (this.over || this.paused || p !== this.turn) return;
    const from = this.cups[1 - p], l = C.toss(from, d), ms = (C.FLY + 0.65) * 1000;
    if (l.hit >= 0) { this.cups[1 - p] = from.filter((_, i) => i !== l.hit); this.hits++; }
    if (!this.cups[1 - p].length) this.close({ winners: [p], scores: this.score(), reason: 'alle Becher getroffen' }, ms + 500); else this.after(ms);
    this.emit({ k: 'toss', p, d, from, ...this.state() });
  }
  after(ms) {
    this.again = false;
    if (--this.balls <= 0) { // beide getroffen: gleich noch mal
      const foe = 1 - this.turn, n = this.cups[foe].length;
      if ([1, 3, 6].includes(n) && n < this.total) this.cups[foe] = C.rack(n); // neu aufstellen
      if (this.hits === C.BALLS) this.again = true; else this.turn = foe;
      this.balls = C.BALLS; this.hits = 0;
      if (++this.turns >= C.TURNS) { const [a, b] = this.score(); this.close({ winners: a === b ? [0, 1] : [a > b ? 0 : 1], scores: [a, b], reason: 'meiste Treffer' }, ms + 500); return; }
    }
    this.arm(25000, ms);
  }
  score() { return [this.total - this.cups[1].length, this.total - this.cups[0].length]; }
  state() { return { cups: this.cups, total: this.total, turn: this.turn, balls: this.balls, again: !!this.again, deadline: this.deadline }; }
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
  fresh() { this.sixes = 0; this.r = 0; this.opts = []; }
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
    if (opts.length) { this.r = r; this.opts = opts; } else if (r === 6 && !lost) { this.r = 0; this.opts = []; } else this.next(); // auch ohne Zug bringt die 6 einen neuen Wurf
    this.plan(L.ROLL_MS + (opts.length ? 0 : 650));
    this.emit({ k: 'roll', p, n: r, lost, none: !opts.length, ...this.state() });
  }
  move(s) {
    const p = this.turn, r = this.r, ms = L.moveMs(s);
    this.pos = L.apply(this.pos, s);
    if (L.teamHome(this.m, this.pos, s.o) >= this.m.need) this.win(s.o, `${this.m.need} Korken im Ziel`, ms + 900);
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
  state() { return { pos: this.pos, turn: this.turn, r: this.r, opts: this.opts, deadline: this.deadline, out: this.out }; }
  snap() { return this.state(); }
  pause() { if (this.over) return; clearTimeout(this.timer); this.deadline = 0; this.paused = true; }
  resume() { if (this.over || !this.paused) return; this.paused = false; this.plan(300); }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.endTimer); }
}

export const GAMES = { golf: Golf, kicker: Kicker, ludo: Ludo, becher: Becher, bowling: Bowling, rampe: Rampe, blech: Blech, vier: Vier, reversi: Reversi };
