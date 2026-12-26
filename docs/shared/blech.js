// Blechschaden: Alle planen gleichzeitig verdeckt einen Zug, dann passiert alles auf einmal.
// Wer keine Energie mehr hat oder ins Wasser fällt, ist raus. Nur + - * / und Wurzel, fester Takt.
export const AW = 360, AH = 420, CX = 180, CY = 210, R0 = 166, DT = 1 / 60, PLAN = 15;
export const BLECH_MODES = {
  eins: { label: '1', name: '1 Sieg', info: 'Eine Runde entscheidet', wins: 1 },
  zwei: { label: '2', name: '2 Siege', info: 'Wer zuerst 2 Runden gewinnt', wins: 2 },
  drei: { label: '3', name: '3 Siege', info: 'Wer zuerst 3 Runden gewinnt', wins: 3 },
};
export const BOTS = [
  { name: 'Tonne', info: 'Zäh und schwer', r: 21, m: 1.35, hp: 105, jump: 110, dmg: 1 },
  { name: 'Mofa', info: 'Springt weit, fliegt leicht weg', r: 17, m: 1, hp: 100, jump: 175, dmg: 1 },
  { name: 'Toaster', info: 'Teilt am meisten aus', r: 19, m: 1.15, hp: 100, jump: 130, dmg: 1.25 },
];
export const ACTS = [
  { name: 'Rakete', info: 'Fliegt geradeaus bis zum ersten Treffer' }, { name: 'Bombe', info: 'Fliegt im Bogen, je weiter du ziehst' },
  { name: 'Schild', info: 'Fängt diesen Zug das meiste ab' }, { name: 'Sprung', info: 'Ausweichen oder jemandem aufs Dach' },
];
export const BOMB = 250, ROCKS = [[[180, 210]], [[118, 210], [242, 210]], [[180, 140], [118, 262], [242, 262]], []], ROCK_R = 17;
const SPOT = { 2: [[0, 1], [0, -1]], 3: [[0, 1], [-0.866, -0.5], [0.866, -0.5]], 4: [[0, 1], [0, -1], [-1, 0], [1, 0]] };
export const newRound = (kinds, alive, round) => ({ r: R0, turn: 0, rocks: ROCKS[round % ROCKS.length],
  b: kinds.map((k, i) => { const [x, y] = SPOT[Math.max(2, kinds.length)][i]; return { k, x: CX + x * 112, y: CY + y * 112, hp: BOTS[k].hp, up: !!alive[i] }; }) });
