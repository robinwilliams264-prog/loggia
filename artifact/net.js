// Artefakt-Version: gleiche Nachrichten wie der Server, aber über Live-Raum und Datenbank des Artefakts.
// Wer einen Tisch aufmacht, dessen Gerät rechnet die Partie. Ergebnisse landen in der Datenbank.
import { GAMES } from './engine/games.js';
import { potDeltas, Debts, tonight, euroText } from './shared/kasse.js';
export const ARTIFACT = true;
const FROM = Date.UTC(2026, 11, 26, 22, 39); // Neuanfang: Siege, Level und Kasse zählen erst ab hier
const MAX_STAKE = 2000, MAX_DEBT = 5000, GRACE = 60000, HOST_GRACE = 25000, STALE = 14000;
const COLORS = ['tomate', 'gelb', 'blau', 'gruen', 'lila', 'pink', 'tuerkis', 'braun'];
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('');
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export function openSocket() {
  const ws = { readyState: 0, onopen: null, onmessage: null, onclose: null };
  const out = (m) => queueMicrotask(() => ws.onmessage?.({ data: JSON.stringify(m) }));
  const err = (msg) => out({ t: 'err', msg });
  let db, R, uid = 'ich', bootAt = Date.now(), ready = false;
  const D = { players: {}, matches: {}, payments: {}, asks: {}, chat: {} };
  let T = null; // Tisch, den dieses Gerät rechnet
  let C = null; // Tisch, an dem ich als Gast sitze
  let seenChat = null;

  // ---------- Datenbank ----------
  const okMatch = (m) => m && Array.isArray(m.uids) && Array.isArray(m.winners) && m.deltas && typeof m.deltas === 'object'
    && Object.values(m.deltas).every(Number.isSafeInteger) && Object.keys(m.deltas).every((u) => m.uids.includes(u)) && Object.values(m.deltas).reduce((a, b) => a + b, 0) === 0;
  const okPay = (p) => p && typeof p.from === 'string' && typeof p.to === 'string' && p.from !== p.to && Number.isSafeInteger(p.cents) && p.cents > 0;
  const matches = () => Object.entries(D.matches).filter(([, m]) => okMatch(m) && m.ts >= FROM);
  const pays = (done) => Object.entries(D.payments).filter(([, p]) => okPay(p) && p.ts >= FROM && !!p.ok === done).map(([id, p]) => ({ id, ...p }));
  function balances() {
    const b = {};
    for (const [, m] of matches()) for (const [u, c] of Object.entries(m.deltas)) b[u] = (b[u] || 0) + c;
    for (const p of pays(true)) { b[p.from] = (b[p.from] || 0) + p.cents; b[p.to] = (b[p.to] || 0) - p.cents; }
    return b;
  }
  // Alle Buchungen in fester Reihenfolge, damit jedes Gerät auf dieselben Schulden kommt
  const entries = () => [...matches().filter(([, m]) => m.stake > 0).map(([id, m]) => ({ id, type: 'match', ts: m.ts, game: m.game, mode: m.mode, stake: m.stake, winners: m.winners, deltas: m.deltas })),
    ...pays(true).map((p) => ({ id: p.id, type: 'payment', ts: p.ts, deltas: { [p.from]: p.cents, [p.to]: -p.cents } }))].sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : 1));
  const plan = () => new Debts(entries()).list(pays(false));
  const figOk = (f) => (typeof f === 'string' && /^[a-z]{1,16}$/.test(f) ? f : '');
  const player = (u) => { const p = D.players[u] || {}; return { name: str(p.name, 16) || 'Jemand', color: COLORS.includes(p.color) ? p.color : 'braun', fig: figOk(p.fig) }; };
  const locks = {};
  const write = (key, f) => (locks[key] = (locks[key] || Promise.resolve()).then(f, f)); // nie zwei Schreibvorgänge zugleich pro Dokument
  const saveErr = (e) => { console.warn(e); err(e?.code === 'invalid_argument' ? 'Du darfst hier nur zusehen. Lass dich als Bearbeiter einladen.' : e?.code === 'quota_exceeded' ? 'Der Speicher ist voll' : 'Speichern hat nicht geklappt. Versuch es noch mal.'); };
  const save = (path, body) => write(path, () => db.doc(path).set(body));

  // Ergebnis genau einmal festhalten, egal wer es zuerst meldet.
  async function record(id, m) {
    if (!db || D.matches[id]) return;
    const ref = db.doc('matches/' + id);
    for (let k = 0; k < 4 && !D.matches[id]; k++) {
      try {
        const l = await ref.acquire({ holder: uid + bootAt, ttlMs: 5000 });
        if (l.acquired) { const s = await ref.get(); if (!s.exists || !s.data().uids) await ref.set(m); return; }
      } catch (e) { if (k === 3) saveErr(e); }
      await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
    }
  }

  // ---------- Lobby ----------
  const nein = new Set(), gesehen = new Set(); // abgelehnte und schon gemeldete Einladungen
  const invOf = (t) => (Array.isArray(t.inv) ? t.inv : []).slice(0, 3).map((q) => [String(q?.uid), +q?.nr || 0]).map(([u, nr]) => ({ uid: u, nr, ...player(u), online: peers().some((p) => pid(p) === u) }));
  const pid = (p) => p.by || str(p.presence?.id, 100);
  const peers = () => (R ? R.peers().filter((p) => p.kind === 'viewer') : []);
  function lobby() {
    const b = balances(), on = new Set(peers().map(pid)); on.add(uid);
    const st = {};
    for (const [, m] of matches()) for (const u of m.uids) { const s = (st[u] ||= [0, 0, {}, {}]); s[0]++; if (Object.hasOwn(GAMES, m.game)) s[3][m.game] = (s[3][m.game] || 0) + 1; if (m.winners.length < m.uids.length && m.winners.includes(u)) { s[1]++; if (Object.hasOwn(GAMES, m.game)) s[2][m.game] = (s[2][m.game] || 0) + 1; } }
    const rooms = [];
    for (const p of peers()) { const t = p.presence.table; if (!p.sameTab && t && GAMES[t.game]?.modes[t.mode] && Array.isArray(t.seats) && Number.isInteger(t.stake)) rooms.push({ ...t, seats: t.seats.slice(0, 4), inv: invOf(t) }); }
    if (T && !T.solo) rooms.push(pub());
    const mine = rooms.filter((t) => t.inv.some((q) => q.uid === uid) || t.seats.some((s) => s.uid === uid)); // Tische sieht nur, wer eingeladen ist oder dran sitzt
    const key = (t) => { const q = t.state === 'wait' && t.inv.find((x) => x.uid === uid); return q ? `${t.id}:${q.nr}` : ''; };
    const invites = mine.filter((t) => key(t) && !nein.has(key(t))).map((t) => ({ id: t.id, from: t.host, key: key(t) }));
    for (const i of invites) if (!gesehen.has(i.key)) { gesehen.add(i.key); const room = mine.find((t) => t.id === i.id); setTimeout(() => out({ t: 'invite', from: i.from, room }), 0); }
    const all = entries(), pl = new Debts(all).list(pays(false)), day = tonight(all), led = all.slice(-40).reverse();
    return { t: 'lobby', plan: pl, pending: pays(false), asks: Object.keys(D.asks).filter((u) => D.asks[u].on && pl.some((p) => p.to === u)), ledger: led, rooms: mine, invites,
      users: Object.keys(D.players).map((id) => ({ id, ...player(id), online: on.has(id), balance: b[id] || 0, today: day[id] || 0, played: st[id]?.[0] || 0, won: st[id]?.[1] || 0, g: st[id]?.[2] || {}, p: st[id]?.[3] || {} })) };
  }
  let lt = null;
  const pushLobby = () => { if (ready) lt ??= setTimeout(() => { lt = null; out(lobby()); }, 60); };
  const announce = () => R?.presence({ id: uid, t0: bootAt, table: T && !T.solo ? pub() : null, nein: [...nein].slice(-20) }).catch(() => {});

  // ---------- Tisch: Wirt ----------
  const minOf = () => Math.max(GAMES[T.game].min, GAMES[T.game].modes[T.mode].min || 0);
  const pub = () => ({ id: T.id, game: T.game, mode: T.mode, stake: T.stake, solo: T.solo, state: T.state, host: T.seats[0]?.uid, inv: invOf({ inv: [...T.inv].map(([u, nr]) => ({ uid: u, nr })) }), max: T.solo ? 1 : T.size, min: minOf(),
    seats: T.seats.map((s) => ({ uid: s.uid, name: s.bot ? s.name || 'Übungsgegner' : player(s.uid).name, color: s.bot ? 'braun' : player(s.uid).color, fig: s.bot ? '' : player(s.uid).fig, ready: !!s.ready, bot: !!s.bot, gone: !!s.gone, online: !!s.bot || s.uid === uid || isOn(s.uid) })) });
  const fresh = (p) => Date.now() - (beats.get(p.peer)?.at ?? Date.now()) < STALE;
  const beats = new Map();
  const beat = (ps) => { for (const p of ps) { const b = beats.get(p.peer), v = p.presence.hb; if (!b || b.v !== v) beats.set(p.peer, { v, at: Date.now() }); } };
  const isOn = (u) => u === uid || !!T?.ch?.peers().some((p) => !p.sameTab && pid(p) === u && fresh(p));
  // Verlässliche Nachrichten tragen eine laufende Nummer; Gäste fordern Fehlendes nach.
  function tell(to, m, volatile) {
    if (!T) return;
    if (to === uid || !to) { const me = T.seats.find((s) => s.uid === uid); if (me && !me.gone) out(m); }
    if (T.ch && to !== uid) { if (!volatile) T.q++; T.ch.emit('s', { to: to || null, q: T.q, m }).catch(() => {}); if (!volatile) T.ch.presence({ q: T.q }).catch(() => {}); }
  }
  const pushRoom = () => { if (!T) return; tell(null, { t: 'room', room: pub() }); announce(); pushLobby(); };
  async function openTable({ game, mode, stake = 0, solo, form, size, to = [] }) {
    if (!Object.hasOwn(GAMES, game) || !Object.hasOwn(GAMES[game].modes, mode)) throw 'Unbekanntes Spiel';
    if (T && !T.solo && T.state === 'play') throw 'Dein letzter Tisch spielt noch zu Ende';
    if (T || C) throw 'Du sitzt schon an einem Tisch';
    if (solo) stake = 0;
    if (!Number.isInteger(stake) || stake < 0 || stake > MAX_STAKE) throw `Einsatz geht von 0 bis ${euroText(MAX_STAKE)}`;
    if (!solo && !R) throw 'Online spielen geht nur angemeldet und mit Einladung. Üben klappt auch so.';
    const G = GAMES[game]; size ??= G.max; to = [...new Set(to)].filter((u) => u !== uid && D.players[u]);
    if (!solo && (!Number.isInteger(size) || size > G.max || size < Math.max(G.min, G.modes[mode].min || 0))) throw 'So viele können hier nicht mitspielen';
    if (to.length > size - 1) throw 'So viele Plätze sind nicht frei';
    const t = T = { id: rnd(), size, inv: new Map(solo ? [] : to.map((u) => [u, 1])), nr: 1, game, mode, stake, solo: !!solo, state: 'wait', round: 0, q: 0, seats: [{ uid, ready: false, form: GAMES[game].clean?.(form) }], g: null, ch: null, ev: [], evn: 0, kicks: {} };
    if (solo) { const c = GAMES[game].bots || 1; if (!GAMES[game].solo) for (let i = 1; i <= c; i++) t.seats.push({ uid: 'bot', bot: true, name: c > 1 && `Computer ${i}` }); start(); return; }
    try { t.ch = await R.join('t-' + t.id); } catch { if (T === t) T = null; throw 'Der Tisch ließ sich nicht aufmachen. Versuch es noch mal.'; }
    if (T !== t) { t.ch.leave(); return; }
    t.ch.presence({ id: uid, host: 1, q: 0, hb: Date.now() }).catch(() => {});
    t.ch.on('c', (m) => { if (T === t && !m.sameTab) fromGuest(m); }, () => {});
    t.ch.onPeers(({ peers: ps }) => { if (T === t) { beat(ps); inputs(ps); } }, () => {});
    pushRoom();
  }
  function fromGuest(msg) {
    const who = msg.by || pid(T.ch.peers().find((p) => p.peer === msg.peer) || { presence: {} }), d = msg.data;
    if (!who || who === uid || !d || typeof d !== 'object') return;
    const seat = T.seats.find((s) => s.uid === who);
    if (d.t === 'ping') { T.ch.emit('s', { to: who, q: T.q, m: { t: 'pong', c: d.c, s: Date.now() } }).catch(() => {}); return; }
    try {
      if (d.t === 'join') {
        if (seat && !seat.gone) { tell(who, { t: 'room', room: pub() }); return; }
        if (T.state !== 'wait') throw 'Da läuft gerade ein Spiel';
        if (T.seats.length >= T.size) throw 'Der Tisch ist voll';
        if (!T.inv.has(who) && T.seats.length + T.inv.size >= T.size) throw 'Die freien Plätze sind schon für andere reserviert';
        if (!D.players[who]) throw 'Leg erst dein Profil an';
        T.inv.delete(who); T.seats.push({ uid: who, ready: false }); pushRoom();
      } else if (!seat) return;
      else if (d.t === 'sync') { if (T.state === 'play' && !seat.gone) { tell(who, { t: 'room', room: pub() }); sendGame(who); } else { if (d.playing && T.lastEnd) tell(who, T.lastEnd); tell(who, { t: 'room', room: pub() }); } } else act(who, d);
    } catch (e) { if (typeof e === 'string') tell(who, { t: 'err', msg: e }); else console.error(e); }
  }
  // Aktionen am Tisch, für Wirt und Gäste gleich.
  function act(who, d) {
    const i = T.seats.findIndex((s) => s.uid === who), s = T.seats[i];
    if (!s || s.gone) return;
    if (d.t === 'leave') leave(who);
    else if (d.t === 'in') { if (T.state === 'play' && d.d && typeof d.d === 'object') T.g.input(i, d.d); }
    else if (d.t === 'emote') { if (Number.isInteger(d.e) && d.e >= 0 && d.e < 6 && Date.now() - (s.em || 0) > 700) { s.em = Date.now(); tell(null, { t: 'emote', uid: who, e: d.e }); } }
    else if (T.state !== 'wait') return;
    else if (d.t === 'invite') {
      if (!D.players[d.uid] || T.inv.has(d.uid) || T.seats.some((x) => x.uid === d.uid)) return;
      if (T.seats.length + T.inv.size >= T.size) throw 'Alle Plätze sind schon vergeben';
      T.inv.set(d.uid, ++T.nr); pushRoom();
    } else if (d.t === 'uninvite') { if (i === 0 && T.inv.delete(d.uid)) pushRoom(); }
    else if (d.t === 'ready') {
      const b = balances()[who] || 0;
      if (d.on && T.stake && b - T.stake < -MAX_DEBT) throw `Du bist schon mit ${euroText(-b)} im Minus. Erst abrechnen, dann weiterspielen.`;
      s.ready = !!d.on; if (d.on) s.form = GAMES[T.game].clean?.(d.form) || s.form;
      if (T.seats.length === T.size && T.seats.every((x) => x.ready)) start(); else pushRoom();
    } else if (d.t === 'swap' && i === 0 && T.seats.length === 4) { T.seats.push(T.seats.splice(1, 1)[0]); T.seats.forEach((x) => { x.ready = false; }); pushRoom();
    } else if (d.t === 'start' && i === 0) {
      if (T.seats.length < minOf()) throw `Dafür braucht ihr ${minOf()} Spieler`;
      if (!T.seats.every((x) => x.ready)) throw 'Es müssen erst alle bereit sein';
      start();
    }
  }
  function start() {
    const t = T;
    t.state = 'play'; t.inv.clear(); t.round++; t.mid = `${t.id}-${t.round}`; t.uids = t.seats.map((s) => s.uid); t.kicks = {}; t.ev = []; t.lastEnd = null;
    t.seats.forEach((s) => { s.ready = false; s.gone = false; s.grace = GRACE; s.off = 0; });
    t.g = new GAMES[t.game]({ mode: t.mode, n: t.seats.length, bot: t.seats.findIndex((s) => s.bot), picks: t.seats.map((s) => s.form), bots: t.seats.flatMap((s, i) => (s.bot ? [i] : [])), first: t.round + (t.first ??= Math.floor(Math.random() * 2)),
      emit: (d, volatile) => (d.k === 'f' ? frame(t, d) : tell(null, { t: 'g', d }, volatile)), finish: (r) => finish(t, r) });
    t.ch?.presence({ mid: t.mid, f: null, ev: null }).catch(() => {});
    pushRoom();
    for (const s of t.seats) if (!s.bot) sendGame(s.uid);
  }
  const sendGame = (u) => tell(u, { t: 'game', room: pub(), mid: T.mid, seat: T.uids.indexOf(u), snap: T.g.snap() });
  // Echtzeitbilder gehen über „presence“: immer nur der neueste Stand, nichts staut sich.
  function frame(t, d) {
    if (!t.seats.find((s) => s.uid === uid)?.gone) out({ t: 'g', d });
    if (!t.ch) return;
    const now = Date.now();
    for (const e of d.e || []) t.ev.push([++t.evn, e, now]);
    t.ev = t.ev.filter((x) => now - x[2] < 1500).slice(-14);
    if (now - (t.sentF || 0) < 42 && !d.e) return;
    t.sentF = now;
    const { e: _, ...f } = d;
    t.ch.presence({ f, ev: t.ev.map(([n, e]) => [n, e]) }).catch(() => {});
  }
  function inputs(ps) {
    if (T.state !== 'play') return;
    for (const p of ps) {
      const u = pid(p), i = T.uids.indexOf(u), n = p.presence.i;
      if (p.sameTab || i < 0 || !n || typeof n !== 'object' || n.mid !== T.mid || T.seats[i].gone) continue;
      const k = Number.isInteger(n.n) ? n.n : 0, fire = k > (T.kicks[u] || 0);
      T.kicks[u] = Math.max(k, T.kicks[u] || 0);
      T.g.input(i, { s: n.s, x: n.x, y: n.y, ram: fire });
    }
  }
  const entry = (t, winners) => ({ ts: Date.now(), game: t.game, mode: t.mode, stake: t.stake, uids: t.uids, winners, deltas: t.stake ? potDeltas(t.uids, winners, t.stake) : {} });
  function finish(t, r) {
    if (t.state !== 'play') return;
    t.state = 'wait';
    const winners = r.winners.map((i) => t.uids[i]), m = entry(t, winners), count = !t.solo && !r.cancelled && winners.length > 0;
    if (count) record(t.mid, m);
    if (T !== t) return;
    t.lastEnd = { t: 'end', mid: count ? t.mid : null, rec: count ? m : null, game: t.game, solo: t.solo, stake: t.stake, uids: t.uids, winners, winSeats: r.winners, scores: r.scores, reason: r.reason, cancelled: !!r.cancelled, deltas: count ? m.deltas : {} };
    tell(null, t.lastEnd);
    if (t.solo) { T = null; out({ t: 'room', room: null }); return; }
    const hostGone = t.seats[0].gone;
    t.seats = t.seats.filter((s) => !s.gone && (s.uid === uid || isOn(s.uid)));
    if (hostGone) closeTable(); else pushRoom();
  }
  function leave(who) {
    const t = T, i = t.seats.findIndex((s) => s.uid === who), s = t.seats[i];
    if (t.solo) { t.g.stop(); T = null; return; }
    if (t.state === 'play') { tell(who, { t: 'room', room: null }); s.gone = true; t.g.forfeit(i); if (T && T.state === 'play') pushRoom(); return; }
    if (who === uid) { closeTable(); out({ t: 'room', room: null }); return; }
    t.seats.splice(i, 1); tell(who, { t: 'room', room: null }); pushRoom();
  }
  function closeTable() {
    const t = T; if (!t) return;
    t.g?.stop();
    if (t.ch) { t.ch.emit('s', { to: null, q: ++t.q, m: { t: 'closed' } }).catch(() => {}); setTimeout(() => t.ch.leave().catch(() => {}), 800); }
    T = null; announce(); pushLobby();
  }
  function watchSeats() { // Verbindungsabbrüche der Gäste
    if (!T?.ch) return;
    T.ch.presence({ hb: Date.now() }).catch(() => {});
    let change = false;
    for (const s of [...T.seats]) {
      if (s.uid === uid || s.gone) continue;
      const on = isOn(s.uid);
      if (T.state === 'wait') {
        if (on) s.off = 0; else if (!s.off) { s.off = Date.now(); s.ready = false; change = true; } else if (Date.now() - s.off > 20000) { T.seats.splice(T.seats.indexOf(s), 1); change = true; }
      } else if (!on && !s.off && R.connected()) { s.off = Date.now(); if (!T.g.paused) T.g.pause?.(); tell(null, { t: 'away', uid: s.uid, until: s.off + s.grace }); }
      else if (on && s.off) {
        s.grace = Math.max(8000, s.grace - (Date.now() - s.off)); s.off = 0;
        if (T.g.paused && !T.seats.some((x) => x.off && !x.gone)) T.g.resume();
        tell(null, { t: 'back', uid: s.uid }); for (const x of T.seats) if (!x.gone) sendGame(x.uid);
      } else if (!on && Date.now() - s.off > s.grace && R.connected()) { s.off = 0; if (T.g.paused) T.g.resume(); tell(null, { t: 'back', uid: s.uid }); leave(s.uid); if (!T || T.state !== 'play') break; }
    }
    if (change && T) pushRoom();
  }

  // ---------- Tisch: Gast ----------
  async function joinTable(id) {
    if (T || C) throw 'Du sitzt schon an einem Tisch';
    if (!R || typeof id !== 'string' || !/^[0-9a-f]{12}$/.test(id)) throw 'Diesen Tisch gibt es nicht mehr';
    const c = C = { id, ch: null, room: null, q: null, gap: 0, inp: {}, n: 0, ev: 0, hostOff: 0, lastF: 0, mid: null };
    try { c.ch = await R.join('t-' + id); } catch { if (C === c) C = null; throw 'Der Tisch ist gerade nicht erreichbar'; }
    if (C !== c) { c.ch.leave(); return; }
    c.ch.presence({ id: uid, hb: Date.now() }).catch(() => {});
    c.ch.on('s', (m) => { if (C === c && !m.sameTab) fromHost(c, m); }, () => {});
    c.ch.onPeers(({ peers: ps }) => { if (C === c) { beat(ps); hostState(c, ps); } }, () => {});
    for (let k = 0; k < 6 && C === c && !c.room; k++) { if (hostPeer(c)) toHost({ t: 'join' }); await new Promise((r) => setTimeout(r, 900)); }
    if (C === c && !c.room) { dropGuest(); throw 'Der Tisch antwortet nicht'; }
  }
  // Wirt ist, wer laut Lobby diesen Tisch anbietet; danach bleibt es dieses Gerät.
  const hostPeer = (c) => { c.host ??= peers().find((p) => p.presence.table?.id === c.id)?.peer; return c.ch?.peers().find((p) => p.peer === c.host && p.presence.host); };
  const toHost = (m) => C?.ch?.emit('c', m).catch(() => {});
  function dropGuest() { const c = C; C = null; if (c?.ch) setTimeout(() => c.ch.leave().catch(() => {}), 300); out({ t: 'clock' }); pushLobby(); }
  function fromHost(c, msg) {
    if (!hostPeer(c) || msg.peer !== c.host) return;
    const { to, q, m } = msg.data || {};
    if (!m || typeof m !== 'object') return;
    if (m.t !== 'pong') { if (c.q !== null && q > c.q + 1) { c.q = q; toHost({ t: 'sync', playing: !!c.mid }); } c.q = Math.max(c.q ?? 0, q); }
    if (to && to !== uid) return;
    if (m.t === 'closed') { const had = c.room; dropGuest(); out({ t: 'room', room: null }); if (had && !c.mid) err('Der Tisch wurde geschlossen'); return; }
    if (m.t === 'room') {
      if (!m.room) { dropGuest(); out(m); return; }
      if (!m.room.seats?.some((s) => s.uid === uid && !s.gone)) return;
      if (!c.room) out({ t: 'clock' });
      c.room = m.room;
    }
    if (m.t === 'game') { c.mid = m.mid; c.room = m.room; c.inp = {}; c.n = 0; }
    if (m.t === 'end') { if (!c.mid) return; c.mid = null; if (m.mid && m.rec) setTimeout(() => record(m.mid, m.rec), 5000); } // falls der Wirt nicht speichern konnte
    if (['room', 'game', 'g', 'end', 'away', 'back', 'emote', 'err', 'pong'].includes(m.t)) out(m);
  }
  function hostState(c) {
    const h = hostPeer(c); if (!h) return;
    const p = h.presence;
    if (c.q !== null && p.q > c.q) { c.gap ||= Date.now(); } else c.gap = 0;
    if (p.f && c.mid && p.mid === c.mid && p.f.t > c.lastF) {
      c.lastF = p.f.t;
      const e = (p.ev || []).filter(([n]) => n > c.ev).map(([n, x]) => { c.ev = Math.max(c.ev, n); return x; });
      out({ t: 'g', d: { ...p.f, ...(e.length ? { e } : {}) } });
    }
  }
  function watchHost() {
    const c = C; if (!c?.ch || !c.room) return;
    c.ch.presence({ hb: Date.now() }).catch(() => {});
    if (c.gap && Date.now() - c.gap > 700) { c.gap = 0; const h = hostPeer(c); if (h) c.q = h.presence.q; toHost({ t: 'sync', playing: !!c.mid }); }
    const h = hostPeer(c), on = h && fresh(h), host = c.room.host;
    if (on) { if (c.hostOff) { c.hostOff = 0; out({ t: 'back', uid: host }); toHost({ t: 'sync', playing: !!c.mid }); } return; }
    if (!R.connected()) { c.hostOff = 0; return; } // liegt an mir, nicht am Wirt
    if (!c.hostOff) { c.hostOff = Date.now(); if (c.mid) out({ t: 'away', uid: host, until: Date.now() + HOST_GRACE }); return; }
    if (Date.now() - c.hostOff < (c.mid ? HOST_GRACE : 6000)) return;
    if (!c.mid) { dropGuest(); out({ t: 'room', room: null }); err('Der Tisch wurde geschlossen'); return; }
    // Wirt ist mitten im Spiel verschwunden: zählt für ihn als aufgegeben.
    const r = c.room, uids = r.seats.map((s) => s.uid), winners = r.seats.filter((s) => s.uid !== host && !s.gone).map((s) => s.uid), m = entry({ ...r, uids }, winners), mid = c.mid;
    record(mid, m); dropGuest();
    out({ t: 'end', game: r.game, solo: false, stake: r.stake, uids, winners, reason: 'aufgegeben', deltas: m.deltas }); out({ t: 'room', room: null });
  }
  function overruled() { // Partie wurde ohne diesen Wirt entschieden
    const m = T && T.state === 'play' && !T.solo && D.matches[T.mid];
    if (!okMatch(m)) return;
    const t = T; t.g.stop(); t.state = 'wait';
    out({ t: 'end', game: t.game, solo: false, stake: t.stake, uids: m.uids, winners: m.winners, reason: 'Verbindung verloren', deltas: m.deltas });
    closeTable(); out({ t: 'room', room: null });
  }

  // ---------- Eingaben der Oberfläche ----------
  const enter = () => { out({ t: 'authed', me: uid, limits: { maxStake: MAX_STAKE, maxDebt: MAX_DEBT }, online: !!R }); out({ t: 'chatlog', list: chatList() }); ready = true; out(lobby()); out({ t: 'room', room: null }); announce(); };
  const chatList = () => { const l = Object.entries(D.chat).flatMap(([u, d]) => (Array.isArray(d.m) ? d.m : []).map((c) => ({ id: str(c.id, 40), uid: u, ts: +c.ts || 0, text: str(c.text, 400) }))).sort((a, b) => a.ts - b.ts).slice(-150); seenChat = new Set(l.map((c) => c.id)); return l; };
  function profile(m, cur) {
    const name = cur ? cur.name : String(m.name ?? '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 16) throw 'Dein Name braucht 2 bis 16 Zeichen';
    if (!cur && Object.entries(D.players).some(([u, p]) => u !== uid && str(p.name, 16).toLowerCase() === name.toLowerCase())) throw 'Den Namen gibt es schon';
    return { name, color: COLORS.includes(m.color) ? m.color : 'tomate', fig: figOk(m.fig) };
  }
  const H = {
    auth() { if (D.players[uid]) enter(); else out({ t: 'noauth' }); },
    async register(m) {
      if (m.adult !== true) throw 'Mitspielen geht erst ab 18';
      const p = profile(m);
      if (db) await save('players/' + uid, p); else try { localStorage.hofProfil = JSON.stringify(p); } catch { /* nur für diesen Besuch */ }
      D.players[uid] = p; enter();
    },
    async profile(m) {
      const p = profile(m, D.players[uid]);
      if (db) await save('players/' + uid, p); else try { localStorage.hofProfil = JSON.stringify(p); } catch { /* egal */ }
      D.players[uid] = p; pushLobby(); if (T) pushRoom(); out({ t: 'ok', msg: 'Gespeichert' });
    },
    async chat(m) {
      const text = str(m.text, 400).trim(); if (!text) return;
      if (!db) throw 'Chatten geht nur angemeldet';
      const mine = [...(D.chat[uid]?.m || []), { id: rnd(), ts: Date.now(), text }].slice(-40);
      D.chat[uid] = { m: mine }; news(); await save('chat/' + uid, { m: mine });
    },
    open: openTable,
    decline(m) { const q = lobby().invites.find((i) => i.id === m.id); if (q) nein.add(q.key); announce(); pushLobby(); },
    join: (m) => joinTable(m.id),
    ping(m) { if (C?.room) toHost({ t: 'ping', c: m.c }); else out({ t: 'pong', c: m.c, s: Date.now() }); },
    async settle() {
      const p = plan(), ts = Date.now(); if (!p.length) throw 'Alle sind quitt';
      for (const u of new Set(p.map((q) => q.to))) await save('asks/' + u, { on: true, ts, by: uid });
      out({ t: 'ok', msg: 'Alle mit offenen Beträgen sehen jetzt eine Erinnerung' });
    },
    async got(m) {
      if (!plan().some((p) => p.from === m.from && p.to === uid && p.cents === m.cents)) throw 'Der Stand hat sich geändert, schau noch mal';
      await save('payments/' + rnd(), { from: m.from, to: uid, cents: m.cents, ts: Date.now(), ok: true });
    },
    async paid(m) {
      if (!plan().some((p) => p.from === uid && p.to === m.to && p.cents === m.cents)) throw 'Der Stand hat sich geändert, schau noch mal';
      const id = rnd(), p = { from: uid, to: m.to, cents: m.cents, ts: Date.now(), ok: false };
      D.payments[id] = p; pushLobby();
      try { await save('payments/' + id, p); } catch (e) { delete D.payments[id]; pushLobby(); throw e; }
      if (D.asks[m.to]?.on && !plan().some((q) => q.to === m.to)) await save('asks/' + m.to, { on: false, ts: Date.now() });
    },
    async confirm(m) {
      const p = pays(false).find((x) => x.id === m.id); if (!p || (p.to !== uid && !(p.from === uid && !m.ok))) throw 'Diese Zahlung gibt es nicht mehr';
      if (m.ok) await save('payments/' + m.id, { from: p.from, to: p.to, cents: p.cents, ts: Date.now(), ok: true }); else await write('payments/' + m.id, () => db.doc('payments/' + m.id).delete());
    },
  };
  function atTable(m) {
    if (T) { if (m.t === 'leave' && T.seats.find((s) => s.uid === uid)?.gone) return; act(uid, m); return; }
    if (!C) return;
    if (m.t === 'in' && m.d && m.d.k === undefined) { // Dauer-Eingabe (Blechschaden)
      const { kick, ram, ...rest } = m.d; Object.assign(C.inp, rest); if (kick || ram) C.n++;
      C.ch.presence({ i: { ...C.inp, n: C.n, mid: C.mid } }).catch(() => {}); return;
    }
    toHost(m);
    if (m.t === 'leave') { C.mid = null; const c = C; toHost(m); setTimeout(() => { if (C === c) dropGuest(); }, 500); out({ t: 'room', room: null }); }
  }
  ws.send = (s) => {
    const m = JSON.parse(s);
    Promise.resolve().then(() => (H[m.t] ? H[m.t](m) : atTable(m))).catch((e) => (typeof e === 'string' ? err(e) : saveErr(e)));
  };

  function news() {
    if (!ready || !seenChat) return;
    const old = seenChat; for (const c of chatList()) if (!old.has(c.id)) out({ t: 'chat', c });
  }
  let asked = 0;
  function listen(name) {
    return new Promise((res) => {
      const done = setTimeout(res, 10000);
      db.collection(name).onSnapshot((snap) => {
        const next = {}; for (const d of snap.docs) next[d.id] = d.data();
        if (ready && name === 'asks') for (const u of Object.keys(next)) { const q = next[u]; if (q.on && q.by !== uid && q.ts !== D.asks[u]?.ts && q.ts !== asked && plan().some((p) => p.from === uid && p.to === u)) { asked = q.ts; out({ t: 'ok', msg: `${player(q.by).name} rechnet ab. Schau in die Kasse.` }); } }
        if (ready && name === 'payments') for (const [k, p] of Object.entries(next)) if (okPay(p) && p.to === uid && !p.ok && !D.payments[k]) out({ t: 'ok', msg: `${player(p.from).name} hat dir ${euroText(p.cents)} bar gegeben. Stimmt das? Schau in die Kasse.` });
        if (name === 'players' && D.players[uid] && !next[uid] && snap.metadata.fromCache) next[uid] = D.players[uid];
        D[name] = next;
        if (name === 'chat') news(); if (name === 'matches') overruled();
        pushLobby();
        if (!snap.metadata.fromCache) { clearTimeout(done); res(); }
      }, (e) => { console.warn(name, e); clearTimeout(done); res(); if (ready) err('Verbindung zur Datenbank verloren. Lade die Seite neu.'); });
    });
  }
  (async () => {
    const use = (n) => Promise.race([Promise.resolve(window.claude?.use?.(n) ?? null).catch(() => null), new Promise((r) => setTimeout(r, 12000, null))]);
    const [u, d, r] = await Promise.all([use('user'), use('db'), use('room')]);
    const id = u ? await u.id() : null;
    if (id && d) {
      uid = id; db = d; await Promise.all(Object.keys(D).map(listen));
      if (r) {
        R = r;
        R.onPeers(({ peers: ps }) => {
          if (ps.some((p) => p.isMe && !p.sameTab && p.presence.t0 > bootAt)) { if (T?.g) T.g.stop(); T = C = null; out({ t: 'replaced' }); return; }
          if (T && T.state === 'wait') for (const p of ps) { const u = pid(p); if (!p.sameTab && Array.isArray(p.presence.nein) && T.inv.has(u) && p.presence.nein.includes(`${T.id}:${T.inv.get(u)}`) && T.inv.delete(u)) { out({ t: 'ok', msg: `${player(u).name} kann gerade nicht` }); pushRoom(); } }
          pushLobby();
        }, () => { R = null; pushLobby(); });
      }
    } else try { const p = JSON.parse(localStorage.hofProfil || 'null'); if (p) D.players[uid] = p; } catch { /* kein Profil */ }
    if (D.players[uid]?.paypal !== undefined) { const { paypal, ...p } = D.players[uid]; D.players[uid] = p; if (db) save('players/' + uid, p); else localStorage.hofProfil = JSON.stringify(p); } // Altlast löschen
    ws.readyState = 1; ws.onopen?.();
    setInterval(() => { watchSeats(); watchHost(); }, 1000);
  })();
  return ws;
}
