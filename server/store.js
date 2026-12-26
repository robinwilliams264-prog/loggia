// Datenhaltung: eine JSON-Datei, atomar geschrieben. Geld immer in ganzen Cent.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Debts } from '../shared/kasse.js';
export { potDeltas } from '../shared/kasse.js';

export const COLORS = ['tomate', 'gelb', 'blau', 'gruen', 'lila', 'pink', 'tuerkis', 'braun'];
export const id = (n = 8) => crypto.randomBytes(n).toString('hex');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export class Store {
  constructor(file) {
    this.file = file;
    this.d = { code: null, users: {}, ledger: [], pending: [], asks: {}, chat: [] };
    if (fs.existsSync(file)) this.d = { ...this.d, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    this.bal = {}; this.debts = new Debts();
    for (const e of this.d.ledger) this.#apply(e);
  }
  #apply(e) { for (const [u, c] of Object.entries(e.deltas)) this.bal[u] = (this.bal[u] || 0) + c; this.debts.add(e); }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d), { mode: 0o600 });
    fs.renameSync(this.file + '.tmp', this.file);
  }

  // --- Konten ---
  byName(name) { const k = String(name).trim().toLowerCase(); return Object.values(this.d.users).find((u) => u.name.toLowerCase() === k); }
  setPin(u, pin) { u.salt = id(16); u.pin = crypto.scryptSync(pin, u.salt, 32).toString('hex'); }
  checkPin(u, pin) { return crypto.timingSafeEqual(crypto.scryptSync(String(pin), u.salt, 32), Buffer.from(u.pin, 'hex')); }
  addUser({ name, pin, color, fig, paypal }) {
    const u = { id: id(), name, color, fig, paypal, tokens: [], played: 0, won: 0 };
    this.setPin(u, pin);
    this.d.users[u.id] = u;
    this.save();
    return u;
  }
  newToken(u) { const t = id(24); u.tokens = [...u.tokens, sha(t)].slice(-6); this.save(); return t; }
  byToken(t) { const h = sha(String(t)); return Object.values(this.d.users).find((u) => u.tokens.includes(h)); }
  dropToken(u, t) { const h = sha(String(t)); u.tokens = u.tokens.filter((x) => x !== h); this.save(); }

  // --- Kasse ---
  balance(uid) { return this.bal[uid] || 0; }
  book(entry) {
    const sum = Object.values(entry.deltas).reduce((a, b) => a + b, 0);
    if (sum !== 0 || Object.values(entry.deltas).some((c) => !Number.isSafeInteger(c))) throw new Error('Buchung geht nicht auf');
    const e = { id: id(6), ts: Date.now(), ...entry };
    this.d.ledger.push(e);
    this.#apply(e);
    return e;
  }
  plan() { return this.debts.list(this.d.pending); }
  // Abend abrechnen: alle mit offenen Schulden werden aufgefordert.
  settle() {
    const p = this.plan();
    if (p.length) { for (const q of p) this.d.asks[q.to] = Date.now(); this.save(); }
    return [...new Set(p.map((q) => q.from))];
  }
  // Der Empfänger hat das Geld schon (bar oder PayPal) und hakt es selbst ab.
  received(to, from, cents) {
    if (!this.plan().some((p) => p.from === from && p.to === to && p.cents === cents)) return false;
    this.book({ type: 'payment', deltas: { [from]: cents, [to]: -cents } });
    if (!this.plan().some((q) => q.to === to)) delete this.d.asks[to];
    this.save();
    return true;
  }
  markPaid(from, to, cents, cash) {
    if (!this.plan().some((p) => p.from === from && p.to === to && p.cents === cents)) return null;
    const p = { id: id(6), ts: Date.now(), from, to, cents, cash: !!cash };
    this.d.pending.push(p);
    if (!this.plan().some((q) => q.to === to)) delete this.d.asks[to];
    this.save();
    return p;
  }
  confirmPaid(uid, pid, ok) {
    const p = this.d.pending.find((x) => x.id === pid);
    if (!p || (p.to !== uid && !(p.from === uid && !ok))) return null; // Zahler darf nur zurückziehen
    this.d.pending = this.d.pending.filter((x) => x !== p);
    if (ok) this.book({ type: 'payment', deltas: { [p.from]: p.cents, [p.to]: -p.cents } });
    this.save();
    return p;
  }
}
