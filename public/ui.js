import { FIGS, figSVG, drawFig } from './figs.js';
export const COLORS = { tomate: '#e2492f', gelb: '#f5b82e', blau: '#2f62c9', gruen: '#2f8f55', lila: '#7b4fc4', pink: '#e76ba2', tuerkis: '#1b9c9c', braun: '#8a5a36' };
export const INK = '#2a1f3d';
export const inkOn = (c) => (c === 'gelb' || c === 'pink' ? INK : '#fff');
export const euro = (c, sign) => (sign && c > 0 ? '+' : c < 0 ? '−' : '') + (Math.abs(c) / 100).toFixed(2).replace('.', ',') + ' €';
export const euroShort = (c) => (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100)) + ' €';

// Text landet immer als Textknoten, nie als HTML.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'svg') el.innerHTML = v; // nur feste Zeichnungen aus dem Code
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
function capPoints(R, r = R * 0.9, teeth = 21) {
  const p = [];
  for (let i = 0; i < teeth * 6; i++) {
    const a = (i / (teeth * 6)) * Math.PI * 2, k = r + (R - r) * (0.5 + 0.5 * Math.cos(a * teeth));
    p.push([Math.cos(a) * k, Math.sin(a) * k]);
  }
  return p;
}
const CAP_PATH = 'M' + capPoints(50, 45).map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function capSVG(color, text = '', size = 32) {
  const t = String(text);
  return `<svg class="cap" width="${size}" height="${size}" viewBox="-50 -50 100 100" aria-hidden="true"><path d="${CAP_PATH}" fill="${COLORS[color] || color}"/><circle r="35" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="3"/><text y="${t.length > 3 ? 8 : 14}" text-anchor="middle" font-size="${t.length > 3 ? 23 : t.length > 1 ? 28 : 42}" font-weight="800" fill="${inkOn(color)}">${esc(t)}</text></svg>`;
}
// Charakter vor farbiger Scheibe; Ohren und Hüte dürfen über den Rand schauen
export function avatarSVG(color, fig, size = 36) {
  const c = COLORS[color] || color, id = 'a' + String(c).slice(1);
  return `<svg class="cap ava" width="${size}" height="${size}" viewBox="-56 -56 112 112" aria-hidden="true"><defs><radialGradient id="${id}" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="${tint(c, 0.6)}"/><stop offset=".6" stop-color="${tint(c, 0.12)}"/><stop offset="1" stop-color="${tint(c, -0.25)}"/></radialGradient></defs><circle cy="3" r="50" fill="${c}"/><circle cy="3" r="45" fill="url(#${id})" stroke="#fff" stroke-width="4.5"/><g transform="translate(0 2) scale(.94)">${figSVG(fig)}</g></svg>`;
}
export const cap = (color, text, size) => h('span', { class: 'capw', svg: capSVG(color, text, size) });
const unit = capPoints(1), faces = new Map();
export function drawCap(c, x, y, r, color, text = '', rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath(); unit.forEach(([a, b], i) => (i ? c.lineTo(a * r, b * r) : c.moveTo(a * r, b * r))); c.closePath();
  c.rotate(-rot); // Licht kommt immer von links oben
  const col = COLORS[color] || color, g = c.createRadialGradient(-r * 0.4, -r * 0.5, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, tint(col, 0.4)); g.addColorStop(0.45, col); g.addColorStop(1, tint(col, -0.38));
  c.fillStyle = g; c.fill();
  const f = c.createLinearGradient(-r * 0.5, -r * 0.6, r * 0.5, r * 0.6); if (FIGS[text]) { f.addColorStop(0, tint(col, 0.35)); f.addColorStop(1, tint(col, 0.7)); } else { f.addColorStop(0, tint(col, -0.12)); f.addColorStop(1, tint(col, 0.2)); }
  c.beginPath(); c.arc(0, 0, r * 0.72, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = r * 0.06; c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
  c.beginPath(); c.ellipse(-r * 0.25, -r * 0.42, r * 0.34, r * 0.15, -0.6, 0, 7); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill();
  c.rotate(rot);
  if (FIGS[text]) { // Gesicht als fertiges Bild zwischenlagern, das spart viel Zeichenarbeit
    const m = c.getTransform(), px = Math.min(512, Math.max(16, Math.ceil(r * 1.52 * Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) / 12) * 12)), key = text + px;
    let im = faces.get(key); if (!im) { im = document.createElement('canvas'); im.width = im.height = px; const q = im.getContext('2d'); q.translate(px / 2, px / 2); q.scale(px / 112, px / 112); drawFig(q, text); faces.set(key, im); }
    c.drawImage(im, -r * 0.76, -r * 0.78, r * 1.52, r * 1.52);
  } else if (text) { c.fillStyle = inkOn(color); c.font = `800 ${r * 0.85}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, r * 0.06); }
  c.restore();
}

let toastEl;
export function toast(msg, bad) {
  toastEl?.remove();
  toastEl = h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg);
  document.getElementById('toasts').append(toastEl);
  const me = toastEl;
  setTimeout(() => me.remove(), 3600);
}

// ---------- Ton und Vibration ----------
export const mem = (() => { try { return localStorage || {}; } catch { return {}; } })();
export const prefs = { sound: mem.sound !== '0', buzz: mem.buzz !== '0' };
export function setPref(k, v) { prefs[k] = v; mem[k] = v ? '1' : '0'; }
let ac, noise, out;
function wake() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; out.attack.value = 0.002; out.connect(ac.destination); // viele Treffer auf einmal übersteuern nicht
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state !== 'running') ac.resume();
}
for (const t of ['pointerdown', 'pointerup']) addEventListener(t, wake, true); // iPhones geben Ton erst beim Loslassen frei
function tone(f, len, vol, type = 'sine', to = f, at = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function hiss(f, len, vol) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + len);
}
// Vibration mit Rang: Ein leichter Klacks schneidet das kräftige Muster eines Tors nicht ab.
let bzEnd = 0, bzLvl = 0, iosTap = null;
export function buzz(pat, lvl = 1) {
  const now = performance.now();
  if (!prefs.buzz || (now < bzEnd && lvl < bzLvl) || navigator.userActivation?.hasBeenActive === false) return;
  bzEnd = now + [].concat(pat).reduce((a, b) => a + b, 0); bzLvl = lvl;
  if (navigator.vibrate) { navigator.vibrate(pat); return; }
  // Neuere iPhones: Ein umgelegter Systemschalter gibt einen kurzen Tipp ab. Klappt das nicht, passiert einfach nichts.
  if (!iosTap && globalThis.HTMLInputElement && 'switch' in HTMLInputElement.prototype) { const i = h('input', { type: 'checkbox', tabindex: '-1' }); i.setAttribute('switch', ''); iosTap = h('label', { 'aria-hidden': 'true', style: 'display:none' }, i); document.body.append(iosTap); }
  iosTap?.click();
}
const near = (f) => f * (0.94 + Math.random() * 0.12); // kein Treffer klingt genau gleich
// Name: [Klang, Vibration (fest oder nach Stärke), Rang]
const SFX = {
  tap: [() => tone(520, 0.05, 0.08, 'triangle'), 10, 1],
  tick: [(v) => tone(700 + 900 * v, 0.018, 0.05, 'triangle'), 7, 0], // Raste beim Zielen
  full: [() => { tone(1700, 0.03, 0.08, 'triangle'); hiss(3200, 0.02, 0.1); }, 22, 1], // volle Kraft erreicht
  clack: [(v) => { hiss(near(1300 + 1100 * v), 0.03 + 0.04 * v, 0.32 * v); tone(near(300 + 90 * v), 0.05 + 0.05 * v, 0.2 * v, 'triangle', 170); if (v > 0.6) tone(110, 0.09, 0.3 * v, 'sine', 55); }, (v) => Math.round(6 + 30 * v), 1],
  wall: [(v) => { hiss(near(620), 0.05, 0.3 * v); tone(near(150), 0.07, 0.24 * v, 'sine', 80); }, (v) => Math.round(5 + 18 * v), 1],
  power: [() => { hiss(700, 0.2, 0.6); tone(160, 0.2, 0.4, 'square', 50); }, [42, 18, 24], 2],
  pipe: [() => tone(180, 0.25, 0.22, 'sine', 620), [15, 25, 15], 2],
  shot: [(v) => { hiss(near(900), 0.05 + 0.05 * v, 0.2 + 0.25 * v); tone(210, 0.1, 0.15 + 0.2 * v, 'triangle', 90); }, (v) => Math.round(12 + 26 * v), 2],
  putt: [(v) => { hiss(near(2600), 0.03, 0.12 + 0.3 * v); tone(near(700), 0.05, 0.05 + 0.15 * v, 'sine', 480); if (v > 0.6) tone(140, 0.08, 0.25 * v, 'sine', 70); }, (v) => Math.round(9 + 24 * v), 2],
  throw: [(v) => { hiss(500 + 700 * v, 0.16, 0.12 + 0.2 * v); }, (v) => Math.round(10 + 22 * v), 2],
  coin: [() => { tone(1180, 0.07, 0.14, 'square'); tone(1760, 0.2, 0.12, 'square', 1760, 0.07); }, [14, 30, 22], 3],
  stamp: [() => { hiss(500, 0.06, 0.5); tone(130, 0.12, 0.4, 'sine', 60); }, 36, 3],
  drop: [() => { tone(440, 0.09, 0.2, 'triangle', 230); hiss(3000, 0.04, 0.15); }, 20, 2],
  bounce: [() => { tone(330, 0.05, 0.08, 'triangle', 220); }, 7, 0],
  sink: [() => { tone(420, 0.09, 0.2, 'sine', 260); tone(620, 0.16, 0.16, 'sine', 640, 0.09); }, [20, 40, 34], 3],
  splash: [() => hiss(700, 0.4, 0.4), [40, 30, 60], 3],
  roll: [() => hiss(260, 0.4, 0.5), 25, 1],
  crash: [(v) => { hiss(near(1300), 0.12 + 0.2 * v, 0.6 * v); tone(near(260), 0.12, 0.2 * v, 'square', 90); tone(90, 0.16, 0.35 * v, 'sine', 45); }, (v) => Math.round(14 + 50 * v), 2],
  goal: [() => [392, 494, 587].forEach((f, i) => tone(f, 0.18, 0.18, 'triangle', f, i * 0.09)), [40, 40, 90], 4],
  oops: [(v) => tone(300, 0.35, 0.05 + 0.13 * v, 'sawtooth', 110), (v) => (v < 0.2 ? 14 : 70), 3],
  win: [() => [392, 494, 587, 784].forEach((f, i) => tone(f, 0.3, 0.2, 'triangle', f, i * 0.11)), [50, 50, 50, 50, 140], 5],
  lose: [() => [330, 277, 220].forEach((f, i) => tone(f, 0.28, 0.14, 'triangle', f, i * 0.14)), 60, 5],
};
const lastFx = {};
export function fx(name, v = 1) {
  v = Math.max(0.1, Math.min(1, v));
  const now = performance.now(), l = lastFx[name];
  if (l && now - l.t < 45 && v <= l.v * 1.3) return; // ein deutlich härterer Treffer darf sofort hinterher
  lastFx[name] = { t: now, v };
  const [play, pat, lvl] = SFX[name];
  if (prefs.sound && ac?.state === 'running') play(v);
  if (v > 0.12) buzz(typeof pat === 'function' ? pat(v) : pat, lvl);
}

// ---------- Leinwand ----------
export class Stage {
  constructor(box, W, H) {
    this.W = W; this.H = H; this.box = box;
    this.cv = h('canvas', { class: 'stage' });
    box.append(this.cv);
    this.c = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(box);
    this.fit();
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) this.cv.addEventListener(t, (e) => {
      const r = this.cv.getBoundingClientRect(), at = (q) => ({ id: e.pointerId, x: ((q.clientX - r.left) / r.width) * W, y: ((q.clientY - r.top) / r.height) * H, t: q.timeStamp || e.timeStamp }); // Zeit der Berührung, nicht der Verarbeitung
      const p = at(e);
      if (t === 'pointermove' && this.onmove) { const all = e.getCoalescedEvents?.() || []; for (const q of all.length ? all : [e]) this.onmove(at(q)); return; } // alle Zwischenpunkte, nicht nur einer pro Bild
      if (t === 'pointerdown') { e.preventDefault(); try { this.cv.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ } }
      this['on' + t.slice(7)]?.(p);
    });
  }
  fit() {
    const b = this.box.getBoundingClientRect(), k = Math.min(b.width / this.W, b.height / this.H) || 1, d = Math.min(3, devicePixelRatio || 1);
    this.cv.style.width = this.W * k + 'px'; this.cv.style.height = this.H * k + 'px';
    this.cv.width = Math.round(this.W * k * d); this.cv.height = Math.round(this.H * k * d);
    this.k = this.cv.width / this.W;
  }
  // Unbewegtes einmal malen und wiederverwenden: Texturen und Schatten kosten so keine Bildrate.
  layer(key, draw) {
    const id = key + '|' + this.cv.width;
    if (this.lid !== id) {
      this.lid = id; this.lc ||= document.createElement('canvas'); this.lc.width = this.cv.width; this.lc.height = this.cv.height;
      const c = this.lc.getContext('2d'); c.setTransform(this.k, 0, 0, this.k, 0, 0); draw(c);
    }
    this.c.drawImage(this.lc, 0, 0, this.W, this.H);
  }
  begin() { this.c.setTransform(this.k, 0, 0, this.k, 0, 0); this.c.clearRect(0, 0, this.W, this.H); return this.c; }
  destroy() { this.ro.disconnect(); this.cv.remove(); }
}
// Ziehen und zielen: glättet Zittern, rastet spürbar ein und hält das Ziel fest, wenn der Finger beim Abheben wegrutscht.
// full = Weg bis zur vollen Kraft, curve > 1 = feinere Dosierung bei wenig Kraft
export class Pull {
  constructor(p, full, curve = 1) { Object.assign(this, { id: p.id, x0: p.x, y0: p.y, full, curve, dx: 0, dy: 0, step: 0, h: [{ t: p.t, dx: 0, dy: 0 }] }); }
  move(p) {
    const ex = this.x0 - p.x - this.dx, ey = this.y0 - p.y - this.dy, k = Math.min(1, 0.4 + Math.hypot(ex, ey) / 10); // kleine Bewegungen ruhig, große sofort
    this.dx += ex * k; this.dy += ey * k;
    this.h.push({ t: p.t, dx: this.dx, dy: this.dy }); if (this.h.length > 80) this.h.shift();
    const l = Math.hypot(this.dx, this.dy), n = l < DEAD ? 0 : Math.min(10, 1 + Math.floor((l - DEAD) / (this.full - DEAD) * 9));
    if (n !== this.step) { if (n === 10) fx('full'); else fx('tick', n / 10); this.step = n; }
  }
  // null = zu kurz gezogen, also abbrechen
  get v() {
    const l = Math.hypot(this.dx, this.dy);
    return l < DEAD ? null : { x: this.dx / l, y: this.dy / l, p: Math.max(0.02, Math.pow(Math.min(1, (l - DEAD * 0.6) / (this.full - DEAD * 0.6)), this.curve)) };
  }
  end(p) {
    const q = this.h.findLast((a) => p.t - a.t >= 70);
    if (q && Math.hypot(q.dx - this.dx, q.dy - this.dy) < 9 && Math.hypot(q.dx, q.dy) >= DEAD) { this.dx = q.dx; this.dy = q.dy; }
    return this.v;
  }
}
const DEAD = 12;
// Wischtempo zu Kraft 0…1. Logarithmisch: 10 % schneller ist immer gleich viel mehr, egal wie fest man wischt.
export const flick = (speed) => Math.max(0, Math.min(1, Math.log(speed / 350) / Math.log(3200 / 350)));
// Nach vorn wischen: Richtung = Ziel, Tempo beim Loslassen = Kraft, gebogener Wisch = Drall. Seitlich schieben setzt den Startpunkt.
export function swipe(stage, { can, go, move, weak }) {
  const st = { pts: [], on: false, last: null };
  let id = null;
  // Richtung als Ausgleichsgerade durch alle Punkte, Tempo nur aus den letzten 110 ms
  const read = (t) => {
    const q = st.pts.filter((z) => t - z.t < 350); if (q.length < 2) return null;
    const a = q[0], b = q.at(-1), n = q.length, mx = q.reduce((s, z) => s + z.x, 0) / n, my = q.reduce((s, z) => s + z.y, 0) / n;
    let xy = 0, yy = 0; for (const z of q) { xy += (z.x - mx) * (my - z.y); yy += (my - z.y) * (my - z.y); }
    const e = q.find((z) => b.t - z.t <= 110) || a, f = b.t - e.t >= 24 ? e : a, m = q[Math.floor(n / 2)];
    const s1 = (m.x - a.x) / Math.max(12, a.y - m.y), s2 = (b.x - m.x) / Math.max(12, m.y - b.y);
    return { b, dy: a.y - b.y, slope: yy > 0 ? xy / yy : 0, speed: Math.hypot(b.x - f.x, b.y - f.y) / Math.max(0.03, (b.t - f.t) / 1000), curve: n > 4 ? s2 - s1 : 0 };
  };
  stage.ondown = (p) => { if (id !== null || !can()) return; id = p.id; st.on = true; st.pts = [p]; fx('tick', 0.2); };
  stage.onmove = (p) => {
    if (p.id !== id) return;
    const l = st.pts.at(-1), f = st.pts[0];
    if (p.y >= f.y - 14) { move?.(p.x - l.x); st.pts = [{ ...p, y: Math.max(p.y, f.y) }]; return; } // noch nicht losgewischt
    st.pts.push(p); if (st.pts.length > 240) st.pts.splice(1, 1);
  };
  stage.onup = (p) => {
    if (p.id !== id) return;
    id = null; st.on = false; const r = read(p.t); st.pts = [];
    if (!can() || !r) return;
    if (r.dy < 40 || p.t - r.b.t > 120) { fx('oops', 0.13); weak?.(); return; }
    st.last = flick(r.speed); fx('throw', st.last); go({ slope: r.slope, speed: r.speed, curve: r.curve });
  };
  stage.oncancel = (p) => { if (p.id === id) { id = null; st.on = false; st.pts = []; } };
  st.aim = () => (st.on && st.pts.length > 2 ? read(st.pts.at(-1).t) : null);
  st.draw = (c) => { if (st.pts.length < 2) return; c.lineCap = c.lineJoin = 'round'; const n = st.pts.length, s = Math.max(1, Math.floor(n / 40)); for (let i = s; i < n; i += s) { c.strokeStyle = `rgba(255,255,255,${0.75 * i / n})`; c.lineWidth = 3 + 7 * i / n; c.beginPath(); c.moveTo(st.pts[i - s].x, st.pts[i - s].y); c.lineTo(st.pts[i].x, st.pts[i].y); c.stroke(); } };
  // Kraftanzeige: weiße Marke = letzter Wurf, so findet man das richtige Tempo wieder
  st.meter = (c, x, y, hh) => {
    if (st.last === null && !st.on) return;
    c.fillStyle = 'rgba(27,20,48,.7)'; rr(c, x, y, 12, hh, 6); c.fill();
    const a = st.aim(), p = a ? flick(a.speed) : 0; if (p > 0) { c.fillStyle = p > 0.8 ? '#ff7a4d' : '#ffd23f'; const q = Math.max(8, (hh - 4) * p); rr(c, x + 2, y + hh - 2 - q, 8, q, 4); c.fill(); }
    if (st.last !== null) { c.fillStyle = '#fff'; rr(c, x - 3, y + hh - 2 - (hh - 4) * st.last - 1.5, 18, 4, 2); c.fill(); }
  };
  return st;
}
export function rr(c, x, y, w, hh, r) { c.beginPath(); c.roundRect(x, y, w, hh, r); }

// Farbe aufhellen (k > 0) oder abdunkeln (k < 0)
const tints = {};
export function tint(hex, k) {
  return (tints[hex + k] ||= 'rgb(' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); }).join() + ')');
}
export function orb(c, x, y, r, col) {
  if (r <= 0) return;
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.08, x, y, r); g.addColorStop(0, tint(col, 0.75)); g.addColorStop(0.35, col); g.addColorStop(1, tint(col, -0.42));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}
export const lin = (c, x0, y0, x1, y1, ...cols) => { const g = c.createLinearGradient(x0, y0, x1, y1); cols.forEach((q, i) => g.addColorStop(i / (cols.length - 1), q)); return g; };
// Körnung mit festem Muster, damit nichts flimmert
export function grain(c, x, y, w, hh, n, light, dark, size = 1.6) {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? light : dark; c.fillRect(x + rnd() * w, y + rnd() * hh, size * (0.5 + rnd()), size * (0.5 + rnd() * 2)); }
}
export function planks(c, x, y, w, hh, step, a, b) {
  for (let i = 0; i * step < w; i++) { c.fillStyle = lin(c, x + i * step, 0, x + (i + 1) * step, 0, i % 2 ? a : b, tint(i % 2 ? a : b, 0.08), tint(i % 2 ? a : b, -0.1)); c.fillRect(x + i * step, y, Math.min(step, w - i * step), hh); }
}
export class Sparks {
  constructor() { this.a = []; }
  add(x, y, n, cols, v = 120, o = {}) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; for (let i = 0; i < n && this.a.length < 160; i++) { const w = Math.random() * 6.283, s = v * (0.3 + Math.random()); this.a.push({ x, y, vx: Math.cos(w) * s, vy: Math.sin(w) * s - (o.up || 0), t: 0, l: (o.life || 0.6) * (0.6 + Math.random() * 0.8), r: (o.r || 3) * (0.5 + Math.random()), c: cols[i % cols.length], g: o.g ?? 200 }); } }
  draw(c, dt) {
    this.a = this.a.filter((p) => (p.t += dt) < p.l);
    for (const p of this.a) { p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; c.globalAlpha = 1 - p.t / p.l; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
}
