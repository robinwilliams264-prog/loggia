// Datenhaltung: eine JSON-Datei, atomar geschrieben, oder eine Datenbank (cloud.js). Geld immer in ganzen Cent.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Debts } from '../shared/kasse.js';
export { potDeltas } from '../shared/kasse.js';

export const COLORS = ['tomate', 'gelb', 'blau', 'gruen', 'lila', 'pink', 'tuerkis', 'braun'];
const RESET = 1; // Vorsicht: Zahl erhöhen löscht beim nächsten Start einmal alle Siege, Level, Schulden und Buchungen. Konten, Freunde und Chat bleiben.
export const id = (n = 8) => crypto.randomBytes(n).toString('hex');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export class Store {
  constructor(file, cloud) {
    this.file = file; this.cloud = cloud;
    this.load(cloud ? cloud.data : fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
  }
  load(data) {
    this.d = { code: null, users: {}, ledger: [], pending: [], asks: {}, chat: [], wants: [], ...data };
    this.fresh = this.d.reset !== RESET;
    if (this.fresh) { Object.assign(this.d, { reset: RESET, ledger: [], pending: [], asks: {} }); for (const u of Object.values(this.d.users)) { u.played = 0; u.won = 0; u.g = {}; u.p = {}; } }
    const all = Object.values(this.d.users); // Konten von früher kannten sich alle
    for (const u of all) { if ('paypal' in u) { delete u.paypal; this.fresh = true; } u.key ||= id(9); u.friends ||= all.filter((x) => x !== u && !x.friends?.length).map((x) => x.id); }
    for (const u of all) for (const f of u.friends) if (this.d.users[f] && !this.d.users[f].friends.includes(u.id)) this.d.users[f].friends.push(u.id);
    this.bal = {}; this.debts = new Debts();
    for (const e of this.d.ledger) this.#apply(e);
  }
  #apply(e) { for (const [u, c] of Object.entries(e.deltas)) this.bal[u] = (this.bal[u] || 0) + c; this.debts.add(e); }
  save() {
    if (this.cloud) { this.cloud.save(() => JSON.stringify(this.d)); return; }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.d), { mode: 0o600 });
    fs.renameSync(this.file + '.tmp', this.file);
  }

  // --- Konten ---
  byName(name) { const k = String(name).trim().toLowerCase(); return Object.values(this.d.users).find((u) => u.name.toLowerCase() === k); }
  setPin(u, pin) { u.salt = id(16); u.pin = crypto.scryptSync(pin, u.salt, 32).toString('hex'); }
  checkPin(u, pin) { return crypto.timingSafeEqual(crypto.scryptSync(String(pin), u.salt, 32), Buffer.from(u.pin, 'hex')); }
  addUser({ name, pin, color, fig }) {
    const u = { id: id(), name, color, fig, key: id(9), friends: [], tokens: [], played: 0, won: 0 };
    this.setPin(u, pin);
    this.d.users[u.id] = u;
    this.save();
    return u;
  }
  newToken(u) { const t = id(24); u.tokens = [...u.tokens, sha(t)].slice(-6); this.save(); return t; }
  byToken(t) { const h = sha(String(t)); return Object.values(this.d.users).find((u) => u.tokens.includes(h)); }
  dropToken(u, t) { const h = sha(String(t)); u.tokens = u.tokens.filter((x) => x !== h); this.save(); }

  // --- Freunde ---
  isFriend(a, b) { return !!this.d.users[a]?.friends.includes(b); }
  befriend(a, b) {
    if (a === b || !this.d.users[a] || !this.d.users[b] || this.isFriend(a, b)) return false;
    this.d.users[a].friends.push(b); this.d.users[b].friends.push(a);
    this.dropWant(a, b); this.save(); return true;
  }
  dropWant(a, b) { this.d.wants = this.d.wants.filter((w) => !((w.from === a && w.to === b) || (w.from === b && w.to === a))); }
  // Anfrage; hat der andere schon gefragt, seid ihr sofort befreundet. Ergebnis: 'friend', 'sent' oder 'dup'
  want(a, b) {
    if (this.d.wants.some((w) => w.from === b && w.to === a)) { this.befriend(a, b); return 'friend'; }
    if (this.d.wants.some((w) => w.from === a && w.to === b)) return 'dup';
    this.d.wants.push({ from: a, to: b, ts: Date.now() }); this.save(); return 'sent';
  }
  unfriend(a, b) { for (const [x, y] of [[a, b], [b, a]]) { const u = this.d.users[x]; if (u) u.friends = u.friends.filter((f) => f !== y); } this.dropWant(a, b); this.save(); }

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
  settle(see = () => true) {
    const p = this.plan().filter(see);
    if (p.length) { for (const q of p) this.d.asks[q.to] = Date.now(); this.save(); }
    return [...new Set(p.map((q) => q.from))];
  }
  // Der Empfänger hat das Geld schon und hakt es selbst ab.
  received(to, from, cents) {
    if (!this.plan().some((p) => p.from === from && p.to === to && p.cents === cents)) return false;
    this.book({ type: 'payment', deltas: { [from]: cents, [to]: -cents } });
    if (!this.plan().some((q) => q.to === to)) delete this.d.asks[to];
    this.save();
    return true;
  }
  markPaid(from, to, cents) {
    if (!this.plan().some((p) => p.from === from && p.to === to && p.cents === cents)) return null;
    const p = { id: id(6), ts: Date.now(), from, to, cents };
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
