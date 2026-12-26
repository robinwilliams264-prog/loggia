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
export const cap = (color, text, size) => h('span', { class: 'capw', svg: capSVG(color, text, size) });
const unit = capPoints(1);
export function drawCap(c, x, y, r, color, text = '', rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.beginPath(); unit.forEach(([a, b], i) => (i ? c.lineTo(a * r, b * r) : c.moveTo(a * r, b * r))); c.closePath();
  c.rotate(-rot); // Licht kommt immer von links oben
  const col = COLORS[color] || color, g = c.createRadialGradient(-r * 0.4, -r * 0.5, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, tint(col, 0.4)); g.addColorStop(0.45, col); g.addColorStop(1, tint(col, -0.38));
  c.fillStyle = g; c.fill();
  const f = c.createLinearGradient(-r * 0.5, -r * 0.6, r * 0.5, r * 0.6); f.addColorStop(0, tint(col, -0.12)); f.addColorStop(1, tint(col, 0.2));
  c.beginPath(); c.arc(0, 0, r * 0.72, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = r * 0.06; c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
  c.beginPath(); c.ellipse(-r * 0.25, -r * 0.42, r * 0.34, r * 0.15, -0.6, 0, 7); c.fillStyle = 'rgba(255,255,255,.28)'; c.fill();
  c.rotate(rot);
  if (text) { c.fillStyle = inkOn(color); c.font = `800 ${r * 0.85}px Bricolage, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, r * 0.06); }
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
let ac, noise;
addEventListener('pointerdown', () => {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}, true);
function tone(f, len, vol, type = 'sine', to = f, at = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
function hiss(f, len, vol) {
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.2;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(ac.destination); s.start(t); s.stop(t + len);
}
const SFX = {
  tap: [() => tone(520, 0.05, 0.08, 'triangle'), 8],
  clack: [(v) => { hiss(1800, 0.05, 0.25 * v); tone(330, 0.06, 0.16 * v, 'triangle', 190); }, 12],
  power: [() => { hiss(700, 0.2, 0.6); tone(160, 0.2, 0.4, 'square', 50); }, [30, 20, 50]],
  pipe: [() => tone(180, 0.25, 0.22, 'sine', 620), [15, 25, 15]],
  shot: [() => { hiss(900, 0.09, 0.35); tone(210, 0.1, 0.25, 'triangle', 90); }, 22],
  putt: [(v) => { hiss(2600, 0.03, 0.3 * v); tone(700, 0.05, 0.14 * v, 'sine', 480); }, 14],
  drop: [() => { tone(440, 0.09, 0.2, 'triangle', 230); hiss(3000, 0.04, 0.15); }, 18],
  sink: [() => { tone(420, 0.09, 0.2, 'sine', 260); tone(620, 0.16, 0.16, 'sine', 640, 0.09); }, [20, 40, 30]],
  splash: [() => hiss(700, 0.4, 0.4), [40, 30, 60]],
  roll: [() => hiss(260, 0.4, 0.5), 25],
  crash: [(v) => { hiss(1300, 0.3, 0.6 * v); tone(260, 0.12, 0.2 * v, 'square', 90); }, 45],
  goal: [() => [392, 494, 587].forEach((f, i) => tone(f, 0.18, 0.18, 'triangle', f, i * 0.09)), [40, 40, 80]],
  oops: [() => tone(300, 0.35, 0.16, 'sawtooth', 110), [70]],
  win: [() => [392, 494, 587, 784].forEach((f, i) => tone(f, 0.3, 0.2, 'triangle', f, i * 0.11)), [50, 50, 50, 50, 140]],
  lose: [() => [330, 277, 220].forEach((f, i) => tone(f, 0.28, 0.14, 'triangle', f, i * 0.14)), 60],
};
const lastFx = {};
export function fx(name, v = 1) {
  const now = performance.now();
  if (now - (lastFx[name] || 0) < 45) return;
  lastFx[name] = now;
  const [play, buzz] = SFX[name];
  if (prefs.sound && ac?.state === 'running') play(Math.max(0.15, Math.min(1, v)));
  if (prefs.buzz && v > 0.25 && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(buzz);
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
      const r = this.cv.getBoundingClientRect(), p = { id: e.pointerId, x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, t: performance.now() };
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
// Nach vorn wischen: Richtung = Ziel, Tempo = Kraft, gebogener Wisch = Drall. Seitlich schieben setzt den Startpunkt.
export function swipe(stage, { can, go, move, weak }) {
  const st = { pts: [], on: false };
  let id = null;
  stage.ondown = (p) => { if (id !== null || !can()) return; id = p.id; st.on = true; st.pts = [p]; };
  stage.onmove = (p) => {
    if (p.id !== id) return;
    const l = st.pts.at(-1), f = st.pts[0];
    if (p.y >= f.y - 14) { move?.(p.x - l.x); st.pts = [{ ...p, y: Math.max(p.y, f.y) }]; return; } // noch nicht losgewischt
    st.pts.push(p); if (st.pts.length > 60) st.pts.splice(1, 1);
  };
  stage.onup = (p) => {
    if (p.id !== id) return;
    id = null; st.on = false; const q = st.pts.filter((z) => p.t - z.t < 350); st.pts = [];
    if (!can() || q.length < 2) return;
    const a = q[0], b = q.at(-1), dx = b.x - a.x, dy = a.y - b.y;
    if (dy < 40 || p.t - b.t > 120) { weak?.(); return; }
    const m = q[Math.floor(q.length / 2)], s1 = (m.x - a.x) / Math.max(12, a.y - m.y), s2 = (b.x - m.x) / Math.max(12, m.y - b.y);
    go({ slope: dx / dy, speed: Math.hypot(dx, dy) / Math.max(0.05, (b.t - a.t) / 1000), curve: q.length > 4 ? s2 - s1 : 0 });
  };
  stage.oncancel = (p) => { if (p.id === id) { id = null; st.on = false; st.pts = []; } };
  st.draw = (c) => { if (st.pts.length < 2) return; c.lineCap = c.lineJoin = 'round'; for (let i = 1; i < st.pts.length; i++) { c.strokeStyle = `rgba(255,255,255,${0.75 * i / st.pts.length})`; c.lineWidth = 3 + 7 * i / st.pts.length; c.beginPath(); c.moveTo(st.pts[i - 1].x, st.pts[i - 1].y); c.lineTo(st.pts[i].x, st.pts[i].y); c.stroke(); } };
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
