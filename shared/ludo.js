// Ludo: vier Korken einmal rund ums Brett ins Ziel. Raus geht es mit 6 oder 1.
// Position je Korken: -1 Haus, 0…50 Rundweg ab eigenem Startfeld, 51…55 Zielgerade, 56 Ziel
export const GOAL = 56, LANE = 51, RING = 52;
export const LUDO_GROUPS = [{ label: 'Spielart', opts: { einzeln: 'Einzeln', doppel: 'Doppel 2 gegen 2' } }, { label: 'Länge', opts: { kurz: 'Kurz', lang: 'Lang' } }, { label: 'Sternfelder', opts: { stern: 'sicher', ohne: 'aus' } }];
export const LUDO_MODES = {};
for (const a of ['einzeln', 'doppel']) for (const l of ['kurz', 'lang']) for (const s of ['stern', 'ohne']) {
  const need = l === 'lang' ? 4 : 2, d = a === 'doppel';
  LUDO_MODES[`${a}-${l}-${s}`] = { team: d, need, stars: s === 'stern', min: d ? 4 : 2, label: `${d ? 'Doppel' : 'Einzeln'}, ${l}${s === 'ohne' ? ', ohne Sterne' : ''}`,
    info: (d ? `Zwei gegen zwei, Partner sitzen sich gegenüber. Das Team mit zusammen ${need} Korken im Ziel gewinnt.` : `Jeder gegen jeden. Wer zuerst ${need} Korken im Ziel hat, gewinnt.`) + (s === 'stern' ? ' Auf Sternen kann niemand geschlagen werden.' : '') };
}
const SEATS = { 1: [0], 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };
export const quad = (n, p) => SEATS[n][p]; // Ecke des Spielers, im Uhrzeigersinn
export const mate = (m, p) => (m.team ? (p + 2) % 4 : -1);
export const ringOf = (n, p, s) => (s < 0 || s >= LANE ? -1 : (quad(n, p) * 13 + s) % RING);
export const newPos = (n) => Array.from({ length: n }, () => [-1, -1, -1, -1]);
export const home = (pos, p) => pos[p].filter((s) => s === GOAL).length;
// Niemand auf dem Brett, mindestens einer im Haus: dann darf man dreimal würfeln
export const TRIES = 3;
export const stuckHome = (pos, p) => pos[p].includes(-1) && pos[p].every((s) => s === -1 || s === GOAL);
export const teamHome = (m, pos, p) => home(pos, p) + (m.team ? home(pos, mate(m, p)) : 0);
const safe = (m, n, p, c) => c === quad(n, p) * 13 || (m.stars && c % 13 === 8);

// Zug von Korken i des Spielers o um r Felder; null = geht nicht
export function step(m, pos, p, o, i, r) {
  const n = pos.length, from = pos[o]?.[i], pal = o !== p;
  if (from === undefined || from === GOAL || (pal && (o !== mate(m, p) || (from >= 0 && from < LANE)))) return null; // Partner: nur aus dem Haus oder auf der Zielgeraden helfen
  if (from < 0 && r !== 6 && r !== 1) return null;
  const to = from < 0 ? 0 : from + r;
  if (to > GOAL) return null; // Ziel nur mit genauer Zahl
  const c = ringOf(n, o, to), hit = [];
  if (c >= 0) for (let q = 0; q < n; q++) if (q !== o && q !== mate(m, o) && !safe(m, n, q, c)) pos[q].forEach((s, k) => { if (ringOf(n, q, s) === c) hit.push([q, k]); });
  return { o, i, from, to, hit };
}
// Alle verschiedenen Züge; Korken auf demselben Feld zählen nur einmal
export function options(m, pos, p, r) {
  const out = [], seen = new Set();
  for (const o of m.team ? [p, mate(m, p)] : [p]) for (let i = 0; i < 4; i++) { const s = step(m, pos, p, o, i, r); if (s && !seen.has(o + ':' + s.from)) { seen.add(o + ':' + s.from); out.push(s); } }
  return out;
}
export function apply(pos, s) { const q = pos.map((a) => [...a]); q[s.o][s.i] = s.to; for (const [o, i] of s.hit) q[o][i] = -1; return q; }
// Wie viele Gegner könnten das Feld mit einem Wurf erreichen?
function danger(m, pos, o, s) {
  const n = pos.length, c = ringOf(n, o, s); let k = 0;
  if (c < 0 || safe(m, n, o, c)) return 0;
  for (let q = 0; q < n; q++) if (q !== o && q !== mate(m, o)) for (const t of pos[q]) for (let r = 1; r <= 6; r++) if (t >= 0 && ringOf(n, q, t + r) === c) k++;
  return k;
}
export function ludoBot(m, pos, p, opts) {
  let best = opts[0], top = -1e9;
  for (const s of opts) {
    let v = s.to * 0.4 + (s.to === GOAL ? 60 : 0) + (s.from < 0 ? 45 : 0) + (s.from < LANE && s.to >= LANE ? 25 : 0) + Math.random() * 6;
    for (const [q, i] of s.hit) v += 50 + pos[q][i];
    v += danger(m, pos, s.o, s.from) * (6 + s.from * 0.4) - danger(m, apply(pos, s), s.o, s.to) * (6 + s.to * 0.4);
    if (v > top) { top = v; best = s; }
  }
  return best;
}
export const ROLL_MS = 850, HOP_MS = 125;
export const moveMs = (s) => (s.from < 0 ? 2 : s.to - s.from) * HOP_MS + (s.hit.length ? 450 : 0) + (s.to === GOAL ? 350 : 0) + 180;

// ---------- Brett 15 × 15 ----------
const BASE = [[6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6]];
export const turnXY = ([x, y], k) => { for (; k > 0; k--) [x, y] = [14 - y, x]; return [x, y]; };
export const ringXY = (c) => turnXY(BASE[c % 13], Math.floor(c / 13));
export const YARD = [[1.6, 10.9], [3.4, 10.9], [1.6, 12.7], [3.4, 12.7]];
// Mitte des Feldes für Korken i in Ecke q
export function cellXY(q, s, i) {
  if (s < 0) return turnXY(YARD[i], q);
  if (s < LANE) return ringXY((q * 13 + s) % RING);
  if (s < GOAL) return turnXY([7, 13 - (s - LANE)], q);
  return turnXY([6.35 + (i % 2) * 1.3, 8 + (i > 1 ? 0.35 : -0.15)], q);
}
