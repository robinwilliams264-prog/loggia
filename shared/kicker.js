// Tischfußball: abwechselnd schnipst jede Seite einen ihrer fünf Spieler, der Ball muss ins gegnerische Tor.
// Nur + - * / und Wurzel, fester Takt: Server und Handys rechnen dieselbe Bewegung.
export const KW = 340, KH = 540, GOAL_W = 116, DR = 19, BR = 11, MAX_V = 1000, DT = 1 / 120, MAX_TICKS = 960, POST = 4;
// Tisch-Einstellungen: Tore-Pässe-Bälle, z. B. „3-1-1“
export const KICKER_GROUPS = [{ label: 'Tore zum Sieg', opts: { 1: '1', 2: '2', 3: '3', 5: '5', 7: '7' } }, { label: 'Pässe pro Zug', opts: { 0: 'keine', 1: '1', 2: '2', 3: '3' } }, { label: 'Bälle', opts: { 1: '1', 2: '2' } }];
export const KICKER_MODES = {};
for (const g of [1, 2, 3, 5, 7]) for (const p of [0, 1, 2, 3]) for (const b of [1, 2]) KICKER_MODES[`${g}-${p}-${b}`] = { goals: g, passes: p, balls: b, secs: 20, shots: 20 + g * 15,
  label: `Bis ${g}, ${p === 1 ? '1 Pass' : (p || 'keine') + ' Pässe'}${b > 1 ? ', 2 Bälle' : ''}`, info: p ? `Triff einen Mitspieler: Er stellt sich hinter den Ball und du bist noch mal dran, bis zu ${p}-mal pro Zug.` : 'Ein Schuss pro Zug, dann ist die Gegenseite dran.' };
