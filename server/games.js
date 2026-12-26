// Laufende Partien. Jede meldet Ereignisse über emit() und genau einmal finish({winners, scores, reason}).
import { VIER_MODES, newBoard, dropRow, winLine, isFull, botMove, canPull, pullOut } from '../shared/vier.js';
import * as G from '../shared/golf.js';
import * as K from '../shared/kicker.js';
import * as B from '../shared/bowling.js';
import * as R from '../shared/rampe.js';
import * as S from '../shared/blech.js';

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

export class Golf {
  static modes = G.GOLF_MODES; static min = 2; static max = 4; static solo = true;
  constructor(o) {
    Object.assign(this, o);
    const all = G.LEVELS.map((_, i) => i), n = G.GOLF_MODES[this.mode].holes;
    if (n < all.length) for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    // mindestens zwei Drittel der Bahnen haben besondere Untergründe
    const wild = (i) => ['ice', 'sand', 'gum', 'jumps', 'magnets', 'boosts', 'pipes'].some((k) => G.LEVELS[i][k]), a = all.filter(wild), must = a.slice(0, Math.ceil(n * 2 / 3));
    this.holes = [...must, ...all.filter((i) => !must.includes(i))].slice(0, n).sort((a, b) => a - b); // leichte Bahnen zuerst
    this.scores = Array.from({ length: this.n }, () => []);
    this.out = Array(this.n).fill(false);
    this.hi = -1;
    this.nextHole(true);
  }
  get level() { return G.LEVELS[this.holes[this.hi]]; }
  nextHole(silent) {
    clearTimeout(this.timer); clearTimeout(this.adv);
    this.adv = null;
    this.hi++;
    const [x, y] = this.level.tee;
    this.start = Date.now();
    this.ends = this.start + G.HOLE_SECS * 1000;
    this.balls = this.out.map((out) => ({ x, y, strokes: 0, done: out, sunk: false, busy: 0 }));
    this.timer = setTimeout(() => {
      this.balls.forEach((b) => { if (!b.done) { b.strokes = G.MAX_STROKES; b.done = true; } });
      this.check();
    }, G.HOLE_SECS * 1000 + 300);
    if (!silent) this.emit({ k: 'hole', s: this.snap() });
  }
  input(p, d) {
    if (d.k !== 'shot' || this.over || this.adv) return;
    const b = this.balls[p], now = Date.now();
    if (!b || b.done || now < b.busy - 250 || !int(d.vx, G.VMAX) || !int(d.vy, G.VMAX)) return;
    if (d.vx * d.vx + d.vy * d.vy > (G.VMAX + 2) ** 2 || (!d.vx && !d.vy)) return;
    let tick = Math.floor((now - this.start) * G.TICKS_PER_MS);
    if (int(d.tick, 1e7) && Math.abs(d.tick - tick) < 120) tick = Math.max(0, d.tick);
    const x = b.x, y = b.y, s = G.runShot(this.level, x, y, d.vx, d.vy, tick);
    b.x = s.x; b.y = s.y; b.sunk = s.sunk;
    b.strokes = Math.min(G.MAX_STROKES, b.strokes + (s.water ? 2 : 1));
    b.done = s.sunk || b.strokes >= G.MAX_STROKES;
    b.busy = this.start + (tick + s.n) / G.TICKS_PER_MS;
    this.emit({ k: 'shot', p, x, y, vx: d.vx, vy: d.vy, tick, end: { x: s.x, y: s.y, n: s.n, sunk: s.sunk, water: s.water }, strokes: b.strokes, done: b.done });
    this.check();
  }
  check() {
    if (this.over || this.adv || !this.balls.every((b) => b.done)) return;
    clearTimeout(this.timer);
    this.balls.forEach((b, i) => this.scores[i].push(b.strokes || G.MAX_STROKES));
    const wait = Math.max(0, ...this.balls.map((b) => b.busy - Date.now())) + 700;
    this.adv = setTimeout(() => {
      if (this.over) return;
      this.emit({ k: 'card', hi: this.hi, scores: this.scores });
      this.adv = setTimeout(() => (this.hi + 1 < this.holes.length ? this.nextHole() : this.end()), 2600);
    }, wait);
  }
  totals() { return this.scores.map((s) => s.reduce((a, b) => a + b, 0)); }
  end() {
    const t = this.totals(), best = Math.min(...t.filter((_, i) => !this.out[i]));
    this.stop();
    this.finish({ winners: t.map((_, i) => i).filter((i) => !this.out[i] && t[i] === best), scores: t, reason: 'wenigste Schläge' });
  }
  forfeit(p) {
    this.out[p] = true;
    const left = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (left.length <= 1) { this.stop(); this.finish({ winners: left, reason: 'aufgegeben' }); return; }
    const b = this.balls[p];
    if (!b.done) { b.done = true; b.strokes = G.MAX_STROKES; b.busy = 0; }
    this.emit({ k: 'out', p });
    this.check();
  }
  snap() {
    return { holes: this.holes, hi: this.hi, start: this.start, ends: this.ends, scores: this.scores, out: this.out,
      balls: this.balls.map(({ x, y, strokes, done, sunk }) => ({ x, y, strokes, done, sunk })) };
  }
  stop() { this.over = true; clearTimeout(this.timer); clearTimeout(this.adv); }
}

