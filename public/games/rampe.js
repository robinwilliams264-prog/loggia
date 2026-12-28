import { ZUG, CUPS, RAMPE_MODES, land, FLY_MS, PATH_MS, STEP_MS, bonuses, ROUND } from '../shared/rampe.js';
import { sternRoller, starBall, star, shout, rolling, Stage, h, fx, swipe, flick, rr, lin, grain, tint, Sparks } from '../ui.js';
const B = (x, y) => [180 + x * 1.45, 366 - y * 1.2]; // Brett auf Bildschirm
// Ganzer Bildschirm: Der Automat rutscht unter die Kopfzeile, die Holzbahn reicht bis ganz nach unten (E = Zugabe an Länge)
let W = 360, H = 660, OX = 0, OY = 40, E = 0, YS = 520;
export default class {
  constructor(x, snap) {
    Object.assign(this, x);
    this.n = RAMPE_MODES[x.mode].balls; this.multi = RAMPE_MODES[x.mode].multi; this.stage = new Stage(x.box, W, H, (w, hh) => { H = Math.max(650, 360 * hh / w); W = H * w / hh; OX = (W - 360) / 2; OY = Math.max(50, Math.min(112, (H - 580) * 0.6)); E = H - OY - 580; YS = H - OY - 92; return [W, H]; }); this.p = snap.p; this.turn = snap.turn; this.wer = Math.max(0, snap.turn); this.queue = []; this.seed = snap.seed; this.t = 0; this.sp = new Sparks(); this.pop = null; this.ro = sternRoller();
    this.sw = swipe(this.stage, { can: () => this.dran(), weak: () => this.status('Zu zaghaft: wisch schwungvoll nach vorn'), go: ({ slope, speed }) => {
      const p = Math.round(1000 * flick(speed)), y = -10 + p * 0.3, x = slope * (YS - B(0, y)[1]) / 1.45; // landet genau in Wischrichtung
      const d = { a: Math.round(Math.max(-1, Math.min(1, x / (60 + y * 0.5))) * 1000), p }, me = this.p[this.seat], bon = this.boni(me);
      this.send({ k: 'roll', ...d }); this.anim = { t: 0, l: land(d, bon), bon, d: null, wurf: d }; this.setTimer(0); this.status(''); fx('roll'); this.at = null; // sofort losrollen
      clearTimeout(this.wt); this.wt = setTimeout(() => { if (this.anim && !this.anim.d) { this.anim = null; this.next(); } }, 5000); } });
    this.show(); this.zug(snap, true);
  }
  show() { this.setScores(this.p.map((q) => q.total)); const n = this.p[this.wer].pts.length, r = this.n / ROUND; this.setMid(h('small', {}, 'RUNDE'), `${Math.min(r, Math.floor(n / ROUND) + 1)}/${r}`); }
  dran() { return this.turn === this.seat && !this.anim && !this.queue.length && !this.p[this.seat].done; }
  zug(d, start) { // Wer ist dran? Alle schauen auf seinen Automaten
    const neu = this.turn !== d.turn || start; this.turn = d.turn; this.setTurn(d.turn); this.setTimer(d.deadline);
    if (d.turn < 0) return; const allein = this.names.length < 2, me = d.turn === this.seat, n = this.p[d.turn].pts.length, rest = Math.min(this.n - n, ZUG - n % ZUG);
    if (neu) { this.wer = d.turn; this.at = null; this.show(); if (!allein && !start) { this.ruf = { t: 0, s: me ? 'DU BIST DRAN!' : `${this.names[d.turn]} ist dran` }; if (me) fx('goal', 0.4); } }
    const k = `noch ${rest} ${rest === 1 ? 'Kugel' : 'Kugeln'}`; this.status(allein ? (n ? `Kugel ${n + 1} von ${this.n}` : 'Nach vorn wischen, nicht zu fest!') : me ? `Du bist dran, ${k}: nach vorn wischen` : `${this.names[d.turn]} wirft, ${k}`);
  }
  on(d) {
    if (d.k === 'schieb') return;
    if (d.k === 'out') this.p[d.p].out = this.p[d.p].done = true;
    if (d.k === 'roll' && d.p === this.seat && this.anim && !this.anim.d) { const q = this.anim.wurf; if (!d.auto && q.a === d.d.a && q.p === d.d.p) { this.anim.d = d; return; } this.anim = null; } // eigener Wurf bestätigt, sonst gilt der vom Server
    this.queue.push(d); if (!this.anim) this.next();
  }
  next() {
    const d = this.queue.shift(); if (!d) return;
    if (d.k !== 'roll') { this.zug(d); this.next(); return; }
    this.setTimer(0); this.wer = d.p;
    if (this.queue.some((q) => q.k === 'roll')) { this.p[d.p] = d.s; this.show(); this.zug(d); this.next(); return; } // war das Handy kurz weg, nur den letzten Wurf zeigen
    this.anim = { t: 0, l: land(d.d, d.d.bon), bon: d.d.bon, d }; this.at = null; fx('roll'); this.status(d.auto && d.p === this.seat ? 'Zeit um, die Kugel rollt von allein' : '');
  }
  boni(p) { return this.multi ? bonuses(this.seed, p.mi, p.pts.length) : []; }
  frame(dt) {
    const c = this.stage.begin(), an = this.anim; this.t += dt;
    this.stage.layer('rampe', (q) => { q.translate(OX, OY); this.board(q); }); c.save(); c.translate(OX, OY);
    const now = this.p[this.wer], bon = an ? an.bon : now.pts.length < this.n ? this.boni(now) : [];
    for (const { cup, f } of bon) { // blaues ×2 über der Tasche, Sterne funkeln darüber
      const q = CUPS[cup], [x, y] = B(q.x, q.y), z = 1 + 0.1 * Math.sin(this.t * 6);
      for (let k = 0; k < 4; k++) { const w = this.t * 1.3 + k * 1.57; c.fillStyle = k % 2 ? '#ffd21f' : '#ffb01f'; star(c, x + Math.cos(w) * (q.r * 1.45 + 9), y - 9 + Math.sin(w) * q.r * 0.95, 4 + 1.6 * Math.sin(this.t * 7 + k * 2), w); c.fill(); }
      c.save(); c.translate(x, y + 1); c.scale(z, z); c.font = '800 21px Bricolage, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = '#fff'; c.strokeText('×' + f, 0, 0); c.fillStyle = f === 3 ? '#e2392f' : '#1a87ec'; c.fillText('×' + f, 0, 0); c.restore();
    }
    const ball = (x, y, r, sh) => { if (this.at) this.ro.roll(x - this.at[0], y - this.at[1], r); this.at = [x, y]; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y + sh, r, r * 0.6, 0, 0, 7); c.fill(); starBall(c, x, y, r, 'sRot', this.ro); };
    const me = this.p[this.wer], done = me.pts.length + (an ? 1 : 0);
    if (an) {
      an.t += dt * 1000;
      const { l } = an, A = 430, T = an.t - FLY_MS, [lx, ly] = B(l.x, Math.max(-8, l.y)), midx = 180 + (lx - 180) * 0.35;
      if (an.t < A) { const u = an.t / A; ball(180 + (midx - 180) * u, YS - (YS - 384) * u, 18 - 5 * u, 6); rolling(0.55 + 0.3 * u, 260); }
      else if (T < 0) { const u = (an.t - A) / (FLY_MS - A), a = Math.sin(u * Math.PI) * 60; ball(midx + (lx - midx) * u, 384 + (ly - 384) * u - a, 13 - u, 6 + a * 0.8); }
      else {
        if (!an.hit) { an.hit = true; an.k = 0; fx(l.wall ? 'crash' : 'wall', l.wall ? 0.6 : 0.5); this.sp.add(lx, ly, 6, ['#fff', '#ffe2a0'], 80, { up: 30, r: 2 }); }
        while (an.k < l.hits.length && l.hits[an.k][0] * STEP_MS <= T) { const [, v] = l.hits[an.k++]; fx('lip', v); } // Ringe klackern
        const at = Math.min(T, l.ms) / PATH_MS, q = Math.min(l.path.length - 1, Math.floor(at)), e = Math.min(l.path.length - 1, q + 1), f = Math.min(1, at - q), px = l.path[q][0] + (l.path[e][0] - l.path[q][0]) * f, py = l.path[q][1] + (l.path[e][1] - l.path[q][1]) * f, [x, y] = B(px, py);
        const hopp = Math.max(0, 1 - T / 260), up = l.pts || T < 60 ? Math.abs(Math.sin(T / 260 * Math.PI)) * 11 * hopp : 0;
        if (T < l.ms) { ball(x, y - up, 12, 3 + up); if (T > 200) rolling(0.3, 340); }
        else {
          if (!an.end) { an.end = true; an.held = 0; if (l.cup >= 0) fx('sink'); }
          const u = Math.min(1, (T - l.ms) / 420);
          if (l.cup >= 0 && u < 1) { const g = CUPS[l.cup], [gx, gy] = B(g.x, l.cup === 5 ? g.y - g.r + 9 : g.y); 
            if (l.cup < 5) { // dreht sich an der Wand der Tasche hinunter; vorn verdeckt sie der Ring
              const p0 = l.path.at(-2) || [0, 0], p1 = l.path.at(-1), dir = (p1[0] - g.x) * (p1[1] - p0[1]) - (p1[1] - g.y) * (p1[0] - p0[0]) < 0 ? 1 : -1, w0 = Math.atan2((y - gy) / 0.55, x - gx), R0 = Math.min(g.r * 0.95, Math.hypot(x - gx, (y - gy) / 0.55)), w = w0 + dir * u * (2 + R0 * 0.22), R = R0 * (1 - u * u * 0.75), rx = g.r * 1.45, ry = g.r * 0.8;
              c.save(); c.beginPath(); c.rect(gx - 60, gy - 70, 120, 70); c.ellipse(gx, gy, rx - 2, ry - 2, 0, 0, Math.PI); c.clip(); ball(gx + Math.cos(w) * R, gy + Math.sin(w) * R * 0.55 + u * u * 16, 12 * (1 - u * 0.4), 1); c.fillStyle = `rgba(10,6,2,${0.65 * u})`; c.beginPath(); c.arc(...this.at, 12.5 * (1 - u * 0.4), 0, 7); c.fill(); c.restore();
            } else ball(x + (gx - x) * u, y + (gy - y) * u, 12 * (1 - u * 0.75), 1); }
          if (an.d && !an.got) { // jetzt zählt es
            const { d } = an; an.got = true; an.fin = an.t + 410;
            this.sp.add(x, y, d.d.pts >= 50 ? 40 : 8, l.f > 1 ? ['#ffd23f', '#fff'] : ['#fff', '#f5b82e', '#e76ba2'], d.d.pts >= 50 ? 200 : 90, { up: 60 }); if (d.d.pts >= 50) fx('goal');
            this.pop = { t: 0, x, y: Math.max(90, y), s: d.d.pts }; this.p[d.p] = d.s; this.show(); this.status((d.p === this.seat ? '' : this.names[d.p] + ': ') + (l.wall && d.d.pts <= 10 ? 'Zu fest, abgeprallt!' : `${d.d.pts} Punkte`));
          }
        }
      }
      if (an.got && an.t >= an.fin) { this.anim = null; this.at = null; this.zug(an.d); this.next(); }
    } else if (!me.done && this.turn >= 0) ball(180, YS, 18, 7);
    if (this.dran() && !this.sw.on) { for (let q = 0; q < 3; q++) { c.globalAlpha = 0.25 + 0.55 * Math.max(0, Math.sin(this.t * 4 - q)); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = c.lineJoin = 'round'; const y = YS - 42 - q * 24; c.beginPath(); c.moveTo(168, y + 6); c.lineTo(180, y - 6); c.lineTo(192, y + 6); c.stroke(); } c.globalAlpha = 1; }
    if (an && !an.lip && an.t > 430) { an.lip = true; fx('clack', 0.4); } // Kante der Schanze
    if (this.wer === this.seat) this.sw.meter(c, 338, YS - 120, 140);
    const shown = this.anim && !this.anim.got ? done - 1 : me.pts.length;
    const rnd = Math.min(Math.ceil(this.n / ROUND) - 1, Math.floor(Math.min(shown, this.n - 1) / ROUND)), left = ROUND - (shown - rnd * ROUND);
    for (let i = 0; i < left; i++) { const y = 66 + i * 28; c.fillStyle = '#e8202c'; c.beginPath(); c.arc(17, y, 11, 0, 7); c.fill(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(17, y, 10, 0.3, 2.8); c.stroke(); star(c, 17, y + 0.5, 6); c.fillStyle = '#ffe11f'; c.fill(); }
    this.sp.draw(c, dt);
    if (this.pop) { this.pop.t += dt; shout(c, '+' + this.pop.s, this.pop.x, this.pop.y - 20 - this.pop.t * 40, this.pop.t, 1, this.pop.s >= 50 ? 'feuer' : 'blau', this.pop.s >= 50 ? 56 : 42); }
    if (this.ruf) { this.ruf.t += dt; shout(c, this.ruf.s, 180, 330, this.ruf.t, 1.3, 'blau', 46, 320); }
    c.restore(); this.sw.draw(c);
  }
  // Automat: Holzbahn, gelb-braune Zackenschienen, silberne Bügel, cremefarbene Ringe
  board(c) {
    const U = 580 + E, M = 194 + E, T1 = M / 194; c.fillStyle = lin(c, 0, -OY, 0, U, '#12060a', '#240c10', '#160708'); c.fillRect(-OX, -OY, W, H);
    const q = (f, ...p) => { c.fillStyle = f; c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); };
    q(lin(c, 0, 0, 0, 380, '#3a0f14', '#5e1f1c', '#742c22'), [36, 0], [324, 0], [324, 392], [36, 392]); // Rückwand
    q(lin(c, 0, -OY, 0, 26, '#0a211a', '#12402f', '#1c5a45'), [-OX, -OY], [360 + OX, -OY], [360 + OX, 26], [-OX, 26]); for (let i = -2 - Math.ceil(OX / 24); i < 14 + OX / 24; i++) q('#e9d56b', [36 + i * 24, 26], [60 + i * 24, 26], [48 + i * 24, 38]);
    grain(c, 36, 40, 288, 340, 900, 'rgba(255,190,150,.05)', 'rgba(30,0,0,.16)', 2.4);
    for (const s of [-1, 1]) { // Gitter und Bügel an der Seite
      const X = (x) => 180 + s * x; q(lin(c, X(144), 0, X(180), 0, '#1a1c22', '#2f333d'), [X(147), 0], [X(180), 0], [X(180), 420], [X(147), 392]);
      c.lineCap = 'round'; for (const [x, w] of [[151, 9], [173, 9]]) { c.strokeStyle = '#4d525e'; c.lineWidth = w; c.beginPath(); c.moveTo(X(x), -5); c.lineTo(X(x), 372 + (x - 150)); c.stroke(); c.strokeStyle = lin(c, X(x) - w / 2, 0, X(x) + w / 2, 0, '#8d94a3', '#f2f4f8', '#777e8d'); c.lineWidth = w - 2.5; c.stroke(); }
    }
    // Bahn
    c.save(); c.beginPath(); for (const [x, y] of [[84, 386], [276, 386], [276 + 46 * T1, U], [84 - 46 * T1, U]]) c.lineTo(x, y); c.clip(); c.fillStyle = lin(c, 0, 386, 0, U, '#8d4a26', '#a65a30', '#b8683a'); c.fillRect(-OX, 386, W, M);
    for (let i = 0; i < 90 * T1; i++) { const u = ((i * 37) % 91) / 91, x = 84 + u * 192, y = 386 + ((i * 53) % (M - 4)), e = 38 + u * 284; c.strokeStyle = i % 2 ? 'rgba(70,25,5,.22)' : 'rgba(255,200,150,.12)'; c.lineWidth = 1; const t0 = (y - 386) / 194, t1 = Math.min(T1, t0 + 0.16); c.beginPath(); c.moveTo(x + (e - x) * t0, y); c.lineTo(x + (e - x) * t1, 386 + t1 * 194); c.stroke(); } c.restore();
    for (const s of [-1, 1]) { // Zackenschienen
      const X = (x) => 180 + s * x, a = (t) => [96 + 46 * t, 386 + 194 * t], b = (t) => [138 + 62 * t, 386 + 194 * t]; q('#2a1206', [X(96), 386], [X(103), 386], [X(103 + 49 * T1), U], [X(96 + 46 * T1), U]);
      c.save(); c.beginPath(); for (const [x, y] of [[X(103), 386], [X(140), 386], [X(140 + 60 * T1), U], [X(103 + 49 * T1), U]]) c.lineTo(x, y); c.clip(); c.fillStyle = '#d8c04e'; c.fillRect(-OX, 380, W, M + 6); for (let k = -1; k < 9 * T1; k++) { const t = k / 7, m = 0.075; const p = (u, o) => { const [x0, y0] = a(u), [x1] = b(u); return [X(x0 + (x1 - x0) * o + 6 * (1 - o)), y0]; }; q('#8b5a48', p(t, 0), p(t + m, 0.5), p(t, 1), p(t + m, 1), p(t + 2 * m, 0.5), p(t + m, 0)); } c.fillStyle = lin(c, 0, 386, 0, U, 'rgba(0,0,0,.45)', 'rgba(0,0,0,0)'); c.fillRect(-OX, 386, W, M); c.restore();
      c.strokeStyle = '#25365a'; c.lineWidth = 7; c.beginPath(); c.moveTo(X(141), 386); c.lineTo(X(141 + 62 * T1), U); c.stroke();
    }
    c.fillStyle = lin(c, 0, 372, 0, 396, '#e8a06a', '#a65a30', '#5a2a12'); rr(c, 78, 376, 204, 18, 8); c.fill();
    // Außenrand der Fangwanne mit der 10
    const wanne = (o) => { c.beginPath(); c.moveTo(39, 44); c.lineTo(39, 286 + o); c.bezierCurveTo(39, 340 + o, 90, 362 + o, 180, 362 + o); c.bezierCurveTo(270, 362 + o, 321, 340 + o, 321, 286 + o); c.lineTo(321, 44); };
    c.lineCap = 'butt'; c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 10 * this.stage.k; c.strokeStyle = '#a88f63'; c.lineWidth = 9; wanne(12); c.stroke(); c.restore(); for (let o = 11; o > 0; o -= 1.5) { c.strokeStyle = tint('#e4cfa0', -o * 0.02); wanne(o); c.stroke(); } c.strokeStyle = '#fbf1d6'; c.lineWidth = 7; wanne(0); c.stroke();
    this.zahl(c, 10, 180, 372, 15);
    // Ringe als Zylinder: hinten zuerst, die Zahl steht vorn auf der Wand
    for (const i of [0, 1, 5, 2, 3, 4]) {
      const u = CUPS[i], [x, y] = B(u.x, u.y), rx = u.r * 1.45, ry = u.r * (i === 5 ? 1.12 : 0.8), big = i === 5, hh = 17, w = big ? 8 : 6.5;
      c.save(); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 9 * this.stage.k; c.shadowOffsetY = 5 * this.stage.k; c.fillStyle = '#b39a6d'; c.beginPath(); c.ellipse(x, y + hh, rx + w / 2, ry + w / 2, 0, 0, Math.PI); c.ellipse(x, y, rx + w / 2, ry + w / 2, 0, Math.PI, 0); c.closePath(); c.fill(); c.restore();
      c.fillStyle = lin(c, x - rx, 0, x + rx, 0, '#b89f70', '#f0dfb6', '#fbf0d3', '#e5d1a2', '#a58c60'); c.beginPath(); c.ellipse(x, y + hh, rx + w / 2, ry + w / 2, 0, 0, Math.PI); c.lineTo(x - rx - w / 2, y); c.ellipse(x, y, rx + w / 2, ry + w / 2, 0, Math.PI, 0, true); c.closePath(); c.fill();
      if (big) { c.fillStyle = lin(c, 0, y - ry, 0, y + ry, '#4a1c14', '#8a4a22', '#a5642c'); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); } else { const g = c.createRadialGradient(x, y + ry * 0.7, 1, x, y, rx); g.addColorStop(0, '#6b5636'); g.addColorStop(0.55, '#2a2013'); g.addColorStop(1, '#0f0b06'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); }
      c.strokeStyle = '#fff6df'; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.stroke(); c.strokeStyle = 'rgba(120,90,45,.55)'; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, rx - w / 2, ry - w / 2, 0, 0, 7); c.stroke();
      this.zahl(c, u.pts, x, y + ry + (big ? 13 : 11), big ? 16 : u.pts === 100 ? 12 : 13);
    }
    c.fillStyle = 'rgba(0,0,0,.82)'; rr(c, 2, 48, 30, 266, 7); c.fill(); // Schacht mit den restlichen Kugeln
  }
  zahl(c, n, x, y, s) { c.font = `800 ${s}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3a2a16'; c.fillText(n, x, y); }
  destroy() { clearTimeout(this.wt); this.stage.destroy(); }
}