export const EXTRA = 16; // Züge im Golden Goal
// Aufstellungen: [Abstand zur Mitte, Abstand zur eigenen Torlinie]. Angriff gilt beim eigenen Anstoß, Abwehr beim fremden.
export const ATTACK = {
  sturm: { label: 'Dreizack', at: [[0, 32], [0, 112], [-100, 208], [0, 200], [100, 208]] },
  raute: { label: 'Raute', at: [[0, 32], [0, 105], [-90, 155], [90, 155], [0, 212]] },
  fluegel: { label: 'Flügel', at: [[0, 32], [-52, 112], [52, 112], [-124, 212], [124, 212]] },
  zwei: { label: 'Doppelpaar', at: [[0, 32], [-75, 110], [75, 110], [-70, 205], [70, 205]] },
};
export const DEFENSE = {
  mauer: { label: 'Mauer', at: [[0, 30], [-88, 92], [0, 102], [88, 92], [0, 200]] },
  kette: { label: 'Viererkette', at: [[0, 28], [-111, 92], [-37, 82], [37, 82], [111, 92]] },
  zange: { label: 'Zange', at: [[-34, 40], [34, 40], [-120, 150], [120, 150], [0, 200]] },
  riegel: { label: 'Riegel', at: [[-42, 32], [42, 32], [0, 88], [-72, 152], [72, 152]] },
};
export const FORMS = { ...ATTACK, ...DEFENSE };
export const FORM0 = ['sturm', 'mauer'];
// Trikots; nur fürs Auge
export const TEAMS = { de: 'Deutschland', h96: 'Hannover', en: 'England', es: 'Spanien', fr: 'Frankreich', it: 'Italien', pt: 'Portugal', nl: 'Niederlande', tr: 'Türkei', gr: 'Griechenland', pl: 'Polen', hr: 'Kroatien', se: 'Schweden', ma: 'Marokko', ar: 'Argentinien', br: 'Brasilien' };
// Wahl vom Tisch prüfen: [Angriff, Abwehr] und auf Wunsch das Trikot, sonst undefined
export const cleanForm = (f) => (Array.isArray(f) && (f.length === 2 || f.length === 3) && f.every((k) => typeof k === 'string') && Object.hasOwn(ATTACK, f[0]) && Object.hasOwn(DEFENSE, f[1]) && (f.length === 2 || Object.hasOwn(TEAMS, f[2])) ? [...f] : undefined);
// Zwei verschiedene Trikots: Wollen beide dasselbe, weicht Seite 1 aus
export function teams(picks, rnd = Math.random) { const all = Object.keys(TEAMS), a = picks?.[0]?.[2] || 'de', w = picks?.[1]?.[2], b = w && w !== a ? w : all.filter((k) => k !== a)[Math.floor(rnd() * (all.length - 1))]; return [a, b]; }
// Reihenfolge: 0–4 Seite 0 (Tor unten), 5–9 Seite 1 (Tor oben), danach Bälle
export function kickoff(forms, balls = 1) {
  const o = [];
  for (const p of [0, 1]) for (const [x, y] of FORMS[forms[p]].at) o.push(p ? [KW / 2 - x, y] : [KW / 2 + x, KH - y]);
  if (balls === 2) o.push([KW / 2 - 40, KH / 2], [KW / 2 + 40, KH / 2]); else o.push([KW / 2, KH / 2]);
  return o;
}
// opt.pass: angespielter Mitspieler hält den Ball · opt.hold {d, b}: Spieler d hat gerade Ball b am Fuß
export function newShot(pos, i, vx, vy, opt = {}) {
  const s = { o: pos.map(([x, y], k) => ({ x, y, vx: 0, vy: 0, r: k < 10 ? DR : BR, m: k < 10 ? 1 : 0.45, ball: k >= 10 })), n: 0, goal: -1, over: false, hit: 0, wall: 0, i, pass: !!opt.pass, ok: {}, stuck: null };
  const a = s.o[i], h = opt.hold;
  a.vx = vx; a.vy = vy;
  if (h && h.d === i) { // angespielt: Der Ball bleibt liegen und geht genau dorthin, wohin gezielt wird
    const b = s.o[h.b], dx = b.x - a.x, dy = b.y - a.y;
    if (dx * vx + dy * vy >= -1.5 * Math.sqrt(vx * vx + vy * vy)) { b.vx = vx * 1.31; b.vy = vy * 1.31; a.vx = vx * 0.41; a.vy = vy * 0.41; s.ok[h.b] = true; }
  }
  return s;
}
const L = (KW - GOAL_W) / 2, R = (KW + GOAL_W) / 2;
const POSTS = [[L, 0], [R, 0], [L, KH], [R, KH]];
export function stepShot(s) {
  if (s.over) return;
  const { o } = s;
  s.hit = 0; s.wall = 0; s.post = 0; s.n++;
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
    if (b.ball && !a.ball) { // Wer hat den Ball berührt?
      if (i === s.i) s.ok[j] ??= true;
      else if ((i < 5) === (s.i < 5) && s.pass && !s.stuck && s.ok[j]) { // jeder Kontakt zählt: von jeder Seite, über die Bande oder über einen Gegner
        s.stuck = { d: i, b: j }; a.vx = a.vy = b.vx = b.vy = 0; a.m = b.m = 1e6; s.hit = 200; s.hx = b.x; s.hy = b.y; continue; }
    }
    if (rel <= 0) continue;
    const k = 1.9 * rel / M;
    a.vx -= k * b.m * nx; a.vy -= k * b.m * ny; b.vx += k * a.m * nx; b.vy += k * a.m * ny;
    if (rel > s.hit) { s.hit = rel; s.hx = a.x + nx * a.r; s.hy = a.y + ny * a.r; }
    moving = true;
  }
  for (const a of o) {
    const bounce = (v) => { if (v > s.wall) s.wall = v; return v * 0.78; };
    if (a.x < a.r) { a.x = a.r; if (a.vx < 0) { a.vx = bounce(-a.vx); a.vy *= 0.97; } }
    if (a.x > KW - a.r) { a.x = KW - a.r; if (a.vx > 0) { a.vx = -bounce(a.vx); a.vy *= 0.97; } }
    if (a.ball && a.x > L && a.x < R) { // vor dem offenen Tor: nur Pfosten und Netz zählen
      for (const [px, py] of POSTS) {
        const dx = a.x - px, dy = a.y - py, d2 = dx * dx + dy * dy;
        if (d2 >= (a.r + POST) * (a.r + POST) || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, v = a.vx * nx + a.vy * ny;
        a.x = px + nx * (a.r + POST); a.y = py + ny * (a.r + POST);
        if (v < 0) { const k = -1.78 * v; a.vx += k * nx; a.vy += k * ny; if (-v > s.post) s.post = -v; }
      }
      if (a.y < 0) { a.vy -= 300 * DT; moving = true; } else if (a.y > KH) { a.vy += 300 * DT; moving = true; } // im Tor fällt der Boden ab: Auf der Linie bleibt nichts liegen
      if (a.y < -a.r) { s.goal = 0; s.over = true; return; } // Tor zählt erst, wenn der Ball ganz über der Linie ist
      if (a.y > KH + a.r) { s.goal = 1; s.over = true; return; }
      continue;
    }
    if (a.y < a.r) { a.y = a.r; if (a.vy < 0) { a.vy = bounce(-a.vy); a.vx *= 0.97; } }
    if (a.y > KH - a.r) { a.y = KH - a.r; if (a.vy > 0) { a.vy = -bounce(a.vy); a.vx *= 0.97; } }
  }
  if (!moving || s.n >= MAX_TICKS) s.over = true;
}
export const posOf = (s) => s.o.map((a) => [Math.round(a.x * 100) / 100, Math.round(a.y * 100) / 100]);
// Drehungen um 0, ±15, ±30 … ±90 Grad als feste Zahlen [cos, sin]
const TURNS = [[1, 0], [0.966, 0.259], [0.966, -0.259], [0.866, 0.5], [0.866, -0.5], [0.707, 0.707], [0.707, -0.707], [0.5, 0.866], [0.5, -0.866], [0.259, 0.966], [0.259, -0.966], [0, 1], [0, -1]];
// Nach einem Pass stellt sich der Angespielte von selbst hinter den Ball, Blick zum gegnerischen Tor.
export function behind(pos, { d, b }) {
  const p = pos.map((q) => [...q]), D = DR + BR + 1, lim = (v, r, m) => (v < r ? r : v > m - r ? m - r : v);
  const bx = lim(p[b][0], BR, KW), by = lim(p[b][1], BR, KH), gx = KW / 2 - bx, gy = (d < 5 ? 0 : KH) - by, l = Math.sqrt(gx * gx + gy * gy) || 1;
  const near = (x, y, r, skip) => p.some(([u, v], k) => k !== d && k !== skip && (u - x) * (u - x) + (v - y) * (v - y) < (r + (k < 10 ? DR : BR)) * (r + (k < 10 ? DR : BR)));
  let to = null;
  // erst genau dahinter, sonst rückt der Ball etwas nach vorn (der Passgeber steht oft im Weg), zuletzt schräg oder seitlich
  const test = (list, far) => { for (let f = 0; f <= far && !to; f += 6) for (const [c, s] of list) {
    const nx = (gx * c - gy * s) / l, ny = (gx * s + gy * c) / l, x = lim(bx + nx * (f - D), DR, KW), y = lim(by + ny * (f - D), DR, KH), u = x + nx * D, v = y + ny * D;
    if (u >= BR && u <= KW - BR && v >= BR && v <= KH - BR && !near(x, y, DR, b) && (!f || !near(u, v, BR, b))) { to = [x, y, u, v]; return; }
  } };
  test(TURNS.slice(0, 1), 30); test(TURNS.slice(0, 7), 54); test(TURNS, 54);
  if (to) { const q = to.map((v) => Math.round(v * 100) / 100); p[d] = [q[0], q[1]]; p[b] = [q[2], q[3]]; }
  return p;
}
export function run(pos, i, vx, vy, opt) { const s = newShot(pos, i, vx, vy, opt); while (!s.over) stepShot(s); const stuck = s.goal < 0 ? s.stuck : null, q = posOf(s); return { ticks: s.n, goal: s.goal, pos: stuck ? behind(q, stuck) : q, stuck }; }
// Übungsgegner: probiert Schüsse durch, nimmt den besten und zielt dann etwas ungenau.
export function botShot(pos, p, opt = {}, rnd = Math.random) {
  let best = null;
  const gy = p ? KH : 0;
  for (let i = p * 5; i < p * 5 + 5; i++) for (let n = 0; n < 15; n++) {
    const [bx, by] = pos[10 + (n % (pos.length - 10))], tx = KW / 2 + (n % 3 - 1) * 36, gx = tx - bx, gyy = gy - by, gl = Math.sqrt(gx * gx + gyy * gyy) || 1;
    const own = opt.hold?.d === i, x = (own ? tx + (n - 7) * 9 - bx : bx - gx / gl * (DR + BR) * (n < 12 ? 1 : 0) - pos[i][0]), y = (own ? gy - by : by - gyy / gl * (DR + BR) * (n < 12 ? 1 : 0) - pos[i][1]), l = Math.sqrt(x * x + y * y) || 1, v = n % 2 ? MAX_V : 700;
    const r = run(pos, i, x / l * v, y / l * v, opt), b = r.pos[10], adv = p ? b[1] : KH - b[1];
    const val = (r.goal === p ? 2000 : r.goal >= 0 ? -2000 : adv + (r.stuck ? 160 : 0)) + rnd() * 60;
    if (!best || val > best.val) best = { val, i, vx: x / l * v, vy: y / l * v };
  }
  const e = (rnd() - 0.5) * 0.08;
  return { i: best.i, vx: Math.round((best.vx - best.vy * e) * 0.97), vy: Math.round((best.vy + best.vx * e) * 0.97) };
}
