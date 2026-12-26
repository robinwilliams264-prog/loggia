// Kassenlogik, von Server- und Artefakt-Version genutzt. Geld immer in ganzen Cent.
// Pott aufteilen: Rest-Cent gehen an die ersten Gewinner.
export function potDeltas(uids, winners, stake) {
  const pot = stake * uids.length, d = {};
  for (const u of uids) d[u] = -stake;
  winners.forEach((u, i) => { d[u] += Math.floor(pot / winners.length) + (i < pot % winners.length ? 1 : 0); });
  return d;
}
// Stände auf Zahlungen verteilen, größte zuerst.
export function planOf(balances, pending) {
  const b = { ...balances };
  for (const p of pending) { b[p.from] = (b[p.from] || 0) + p.cents; b[p.to] = (b[p.to] || 0) - p.cents; }
  const debt = Object.entries(b).filter(([, c]) => c < 0).map(([u, c]) => [u, -c]);
  const cred = Object.entries(b).filter(([, c]) => c > 0);
  const out = [], big = (x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1);
  while (debt.length && cred.length) {
    debt.sort(big); cred.sort(big);
    const cents = Math.min(debt[0][1], cred[0][1]);
    out.push({ from: debt[0][0], to: cred[0][0], cents });
    debt[0][1] -= cents; cred[0][1] -= cents;
    if (!debt[0][1]) debt.shift();
    if (!cred[0][1]) cred.shift();
  }
  return out;
}
// Wer schuldet wem? Bleibt bei den Leuten, die wirklich gegeneinander gespielt haben, und merkt sich seit wann.
// Neues wird mit Altem zwischen denselben zwei verrechnet. Schulden im Kreis (A an B an C an A) heben sich auf.
export class Debts {
  constructor(entries = []) { this.m = new Map(); for (const e of entries) this.add(e); }
  add(e) {
    if (e.type === 'payment') { const f = Object.keys(e.deltas).find((u) => e.deltas[u] > 0), t = Object.keys(e.deltas).find((u) => e.deltas[u] < 0); if (f) this.#owe(t, f, { ts: e.ts, cents: e.deltas[f] }); return; } // Zahlung = Gegenforderung
    for (const p of planOf(e.deltas, [])) this.#owe(p.from, p.to, { ts: e.ts, cents: p.cents, game: e.game });
  }
  #lots(a, b) { return this.m.get(a)?.get(b) || []; }
  #take(a, b, cents) { // älteste zuerst tilgen; gibt zurück, was übrig bleibt
    const l = this.#lots(a, b);
    while (l.length && cents) { const c = Math.min(cents, l[0].cents); l[0].cents -= c; cents -= c; if (!l[0].cents) l.shift(); }
    if (!l.length) this.m.get(a)?.delete(b);
    return cents;
  }
  #owe(a, b, lot) {
    const rest = this.#take(b, a, lot.cents);
    if (!rest) return;
    if (!this.m.has(a)) this.m.set(a, new Map());
    if (!this.m.get(a).has(b)) this.m.get(a).set(b, []);
    this.m.get(a).get(b).push({ ...lot, cents: rest });
    for (let w; (w = this.#path(b, a));) { // Kreis gefunden
      const c = [a, ...w], sum = (x, y) => this.#lots(x, y).reduce((q, z) => q + z.cents, 0), min = Math.min(...c.slice(1).map((y, i) => sum(c[i], y)));
      c.slice(1).forEach((y, i) => this.#take(c[i], y, min));
      if (!this.#lots(a, b).length) break;
    }
  }
  #path(a, b) { // Weg der Schulden von a nach b
    const from = new Map([[a, null]]), q = [a];
    for (const x of q) { if (x === b) { const w = []; for (let y = b; y !== null; y = from.get(y)) w.unshift(y); return w; } for (const y of this.m.get(x)?.keys() || []) if (!from.has(y)) { from.set(y, x); q.push(y); } }
    return null;
  }
  // Offene Beträge, schon als bezahlt gemeldete abgezogen, älteste zuerst
  list(pending = []) {
    const out = [];
    for (const [from, t] of this.m) for (const [to, lots] of t) {
      let paid = pending.filter((p) => p.from === from && p.to === to).reduce((a, p) => a + p.cents, 0); const open = [];
      for (const l of lots) { const c = Math.min(paid, l.cents); paid -= c; if (l.cents > c) open.push({ ...l, cents: l.cents - c }); }
      if (open.length) out.push({ from, to, cents: open.reduce((a, l) => a + l.cents, 0), since: open[0].ts, games: [...new Set(open.map((l) => l.game).filter(Boolean))].slice(0, 4) });
    }
    return out.sort((x, y) => x.since - y.since || (x.from + x.to < y.from + y.to ? -1 : 1));
  }
}
// Gewinn oder Verlust je Person in den letzten 12 Stunden, also an diesem Abend
export function tonight(entries, now = Date.now()) {
  const d = {};
  for (const e of entries) if (e.type === 'match' && now - e.ts < 432e5) for (const [u, c] of Object.entries(e.deltas)) d[u] = (d[u] || 0) + c;
  return d;
}
export const euroText = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
export function cleanPaypal(v) {
  const s = String(v ?? '').trim().replace(/^(https?:\/\/)?(www\.)?paypal\.(me|com\/paypalme)\//i, '').replace(/[/?].*$/, '').replace(/^@/, '');
  if (s && !/^[A-Za-z0-9]{1,20}$/.test(s)) throw 'Der PayPal.Me-Name hat nur Buchstaben und Ziffern (höchstens 20)';
  return s;
}
