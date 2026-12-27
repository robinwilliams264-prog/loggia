// Blechschaden: Roboter-Arena von der Seite gesehen, Regeln nach Platos "Brawlbots".
// Alle planen gleichzeitig verdeckt einen Zug, dann passiert alles auf einmal. Schüsse und Sprünge fliegen im Bogen.
// Sprung und Rakete gehen immer, die zwei Spezialwaffen brauchen danach Pause. Ohne Energie oder im Wasser ist man raus.
// Nur + - * / und Wurzel, fester Takt: Server und Handys rechnen dasselbe.
export const AW = 400, AH = 440, SEA = 422, CX = 200, CY = 220, DT = 1 / 60, PLAN = 20, COOL = 3, ITEM_R = 13, G = 520;
export const BLECH_MODES = {
  eins: { label: '1', name: '1 Sieg', info: 'Eine Runde entscheidet', wins: 1 },
  zwei: { label: '2', name: '2 Siege', info: 'Wer zuerst 2 Runden gewinnt', wins: 2 },
  drei: { label: '3', name: '3 Siege', info: 'Wer zuerst 3 Runden gewinnt', wins: 3 },
};
// t: rocket fliegt im Bogen (g = wie stark die Schwerkraft zieht), jump Sprung, sky von oben, ring rundherum, shield Schild, port Teleport. push < 0 zieht an.
export const WEAPONS = {
  sprung: { name: 'Sprung', info: 'Ausweichen, Kisten holen oder jemandem aufs Dach', t: 'jump', k: 1, dmg: 24, push: 150, R: 20 },
  rakete: { name: 'Rakete', info: 'Fliegt im Bogen und explodiert beim ersten Treffer', t: 'rocket', v: 440, g: 1, dmg: 44, push: 210, R: 30 },
  praller: { name: 'Hüpfgranate', info: 'Prallt dreimal ab, bevor sie hochgeht', t: 'rocket', v: 420, g: 1, dmg: 58, push: 250, R: 36, bounce: 3 },
  schild: { name: 'Schild', info: 'Fängt diesen Zug das meiste ab', t: 'shield' },
  trio: { name: 'Dreierpack', info: 'Drei kleine Raketen im Fächer', t: 'rocket', v: 440, g: 1, dmg: 33, push: 130, R: 24, fan: true },
  satz: { name: 'Riesensatz', info: 'Springt viel weiter und schlägt ein', t: 'jump', k: 1.4, dmg: 46, push: 260, R: 46 },
  toast: { name: 'Durchschuss', info: 'Heißer Toast fliegt durch Wände und Roboter', t: 'rocket', v: 520, g: 0.35, dmg: 42, push: 150, R: 22, pierce: true },
  bombe: { name: 'Bombe', info: 'Schwer, fliegt kurz, macht ein großes Loch', t: 'rocket', v: 360, g: 1, dmg: 56, push: 280, R: 56 },
  blitz: { name: 'Blitz', info: 'Schlägt genau dort ein, wohin du zielst', t: 'sky', range: 260, dmg: 54, push: 110, R: 32 },
  gas: { name: 'Gaswolke', info: 'Wer drinsteht, verliert drei Züge lang je 10', t: 'rocket', v: 400, g: 1, dmg: 20, push: 40, R: 56, pois: true },
  sog: { name: 'Strudel', info: 'Zieht alle zur Stelle, auch ins Wasser', t: 'rocket', v: 420, g: 1, dmg: 22, push: -300, R: 96 },
  stampfer: { name: 'Stampfer', info: 'Stößt alle rundherum weg', t: 'ring', dmg: 46, push: 330, R: 78 },
  frost: { name: 'Frostrakete', info: 'Getroffene können im nächsten Zug nicht springen', t: 'rocket', v: 440, g: 1, dmg: 38, push: 140, R: 32, ice: true },
  port: { name: 'Teleport', info: 'Taucht woanders wieder auf und stößt alle weg', t: 'port', range: 260, dmg: 32, push: 230, R: 44 },
};
// jump = Absprungtempo, aim = so viele Rechenschritte zeigt die gepunktete Ziellinie (Genauigkeit)
export const BOTS = [
  { name: 'Tonne', info: 'Schwer, hält am meisten aus', r: 22, m: 1.4, hp: 138, jump: 330, aim: 30, sp: ['praller', 'schild'] },
  { name: 'Mofa', info: 'Leicht und schnell, fliegt aber weit weg', r: 19, m: 0.85, hp: 112, jump: 390, aim: 56, sp: ['trio', 'satz'] },
  { name: 'Toaster', info: 'Trifft durch alles hindurch', r: 20, m: 1.1, hp: 125, jump: 350, aim: 42, sp: ['toast', 'bombe'] },
  { name: 'Mixer', info: 'Zielt genau, vergiftet Gegner', r: 19, m: 1, hp: 126, jump: 360, aim: 56, sp: ['blitz', 'gas'] },
  { name: 'Sauger', info: 'Schwer, zieht und schubst', r: 22, m: 1.3, hp: 138, jump: 335, aim: 30, sp: ['sog', 'stampfer'] },
  { name: 'Eisbox', info: 'Friert ein und taucht woanders auf', r: 20, m: 1.05, hp: 125, jump: 350, aim: 44, sp: ['frost', 'port'] },
];
for (const id in WEAPONS) WEAPONS[id].id = id;
export const weapons = (k) => ['sprung', 'rakete', ...BOTS[k].sp].map((id) => WEAPONS[id]);
export const ITEMS = [
  { name: 'Reparatur', info: '+40 Energie' }, { name: 'Abkühlung', info: 'Spezialwaffen sofort wieder bereit' }, { name: 'Mehr Schaden', info: '50 % mehr Schaden, 3 Züge' },
  { name: 'Panzerung', info: '50 % weniger Schaden, 3 Züge' }, { name: 'Gift', info: 'Wen du rammst, der verliert je Zug 10' }, { name: 'Eis', info: 'Wen du rammst, der kann nicht springen' },
];
// Karten: p = Plattformen [x, y, Breite, Höhe]; bis 16 hoch springt man von unten durch. s = Startplätze [x, Oberkante]. tele = grüne Teleporter an beiden Rändern
export const MAPS = [
  { name: 'Dschungel 1', th: 'wald', p: [[30, 360, 340, 80], [55, 272, 84, 14], [158, 224, 84, 14], [261, 272, 84, 14]], s: [[60, 360], [340, 360], [97, 272], [303, 272]] },
  { name: 'Dschungel 2', th: 'wald', tele: true, p: [[0, 350, 145, 90], [255, 350, 145, 90], [158, 296, 84, 14], [40, 226, 92, 14], [268, 226, 92, 14]], s: [[70, 350], [330, 350], [86, 226], [314, 226]] },
  { name: 'Dschungel 3', th: 'wald', p: [[20, 380, 120, 60], [140, 326, 120, 114], [260, 380, 120, 60], [36, 262, 84, 14], [280, 262, 84, 14], [158, 190, 84, 14]], s: [[60, 380], [340, 380], [78, 262], [322, 262]] },
  { name: 'Neonstadt 1', th: 'neon', tele: true, p: [[0, 330, 100, 110], [150, 372, 100, 68], [300, 330, 100, 110], [112, 254, 176, 14]], s: [[50, 330], [350, 330], [200, 372], [200, 254]] },
  { name: 'Neonstadt 2', th: 'neon', tele: true, p: [[60, 370, 280, 70], [0, 288, 76, 14], [324, 288, 76, 14], [130, 274, 140, 14], [160, 184, 80, 14]], s: [[100, 370], [300, 370], [36, 288], [364, 288]] },
  { name: 'Neonstadt 3', th: 'neon', p: [[24, 300, 84, 140], [292, 300, 84, 140], [130, 356, 140, 14], [130, 236, 140, 14]], s: [[62, 300], [338, 300], [200, 356], [200, 236]] },
  { name: 'Eishöhle 1', th: 'eis', p: [[36, 360, 328, 80], [90, 266, 220, 14]], s: [[70, 360], [330, 360], [130, 266], [270, 266]] },
  { name: 'Eishöhle 2', th: 'eis', tele: true, p: [[0, 352, 124, 88], [166, 384, 68, 56], [276, 352, 124, 88], [84, 256, 84, 14], [232, 256, 84, 14], [158, 166, 84, 14]], s: [[50, 352], [350, 352], [126, 256], [274, 256]] },
];
const thick = (p) => p[3] > 16;
const inRect = (p, x, y, q) => x > p[0] - q && x < p[0] + p[2] + q && y > p[1] - q && y < p[1] + p[3] + q;
// Oberste Fläche unter (oder an) einem Punkt; SEA = nur Wasser
export const floor = (map, x, y) => { let t = SEA; for (const p of MAPS[map].p) if (x > p[0] && x < p[0] + p[2] && p[1] >= y - 1 && p[1] < t) t = p[1]; return t; };
export const newRound = (kinds, alive, map = 0) => ({ map, turn: 0, items: [], air: [],
  b: kinds.map((k, i) => { const [x, y] = MAPS[map].s[i]; return { k, x, y: y - BOTS[k].r, hp: BOTS[k].hp, up: !!alive[i], cd: [0, 0], pow: 0, arm: 0, pois: 0, froz: 0, venom: 0, ice: 0 }; }) });
