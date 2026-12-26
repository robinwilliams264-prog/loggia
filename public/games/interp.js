// Zeigt Serverbilder leicht verzögert und weich verbunden, auch bei schwankender Leitung.
export class Interp {
  constructor(first, now) { this.q = [first]; this.now = now; this.delay = 75; }
  push(f) {
    const lag = this.now() - f.t; // spätes Bild: Puffer etwas vergrößern, sonst langsam verkleinern
    this.delay = Math.min(220, Math.max(60, lag + 40 > this.delay ? lag + 40 : this.delay - 0.3));
    this.q.push(f); if (this.q.length > 30) this.q.shift();
  }
  at(mix) {
    const t = this.now() - this.delay, q = this.q;
    while (q.length > 2 && q[1].t <= t) q.shift();
    const a = q[0], b = q[1] || a;
    return mix(a, b, b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 1);
  }
}