export const validAct = (d) => Number.isInteger(d.a) && d.a >= 0 && d.a < 4 && Number.isInteger(d.x) && Number.isInteger(d.y) && d.x * d.x + d.y * d.y <= 101 * 101 && (d.a === 2 || d.x !== 0 || d.y !== 0);
// acts[i] = {a, x, y} oder null; (x, y) ist Richtung mal Kraft, Länge höchstens 100
export function newFight(st, acts) {
  const w = { r: st.r, rocks: st.rocks, n: 0, over: false, shots: [], ev: [], b: st.b.map((b) => ({ ...b, vx: 0, vy: 0, air: 0, shield: false })) };
  acts.forEach((d, i) => {
    const b = w.b[i];
    if (!d || !b.up) return;
    const l = Math.sqrt(d.x * d.x + d.y * d.y) || 1, ux = d.x / l, uy = d.y / l, p = l > 100 ? 1 : l / 100, B = BOTS[b.k];
    if (d.a === 0) w.shots.push({ a: 0, by: i, x: b.x + ux * (B.r + 7), y: b.y + uy * (B.r + 7), vx: ux * 430, vy: uy * 430, n: 0 });
    if (d.a === 1) w.shots.push({ a: 1, by: i, x: b.x, y: b.y, vx: ux * p * BOMB / 0.9, vy: uy * p * BOMB / 0.9, n: 0 });
    if (d.a === 2) b.shield = true;
    if (d.a === 3) { b.air = 36; b.vx = ux * p * B.jump / 0.6; b.vy = uy * p * B.jump / 0.6; }
  });
  return w;
}
function boom(w, x, y, R, dmg, push, by, skip = -1) {
  w.ev.push(['boom', x, y, R]);
  w.b.forEach((b, i) => {
    if (!b.up || b.air > 0 || i === skip) return;
    const dx = b.x - x, dy = b.y - y, d = Math.sqrt(dx * dx + dy * dy), B = BOTS[b.k], q = R + B.r;
    if (d >= q) return;
    const f = 1 - 0.6 * d / q, s = b.shield ? 0.2 : 1, h = Math.round(dmg * f * s * BOTS[w.b[by].k].dmg);
    b.hp -= h; w.ev.push(['hit', i, h]);
    const ux = d > 0.01 ? dx / d : 0, uy = d > 0.01 ? dy / d : -1;
    b.vx += ux * push * f * (b.shield ? 0.35 : 1) / B.m; b.vy += uy * push * f * (b.shield ? 0.35 : 1) / B.m;
  });
}
export function stepFight(w) {
  w.ev = [];
  if (w.over) return;
  w.n++;
  for (const s of w.shots) {
    s.x += s.vx * DT; s.y += s.vy * DT; s.n++;
    if (s.a === 1) { if (s.n >= 54) { s.dead = true; const dx = s.x - CX, dy = s.y - CY; if (dx * dx + dy * dy < w.r * w.r) boom(w, s.x, s.y, 48, 46, 330, s.by); else w.ev.push(['splash', s.x, s.y]); } continue; }
    if (s.x < -20 || s.x > AW + 20 || s.y < -20 || s.y > AH + 20) { s.dead = true; continue; }
    let hit = w.rocks.some(([x, y]) => (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < (ROCK_R + 5) * (ROCK_R + 5));
    w.b.forEach((b, i) => { if (i !== s.by && b.up && !(b.air > 0)) { const q = BOTS[b.k].r + 5; if ((s.x - b.x) * (s.x - b.x) + (s.y - b.y) * (s.y - b.y) < q * q) hit = true; } });
    if (hit) { s.dead = true; boom(w, s.x, s.y, 22, 48, 300, s.by, s.by); }
  }
  w.shots = w.shots.filter((s) => !s.dead);
  let moving = w.shots.length > 0;
  w.b.forEach((b, i) => {
    if (!b.up) return;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (b.air > 0) { moving = true; if (--b.air === 0) { b.vx *= 0.15; b.vy *= 0.15; const dx = b.x - CX, dy = b.y - CY; if (dx * dx + dy * dy < w.r * w.r) boom(w, b.x, b.y, 24, 30, 240, i, i); } return; }
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);  // auf dem Sandrand rutscht man weiter
    if (v > 0) { const ex = b.x - CX, ey = b.y - CY, edge = w.r - 14, q = v - (ex * ex + ey * ey > edge * edge ? 120 + v * 0.8 : 240 + v * 1.4) * DT; if (q <= 0) { b.vx = 0; b.vy = 0; } else { b.vx *= q / v; b.vy *= q / v; moving = true; } }
  });
  const bump = (a, b, q, ma, mb) => { // ma/mb = 0 heißt unbeweglich
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
    if (d2 >= q * q) return;
    const d = Math.sqrt(d2) || 1, nx = d2 ? dx / d : 1, ny = dy / d, ov = q - d, S = ma + mb;
    a.x -= nx * ov * ma / S; a.y -= ny * ov * ma / S; b.x += nx * ov * mb / S; b.y += ny * ov * mb / S;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) { const k = 1.6 * rel / S; a.vx -= k * ma * nx; a.vy -= k * ma * ny; b.vx += k * mb * nx; b.vy += k * mb * ny; if (rel > 50) w.ev.push(['clack', a.x + nx * 18, a.y + ny * 18]); }
  };
  const on = (b) => b.up && !(b.air > 0);
  w.b.forEach((a, i) => {
    if (!on(a)) return;
    for (let j = i + 1; j < w.b.length; j++) if (on(w.b[j])) bump(a, w.b[j], BOTS[a.k].r + BOTS[w.b[j].k].r, 1 / BOTS[a.k].m, 1 / BOTS[w.b[j].k].m);
    for (const [x, y] of w.rocks) bump({ x, y, vx: 0, vy: 0 }, a, ROCK_R + BOTS[a.k].r, 0, 1);
  });
  w.b.forEach((b, i) => {
    if (!on(b)) return;
    const dx = b.x - CX, dy = b.y - CY;
    if (dx * dx + dy * dy > w.r * w.r) { b.up = false; b.hp = 0; w.ev.push(['fall', i]); } else if (b.hp <= 0) { b.up = false; b.hp = 0; w.ev.push(['dead', i]); }
  });
  if ((!moving && w.n > 40) || w.n > 420) w.over = true;
}
export function runFight(st, acts) {
  const w = newFight(st, acts);
  while (!w.over) stepFight(w);
  const turn = st.turn + 1, r = turn >= 3 ? Math.max(40, st.r - 13) : st.r; // Insel schrumpft ab dem dritten Zug
  return { n: w.n, st: { r, turn, rocks: st.rocks, b: w.b.map(({ k, x, y, hp, up }) => ({ k, x, y, hp, up })) } };
}
export function botAct(st, i, rnd = Math.random) {
  const me = st.b[i], foes = st.b.filter((b, j) => j !== i && b.up), cx = CX - me.x, cy = CY - me.y, cd = Math.sqrt(cx * cx + cy * cy) || 1;
  const vec = (a, x, y, p) => { const l = Math.sqrt(x * x + y * y) || 1; return { a, x: Math.trunc(x / l * p * 99), y: Math.trunc(y / l * p * 99) || (Math.trunc(x / l * p * 99) ? 0 : 1) }; };
  if (!foes.length) return null;
  const rr = st.turn >= 2 ? st.r - 13 : st.r;
  if (cd > rr - 34 && rnd() < 0.8) return vec(3, cx + (rnd() - 0.5) * 60, cy + (rnd() - 0.5) * 60, Math.min(1, (cd - rr * 0.35) / BOTS[me.k].jump));
  const f = foes.sort((a, b) => (a.x - me.x) ** 2 + (a.y - me.y) ** 2 - (b.x - me.x) ** 2 - (b.y - me.y) ** 2)[0], dx = f.x - me.x + (rnd() - 0.5) * 24, dy = f.y - me.y + (rnd() - 0.5) * 24, d = Math.sqrt(dx * dx + dy * dy), q = rnd();
  if (q < 0.45) return vec(0, dx, dy, 1);
  if (q < 0.78) return vec(1, dx, dy, Math.min(1, d / BOMB));
  if (q < 0.88) return { a: 2, x: 0, y: 0 };
  return vec(3, cx + (rnd() - 0.5) * 160, cy + (rnd() - 0.5) * 160, 0.4 + rnd() * 0.4);
}