// a: 0 Sprung, 1 Rakete, 2 und 3 Spezialwaffen
export const needsAim = (k, a) => !['shield', 'ring'].includes(weapons(k)[a].t);
export function validAct(d, b) {
  if (![d.a, d.x, d.y].every(Number.isInteger) || d.a < 0 || d.a > 3 || d.x * d.x + d.y * d.y > 101 * 101) return false;
  return !(d.a > 1 && b.cd[d.a - 2]) && !(b.froz && weapons(b.k)[d.a].t === 'jump') && (!needsAim(b.k, d.a) || d.x !== 0 || d.y !== 0);
}
const near = (x, y, px, py, r) => (x - px) * (x - px) + (y - py) * (y - py) < r * r;
const FAN = [[1, 0], [0.985, 0.174], [0.985, -0.174]], clampX = (x) => (x < 14 ? 14 : x > AW - 14 ? AW - 14 : x);
export const target = (b, W, d) => { const x = clampX(b.x + d.x / 100 * W.range), y = b.y + d.y / 100 * W.range; return [x, y < 20 ? 20 : y > SEA - 30 ? SEA - 30 : y]; };

// acts[i] = {a, x, y} oder null; (x, y) ist Richtung mal Kraft, Länge höchstens 100
export function newFight(st, acts) {
  const w = { map: st.map, n: 0, over: false, shots: [], ev: [], items: st.items.map((q) => ({ ...q })), air: (st.air || []).map((x, i) => ({ x, n: 40 + i * 16 })),
    b: st.b.map((b) => ({ ...b, cd: [...b.cd], vx: 0, vy: 0, on: true, shield: false, jw: null })) };
  acts.forEach((d, i) => {
    const b = w.b[i];
    if (!d || !b.up) return;
    const W = weapons(b.k)[d.a], B = BOTS[b.k], l = Math.sqrt(d.x * d.x + d.y * d.y) || 1;
    if (d.a > 1) b.cd[d.a - 2] = COOL + 1;
    if (W.t === 'rocket') for (const [c, s] of W.fan ? FAN : [FAN[0]]) {
      const x = d.x * c - d.y * s, y = d.x * s + d.y * c;
      w.shots.push({ W, by: i, x: b.x + x / l * (B.r + 7), y: b.y - 4 + y / l * (B.r + 7), vx: x / 100 * W.v, vy: y / 100 * W.v, n: 0, left: W.bounce || 0, done: [] });
    }
    if (W.t === 'shield') b.shield = true;
    if (W.t === 'ring') b.ring = { W, n: 18 };
    if (W.t === 'sky') { const [x, y] = target(b, W, d); w.shots.push({ W, by: i, x, y: floor(w.map, x, y), vx: 0, vy: 0, n: 0 }); }
    if (W.t === 'port') { const [x, y] = target(b, W, d); b.tele = { W, n: 24, x, y }; }
    if (W.t === 'jump') { b.on = false; b.jw = W; b.vx = d.x / 100 * B.jump * W.k; b.vy = d.y / 100 * B.jump * W.k; }
  });
  return w;
}
function boom(w, x, y, W, by, skip = -1) {
  w.ev.push(['boom', x, y, W.R, W.t === 'sky' ? 'sky' : W.push < 0 ? 'sog' : W.pois ? 'gas' : W.ice ? 'ice' : '']);
  w.b.forEach((b, i) => {
    if (!b.up || i === skip) return;
    const dx = b.x - x, dy = b.y - y, d = Math.sqrt(dx * dx + dy * dy), B = BOTS[b.k], q = W.R + B.r;
    if (d >= q) return;
    const f = 1 - 0.55 * d / q, h = Math.round(W.dmg * f * (b.shield ? 0.2 : 1) * (b.arm ? 0.5 : 1) * (by >= 0 && w.b[by].pow ? 1.5 : 1));
    b.hp -= h; w.ev.push(['hit', i, h]);
    if (W.pois && !b.shield) b.pois = 3;
    if (W.ice && !b.shield) b.froz = 2;
    const ux = d > 0.01 ? dx / d : 0, uy = d > 0.01 ? dy / d : -1, P = W.push * (W.push < 0 ? 0.35 + d / q : f) * (b.shield ? 0.35 : 1) / B.m;
    b.vx += ux * P; b.vy += uy * P * 0.6 - (P < 0 ? -P : P) * 0.45; if (b.vy < 0) b.on = false; // hebt ein Stück ab
  });
}
const DEATH = { R: 48, dmg: 28, push: 220 }, VENOM = 10, AIR = { R: 42, dmg: 40, push: 220, v: 420, g: 0.3 };
export function stepFight(w) {
  w.ev = [];
  if (w.over) return;
  w.n++;
  const M = MAPS[w.map];
  for (const a of w.air) if (a.n === w.n) w.shots.push({ W: AIR, by: -1, x: a.x, y: -30, vx: 0, vy: 260, n: 0, left: 0, done: [] });
  for (const s of w.shots) {
    const { W } = s; s.n++;
    if (W.t === 'sky') { if (s.n >= 48) { s.dead = true; const top = w.b.reduce((t, b) => (b.up && b.x - s.x < BOTS[b.k].r && s.x - b.x < BOTS[b.k].r && b.y < s.y && b.y > s.y - 60 && b.y < t ? b.y : t), s.y); boom(w, s.x, top, W, s.by); } continue; }
    const px = s.x, py = s.y; s.vy += G * W.g * DT; s.x += s.vx * DT; s.y += s.vy * DT;
    if (M.tele) { if (s.x < 0) { w.ev.push(['port', 2, s.y, AW - 2]); s.x += AW; } else if (s.x > AW) { w.ev.push(['port', AW - 2, s.y, 2]); s.x -= AW; } }
    if (s.y > SEA) { s.dead = true; w.ev.push(['splash', s.x, SEA]); continue; }
    if (s.x < -60 || s.x > AW + 60 || s.y < -900) { s.dead = true; continue; }
    const wall = !W.pierce && M.p.find((p) => inRect(p, s.x, s.y, 4)); let hit = !!wall;
    if (wall && s.left > 0) { // abprallen: an der Seite zurück, sonst hoch oder runter
      hit = false; s.left--; const side = !inRect(wall, px, s.y, 4); s.x = px; s.y = py; if (side) s.vx = -s.vx * 0.8; else { s.vy = -s.vy * 0.72; s.vx *= 0.86; } w.ev.push(['clack', px, py]);
    }
    w.b.forEach((b, i) => { if (b.up && (i !== s.by || s.n > 25) && !s.done.includes(i) && near(s.x, s.y, b.x, b.y, BOTS[b.k].r + 6)) { hit = true; if (W.pierce) s.done.push(i); } });
    if (hit) { s.dead = !W.pierce; boom(w, s.x, s.y, W, s.by, W.pierce ? s.by : -1); }
  }
  w.shots = w.shots.filter((s) => !s.dead);
  let moving = w.shots.length > 0 || w.air.some((a) => a.n > w.n);
  w.b.forEach((b, i) => {
    if (!b.up) return;
    const { r } = BOTS[b.k];
    if (b.ring) { moving = true; if (--b.ring.n <= 0) { const { W } = b.ring; b.ring = null; boom(w, b.x, b.y, W, i, i); } }
    if (b.tele) { moving = true; if (--b.tele.n <= 0) { const { W, x } = b.tele; let { y } = b.tele; b.tele = null; for (const p of M.p) if (thick(p) && inRect(p, x, y, r - 1)) y = p[1] - r; w.ev.push(['port', b.x, b.y, x, y]); b.x = x; b.y = y; b.vx = b.vy = 0; b.on = false; boom(w, x, y, W, i, i); } }
    if (!b.on) b.vy += G * DT;
    const py = b.y; b.x += b.vx * DT; b.y += b.vy * DT;
    if (M.tele) { if (b.x < 0) { w.ev.push(['port', 2, b.y, AW - 2]); b.x += AW; } else if (b.x > AW) { w.ev.push(['port', AW - 2, b.y, 2]); b.x -= AW; } }
    const was = b.on; b.on = false;
    for (const p of M.p) {
      const over = b.x > p[0] - 5 && b.x < p[0] + p[2] + 5;
      if (over && b.vy >= 0 && py + r <= p[1] + 1 && b.y + r >= p[1] - 0.01) {
        b.y = p[1] - r; b.on = true;
        if (!was) { if (b.vy > 90) w.ev.push(['land', b.x, p[1]]); if (b.jw) { const W = b.jw; b.jw = null; b.vx *= 0.25; b.vy = 0; if (W.k > 1 || w.b.some((q, j) => j !== i && q.up && near(q.x, q.y, b.x, b.y, W.R + BOTS[q.k].r))) boom(w, b.x, b.y + r * 0.5, W, i, i); } }
        if (b.vy > 0) b.vy = 0;
      } else if (thick(p) && b.y + r > p[1] + 2 && b.x + r * 0.8 > p[0] && b.x - r * 0.8 < p[0] + p[2]) { // seitlich gegen einen Block
        if (b.x < p[0] + p[2] / 2) { b.x = p[0] - r * 0.8; if (b.vx > 0) b.vx *= -0.3; } else { b.x = p[0] + p[2] + r * 0.8; if (b.vx < 0) b.vx *= -0.3; }
      }
    }
    if (b.on && b.vx !== 0) { const f = (M.th === 'eis' ? 260 : 620) * DT, v = b.vx < 0 ? -b.vx : b.vx; b.vx = v <= f ? 0 : b.vx * (v - f) / v; }
    if (!b.on || b.vx !== 0 || b.vy !== 0) moving = true;
    for (const q of w.items) if (!q.got && near(b.x, b.y, q.x, q.y, r + ITEM_R)) {
      q.got = true; w.ev.push(['item', i, q.t, q.x, q.y]);
      if (q.t === 0) b.hp = Math.min(BOTS[b.k].hp, b.hp + 40); else if (q.t === 1) b.cd = [0, 0]; else if (q.t === 2) b.pow = 4; else if (q.t === 3) b.arm = 4; else if (q.t === 4) b.venom = 1; else b.ice = 1;
    }
  });
  const infect = (a, b, j) => { if (a.venom) { a.venom = 0; b.pois = 3; w.ev.push(['sick', j, 'gas']); } if (a.ice) { a.ice = 0; b.froz = 2; w.ev.push(['sick', j, 'ice']); } };
  w.b.forEach((a, i) => {
    if (a.up) for (let j = i + 1; j < w.b.length; j++) {
      const b = w.b[j], q = BOTS[a.k].r + BOTS[b.k].r, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (!b.up || d2 >= q * q) continue;
      const d = Math.sqrt(d2) || 1, ma = 1 / BOTS[a.k].m, mb = 1 / BOTS[b.k].m, S = ma + mb, both = a.on && b.on, ov = both ? Math.sqrt(q * q - dy * dy) - (dx < 0 ? -dx : dx) + 0.01 : q - d; let nx = dx / d; const ny = dy / d; if (nx < 0.3 && nx > -0.3) nx = nx < 0 ? -0.3 : 0.3; // wer genau obendrauf sitzt, rutscht ab
      const sx = both ? (nx < 0 ? -1 : 1) : nx; a.x -= sx * ov * ma / S; b.x += sx * ov * mb / S; if (!a.on) a.y -= ny * ov * 0.5; if (!b.on) b.y += ny * ov * 0.5;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; if (rel > 0) { const k = 1.4 * rel / S; a.vx -= k * ma * nx; b.vx += k * mb * nx; if (!a.on) a.vy -= k * ma * ny; if (!b.on) b.vy += k * mb * ny; if (rel > 60) w.ev.push(['clack', a.x + nx * 18, a.y + ny * 18]); }
      const v = a.venom, c = a.ice; infect(b, a, i); a.venom = v; a.ice = c; infect(a, b, j); if (!both) moving = true;
    }
  });
  if (!moving && w.n > 30 && !w.tick) { w.tick = w.n; w.b.forEach((b, i) => { if (b.up && b.pois) { b.pois--; b.hp -= VENOM; w.ev.push(['hit', i, VENOM, 'gas']); } }); } // Gift wirkt am Ende des Zuges
  w.b.forEach((b, i) => {
    if (!b.up) return;
    if (b.y > SEA || b.x < -30 || b.x > AW + 30) { b.up = false; b.hp = 0; w.ev.push(['fall', i]); } else if (b.hp <= 0) { b.up = false; b.hp = 0; moving = true; w.ev.push(['dead', i]); boom(w, b.x, b.y, DEATH, i, i); } // kaputt: explodiert und trifft, wer danebensteht
  });
  if ((!moving && w.tick && w.n > w.tick + 25) || w.n > 600) w.over = true;
}
// Gepunktete Ziellinie: rechnet den eigenen Zug mit derselben Physik vor. Endet beim Einschlag oder nach `max` Schritten.
export function path(st, i, d, max) {
  const w = newFight({ ...st, items: [], air: [] }, st.b.map((_, j) => (j === i ? d : null))), W = weapons(st.b[i].k)[d.a], out = (W.t === 'jump' ? [w.b[i]] : w.shots).map((o) => ({ o, p: [[o.x, o.y]], on: true }));
  for (let n = 0; n < max && out.some((q) => q.on); n++) { stepFight(w); for (const q of out) if (q.on) { if (q.o.dead || (W.t === 'jump' && q.o.on) || !w.b[i].up) q.on = false; q.p.push([q.o.x, q.o.y]); } }
  return out.map((q) => q.p);
}
export function runFight(st, acts) {
  const w = newFight(st, acts);
  while (!w.over) stepFight(w);
  const dn = (v) => (v > 0 ? v - 1 : 0), live = w.b.filter((b) => b.up).length;
  // Bleibt niemand übrig, gewinnen alle, die in diesem Zug ausgefallen sind
  const win = live === 1 ? [w.b.findIndex((b) => b.up)] : live ? [] : st.b.map((b, i) => (b.up ? i : -1)).filter((i) => i >= 0);
  return { n: w.n, win, live, st: { map: st.map, turn: st.turn + 1, air: [], items: w.items.filter((q) => !q.got),
    b: w.b.map(({ k, x, y, hp, up, cd, pow, arm, pois, froz, venom, ice, on }) => ({ k, x, y: up && !on ? floor(w.map, x, y) - BOTS[k].r : y, hp, up, cd: cd.map(dn), pow: dn(pow), arm: dn(arm), pois, froz: dn(froz), venom, ice })) } };
}
// Neue Kisten und angekündigte Luftangriffe; das würfelt nur der Server
export function spawn(st, rnd = Math.random) {
  const s = { ...st, items: [...st.items], air: [] }, up = st.b.filter((b) => b.up), n = st.turn < 4 ? 0 : Math.min(5, Math.floor((st.turn - 1) / 3));
  for (let k = 0; k < n; k++) s.air.push(Math.round(clampX(k % 2 || st.turn > 11 ? up[Math.floor(rnd() * up.length)]?.x + (rnd() - 0.5) * 50 || CX : 30 + rnd() * (AW - 60))));
  if (s.items.length < 3 && rnd() < 0.7) for (let k = 0; k < 20; k++) {
    const p = MAPS[st.map].p[Math.floor(rnd() * MAPS[st.map].p.length)], x = Math.round(p[0] + 16 + rnd() * (p[2] - 32)), y = p[1] - 14;
    if (st.b.some((b) => b.up && near(x, y, b.x, b.y, 46)) || s.items.some((q) => near(x, y, q.x, q.y, 40)) || MAPS[st.map].p.some((q) => q !== p && thick(q) && inRect(q, x, y, 14))) continue;
    s.items.push({ t: Math.floor(rnd() * ITEMS.length), x, y }); break;
  }
  return s;
}
// Übungsgegner: spielt ein paar Ideen im Kopf durch und nimmt die beste
export function botAct(st, i, rnd = Math.random, tries = 16) {
  const me = st.b[i], foes = st.b.filter((b, j) => j !== i && b.up); if (!foes.length || !me.up) return null;
  let best = null, top = -1e9;
  for (let k = 0; k < tries; k++) {
    const a = [1, 1, 0, 2, 3][Math.floor(rnd() * 5)], f = foes[Math.floor(rnd() * foes.length)], W = weapons(me.k)[a], dir = f.x < me.x ? -1 : 1, d = { a, x: 0, y: 0 };
    if (W.t === 'sky' || W.t === 'port') { let x = (f.x - me.x + (rnd() - 0.5) * 60) / W.range * 100, y = (f.y - me.y - (W.t === 'port' ? 30 : 0)) / W.range * 100; const l = Math.sqrt(x * x + y * y); if (l > 98) { x *= 98 / l; y *= 98 / l; } d.x = Math.trunc(x); d.y = Math.trunc(y) || 1; }
    else if (needsAim(me.k, a)) { const ux = dir * (rnd() < 0.85 ? 1 : -1) * (0.15 + rnd()), uy = 0.25 - rnd() * 1.3, l = Math.sqrt(ux * ux + uy * uy), p = 45 + rnd() * 54; d.x = Math.trunc(ux / l * p); d.y = Math.trunc(uy / l * p) || -1; }
    if (!validAct(d, me)) continue;
    const r = runFight(st, st.b.map((_, j) => (j === i ? d : null))).st; let s = rnd() * 14 + (W.t === 'shield' ? 6 + st.air.length * 8 : 0);
    r.b.forEach((b, j) => { if (!st.b[j].up) return; const lost = st.b[j].hp - b.hp; if (j === i) s -= lost * 1.1 + (b.up ? 0 : 150) + (b.froz ? 5 : 0); else s += lost + (b.up ? 0 : 60) + b.pois * 6; });
    s += (st.items.length - r.items.length) * 14; if (s > top) { top = s; best = d; }
  }
  return best || { a: 1, x: foes[0].x < me.x ? -60 : 60, y: -60 };
}
