// Tischfußball: abwechselnd schnipst jede Seite einen ihrer fünf Korken, der Ball muss ins gegnerische Tor.
// Nur + - * / und Wurzel, fester Takt: Server und Handys rechnen dieselbe Bewegung.
export const KW = 340, KH = 540, GOAL_W = 116, DR = 19, BR = 11, MAX_V = 1000, DT = 1 / 120, MAX_TICKS = 960;
export const KICKER_MODES = {
  drei: { label: 'Bis 3', info: 'Wer zuerst 3 Tore hat', goals: 3, secs: 20, shots: 50 },
  zwei: { label: 'Blitz', info: 'Bis 2 Tore, nur 8 Sekunden pro Zug', goals: 2, secs: 8, shots: 40 },
  fuenf: { label: 'Bis 5', info: 'Wer zuerst 5 Tore hat', goals: 5, secs: 20, shots: 80 },
  chaos: { label: 'Doppelball', info: 'Bis 5 Tore mit zwei Bällen', goals: 5, secs: 20, shots: 80, balls: 2 },
};
export const EXTRA = 16; // Züge im Golden Goal
// Aufstellungen: [Abstand zur Mitte, Abstand zur eigenen Torlinie]
export const FORMS = {
  zwei: { label: '2-2', at: [[0, 32], [-75, 110], [75, 110], [-70, 205], [70, 205]] },
  mauer: { label: 'Mauer', at: [[0, 30], [-88, 92], [0, 102], [88, 92], [0, 200]] },
  sturm: { label: 'Sturm', at: [[0, 32], [0, 112], [-100, 208], [0, 200], [100, 208]] },
  raute: { label: 'Raute', at: [[0, 32], [0, 105], [-90, 155], [90, 155], [0, 212]] },
  zange: { label: 'Zange', at: [[-34, 40], [34, 40], [-120, 150], [120, 150], [0, 200]] },
};
// Reihenfolge: 0–4 Seite 0 (Tor unten), 5–9 Seite 1 (Tor oben), danach Bälle
export function kickoff(forms, balls = 1) {
  const o = [];
  for (const p of [0, 1]) for (const [x, y] of FORMS[forms[p]].at) o.push(p ? [KW / 2 - x, y] : [KW / 2 + x, KH - y]);
  if (balls === 2) o.push([KW / 2 - 40, KH / 2], [KW / 2 + 40, KH / 2]); else o.push([KW / 2, KH / 2]);
  return o;
}
export function newShot(pos, i, vx, vy) {
  const s = { o: pos.map(([x, y], k) => ({ x, y, vx: 0, vy: 0, r: k < 10 ? DR : BR, m: k < 10 ? 1 : 0.45, ball: k >= 10 })), n: 0, goal: -1, over: false, hit: 0, wall: 0 };
  s.o[i].vx = vx; s.o[i].vy = vy;
  return s;
}
const L = (KW - GOAL_W) / 2, R = (KW + GOAL_W) / 2;
const POSTS = [[L, 0], [R, 0], [L, KH], [R, KH]];
export function stepShot(s) {
  if (s.over) return;
  const { o } = s;
  s.hit = 0; s.wall = 0; s.n++;
  let moving = false;
  for (const a of o) {
    if (a.vx === 0 && a.vy === 0) continue;
    a.x += a.vx * DT; a.y += a.vy * DT;
    const v = Math.sqrt(a.vx * a.vx + a.vy * a.vy), w = v * (1 - (a.ball ? 0.55 : 0.4) * DT) - (a.ball ? 150 : 430) * DT;
    if (w <= 0) { a.vx = 0; a.vy = 0; } else { a.vx *= w / v; a.vy *= w / v; moving = true; }
  }
  for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) {
    const a = o[i], b = o[j], dx = b.x - a.x, dy = b.y - a.y, q = a.r + b.r, d2 = dx * dx + dy * dy;
    if (d2 >= q * q || d2 === 0) continue;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, M = a.m + b.m, over = q - d;
    a.x -= nx * over * b.m / M; a.y -= ny * over * b.m / M; b.x += nx * over * a.m / M; b.y += ny * over * a.m / M;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) continue;
    const k = 1.9 * rel / M;
    a.vx -= k * b.m * nx; a.vy -= k * b.m * ny; b.vx += k * a.m * nx; b.vy += k * a.m * ny;
    if (rel > s.hit) { s.hit = rel; s.hx = a.x + nx * a.r; s.hy = a.y + ny * a.r; }
    moving = true;
  }
  for (const a of o) {
    const bounce = (v) => { if (v > s.wall) s.wall = v; return v * 0.78; };
    if (a.x < a.r) { a.x = a.r; if (a.vx < 0) a.vx = bounce(-a.vx); }
    if (a.x > KW - a.r) { a.x = KW - a.r; if (a.vx > 0) a.vx = -bounce(a.vx); }
    if (a.ball && a.x > L && a.x < R) { // vor dem offenen Tor: nur die Pfosten zählen
      for (const [px, py] of POSTS) {
        const dx = a.x - px, dy = a.y - py, d2 = dx * dx + dy * dy;
        if (d2 >= a.r * a.r || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, v = a.vx * nx + a.vy * ny;
        a.x = px + nx * a.r; a.y = py + ny * a.r;
        if (v < 0) { const k = -1.78 * v; a.vx += k * nx; a.vy += k * ny; if (-v > s.wall) s.wall = -v; }
      }
      if (a.y < 0) { s.goal = 0; s.over = true; return; }
      if (a.y > KH) { s.goal = 1; s.over = true; return; }
      continue;
    }
    if (a.y < a.r) { a.y = a.r; if (a.vy < 0) a.vy = bounce(-a.vy); }
    if (a.y > KH - a.r) { a.y = KH - a.r; if (a.vy > 0) a.vy = -bounce(a.vy); }
  }
  if (!moving || s.n >= MAX_TICKS) s.over = true;
}
export const posOf = (s) => s.o.map((a) => [Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100]);
export function run(pos, i, vx, vy) { const s = newShot(pos, i, vx, vy); while (!s.over) stepShot(s); return { ticks: s.n, goal: s.goal, pos: posOf(s) }; }
// Übungsgegner: probiert Schüsse durch, nimmt den besten und zielt dann etwas ungenau.
export function botShot(pos, p, rnd = Math.random) {
  let best = null;
  const gy = p ? KH : 0;
  for (let i = p * 5; i < p * 5 + 5; i++) for (let n = 0; n < 9; n++) {
    const [bx, by] = pos[10 + (n % (pos.length - 10))], tx = KW / 2 + (n % 3 - 1) * 42, gx = tx - bx, gyy = gy - by, gl = Math.sqrt(gx * gx + gyy * gyy) || 1;
    const x = bx - gx / gl * (DR + BR) * (n < 6 ? 1 : 0) - pos[i][0], y = by - gyy / gl * (DR + BR) * (n < 6 ? 1 : 0) - pos[i][1], l = Math.sqrt(x * x + y * y) || 1, v = n % 2 ? MAX_V : 700;
    const r = run(pos, i, x / l * v, y / l * v), b = r.pos[10], adv = p ? b[1] : KH - b[1];
    const val = (r.goal === p ? 2000 : r.goal >= 0 ? -2000 : adv) + rnd() * 60;
    if (!best || val > best.val) best = { val, i, vx: x / l * v, vy: y / l * v };
  }
  const e = (rnd() - 0.5) * 0.13;
  return { i: best.i, vx: Math.round((best.vx - best.vy * e) * 0.97), vy: Math.round((best.vy + best.vx * e) * 0.97) };
}
