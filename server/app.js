import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Store, COLORS, id, potDeltas } from './store.js';
import { GAMES } from './games.js';
import { cleanPaypal, tonight, euroText as euro } from '../shared/kasse.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8' };

export function createApp({ file, code, maxStake = 2000, maxDebt = 5000, graceMs = 60000 }) {
  const db = new Store(file);
  if (code) db.d.code = code;
  if (!db.d.code) { db.d.code = id(4); }
  db.save();
  const rooms = new Map(), online = new Map(); // online: uid -> ws
  const users = db.d.users;

  // ---------- Dateien ----------
  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (p === '/healthz') { res.end('ok'); return; }
    if (p === '/') p = '/index.html';
    const base = p.startsWith('/shared/') ? ROOT : path.join(ROOT, 'public');
    const full = path.normalize(path.join(base, p));
    const allowed = p.startsWith('/shared/') ? path.join(ROOT, 'shared') : base;
    if (!full.startsWith(allowed + path.sep) || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404).end(); return; }
    fs.readFile(full, (err, buf) => {
      if (err) { res.writeHead(404).end('Nicht gefunden'); return; }
      const ext = path.extname(full).slice(1);
      res.writeHead(200, {
        'content-type': MIME[ext] || 'application/octet-stream',
        'cache-control': ext === 'woff2' ? 'public, max-age=31536000' : 'no-cache',
        'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
        'content-security-policy': "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  });

  // ---------- Nachrichten ----------
  const raw = (ws, s) => { if (ws && ws.readyState === 1) ws.send(s); };
  const send = (ws, m) => raw(ws, JSON.stringify(m));
  const toUser = (uid, m) => send(online.get(uid), m);
  const toRoom = (r, m) => { const s = JSON.stringify(m); for (const x of r.seats) if (!x.bot) raw(online.get(x.uid), s); };
  const toAll = (m) => { const s = JSON.stringify(m); for (const ws of online.values()) raw(ws, s); };

  const roomOf = (uid) => [...rooms.values()].find((r) => r.seats.some((s) => s.uid === uid));
  const minOf = (r) => Math.max(GAMES[r.game].min, GAMES[r.game].modes[r.mode].min || 0);
  const pub = (r) => ({
    id: r.id, game: r.game, mode: r.mode, stake: r.stake, solo: r.solo, state: r.state, host: r.seats[0]?.uid, max: r.solo ? 1 : GAMES[r.game].max, min: minOf(r),
    seats: r.seats.map((s) => ({ uid: s.uid, name: s.bot ? s.name || 'Übungsgegner' : users[s.uid].name, color: s.bot ? 'braun' : users[s.uid].color, fig: s.bot ? '' : users[s.uid].fig || '', ready: s.ready, bot: !!s.bot, online: !!s.bot || online.has(s.uid) })),
  });
  const lobby = () => { const day = tonight(db.d.ledger.slice(-400)); return {
    t: 'lobby',
    users: Object.values(users).map((u) => ({ id: u.id, name: u.name, color: u.color, fig: u.fig || '', paypal: u.paypal, played: u.played, won: u.won, g: u.g || {}, online: online.has(u.id), balance: db.balance(u.id), today: day[u.id] || 0 })),
    rooms: [...rooms.values()].filter((r) => !r.solo).map(pub),
    plan: db.plan(), pending: db.d.pending, asks: Object.keys(db.d.asks),
    ledger: db.d.ledger.slice(-40).reverse(),
  }; };
  let lobbyTimer = null;
  const pushLobby = () => { lobbyTimer ??= setTimeout(() => { lobbyTimer = null; toAll(lobby()); }, 40); };
  const pushRoom = (r) => { toRoom(r, { t: 'room', room: pub(r) }); pushLobby(); };

  // ---------- Tische ----------
  function openRoom(uid, { game, mode, stake = 0, solo = false }) {
    if (!Object.hasOwn(GAMES, game) || !Object.hasOwn(GAMES[game].modes, mode)) throw 'Unbekanntes Spiel';
    if (roomOf(uid)) throw 'Du sitzt schon an einem Tisch';
    solo = !!solo;
    if (solo) stake = 0;
    if (!Number.isInteger(stake) || stake < 0 || stake > maxStake) throw `Einsatz geht von 0 bis ${euro(maxStake)}`;
    const r = { id: id(4), game, mode, stake, solo, state: 'wait', round: 0, seats: [{ uid, ready: false }], g: null };
    rooms.set(r.id, r);
    if (solo) { const c = GAMES[game].bots || 1; if (!GAMES[game].solo) for (let i = 1; i <= c; i++) r.seats.push({ uid: 'bot', bot: true, ready: true, name: c > 1 && `Computer ${i}` }); start(r); } else pushRoom(r);
  }
  function joinRoom(uid, rid) {
    const r = rooms.get(rid), cur = roomOf(uid);
    if (cur && cur === r) return;
    if (cur) throw 'Du sitzt schon an einem Tisch';
    if (!r || r.solo) throw 'Diesen Tisch gibt es nicht mehr';
    if (r.state !== 'wait') throw 'Da läuft gerade ein Spiel';
    if (r.seats.length >= GAMES[r.game].max) throw 'Der Tisch ist voll';
    r.seats.push({ uid, ready: false });
    pushRoom(r);
  }
  function leaveRoom(uid) {
    const r = roomOf(uid);
    if (!r) return;
    const i = r.seats.findIndex((s) => s.uid === uid);
    if (r.state === 'play') {
      if (r.solo) { r.g.stop(); r.seats = []; }
      else {
        if (r.g.out?.[i]) return;
        r.seats[i].gone = true;
        r.g.forfeit(i); // löst ggf. finish() aus, das gegangene Spieler vom Tisch nimmt
        if (r.state === 'play') { toUser(uid, { t: 'room', room: null }); return; }
      }
    } else r.seats.splice(i, 1);
    toUser(uid, { t: 'room', room: null });
    if (!r.seats.length) { rooms.delete(r.id); pushLobby(); } else pushRoom(r);
  }
  function setReady(uid, on) {
    const r = roomOf(uid);
    if (!r || r.state !== 'wait') return;
    if (on && r.stake && db.balance(uid) - r.stake < -maxDebt) throw `Du bist schon mit ${euro(-db.balance(uid))} im Minus. Erst abrechnen, dann weiterspielen.`;
    r.seats.find((s) => s.uid === uid).ready = !!on;
    const G = GAMES[r.game];
    if (r.seats.length === G.max && r.seats.every((s) => s.ready)) start(r); else pushRoom(r);
  }
  function hostStart(uid) {
    const r = roomOf(uid);
    if (!r || r.state !== 'wait' || r.seats[0].uid !== uid) return;
    if (r.seats.length < minOf(r)) throw `Dafür braucht ihr ${minOf(r)} Spieler`;
    if (!r.seats.every((s) => s.ready)) throw 'Es müssen erst alle bereit sein';
    start(r);
  }
  function swap(uid) { // Doppel: der Wirt wechselt der Reihe nach den Partner
    const r = roomOf(uid);
    if (!r || r.state !== 'wait' || r.seats[0].uid !== uid || r.seats.length !== 4) return;
    r.seats.push(r.seats.splice(1, 1)[0]); r.seats.forEach((s) => { s.ready = false; });
    pushRoom(r);
  }
  function start(r) {
    r.state = 'play';
    r.uids = r.seats.map((s) => s.uid);
    r.seats.forEach((s) => { s.grace = graceMs; s.ready = false; s.gone = false; });
    const bot = r.seats.findIndex((s) => s.bot);
    r.g = new GAMES[r.game]({
      mode: r.mode, n: r.seats.length, bot, bots: r.seats.flatMap((s, i) => (s.bot ? [i] : [])), first: r.round++ + (r.first ??= Math.floor(Math.random() * 2)),
      emit: (d, volatile) => {
        const s = JSON.stringify({ t: 'g', d });
        for (const x of r.seats) {
          const ws = !x.bot && !x.gone && online.get(x.uid);
          if (ws && !(volatile && ws.bufferedAmount > 20000 && !d.e)) raw(ws, s); // langsame Leitung: Bilder auslassen
        }
      },
      finish: (res) => finish(r, res),
    });
    pushRoom(r);
    for (const s of r.seats) sendGame(r, s.uid);
    for (const s of r.seats) if (!s.bot && !online.has(s.uid)) dropped(r, s);
  }
  const sendGame = (r, uid) => toUser(uid, { t: 'game', room: pub(r), seat: r.uids.indexOf(uid), snap: r.g.snap() });

  function finish(r, res) {
    r.state = 'wait';
    r.seats.forEach((s) => { clearTimeout(s.timer); s.timer = null; });
    const winners = res.winners.map((i) => r.uids[i]);
    let deltas = {};
    if (!r.solo && !res.cancelled) {
      if (r.stake) {
        deltas = potDeltas(r.uids, winners, r.stake);
        db.book({ type: 'match', game: r.game, mode: r.mode, stake: r.stake, winners, deltas });
      }
      const draw = winners.length === r.uids.length;
      for (const u of r.uids) { users[u].played++; if (!draw && winners.includes(u)) { users[u].won++; (users[u].g ||= {})[r.game] = (users[u].g[r.game] || 0) + 1; } }
      db.save();
    }
    const msg = { t: 'end', game: r.game, solo: r.solo, stake: r.stake, uids: r.uids, winners, winSeats: res.winners, scores: res.scores, reason: res.reason, cancelled: !!res.cancelled, deltas };
    for (const s of r.seats) if (!s.bot && !s.gone) toUser(s.uid, msg);
    r.seats = r.seats.filter((s) => s.bot || (!s.gone && online.has(s.uid)));
    if (r.solo || !r.seats.length) {
      rooms.delete(r.id);
      for (const s of r.seats) toUser(s.uid, { t: 'room', room: null });
      pushLobby();
    } else pushRoom(r);
  }

  // Verbindungsabbruch im Spiel: Pause bzw. Frist, danach aufgegeben.
  const away = (r) => r.seats.some((s) => !s.bot && !s.gone && !online.has(s.uid));
  function dropped(r, s) {
    if (s.timer || s.gone) return;
    s.since = Date.now();
    if (!r.g.paused) r.g.pause?.();
    toRoom(r, { t: 'away', uid: s.uid, until: Date.now() + s.grace });
    s.timer = setTimeout(() => {
      s.timer = null;
      if (r.state !== 'play') return;
      const others = r.seats.filter((x) => x !== s && !x.gone);
      if (!r.solo && !others.some((x) => online.has(x.uid))) { r.g.stop(); finish(r, { winners: [], reason: 'Alle waren weg', cancelled: true }); return; }
      leaveRoom(s.uid);
    }, s.grace);
  }
  function returned(r, s) {
    clearTimeout(s.timer);
    if (s.timer) s.grace = Math.max(8000, s.grace - (Date.now() - s.since)); // Frist gilt fürs ganze Spiel
    s.timer = null;
    if (!away(r) && r.g.paused) r.g.resume();
    toRoom(r, { t: 'back', uid: s.uid });
    for (const x of r.seats) if (!x.bot && !x.gone) sendGame(r, x.uid);
  }

  // ---------- Anmeldung ----------
  const fails = new Map();
  const guard = (key) => { const f = fails.get(key); if (f && f.n >= 6 && Date.now() - f.t < 300000) throw 'Zu viele Versuche. Bitte 5 Minuten warten.'; };
  const fail = (key, msg) => { const f = fails.get(key); fails.set(key, { n: f && Date.now() - f.t < 300000 ? f.n + 1 : 1, t: Date.now() }); throw msg; };
  const cleanFig = (f) => (typeof f === 'string' && /^[a-z]{1,16}$/.test(f) ? f : '');
  const cleanColor = (c) => (COLORS.includes(c) ? c : COLORS[0]);
  function enter(ws, u, token) {
    const old = online.get(u.id);
    ws.uid = u.id;
    online.set(u.id, ws);
    if (old && old !== ws) { send(old, { t: 'replaced' }); old.uid = null; old.close(); }
    send(ws, { t: 'authed', me: u.id, token, code: db.d.code, limits: { maxStake, maxDebt } });
    send(ws, { t: 'chatlog', list: db.d.chat });
    send(ws, lobby());
    const r = roomOf(u.id), s = r?.seats.find((x) => x.uid === u.id);
    if (r && !s.gone) { if (r.state === 'play') returned(r, s); else send(ws, { t: 'room', room: pub(r) }); pushRoom(r); } else send(ws, { t: 'room', room: null });
    pushLobby();
  }

  const open = {
    auth(ws, m) { const u = db.byToken(m.token); if (!u) { send(ws, { t: 'noauth' }); return; } enter(ws, u); },
    register(ws, m) {
      guard('c' + ws.ip);
      if (String(m.code ?? '').trim() !== db.d.code) fail('c' + ws.ip, 'Der Einladungscode stimmt nicht');
      const name = String(m.name ?? '').replace(/\s+/g, ' ').trim(), pin = String(m.pin ?? '');
      if (name.length < 2 || name.length > 16) throw 'Dein Name braucht 2 bis 16 Zeichen';
      if (pin.length < 4 || pin.length > 64) throw 'Die PIN braucht mindestens 4 Zeichen';
      if (db.byName(name)) throw 'Den Namen gibt es schon';
      if (m.adult !== true) throw 'Mitspielen geht erst ab 18';
      const u = db.addUser({ name, pin, color: cleanColor(m.color), fig: cleanFig(m.fig), paypal: cleanPaypal(m.paypal) });
      enter(ws, u, db.newToken(u));
    },
    login(ws, m) {
      const key = 'n' + String(m.name ?? '').trim().toLowerCase().slice(0, 40);
      guard(key);
      const u = db.byName(m.name ?? '');
      if (!u || !db.checkPin(u, String(m.pin ?? '').slice(0, 64))) fail(key, 'Name oder PIN stimmt nicht');
      fails.delete(key);
      enter(ws, u, db.newToken(u));
    },
  };
  const authed = {
    logout(ws, m) { db.dropToken(users[ws.uid], m.token); ws.close(); },
    profile(ws, m) { const u = users[ws.uid], pp = cleanPaypal(m.paypal); u.color = cleanColor(m.color); u.fig = cleanFig(m.fig); u.paypal = pp; db.save(); send(ws, { t: 'ok', msg: 'Gespeichert' }); const r = roomOf(u.id); if (r) pushRoom(r); pushLobby(); },
    chat(ws, m) {
      const text = String(m.text ?? '').trim().slice(0, 400), now = Date.now();
      if (!text) return;
      if (now - (ws.lastChat || 0) < 400) throw 'Langsam, langsam';
      ws.lastChat = now;
      const c = { id: id(5), uid: ws.uid, ts: now, text };
      db.d.chat = [...db.d.chat, c].slice(-150);
      db.save();
      toAll({ t: 'chat', c });
    },
    open(ws, m) { openRoom(ws.uid, m); },
    join(ws, m) { joinRoom(ws.uid, m.id); },
    leave(ws) { leaveRoom(ws.uid); },
    ready(ws, m) { setReady(ws.uid, m.on); },
    start(ws) { hostStart(ws.uid); },
    swap(ws) { swap(ws.uid); },
    in(ws, m) {
      const r = roomOf(ws.uid);
      if (!r || r.state !== 'play' || !m.d || typeof m.d !== 'object') return;
      const i = r.uids.indexOf(ws.uid);
      if (!r.seats[i].gone) r.g.input(i, m.d);
    },
    emote(ws, m) {
      const r = roomOf(ws.uid), now = Date.now();
      if (!r || !int4(m.e) || now - (ws.lastEmote || 0) < 700) return;
      ws.lastEmote = now;
      toRoom(r, { t: 'emote', uid: ws.uid, e: m.e });
    },
    paid(ws, m) { const p = db.markPaid(ws.uid, m.to, m.cents, m.cash === true); if (!p) throw 'Der Stand hat sich geändert, schau noch mal'; toUser(p.to, { t: 'ok', msg: `${users[p.from].name} hat dir ${euro(p.cents)} ${p.cash ? 'bar gegeben' : 'geschickt'}. Stimmt das? Schau in die Kasse.` }); pushLobby(); },
    settle(ws) {
      const now = Date.now();
      if (now - (ws.lastAsk || 0) < 5000) return;
      ws.lastAsk = now;
      const from = db.settle();
      if (!from.length) throw 'Alle sind quitt';
      for (const u of from) if (u !== ws.uid) toUser(u, { t: 'ok', msg: `${users[ws.uid].name} rechnet ab. Schau in die Kasse.` });
      send(ws, { t: 'ok', msg: 'Alle mit offenen Beträgen sehen jetzt eine Erinnerung' });
      pushLobby();
    },
    got(ws, m) { if (!db.received(ws.uid, String(m.from), m.cents)) throw 'Der Stand hat sich geändert, schau noch mal'; toUser(m.from, { t: 'ok', msg: `${users[ws.uid].name} hat ${euro(m.cents)} von dir erhalten` }); pushLobby(); },
    confirm(ws, m) { if (!db.confirmPaid(ws.uid, m.id, m.ok === true)) throw 'Diese Zahlung gibt es nicht mehr'; pushLobby(); },
  };
  const int4 = (v) => Number.isInteger(v) && v >= 0 && v < 6;

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192 });
  wss.on('connection', (ws, req) => {
    ws.ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();
    ws.alive = true;
    ws.n = 0;
    ws.on('error', () => {});
    ws.on('message', (data) => {
      ws.alive = true;
      if (++ws.n > 800) { ws.close(); return; } // pro 5 s, siehe Herzschlag
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'ping') { send(ws, { t: 'pong', c: m.c, s: Date.now() }); return; }
      const table = ws.uid ? authed : open;
      if (!Object.hasOwn(table, m.t)) return;
      try { table[m.t](ws, m); } catch (e) {
        if (typeof e === 'string') send(ws, { t: 'err', msg: e });
        else { console.error(e); send(ws, { t: 'err', msg: 'Da ist etwas schiefgelaufen' }); }
      }
    });
    ws.on('close', () => {
      const uid = ws.uid;
      if (closing || !uid || online.get(uid) !== ws) return;
      online.delete(uid);
      const r = roomOf(uid), s = r?.seats.find((x) => x.uid === uid);
      if (r?.state === 'play') dropped(r, s);
      else if (r) {
        // Kurze Aussetzer am Wartetisch verzeihen, aber nie jemanden in Abwesenheit setzen lassen.
        s.ready = false;
        setTimeout(() => { if (!online.has(uid) && r.state === 'wait' && r.seats.includes(s)) leaveRoom(uid); }, Math.min(graceMs, 30000));
        pushRoom(r);
      }
      pushLobby();
    });
  });
  let closing = false;
  const beat = setInterval(() => {
    for (const ws of wss.clients) { ws.n = 0; if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  }, 5000);
  wss.on('connection', (ws) => ws.on('pong', () => { ws.alive = true; }));

  return {
    server, db, rooms,
    close() { closing = true; clearInterval(beat); for (const r of rooms.values()) r.g?.stop(); for (const ws of wss.clients) ws.terminate(); server.close(); },
  };
}
