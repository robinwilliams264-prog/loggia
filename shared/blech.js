// Blechschaden: Schrottroboter schubsen sich vom Dach. Nur der Server rechnet.
export const AW = 360, AH = 420, CX = 180, CY = 210, R0 = 164;
export const BLECH_MODES = {
  zwei: { label: '2 Siege', info: 'Wer zuerst 2 Runden gewinnt', wins: 2 },
  drei: { label: '3 Siege', info: 'Wer zuerst 3 Runden gewinnt', wins: 3 },
  fuenf: { label: '5 Siege', info: 'Wer zuerst 5 Runden gewinnt', wins: 5 },
};
export const BOTS = [
  { name: 'Tonne', info: 'Schwer und stur', r: 21, m: 1.5, acc: 400, ram: 330 },
  { name: 'Mofa', info: 'Schnell, aber leicht', r: 17, m: 0.95, acc: 590, ram: 400 },
  { name: 'Toaster', info: 'Ausgewogen, rammt oft', r: 19, m: 1.2, acc: 480, ram: 350, cool: 1.1 },
];
// Kisten: Feder = stärker rammen, Blei = schwerer, Öl = rutschiger Fleck für die anderen
export const ITEMS = ['feder', 'blei', 'oel'];
export function newArena(n, kinds, alive, round) {
  return { t: 0, wait: 2.2, r: R0, post: round % 2 === 1, item: null, nextItem: 3, oil: [],
    b: kinds.map((k, i) => {
      const w = (i / n) * Math.PI * 2 + Math.PI / 2, c = Math.cos(w), s = Math.sin(w);
      return { k, x: CX + c * 105, y: CY + s * 105, vx: 0, vy: 0, dx: -c, dy: -s, ix: 0, iy: 0, ram: 0, cool: 0, dent: 0, up: alive[i], buff: -1, bt: 0 };
    }) };
}
export function ram(a, i) {
  const b = a.b[i];
  if (!b.up || a.wait > 0 || b.cool > 0) return false;
  const k = BOTS[b.k];
  const f = b.buff === 0 ? 1.45 : 1;
  b.vx += b.dx * k.ram * f; b.vy += b.dy * k.ram * f; b.ram = 0.28; b.cool = k.cool || 1.7;
  return true;
}
export function stepArena(a, dt) {
  const ev = [];
  if (a.wait > 0) { a.wait -= dt; return ev; }
  a.t += dt;
  a.r = a.t < 14 ? R0 : Math.max(0, R0 - (a.t - 14) * 3.6); // Dach bröckelt: jede Runde endet sicher
  if (!a.item && a.t > a.nextItem && a.r > 60) {
    const w = Math.random() * 6.283, d = 40 + Math.random() * (a.r - 75);
    a.item = { k: Math.floor(Math.random() * 3), x: CX + Math.cos(w) * d, y: CY + Math.sin(w) * d };
  }
  a.b.forEach((b, i) => {
    if (b.bt > 0 && (b.bt -= dt) <= 0) b.buff = -1;
    if (b.up && a.item && Math.hypot(b.x - a.item.x, b.y - a.item.y) < BOTS[b.k].r + 13) {
      if (a.item.k === 2) a.oil.push({ x: b.x - b.dx * 40, y: b.y - b.dy * 40, by: i, t: 9 }); else { b.buff = a.item.k; b.bt = 6; }
      a.item = null; a.nextItem = a.t + 3.5; ev.push('item' + i);
    }
  });
  a.oil = a.oil.filter((o) => (o.t -= dt) > 0);
  if (a.item && Math.hypot(a.item.x - CX, a.item.y - CY) > a.r) { a.item = null; a.nextItem = a.t + 2; }
  for (let q = 0; q < 2; q++) step(a, dt / 2, ev);
  return ev;
}
function step(a, dt, ev) {
  const B = a.b;
  for (const [n, b] of B.entries()) {
    if (!b.up) continue;
    const k = BOTS[b.k], l = Math.hypot(b.ix, b.iy), oily = a.oil.some((o) => o.by !== n && Math.hypot(o.x - b.x, o.y - b.y) < 32), grip = oily ? 0.25 : 1;
    if (l > 0.12) { b.vx += b.ix * k.acc * grip * dt; b.vy += b.iy * k.acc * grip * dt; b.dx = b.ix / l; b.dy = b.iy / l; }
    const f = Math.max(0, 1 - (oily ? 0.5 : 2.5) * dt);
    b.vx *= f; b.vy *= f; b.x += b.vx * dt; b.y += b.vy * dt;
    b.ram = Math.max(0, b.ram - dt); b.cool = Math.max(0, b.cool - dt);
    if (a.post) {
      const dx = b.x - CX, dy = b.y - CY, d = Math.hypot(dx, dy) || 1, R = k.r + 20;
      if (d < R) {
        const nx = dx / d, ny = dy / d, v = b.vx * nx + b.vy * ny;
        b.x = CX + nx * R; b.y = CY + ny * R;
        if (v < 0) { b.vx -= 2.1 * v * nx; b.vy -= 2.1 * v * ny; if (v < -60) ev.push('post'); }
      }
    }
  }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const p = B[i], q = B[j];
    if (!p.up || !q.up) continue;
    const kp = BOTS[p.k], kq = BOTS[q.k], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, R = kp.r + kq.r;
    if (d >= R) continue;
    const nx = dx / d, ny = dy / d, mp = kp.m * (p.buff === 1 ? 1.8 : 1), mq = kq.m * (q.buff === 1 ? 1.8 : 1), o = R - d;
    p.x -= nx * o * mq / (mp + mq); p.y -= ny * o * mq / (mp + mq); q.x += nx * o * mp / (mp + mq); q.y += ny * o * mp / (mp + mq);
    const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
    if (rel >= 0) continue;
    const im = (-1.7 * rel) / (1 / mp + 1 / mq);
    // Rammen teilt mehr aus; jede Beule macht den Getroffenen leichter wegzustoßen.
    const hitP = (q.ram > 0 ? 1.5 : 1) * (p.ram > 0 ? 0.6 : 1) * (1 + p.dent * 0.09), hitQ = (p.ram > 0 ? 1.5 : 1) * (q.ram > 0 ? 0.6 : 1) * (1 + q.dent * 0.09);
    p.vx -= im / mp * nx * hitP; p.vy -= im / mp * ny * hitP; q.vx += im / mq * nx * hitQ; q.vy += im / mq * ny * hitQ;
    if (rel < -90) { ev.push('hit'); if (q.ram > 0) p.dent = Math.min(9, p.dent + 1); if (p.ram > 0) q.dent = Math.min(9, q.dent + 1); }
  }
  B.forEach((b, i) => { if (b.up && Math.hypot(b.x - CX, b.y - CY) > a.r + 4) { b.up = false; ev.push('fall' + i); } });
}
export function botDrive(a, i) {
  const b = a.b[i], foe = a.b.find((x, j) => j !== i && x.up);
  if (!b.up || !foe) return;
  const cx = CX - b.x, cy = CY - b.y, edge = Math.hypot(cx, cy), fx = foe.x + foe.vx * 0.12 - b.x, fy = foe.y + foe.vy * 0.12 - b.y, fd = Math.hypot(fx, fy) || 1;
  const w = edge > a.r * 0.68 ? 1.6 : 0.15, wob = Math.sin(a.t * 2.3) * 0.35;
  let x = fx / fd - (fy / fd) * wob + (cx / (edge || 1)) * w, y = fy / fd + (fx / fd) * wob + (cy / (edge || 1)) * w;
  const l = Math.hypot(x, y) || 1;
  b.ix = (x / l) * 0.8; b.iy = (y / l) * 0.8;
  if (fd < 85 && (b.dx * fx + b.dy * fy) / fd > 0.85 && edge < a.r * 0.75 && Math.random() < 0.05) ram(a, i);
}