export class Kicker {
  static modes = K.KICKER_MODES; static min = 2; static max = 2;
  constructor(o) {
    Object.assign(this, o);
    this.m = K.KICKER_MODES[this.mode];
    this.score = [0, 0]; this.shots = 0; this.forms = ['zwei', 'zwei'];
    this.turn = this.first % 2;
    this.pos = K.kickoff(this.forms, this.m.balls);
    this.arm(this.m.secs * 1000 + 6000); // Zeit für die Aufstellung
  }
  // wait: so lange rollt es auf den Handys noch
  arm(ms, wait = 0) {
    clearTimeout(this.timer); clearTimeout(this.botTimer);
    this.busy = Date.now() + wait;
    this.deadline = this.busy + ms;
    this.timer = setTimeout(() => this.skip(), wait + ms + 500);
    if (this.turn === this.bot) this.botTimer = setTimeout(() => { const s = K.botShot(this.pos, this.bot); this.shoot(this.bot, s.i, s.vx, s.vy); }, wait + 900);
  }
  get golden() { return this.shots >= this.m.shots; }
  skip() {
    if (this.over || this.paused) return;
    this.shots++;
    if (this.decide()) { this.emit({ k: 'skip', ...this.state() }); return; }
    this.turn = 1 - this.turn; this.arm(this.m.secs * 1000);
    this.emit({ k: 'skip', ...this.state() });
  }
  input(p, d) {
    if (this.over || this.paused) return;
    if (d.k === 'form' && Object.hasOwn(K.FORMS, d.f)) { // gilt ab dem nächsten Anstoß, vor dem ersten Schuss sofort
      this.forms[p] = d.f;
      if (!this.shots) this.pos = K.kickoff(this.forms, this.m.balls);
      this.emit({ k: 'form', forms: this.forms, pos: this.shots ? null : this.pos });
    } else if (d.k === 'shot') this.shoot(p, d.i, d.vx, d.vy);
  }
  shoot(p, i, vx, vy) {
    if (this.over || this.paused || p !== this.turn || Date.now() < this.busy - 250) return;
    if (!Number.isInteger(i) || i < p * 5 || i > p * 5 + 4 || !int(vx, K.MAX_V) || !int(vy, K.MAX_V) || vx * vx + vy * vy > (K.MAX_V + 2) ** 2) return;
    const from = this.pos, r = K.run(from, i, vx, vy);
    this.shots++;
    if (r.goal >= 0) { this.score[r.goal]++; this.turn = 1 - r.goal; this.pos = K.kickoff(this.forms, this.m.balls); } else { this.turn = 1 - p; this.pos = r.pos; }
    const ms = r.ticks * K.DT * 1000 + (r.goal >= 0 ? 1500 : 150);
    if (!this.decide(ms)) this.arm(this.m.secs * 1000, ms);
    this.emit({ k: 'shot', p, i, vx, vy, from, goal: r.goal, ...this.state() });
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
  state() { return { pos: this.pos, turn: this.turn, deadline: this.deadline, score: this.score, left: this.m.shots - this.shots }; }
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
  fresh() { return { pts: [] }; }
  valid(d) { return R.validThrow(d); }
  roll(x, { a, p }) {
    const gold = R.goldCup(this.seed, x.pts.length), l = R.land({ a, p }, gold);
    x.pts.push(l.pts); x.total += l.pts; x.done = x.pts.length >= this.balls;
    return { roll: { a, p, gold, pts: l.pts }, ms: R.THROW_MS };
  }
  one({ pts, total, done, out }) { return { pts, total, done, out }; }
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
    this.round = -1; this.seq = 0;
    this.newRound();
    this.a.wait = 7;
    this.prev = performance.now(); this.acc = 0;
    this.loop = setInterval(() => this.run(), 1000 / 60);
  }
  newRound() { this.round++; this.a = S.newArena(this.n, this.kinds, this.out.map((o) => !o), this.round); this.over1 = 0; }
  get picking() { return this.round === 0 && this.a.wait > 1.5; }
  run() {
    const now = performance.now();
    this.acc = Math.min(0.1, this.acc + (now - this.prev) / 1000);
    this.prev = now;
    if (this.paused || this.over) { this.acc = 0; return; }
    const ev = [];
    while (this.acc >= 1 / 60 && !this.over) {
      this.acc -= 1 / 60;
      if (this.bot >= 0) S.botDrive(this.a, this.bot);
      ev.push(...S.stepArena(this.a, 1 / 60));
      const up = this.a.b.map((b, i) => (b.up ? i : -1)).filter((i) => i >= 0);
      if (!this.over1 && up.length <= 1) {
        this.over1 = 1.6; // fallen alle gleichzeitig, gibt es keinen Punkt
        if (up.length) { this.score[up[0]]++; ev.push('win' + up[0]); } else ev.push('none');
      } else if (this.over1 && (this.over1 -= 1 / 60) <= 0) {
        const best = Math.max(...this.score.filter((_, i) => !this.out[i]));
        if (best >= this.wins || this.round >= 24) {
          this.stop(); this.emit(this.frame(ev));
          this.finish({ winners: this.score.map((_, i) => i).filter((i) => !this.out[i] && this.score[i] === best), scores: this.score, reason: `${best} Runden gewonnen` });
          return;
        }
        this.newRound(); ev.push('round');
      }
    }
    if (++this.seq % 2 === 0 || ev.length) this.emit(this.frame(ev), true);
  }
  frame(ev = []) {
    const r = (v) => Math.round(v * 10) / 10, q = (v) => Math.round(v * 100) / 100, a = this.a;
    return { k: 'f', t: Date.now(), n: this.round, R: r(a.r), post: a.post, w: q(Math.max(0, a.wait)), pick: this.picking, g: this.score, it: a.item ? [a.item.k, r(a.item.x), r(a.item.y)] : null, oil: a.oil.map((o) => [r(o.x), r(o.y), o.by]),
      b: a.b.map((b) => [r(b.x), r(b.y), q(b.dx), q(b.dy), b.up ? 1 : 0, b.k, b.dent, b.ram > 0 ? 1 : 0, q(b.cool), b.buff]), ...(ev.length ? { e: [...new Set(ev)] } : {}) };
  }
  input(p, d) {
    if (this.over || this.paused) return;
    const b = this.a.b[p];
    if (d.k === 'pick' && this.picking && Number.isInteger(d.b) && d.b >= 0 && d.b < S.BOTS.length) { this.kinds[p] = d.b; b.k = d.b; return; }
    if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const l = Math.max(1, Math.hypot(d.x, d.y)); b.ix = d.x / l; b.iy = d.y / l; }
    if (d.ram) S.ram(this.a, p);
  }
  pause() { this.paused = true; }
  resume() { this.paused = false; }
  forfeit(p) {
    this.out[p] = true; this.a.b[p].up = false;
    const left = this.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (left.length <= 1) { this.stop(); this.finish({ winners: left, scores: this.score, reason: 'aufgegeben' }); }
  }
  snap() { return { ...this.frame(), wins: this.wins }; }
  stop() { this.over = true; clearInterval(this.loop); }
}

export const GAMES = { golf: Golf, kicker: Kicker, bowling: Bowling, rampe: Rampe, blech: Blech, vier: Vier };
