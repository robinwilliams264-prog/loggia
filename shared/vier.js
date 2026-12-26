// Vier in Reihe: reine Spiellogik, von Server und Client genutzt.
export const VIER_MODES = {
  klassisch: { label: 'Klassisch', info: '7×6, vier in Reihe, 30 s pro Zug', cols: 7, rows: 6, need: 4, secs: 30 },
  blitz: { label: 'Blitz', info: '7×6, nur 7 s pro Zug', cols: 7, rows: 6, need: 4, secs: 7 },
  joker: { label: 'Joker', info: 'Einmal pro Spiel einen Korken unten herausziehen', cols: 7, rows: 6, need: 4, secs: 30, joker: true },
  fuenf: { label: 'Fünfer', info: '9×7, fünf in Reihe', cols: 9, rows: 7, need: 5, secs: 30 },
};
export const newBoard = (m) => Array(m.cols * m.rows).fill(-1);

// Zeile 0 ist unten.
export function dropRow(b, m, c) {
  if (!Number.isInteger(c) || c < 0 || c >= m.cols) return -1;
  for (let r = 0; r < m.rows; r++) if (b[r * m.cols + c] === -1) return r;
  return -1;
}
export function winLine(b, m, c, r) {
  const p = b[r * m.cols + c];
  const at = (x, y) => x >= 0 && y >= 0 && x < m.cols && y < m.rows && b[y * m.cols + x] === p;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const cells = [[c, r]];
    for (const s of [1, -1])
      for (let i = 1; at(c + dx * i * s, r + dy * i * s); i++) cells.push([c + dx * i * s, r + dy * i * s]);
    if (cells.length >= m.need) return cells;
  }
  return null;
}
// Joker: eigenen untersten Korken ziehen, die Spalte rutscht nach. Liefert Gewinnlinien beider Seiten.
export const canPull = (b, m, c, p) => Number.isInteger(c) && c >= 0 && c < m.cols && b[c] === p;
export function pullOut(b, m, c) {
  for (let r = 0; r < m.rows; r++) b[r * m.cols + c] = r + 1 < m.rows ? b[(r + 1) * m.cols + c] : -1;
  const win = [null, null];
  for (let r = 0; r < m.rows; r++) { const p = b[r * m.cols + c]; if (p >= 0) win[p] ||= winLine(b, m, c, r); }
  return win;
}
export const isFull = (b) => !b.includes(-1);

// Übungsgegner: kleine Alpha-Beta-Suche.
export function botMove(board, m, me, depth = 5) {
  const b = board.slice();
  const order = [...Array(m.cols).keys()].sort((x, y) => Math.abs(x - (m.cols - 1) / 2) - Math.abs(y - (m.cols - 1) / 2));
  // Stellung bewerten: offene Reihen zählen, je voller desto mehr
  const lines = []; for (let c = 0; c < m.cols; c++) for (let r = 0; r < m.rows; r++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const ex = c + dx * (m.need - 1), ey = r + dy * (m.need - 1); if (ex < m.cols && ey >= 0 && ey < m.rows) lines.push(Array.from({ length: m.need }, (_, i) => (r + dy * i) * m.cols + c + dx * i)); }
  const rate = (p) => { let v = 0; for (const l of lines) { let x = 0, y = 0; for (const i of l) { if (b[i] === p) x++; else if (b[i] >= 0) y++; } if (x && !y) v += x * x * x; else if (y && !x) v -= y * y * y; } return Math.max(-60, Math.min(60, v * 0.35)); };
  const search = (p, d, alpha, beta) => {
    if (isFull(b)) return 0;
    if (d === 0) return rate(p);
    let best = -1e9;
    for (const c of order) {
      const r = dropRow(b, m, c);
      if (r < 0) continue;
      b[r * m.cols + c] = p;
      const v = winLine(b, m, c, r) ? 100 + d : -search(1 - p, d - 1, -beta, -alpha);
      b[r * m.cols + c] = -1;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  };
  let best = -1e9, move = -1;
  for (const c of order) {
    const r = dropRow(b, m, c);
    if (r < 0) continue;
    b[r * m.cols + c] = me;
    let v = winLine(b, m, c, r) ? 1000 : -search(1 - me, depth - 1, -1e9, 1e9);
    b[r * m.cols + c] = -1;
    v += Math.random() * 0.9 - Math.abs(c - (m.cols - 1) / 2) * 0.2;
    if (v > best) { best = v; move = c; }
  }
  return move;
}
