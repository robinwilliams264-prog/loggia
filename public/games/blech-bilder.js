// Roboter, Kulissen und Plattformen für Blechschaden, alles von der Seite
import { rr, lin, orb } from '../ui.js';
import { drawFig } from '../figs.js';
import { MAPS, AW, AH, SEA } from '../shared/blech.js';
const INK = '#17151c', STAHL = ['#7b828c', '#474d57', '#23262d'];
const poly = (c, col, ...p) => { c.beginPath(); p.forEach((q) => c.lineTo(...q)); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.lineJoin = 'round'; c.stroke(); };
const kasten = (c, col, x, y, w, hh, r = 2) => { rr(c, x, y, w, hh, r); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); };
const rad = (c, x, y, r, reifen, nabe) => { orb(c, x, y, r, reifen); c.strokeStyle = INK; c.lineWidth = 0.9; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); orb(c, x, y, r * 0.5, nabe); c.fillStyle = INK; c.beginPath(); c.arc(x, y, r * 0.17, 0, 7); c.fill(); };
const stahl = (c, y0, y1) => lin(c, 0, y0, 0, y1, ...STAHL);
// Je Roboter: Farbe des Fensters, Fahrwerk, Rohr (zeigt nach rechts, Drehpunkt im Nullpunkt) und Rumpf
const BAU = [
  { glas: ['#4a5138', '#23281a'], // Tonne: Mülltonne auf Ketten
    unten(c) { kasten(c, lin(c, 0, 7, 0, 18, '#5a5f68', '#26292f'), -18, 8, 36, 10, 5); for (let x = -16; x < 17; x += 4.6) { c.fillStyle = INK; c.fillRect(x, 16.6, 2.8, 2.2); } for (const x of [-12, 0, 12]) rad(c, x, 13, 3.8, '#3b3f48', '#8b929e'); kasten(c, stahl(c, 5, 11), -9, 5.5, 18, 6, 1.5); },
    rohr(c) { kasten(c, lin(c, 0, -5, 0, 5, '#6b717c', '#33373f', '#17181d'), 2, -4.6, 19, 9.2, 1); kasten(c, lin(c, 0, -7, 0, 7, '#5a606b', '#23262d'), 17, -6.4, 9, 12.8, 2); c.fillStyle = INK; c.fillRect(20, -3, 2.4, 6); },
    rumpf(c) { poly(c, lin(c, -14, -16, 14, 8, '#a9b06a', '#747c3c', '#454b22'), [-14, -10], [-10, -15], [10, -15], [14, -10], [13, 7], [-13, 7]); kasten(c, lin(c, 0, -20, 0, -14, '#c2c884', '#6c7337'), -12, -18.5, 24, 4.5, 2); kasten(c, '#5a612c', -4, -21, 8, 3, 1.5); for (const y of [-9, -5, -1]) kasten(c, '#ffc21a', -16.4, y, 4.4, 2.8, 1); for (const [x, y] of [[10, -9], [10, -5]]) { c.fillStyle = '#ff4b2e'; c.beginPath(); c.arc(x + 1, y, 1.3, 0, 7); c.fill(); } } },
  { glas: ['#ff9d3a', '#8a3a10'], // Mofa: Roller mit Raketenwerfer
    unten(c) { poly(c, stahl(c, 4, 12), [-14, 5], [14, 5], [17, 11], [-17, 11]); rad(c, -11.5, 11.5, 6.5, '#2a2c33', '#ffd21f'); rad(c, 11.5, 11.5, 6.5, '#2a2c33', '#ffd21f'); kasten(c, lin(c, 0, 5, 0, 10, '#eef1f5', '#8f97a5'), -6, 5, 13, 4.6, 2); for (const x of [-3, 0, 3]) { c.fillStyle = INK; c.beginPath(); c.arc(x + 0.5, 7.3, 1, 0, 7); c.fill(); } },
    rohr(c) { for (const y of [-4.4, 0, 4.4]) kasten(c, lin(c, 0, y - 2.4, 0, y + 2.4, '#fff', '#b7bdc9', '#747b88'), 2, y - 2.1, 19, 4.2, 1.2); kasten(c, '#ff7a1a', 9, -7, 5, 14, 1.4); },
    rumpf(c) { poly(c, lin(c, -14, -15, 12, 8, '#ff8a4a', '#e2392f', '#8f1420'), [-13, -8], [-6, -15], [8, -14], [14, -4], [11, 6], [-11, 6], [-16, -2]); poly(c, '#fff', [-15, -3], [-20, -8], [-13, -7]); kasten(c, '#2a2c33', -5, -17.6, 9, 3, 1.5); c.strokeStyle = '#c9ced8'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-14, 3); c.lineTo(-20, 6); c.stroke(); c.fillStyle = '#ffd21f'; c.beginPath(); c.arc(11.5, 1, 2, 0, 7); c.fill(); } },
  { glas: ['#ffb14a', '#a8380c'], // Toaster: verchromt, Rohr glüht
    unten(c) { for (const s of [-1, 1]) { poly(c, stahl(c, 5, 18), [s * 3, 5], [s * 12, 6], [s * 17, 17.5], [s * 9, 17.5], [s * 8, 11]); kasten(c, '#ff8a1f', s * 11 - 2.5, 7, 5, 3, 1); } kasten(c, '#23262d', -5, 5, 10, 6, 2); },
    rohr(c) { kasten(c, lin(c, 0, -5, 0, 5, '#565c68', '#22242b'), 2, -4.6, 21, 9.2, 1.5); for (const x of [7, 12, 17]) { c.fillStyle = '#ff7a1a'; c.fillRect(x, -3.6, 2.4, 7.2); c.fillStyle = '#ffd95a'; c.fillRect(x + 0.6, -3.6, 1, 7.2); } },
    rumpf(c) { kasten(c, lin(c, 0, -14, 0, 7, '#ffffff', '#c3c9d4', '#858d9c', '#c3c9d4'), -15, -13, 30, 20, 7); for (const x of [-9, 2]) kasten(c, lin(c, 0, -19, 0, -12, '#f0b45e', '#a8601f'), x, -18.5, 7.5, 7, 2); c.strokeStyle = INK; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-12, -12.4); c.lineTo(12, -12.4); c.stroke(); kasten(c, '#e2392f', -17.5, -5, 3.6, 6, 1.2); } },
  { glas: ['#7be8ff', '#0b7fb0'], // Mixer: Becher auf Spinnenbeinen
    unten(c) { for (const s of [-1, 1]) { poly(c, '#e9ecf2', [s * 4, 5], [s * 13, 4], [s * 15, 9], [s * 6, 10]); poly(c, '#2c3038', [s * 10, 9], [s * 15, 8.5], [s * 19, 18], [s * 15, 18]); } poly(c, '#2c3038', [-3.5, 8], [3.5, 8], [2.5, 18], [-2.5, 18]); kasten(c, '#8a54e0', -5, 4, 10, 6, 1.5); },
    rohr(c) { for (const y of [-4.8, 1.8]) kasten(c, lin(c, 0, y, 0, y + 3, '#fff', '#a9b0bf'), 2, y, 20, 3, 1); kasten(c, '#8a54e0', 4, -5.8, 5, 11.6, 1.5); kasten(c, '#17c5ee', 10, -1.4, 11, 2.8, 1.2); },
    rumpf(c) { poly(c, lin(c, -13, -14, 13, 7, '#ffffff', '#d5dae5', '#8f97a8'), [-15, -13], [15, -13], [11, 6], [-11, 6]); kasten(c, lin(c, 0, -18, 0, -12, '#b48af5', '#6a35c4'), -15.5, -17, 31, 5, 2.4); kasten(c, '#6a35c4', -4, -20, 8, 3.4, 1.5); poly(c, '#6a35c4', [-15, -10], [-20, -8], [-19, 0], [-14, 2], [-14, -1], [-17, -2], [-17.6, -6.4], [-14.6, -7]); } },
  { glas: ['#c06bff', '#4a1580'], // Sauger: Trommel mit Rüssel
    unten(c) { for (const x of [-12, 0, 12]) rad(c, x, 13, 5, '#22242b', '#b8f03a'); kasten(c, lin(c, 0, 5, 0, 12, '#4c5260', '#1d1f26'), -17, 5, 34, 6.5, 3); for (let x = -13; x < 14; x += 6) poly(c, '#ffd21f', [x, 6.4], [x + 3, 6.4], [x + 1.4, 10], [x - 1.6, 10]); },
    rohr(c) { for (let x = 2; x < 17; x += 3.4) kasten(c, x % 2 > 1 ? '#3a3f4b' : '#545b6b', x, -4.4, 3.8, 8.8, 1.6); poly(c, lin(c, 0, -9, 0, 9, '#c9f24f', '#5b8a12'), [17, -4], [25, -9], [25, 9], [17, 4]); },
    rumpf(c) { c.beginPath(); c.moveTo(-16, 6); c.bezierCurveTo(-19, -20, 19, -20, 16, 6); c.closePath(); c.fillStyle = lin(c, -14, -15, 14, 7, '#c9f24f', '#7cb51e', '#3f6a0c'); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); kasten(c, '#22242b', -8, -17, 16, 3.6, 1.8); for (const y of [-6, -2, 2]) { c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-15, y); c.lineTo(-11.4, y); c.stroke(); } } },
  { glas: ['#9ff0ff', '#1b86b5'], // Eisbox: Kühltruhe mit Kristallen
    unten(c) { kasten(c, lin(c, 0, 9, 0, 17, '#d9f4ff', '#6fb5d8'), -17, 9.5, 34, 5, 2.5); c.save(); c.globalAlpha = 0.85; for (const x of [-12, -4, 4, 12]) poly(c, '#7fdcff', [x - 3, 14], [x + 3, 14], [x, 19]); c.restore(); kasten(c, stahl(c, 5, 10), -10, 5, 20, 5, 1.5); },
    rohr(c) { kasten(c, lin(c, 0, -5, 0, 5, '#eaf7ff', '#7ea6bd', '#40596b'), 2, -4.4, 17, 8.8, 1.5); for (const [y, l] of [[-4, 6], [0, 10], [4, 6]]) poly(c, '#8fe6ff', [18, y - 2.6], [18 + l, y], [18, y + 2.6]); },
    rumpf(c) { for (const [x, l] of [[-9, 7], [-3, 10], [4, 8]]) poly(c, lin(c, 0, -24, 0, -12, '#f2fdff', '#67cdf2'), [x - 3, -12], [x, -13 - l], [x + 3.4, -12]); kasten(c, lin(c, -14, -13, 14, 7, '#ffffff', '#9fd4ee', '#4b8fb8'), -15, -13, 30, 19.5, 3.5); kasten(c, '#e9f9ff', -15.5, -14, 31, 4, 1.8); kasten(c, '#2b3a47', -17.4, -6, 3.4, 8, 1.2); } },
];
// Roboter um den Mittelpunkt; w = Richtung des Rohrs, fig = Tier am Steuer, col = Spielerfarbe
export function roboter(c, k, r, w, fig, col) {
  const B = BAU[k], l = Math.cos(w) < 0 ? -1 : 1, s = r / 17; c.save(); c.scale(s * l, s); const W = l < 0 ? Math.PI - w : w;
  B.unten(c); c.save(); c.translate(5, -4.5); c.rotate(W); B.rohr(c); c.restore(); B.rumpf(c);
  // Fenster mit dem Gesicht
  const f = (e) => { c.beginPath(); for (const [x, y] of [[-6, -9], [6, -9], [9, -6], [9, 1], [6, 4], [-6, 4], [-9, 1], [-9, -6]]) c.lineTo(x * e, (y + 2.5) * e - 2.5); c.closePath(); };
  f(1.2); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); f(1); const g = c.createRadialGradient(0, -2.5, 1, 0, -2.5, 10); g.addColorStop(0, B.glas[0]); g.addColorStop(1, B.glas[1]); c.fillStyle = g; c.fill(); c.stroke();
  c.save(); f(1); c.clip(); if (fig) { c.translate(0, -1.6); c.scale(0.158 * l, 0.158); drawFig(c, fig); } c.restore(); c.save(); f(1); c.clip(); c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.moveTo(-9, -9); c.lineTo(1, -9); c.lineTo(-5, 4); c.lineTo(-9, 4); c.fill(); c.restore(); c.restore();
}
// ---------- Kulissen ----------
function wald(c, R) {
  c.fillStyle = lin(c, 0, 0, 0, AH, '#3fc6e6', '#7fdbe6', '#b9efd8'); c.fillRect(0, 0, AW, AH);
  const h = (y, amp, col, n) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, AH); for (let x = 0; x <= AW; x += 8) c.lineTo(x, y + Math.sin(x / n) * amp + Math.sin(x / n * 2.3 + 1) * amp * 0.5); c.lineTo(AW, AH); c.fill(); };
  h(250, 34, '#5fc9c9', 62); for (let i = 0; i < 9; i++) { const x = i * 50 + R() * 26, b = 9 + R() * 9; c.fillStyle = 'rgba(38,140,150,.45)'; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + b, 0); c.lineTo(x + b * 1.5, 330); c.lineTo(x - b * 0.5, 330); c.fill(); } h(300, 28, '#4bbd8e', 47); h(345, 20, '#3a9f5a', 33);
  c.fillStyle = 'rgba(255,255,255,.14)'; for (const x of [60, 170, 300]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 40, 0); c.lineTo(x - 40, AH); c.lineTo(x - 120, AH); c.fill(); }
  const blatt = (x, y, l, a, col) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -l * 0.24, l, 0); c.quadraticCurveTo(l * 0.5, l * 0.24, 0, 0); c.fill(); c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(l, 0); c.stroke(); c.restore(); };
  for (let i = 0; i < 46; i++) blatt(R() * AW, -6 + R() * 16, 34 + R() * 40, 0.4 + R() * 2.3, ['#0f6b62', '#147a58', '#1d8f55'][i % 3]); c.strokeStyle = '#1a7a52'; c.lineWidth = 2.4; for (let i = 0; i < 7; i++) { const x = R() * AW, l = 50 + R() * 80; c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + 14, l * 0.5, x, l); c.stroke(); for (let y = 14; y < l; y += 13) blatt(x + 6, y, 10, y % 2 ? 0.6 : 2.5, '#2aa35c'); }
  for (let i = 0; i < 34; i++) blatt(R() * AW, AH - 6, 40 + R() * 46, -0.5 - R() * 2.1, ['#2c8a46', '#247a4c', '#3aa04a'][i % 3]);
}
function neon(c, R) {
  c.fillStyle = lin(c, 0, 0, 0, AH, '#120a34', '#3a1262', '#8a1f7a', '#ff5a8a'); c.fillRect(0, 0, AW, AH); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.globalAlpha = 0.2 + R() * 0.6; c.fillRect(R() * AW, R() * 190, 1.4, 1.4); } c.globalAlpha = 1;
  const m = c.createRadialGradient(306, 86, 8, 306, 86, 74); m.addColorStop(0, '#fff2c9'); m.addColorStop(0.34, '#ffd38a'); m.addColorStop(0.36, 'rgba(255,170,150,.4)'); m.addColorStop(1, 'rgba(255,120,160,0)'); c.fillStyle = m; c.fillRect(230, 10, 160, 160);
  for (const [n, y0, col, li] of [[11, 120, '#4a1a72', 'rgba(255,190,240,.35)'], [8, 170, '#2b1152', '#ffd76a'], [6, 230, '#170b33', '#4be3ff']]) for (let i = 0; i < n; i++) { const w = AW / n * (0.75 + R() * 0.4), x = i * AW / n + R() * 8 - 6, y = y0 + R() * 90; c.fillStyle = col; c.fillRect(x, y, w, AH); if (R() > 0.5) c.fillRect(x + w * 0.4, y - 22, 3, 22); c.fillStyle = li; for (let v = y + 8; v < AH; v += 11) for (let u = x + 5; u < x + w - 6; u += 9) if (R() > 0.62) { c.globalAlpha = 0.35 + R() * 0.6; c.fillRect(u, v, 4, 5); } c.globalAlpha = 1; }
  const schild = (x, y, s, col, z) => { c.save(); c.translate(x, y); c.font = `800 ${z}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = col; c.shadowBlur = 22; c.strokeStyle = col; c.lineWidth = 2.4; const w = c.measureText(s).width + 16; rr(c, -w / 2, -z * 0.8, w, z * 1.6, 6); c.stroke(); c.fillStyle = '#fff'; c.fillText(s, 0, 1); c.restore(); };
  schild(76, 196, 'KIOSK', '#ff3fa4', 17); schild(322, 214, 'LOGGIA', '#38e8ff', 16); schild(206, 128, '24/7', '#ffe14a', 14);
  c.fillStyle = lin(c, 0, 300, 0, AH, 'rgba(255,80,150,0)', 'rgba(255,90,160,.35)'); c.fillRect(0, 300, AW, 140);
}
function eis(c, R) {
  c.fillStyle = lin(c, 0, 0, 0, AH, '#0d2a5c', '#1f63a8', '#5fb9e6'); c.fillRect(0, 0, AW, AH); const g = c.createRadialGradient(200, 210, 10, 200, 210, 210); g.addColorStop(0, 'rgba(210,250,255,.85)'); g.addColorStop(0.5, 'rgba(140,220,250,.35)'); g.addColorStop(1, 'rgba(120,210,250,0)'); c.fillStyle = g; c.fillRect(0, 0, AW, AH);
  for (const [n, len, col, hi] of [[13, 170, '#2f7fc0', '#5aa9dc'], [10, 130, '#1d5c9c', '#4a97cf'], [8, 84, '#123f78', '#2f78b8']]) for (const d of [1, -1]) for (let i = 0; i < n; i++) { const x = (i + R() * 0.7) * AW / n, b = AW / n * (0.5 + R() * 0.5), l = len * (0.4 + R() * 0.7) * (d > 0 ? 1 : 0.75), y = d > 0 ? 0 : AH; c.fillStyle = col; c.beginPath(); c.moveTo(x - b, y); c.lineTo(x + b, y); c.lineTo(x + b * 0.1, y + d * l); c.fill(); c.fillStyle = hi; c.beginPath(); c.moveTo(x - b, y); c.lineTo(x - b * 0.2, y); c.lineTo(x + b * 0.1, y + d * l); c.fill(); }
  c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.globalAlpha = 0.3 + R() * 0.5; c.beginPath(); c.arc(R() * AW, R() * AH, 0.8 + R() * 1.4, 0, 7); c.fill(); } c.globalAlpha = 1;
}
function platte(c, th, [x, y, w, hh], R, k) {
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 9 * k; c.shadowOffsetY = 4 * k; c.fillStyle = '#222'; rr(c, x, y, w, hh + 6, 5); c.fill(); c.restore(); c.save(); rr(c, x, y, w, hh + 6, 5); c.clip();
  if (th === 'wald') { c.fillStyle = '#43201a'; c.fillRect(x, y, w, hh + 6); for (let v = y + 10, q = 0; v < y + hh + 14; v += 13, q++) for (let u = x - 8 + (q % 2) * 9; u < x + w; u += 19) { const s = 15 + R() * 5, d = 10 + R() * 3; c.fillStyle = ['#7d3d2e', '#6b3126', '#8f4a36'][Math.floor(R() * 3)]; rr(c, u, v, s, d, 4.5); c.fill(); c.fillStyle = 'rgba(255,190,150,.18)'; rr(c, u + 1.5, v + 1.2, s - 4, 3, 1.5); c.fill(); } }
  if (th === 'neon') { c.fillStyle = lin(c, 0, y, 0, y + hh, '#3a3f5c', '#1a1b33', '#0e0d22'); c.fillRect(x, y, w, hh + 6); c.strokeStyle = 'rgba(120,150,255,.25)'; c.lineWidth = 1.2; for (let v = y + 16; v < y + hh; v += 18) { c.beginPath(); c.moveTo(x, v); c.lineTo(x + w, v); c.stroke(); } if (hh > 16) for (let u = x + 12; u < x + w - 10; u += 20) for (let v = y + 22; v < y + hh; v += 18) { c.fillStyle = R() > 0.55 ? '#ffd76a' : '#2c2f55'; c.fillRect(u, v, 10, 8); } }
  if (th === 'eis') { c.fillStyle = lin(c, 0, y, 0, y + hh, '#bfeaff', '#66b4e2', '#2f78b8'); c.fillRect(x, y, w, hh + 6); for (let u = x - 6; u < x + w; u += 22) for (let v = y + 8; v < y + hh + 6; v += 20) { c.fillStyle = R() > 0.5 ? 'rgba(255,255,255,.28)' : 'rgba(20,80,140,.2)'; c.beginPath(); c.moveTo(u, v); c.lineTo(u + 12 + R() * 10, v + 3); c.lineTo(u + 4 + R() * 8, v + 17); c.fill(); } }
  c.fillStyle = lin(c, 0, y, 0, y + hh + 6, 'rgba(0,0,0,0)', 'rgba(0,0,0,.4)'); c.fillRect(x, y, w, hh + 6); c.restore();
  if (th === 'wald') { c.fillStyle = '#4d8a12'; rr(c, x - 3, y - 1, w + 6, 9, 4); c.fill(); for (let u = x - 3; u < x + w + 2; u += 3.1) { const l = 6 + R() * 6, d = R() * 5 - 2.5; for (const s of [-1, 1]) { c.fillStyle = ['#8fd21f', '#b4ea2c', '#6db314'][Math.floor(R() * 3)]; c.beginPath(); c.moveTo(u - 1.6, y + 2); c.lineTo(u + 1.8, y + 2); c.lineTo(u + d, y + (s < 0 ? -l * 0.65 : l)); c.fill(); } } }
  if (th === 'neon') { c.save(); c.shadowColor = '#ff3fa4'; c.shadowBlur = 14 * k; c.strokeStyle = '#ff6cc0'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 2, y + 1); c.lineTo(x + w - 2, y + 1); c.stroke(); c.restore(); c.strokeStyle = '#ffe3f4'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x + 3, y + 1); c.lineTo(x + w - 3, y + 1); c.stroke(); }
  if (th === 'eis') { c.fillStyle = '#fff'; rr(c, x - 3, y - 3, w + 6, 8, 4); c.fill(); for (let u = x + 4; u < x + w - 4; u += 11 + R() * 6) { c.beginPath(); c.moveTo(u - 4, y + 3); c.lineTo(u + 5, y + 3); c.lineTo(u, y + 8 + R() * 9); c.fill(); } if (hh < 17) { c.fillStyle = '#d9f4ff'; for (let u = x + 8; u < x + w - 6; u += 15) { c.beginPath(); c.moveTo(u - 4, y + hh + 4); c.lineTo(u + 4, y + hh + 4); c.lineTo(u, y + hh + 12 + R() * 8); c.fill(); } } }
}
export function kulisse(c, map, k) {
  const M = MAPS[map]; let s = map * 97 + 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; ({ wald, neon, eis })[M.th](c, R); for (const p of M.p) platte(c, M.th, p, R, k);
}
export function wasser(c, th, t) {
  const [a, b] = { wald: ['rgba(40,170,200,.82)', 'rgba(14,90,130,.95)'], neon: ['rgba(120,40,200,.8)', 'rgba(40,10,90,.95)'], eis: ['rgba(90,190,235,.82)', 'rgba(20,80,150,.95)'] }[th]; for (const [d, al] of [[4, 0.5], [0, 1]]) { c.globalAlpha = al; c.fillStyle = lin(c, 0, SEA - 6, 0, AH, a, b); c.beginPath(); c.moveTo(0, AH); for (let x = 0; x <= AW; x += 10) c.lineTo(x, SEA - 4 - d + Math.sin(x / 23 + t * 2 + d) * 2.4); c.lineTo(AW, AH); c.fill(); } c.globalAlpha = 1;
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.4; c.beginPath(); for (let x = 0; x <= AW; x += 10) c.lineTo(x, SEA - 4 + Math.sin(x / 23 + t * 2) * 2.4); c.stroke();
}
