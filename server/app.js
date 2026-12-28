import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Store, COLORS, id, potDeltas } from './store.js';
import { GAMES } from './games.js';
import { tonight, euroText as euro } from '../shared/kasse.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8' };

export function createApp({ file, cloud = null, temp = false, code, maxStake = 2000, maxDebt = 5000, graceMs = 60000 }) {
  const db = new Store(file, cloud);
  const setCode = () => { const c = code || db.d.code || id(4); if (c !== db.d.code || !cloud || db.fresh) { db.d.code = c; db.save(); } };
  setCode();
  const rooms = new Map(), online = new Map(); // online: uid -> ws
  let users = db.d.users;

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

  const roomOf = (uid) => [...rooms.values()].find((r) => r.seats.some((s) => s.uid === uid));
  const minOf = (r) => Math.max(GAMES[r.game].min, GAMES[r.game].modes[r.mode].min || 0);
  const pub = (r) => ({
    id: r.id, game: r.game, mode: r.mode, stake: r.stake, solo: r.solo, state: r.state, host: r.seats[0]?.uid, inv: [...r.inv.keys()].map((u) => ({ uid: u, name: users[u].name, color: users[u].color, fig: users[u].fig || '', online: online.has(u) })), max: r.solo ? 1 : r.size, min: minOf(r),
    seats: r.seats.map((s) => ({ uid: s.uid, name: s.bot ? s.name || 'Übungsgegner' : users[s.uid].name, color: s.bot ? 'braun' : users[s.uid].color, fig: s.bot ? '' : users[s.uid].fig || '', ready: s.ready, bot: !!s.bot, online: !!s.bot || online.has(s.uid) })),
  });
  // Jeder sieht nur sich, seine Freunde und Leute, mit denen er am Tisch sitzt oder noch Geld offen hat.
  const sees = (me) => { const s = new Set([me, ...users[me].friends]); return (...ids) => ids.includes(me) || ids.every((u) => s.has(u)); };
  const shared = () => ({ day: tonight(db.d.ledger.slice(-400)), plan: db.plan(), rooms: [...rooms.values()].filter((r) => !r.solo) });
  function lobby(me, { day, plan, rooms: all } = shared()) {
    const see = sees(me), friends = new Set(users[me].friends), known = new Set([me, ...friends]);
    const mine = all.filter((r) => r.inv.has(me) || r.seats.some((s) => s.uid === me)); // Tische sieht nur, wer eingeladen ist oder dran sitzt
    const pl = plan.filter((p) => see(p.from, p.to)), pend = db.d.pending.filter((p) => p.from === me || p.to === me);
    const led = db.d.ledger.filter((e) => see(...Object.keys(e.deltas))).slice(-40).reverse(), wants = db.d.wants.filter((w) => w.from === me || w.to === me);
    for (const r of mine) for (const s of r.seats) known.add(s.uid);
    for (const p of [...pl, ...pend, ...wants]) known.add(p.from).add(p.to);
    for (const e of led) for (const u of Object.keys(e.deltas)) known.add(u);
    const r0 = roomOf(me); if (r0?.uids) for (const u of r0.uids) if (users[u]) known.add(u);
    return {
      t: 'lobby', friends: [...friends], wants, invites: mine.filter((r) => r.state === 'wait' && r.inv.has(me)).map((r) => ({ id: r.id, from: r.inv.get(me) })),
      users: [...known].map((k) => users[k]).filter(Boolean).map((u) => { const f = u.id === me || friends.has(u.id); return { id: u.id, name: u.name, color: u.color, fig: u.fig || '', played: u.played, won: u.won, g: u.g || {}, p: u.p || {}, friend: friends.has(u.id), online: f && online.has(u.id), balance: f ? db.balance(u.id) : 0, today: f ? day[u.id] || 0 : 0 }; }),
      rooms: mine.map(pub), plan: pl, pending: pend, asks: Object.keys(db.d.asks).filter((u) => known.has(u)), ledger: led,
    };
  }
  let lobbyTimer = null;
  const pushLobby = () => { lobbyTimer ??= setTimeout(() => { lobbyTimer = null; const all = shared(); for (const [u, ws] of online) send(ws, lobby(u, all)); }, 40); };
  const pushRoom = (r) => { toRoom(r, { t: 'room', room: pub(r) }); pushLobby(); };

  // ---------- Tische ----------
  function openRoom(uid, { game, mode, stake = 0, solo = false, form, size, to = [] }) {
    if (!Object.hasOwn(GAMES, game) || !Object.hasOwn(GAMES[game].modes, mode)) throw 'Unbekanntes Spiel';
    if (roomOf(uid)) throw 'Du sitzt schon an einem Tisch';
    solo = !!solo;
    if (solo) stake = 0;
    if (!Number.isInteger(stake) || stake < 0 || stake > maxStake) throw `Einsatz geht von 0 bis ${euro(maxStake)}`;
    const G = GAMES[game]; size ??= G.max; to = Array.isArray(to) ? [...new Set(to)] : [];
    if (!solo && (!Number.isInteger(size) || size > G.max || size < Math.max(G.min, G.modes[mode].min || 0))) throw 'So viele können hier nicht mitspielen';
    if (to.length > size - 1) throw `Es gibt nur ${size - 1} ${size === 2 ? 'freien Platz' : 'freie Plätze'}`;
    if (to.some((u) => !db.isFriend(uid, u))) throw 'Ihr seid noch nicht befreundet';
    const r = { id: id(4), size, game, mode, stake, solo, state: 'wait', round: 0, seats: [{ uid, ready: false, form: GAMES[game].clean?.(form) }], g: null, inv: new Map() };
    rooms.set(r.id, r);
    if (solo) { const c = GAMES[game].bots || 1; if (!GAMES[game].solo) for (let i = 1; i <= c; i++) r.seats.push({ uid: 'bot', bot: true, ready: true, name: c > 1 && `Computer ${i}` }); start(r); } else { pushRoom(r); for (const u of to) invite(uid, u); }
  }
  function joinRoom(uid, rid) {
    const r = rooms.get(rid), cur = roomOf(uid);
    if (cur && cur === r) return;
    if (cur) throw 'Du sitzt schon an einem Tisch';
    if (!r || r.solo) throw 'Diesen Tisch gibt es nicht mehr';
    if (r.state !== 'wait') throw 'Da läuft gerade ein Spiel';
    if (r.seats.length >= r.size) throw 'Der Tisch ist voll';
    if (!r.inv.has(uid) && r.seats.length + r.inv.size >= r.size) throw 'Die freien Plätze sind schon für andere reserviert';
    r.seats.push({ uid, ready: false }); r.inv.delete(uid);
    pushRoom(r);
  }
  function invite(uid, to) {
    const r = roomOf(uid);
    if (!r || r.solo || r.state !== 'wait') throw 'Mach erst einen Tisch auf';
    if (!db.isFriend(uid, to)) throw 'Ihr seid noch nicht befreundet';
    if (r.seats.some((s) => s.uid === to) || r.inv.has(to)) return;
    if (r.seats.length + r.inv.size >= r.size) throw 'Alle Plätze sind schon vergeben';
    r.inv.set(to, uid); toUser(to, { t: 'invite', from: uid, room: pub(r) }); pushRoom(r);
  }
  function uninvite(uid, to) { // Platz wieder frei machen
    const r = roomOf(uid);
    if (r && r.state === 'wait' && (r.seats[0].uid === uid || r.inv.get(to) === uid) && r.inv.delete(to)) pushRoom(r);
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
  function setReady(uid, on, form) {
    const r = roomOf(uid);
    if (!r || r.state !== 'wait') return;
    if (on && r.stake && db.balance(uid) - r.stake < -maxDebt) throw `Du bist schon mit ${euro(-db.balance(uid))} im Minus. Erst abrechnen, dann weiterspielen.`;
    const G = GAMES[r.game], me = r.seats.find((s) => s.uid === uid);
    me.ready = !!on; if (on) me.form = G.clean?.(form) || me.form;
    if (r.seats.length === r.size && r.seats.every((s) => s.ready)) start(r); else pushRoom(r);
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
    r.state = 'play'; r.inv.clear();
    r.uids = r.seats.map((s) => s.uid);
    r.seats.forEach((s) => { s.grace = graceMs; s.ready = false; s.gone = false; });
    const bot = r.seats.findIndex((s) => s.bot);
    r.g = new GAMES[r.game]({
      mode: r.mode, n: r.seats.length, bot, picks: r.seats.map((s) => s.form), bots: r.seats.flatMap((s, i) => (s.bot ? [i] : [])), first: r.round++ + (r.first ??= Math.floor(Math.random() * 2)),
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
      for (const u of r.uids) { users[u].played++; (users[u].p ||= {})[r.game] = (users[u].p[r.game] || 0) + 1; if (!draw && winners.includes(u)) { users[u].won++; (users[u].g ||= {})[r.game] = (users[u].g[r.game] || 0) + 1; } }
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
    send(ws, { t: 'authed', me: u.id, token, code: db.d.code, key: u.key, temp, limits: { maxStake, maxDebt } });
    send(ws, { t: 'chatlog', list: db.d.chat.filter((c) => c.uid === u.id || db.isFriend(u.id, c.uid)) });
    send(ws, lobby(u.id));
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
      const da = db.byName(name), key = 'n' + name.toLowerCase();
      if (da) { // Konto gibt es schon: Mit der richtigen PIN einfach anmelden, alles bleibt erhalten
        guard(key);
        if (!db.checkPin(da, pin)) fail(key, 'Den Namen gibt es schon. Ist das dein Konto? Dann stimmt die PIN nicht. Sonst nimm einen anderen Namen.');
        fails.delete(key); enter(ws, da, db.newToken(da)); return;
      }
      if (m.adult !== true) throw 'Mitspielen geht erst ab 18';
      const u = db.addUser({ name, pin, color: cleanColor(m.color), fig: cleanFig(m.fig) });
      enter(ws, u, db.newToken(u));
    },
    login(ws, m) {
      const key = 'n' + String(m.name ?? '').trim().toLowerCase().slice(0, 40);
      guard(key);
      const u = db.byName(m.name ?? '');
      if (!u && temp) fail(key, 'Dieses Konto gibt es nicht. Der Server hat noch keinen festen Speicher und vergisst Konten bei jedem Neustart.');
      if (!u || !db.checkPin(u, String(m.pin ?? '').slice(0, 64))) fail(key, 'Name oder PIN stimmt nicht');
      fails.delete(key);
      enter(ws, u, db.newToken(u));
    },
  };
  const authed = {
    logout(ws, m) { db.dropToken(users[ws.uid], m.token); ws.close(); },
    profile(ws, m) { const u = users[ws.uid]; u.color = cleanColor(m.color); u.fig = cleanFig(m.fig); db.save(); send(ws, { t: 'ok', msg: 'Gespeichert' }); const r = roomOf(u.id); if (r) pushRoom(r); pushLobby(); },
    chat(ws, m) {
      const text = String(m.text ?? '').trim().slice(0, 400), now = Date.now();
      if (!text) return;
      if (now - (ws.lastChat || 0) < 400) throw 'Langsam, langsam';
      ws.lastChat = now;
      const c = { id: id(5), uid: ws.uid, ts: now, text };
      db.d.chat = [...db.d.chat, c].slice(-150);
      db.save();
      for (const u of [ws.uid, ...users[ws.uid].friends]) toUser(u, { t: 'chat', c });
    },
    // Freunde: per Name anfragen oder über den persönlichen Link sofort verbinden
    fadd(ws, m) {
      const now = Date.now(); if (now - (ws.lastAdd || 0) < 800) throw 'Langsam, langsam'; ws.lastAdd = now;
      const u = m.uid ? users[Object.hasOwn(users, m.uid) ? m.uid : ''] : db.byName(m.name ?? ''), me = users[ws.uid];
      if (!u) throw 'Den Namen gibt es hier nicht. Schreibt man ihn genau so?';
      if (u === me) throw 'Das bist du selbst';
      if (db.isFriend(me.id, u.id)) throw `${u.name} ist schon dein Freund`;
      const r = db.want(me.id, u.id);
      if (r === 'dup') throw `${u.name} hat deine Anfrage noch nicht beantwortet`;
      send(ws, { t: 'ok', msg: r === 'friend' ? `Du und ${u.name} seid jetzt Freunde` : `Anfrage an ${u.name} geschickt` });
      toUser(u.id, { t: 'ok', msg: r === 'friend' ? `Du und ${me.name} seid jetzt Freunde` : `${me.name} will dich adden` });
      pushLobby();
    },
    flink(ws, m) {
      const now = Date.now(); if (now - (ws.lastAdd || 0) < 300) return; ws.lastAdd = now;
      const u = typeof m.key === 'string' && m.key && Object.values(users).find((x) => x.key === m.key), me = users[ws.uid];
      if (!u || !db.befriend(me.id, u.id)) return;
      send(ws, { t: 'ok', msg: `Du und ${u.name} seid jetzt Freunde` }); toUser(u.id, { t: 'ok', msg: `Du und ${me.name} seid jetzt Freunde` }); pushLobby();
    },
    fans(ws, m) {
      const w = db.d.wants.find((x) => x.from === m.uid && x.to === ws.uid); if (!w) throw 'Die Anfrage gibt es nicht mehr';
      if (m.ok === true) { db.befriend(ws.uid, w.from); toUser(w.from, { t: 'ok', msg: `Du und ${users[ws.uid].name} seid jetzt Freunde` }); } else { db.dropWant(ws.uid, w.from); db.save(); }
      pushLobby();
    },
    fdel(ws, m) { if (typeof m.uid === 'string') { db.unfriend(ws.uid, m.uid); pushLobby(); } },
    invite(ws, m) { invite(ws.uid, m.uid); },
    uninvite(ws, m) { uninvite(ws.uid, m.uid); },
    decline(ws, m) { const r = rooms.get(m.id), from = r?.inv.get(ws.uid); if (!from) return; r.inv.delete(ws.uid); toUser(from, { t: 'ok', msg: `${users[ws.uid].name} kann gerade nicht` }); pushRoom(r); },
    open(ws, m) { openRoom(ws.uid, m); },
    join(ws, m) { joinRoom(ws.uid, m.id); },
    leave(ws) { leaveRoom(ws.uid); },
    ready(ws, m) { setReady(ws.uid, m.on, m.form); },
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
    paid(ws, m) { const p = db.markPaid(ws.uid, m.to, m.cents); if (!p) throw 'Der Stand hat sich geändert, schau noch mal'; toUser(p.to, { t: 'ok', msg: `${users[p.from].name} hat dir ${euro(p.cents)} bar gegeben. Stimmt das? Schau in die Kasse.` }); pushLobby(); },
    settle(ws) {
      const now = Date.now();
      if (now - (ws.lastAsk || 0) < 5000) return;
      ws.lastAsk = now;
      const see = sees(ws.uid), from = db.settle((p) => see(p.from, p.to));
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
  // Datenbank wurde von einem anderen Server weitergeschrieben: dessen Stand laden, alle verbinden sich neu.
  function reset(data) {
    for (const r of rooms.values()) { r.g?.stop(); for (const s of r.seats) clearTimeout(s.timer); }
    rooms.clear(); online.clear(); db.load(data); users = db.d.users; setCode();
    for (const ws of wss.clients) { ws.uid = null; ws.close(); }
  }
  let checked = !cloud;
  if (cloud) cloud.onLost = reset;
  wss.on('connection', (ws, req) => {
    ws.ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();
    if (!checked) { checked = true; cloud.check().catch(() => { checked = false; }); }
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
