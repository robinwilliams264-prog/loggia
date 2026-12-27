// Runde Trikots für die Tischfußball-Figuren: Länderfarben auf glänzender Scheibe
import { star } from '../ui.js';
const quer = (...f) => (c) => f.forEach((k, i) => { c.fillStyle = k; c.fillRect(-1, -1 + i * 2 / f.length, 2, 2 / f.length + 0.01); });
const hoch = (...f) => (c) => f.forEach((k, i) => { c.fillStyle = k; c.fillRect(-1 + i * 2 / f.length, -1, 2 / f.length + 0.01, 2); });
const kreuz = (a, b, x = 0, w = 0.36) => (c) => { c.fillStyle = a; c.fillRect(-1, -1, 2, 2); c.fillStyle = b; c.fillRect(-1, -w / 2, 2, w); c.fillRect(x - w / 2, -1, w, 2); };
const plus = (a, f) => (c) => { a(c); f(c); };
const scheibe = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
export const MALEN = {
  de: quer('#151515', '#dd1c1a', '#ffce00'), h96: plus(quer('#151515', '#ffffff', '#1d8a3c'), (c) => scheibe(c, 0, 0, 0.2, '#1d8a3c')), en: kreuz('#fff', '#d6162e'), es: (c) => { quer('#c60b1e', '#ffc400', '#ffc400', '#c60b1e')(c); scheibe(c, -0.25, 0, 0.18, '#a3122a'); },
  fr: hoch('#1f3f9f', '#fff', '#e3263a'), it: hoch('#14934a', '#fff', '#d22f3b'), nl: quer('#c3202f', '#fff', '#21468b'), pl: quer('#fff', '#dc143c'),
  pt: plus((c) => { c.fillStyle = '#d92020'; c.fillRect(-1, -1, 2, 2); c.fillStyle = '#0b7a3b'; c.fillRect(-1, -1, 0.8, 2); }, (c) => { scheibe(c, -0.2, 0, 0.34, '#ffe000'); scheibe(c, -0.2, 0, 0.2, '#d92020'); scheibe(c, -0.2, 0, 0.1, '#fff'); }),
  tr: (c) => { c.fillStyle = '#e30a17'; c.fillRect(-1, -1, 2, 2); scheibe(c, -0.18, 0, 0.46, '#fff'); scheibe(c, -0.05, 0, 0.37, '#e30a17'); star(c, 0.42, 0, 0.22, -1.57); c.fillStyle = '#fff'; c.fill(); },
  gr: (c) => { for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? '#fff' : '#0d5eaf'; c.fillRect(-1, -1 + i * 2 / 9, 2, 2 / 9 + 0.01); } c.fillStyle = '#0d5eaf'; c.fillRect(-1, -1, 1.1, 1.11); c.fillStyle = '#fff'; c.fillRect(-1, -0.55, 1.1, 0.2); c.fillRect(-0.55, -1, 0.2, 1.11); },
  ar: plus(quer('#74acdf', '#fff', '#74acdf'), (c) => scheibe(c, 0, 0, 0.2, '#f6b40e')), br: (c) => { c.fillStyle = '#0a9b3d'; c.fillRect(-1, -1, 2, 2); c.fillStyle = '#ffdf00'; c.beginPath(); for (const [x, y] of [[-0.88, 0], [0, -0.66], [0.88, 0], [0, 0.66]]) c.lineTo(x, y); c.fill(); scheibe(c, 0, 0, 0.32, '#1c2f86'); },
  se: kreuz('#0a6aa8', '#fecc02', -0.2, 0.3), hr: (c) => { quer('#e0202a', '#fff', '#1c3f94')(c); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { c.fillStyle = (x + y) % 2 ? '#fff' : '#e0202a'; c.fillRect(-0.36 + x * 0.18, -0.4 + y * 0.18, 0.18, 0.18); } }, ma: (c) => { c.fillStyle = '#c1272d'; c.fillRect(-1, -1, 2, 2); star(c, 0, 0.03, 0.46); c.strokeStyle = '#006233'; c.lineWidth = 0.11; c.lineJoin = 'round'; c.stroke(); },
};
// Glänzende Scheibe mit silbernem Ring um den Nullpunkt
export function trikot(c, land, r) {
  const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#fdfdfe'); g.addColorStop(0.45, '#9aa1ad'); g.addColorStop(0.6, '#e8ebf0'); g.addColorStop(1, '#5d6470');
  c.fillStyle = 'rgba(15,20,25,.9)'; c.beginPath(); c.arc(0, r * 0.05, r * 1.03, 0, 7); c.fill(); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, r * 0.84, 0, 7); c.clip(); c.save(); c.scale(r * 0.86, r * 0.86); (MALEN[land] || MALEN.de)(c); c.restore();
  const s = c.createRadialGradient(0, -r * 0.15, r * 0.3, 0, 0, r * 0.88); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = s; c.fillRect(-r, -r, r * 2, r * 2);
  const l = c.createLinearGradient(0, -r * 0.85, 0, r * 0.1); l.addColorStop(0, 'rgba(255,255,255,.62)'); l.addColorStop(1, 'rgba(255,255,255,.06)'); c.fillStyle = l; c.beginPath(); c.ellipse(0, -r * 0.42, r * 0.66, r * 0.4, 0, 0, 7); c.fill(); c.restore();
  c.strokeStyle = 'rgba(30,35,42,.7)'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(0, 0, r * 0.84, 0, 7); c.stroke();
}
