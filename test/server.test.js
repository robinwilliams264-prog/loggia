import test from 'node:test';
import { Debts, tonight } from '../shared/kasse.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { createApp } from '../server/app.js';
import { Store, potDeltas } from '../server/store.js';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hh-')), 'd.json');
async function boot(o = {}) {
  const file = tmp(), app = createApp({ file, code: 'hof', ...o });
  await new Promise((r) => app.server.listen(0, r));
  return { app, file, port: app.server.address().port };
}
function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`), log = [], waits = [];
  ws.on('message', (d) => { const m = JSON.parse(d); log.push(m); for (const w of [...waits]) if (w.f(m)) { waits.splice(waits.indexOf(w), 1); w.r(m); } });
  const c = {
    ws, log, last: (t) => log.findLast((m) => m.t === t),
    send: (m) => ws.send(JSON.stringify(m)),
    wait: (f, ms = 5000) => new Promise((r, j) => { if (typeof f === 'string') { const t = f; f = (m) => m.t === t; } waits.push({ f, r }); setTimeout(() => j(new Error('Zeitüberschreitung ' + f)), ms).unref(); }),
    ask: (m, f, ms) => { const p = c.wait(f, ms); c.send(m); return p; },
    ready: new Promise((r) => ws.on('open', r)),
  };
  return c;
}
async function join(port, name, x = {}) {
  const c = client(port); await c.ready;
  const m = await c.ask({ t: 'register', name, pin: '1234', code: 'hof', color: 'blau', adult: true, ...x }, 'authed');
  c.id = m.me; c.token = m.token; return c;
}
async function table(a, b, o) {
  const r = (await a.ask({ t: 'open', ...o }, (m) => m.t === 'room' && m.room)).room;
  await b.ask({ t: 'join', id: r.id }, (m) => m.t === 'room' && m.room);
  const g = [a.wait('game'), b.wait('game')];
  a.send({ t: 'ready', on: true }); b.send({ t: 'ready', on: true });
  if (o.game === 'blech' && !o.size) { // weniger Leute als Plätze: der Tisch startet erst auf Knopfdruck
    while (!a.last('room').room.seats.every((s) => s.ready)) await a.ask({ t: 'ping' }, 'pong');
    a.send({ t: 'start' });
  }
  return Promise.all(g);
}
async function playVier(a, b) { // Platz 0 (a) gewinnt senkrecht
  let turn = a.last('game').snap.turn, n = 0;
  for (;;) {
    const p = a.wait((m) => m.t === 'g' && m.d.k === 'drop');
    (turn === 0 ? a : b).send({ t: 'in', d: { k: 'drop', c: turn === 0 ? 0 : 3 + (n++ % 2) * 2 } });
    const { d } = await p;
    if (d.turn < 0) return d; turn = d.turn;
  }
}

test('Pott: Summe ist immer null, Rest-Cent geht nicht verloren', () => {
  assert.deepEqual(potDeltas(['a', 'b'], ['a'], 200), { a: 200, b: -200 });
  for (const n of [2, 3, 4]) for (let w = 1; w <= n; w++) for (const st of [1, 50, 199, 200]) {
    const u = ['a', 'b', 'c', 'd'].slice(0, n), d = potDeltas(u, u.slice(0, w), st);
    assert.equal(Object.values(d).reduce((x, y) => x + y), 0);
  }
});
test('Kasse: Plan gleicht alle aus, Neustart behält Stand', () => {
  const f = tmp(), s = new Store(f);
  const [a, b, c] = ['A1', 'B1', 'C1'].map((name) => s.addUser({ name, pin: '1234', color: 'blau' }).id);
  s.book({ type: 'match', deltas: { [a]: 400, [b]: -200, [c]: -200 } });
  s.book({ type: 'match', deltas: { [a]: -100, [b]: 100 } });
  assert.throws(() => s.book({ type: 'match', deltas: { [a]: 1 } }));
  assert.equal(s.markPaid(b, a, 999), null);
  assert.equal(s.confirmPaid(a, 'x', true), null);
  for (const p of s.plan()) { const q = s.markPaid(p.from, p.to, p.cents); assert.equal(s.confirmPaid(p.from, q.id, true), null); assert.ok(s.confirmPaid(p.to, q.id, true)); }
  const t = new Store(f);
  for (const u of [a, b, c]) assert.equal(t.balance(u), 0);
  assert.deepEqual(t.plan(), []);
});
test('Anmeldung: Code, PIN, Token, Sperre, keine Dateien außerhalb', async () => {
  const { app, port } = await boot();
  try {
    const x = client(port); await x.ready;
    assert.match((await x.ask({ t: 'register', name: 'Eva', pin: '1234', code: 'falsch', adult: true }, 'err')).msg, /code/);
    const a = await join(port, 'Eva', { paypal: 'EvaTest' });
    await a.wait('lobby');
    assert.ok(!JSON.stringify([a.last('lobby'), app.db.d]).includes('EvaTest')); // PayPal wird nirgends gespeichert
    assert.ok(!JSON.stringify(a.log).includes('"salt"'));
    assert.match((await x.ask({ t: 'register', name: 'eva', pin: '9999', code: 'hof', adult: true }, 'err')).msg, /schon/);
    const w = client(port); await w.ready; // Registrieren mit vorhandenem Namen und richtiger PIN führt ins alte Konto
    assert.equal((await w.ask({ t: 'register', name: 'eva', pin: '1234', code: 'hof', adult: true }, 'authed')).me, a.id);
    assert.equal(Object.keys(app.db.d.users).length, 1);
    const y = client(port); await y.ready;
    assert.equal((await y.ask({ t: 'auth', token: a.token }, 'authed')).me, a.id);
    for (let i = 0; i < 6; i++) await x.ask({ t: 'login', name: 'Eva', pin: 'nope' }, 'err');
    assert.match((await x.ask({ t: 'login', name: 'Eva', pin: '1234' }, 'err')).msg, /5 Minuten/);
    const get = (p) => new Promise((r) => http.get({ port, path: p }, (res) => { res.resume(); r(res.statusCode); }));
    assert.equal(await get('/shared/vier.js'), 200);
    for (const p of ['/../server/store.js', '/shared/../data/hinterhof.json', '/%2e%2e/package.json', '/shared/%2e%2e/server/app.js']) assert.equal(await get(p), 404, p);
  } finally { app.close(); }
});
test('Vier um 2 €: Pott wird gebucht, bezahlt und bestätigt', async () => {
  const { app, port } = await boot({ maxDebt: 300 });
  try {
    const a = await join(port, 'Ada'), b = await join(port, 'Ben');
    assert.match((await a.ask({ t: 'open', game: 'vier', mode: 'klassisch', stake: 99999 }, 'err')).msg, /Einsatz/);
    await table(a, b, { game: 'vier', mode: 'klassisch', stake: 200 });
    const end = b.wait('end'), lob = b.wait((m) => m.t === 'lobby' && m.plan.length, 20000), d = await playVier(a, b);
    assert.equal(d.line.length, 4);
    assert.deepEqual((await end).deltas, { [a.id]: 200, [b.id]: -200 });
    const l = await lob;
    assert.deepEqual(l.plan.map((p) => [p.from, p.to, p.cents, p.games]), [[b.id, a.id, 200, ['vier']]]);
    assert.match((await b.ask({ t: 'ready', on: true }, 'err')).msg, /Minus/); // Schuldengrenze
    const nudge = b.wait('ok'); a.send({ t: 'settle' }); assert.match((await nudge).msg, /Ada rechnet ab/);
    const pend = (await a.ask({ t: 'ping' }, 'pong'), b.send({ t: 'paid', to: a.id, cents: 200 }), await a.wait((m) => m.t === 'lobby' && m.pending.length)).pending[0];
    const done = await a.ask({ t: 'confirm', id: pend.id, ok: true }, (m) => m.t === 'lobby' && !m.pending.length);
    assert.ok(done.users.every((u) => u.balance === 0));
    assert.deepEqual(done.users.map((u) => [u.played, u.won]), [[1, 1], [1, 0]]);
  } finally { app.close(); }
});
test('Aufgeben zahlt aus; Wiederkommen setzt fort; Wegbleiben verliert; alle weg = Erstattung', async () => {
  const { app, port } = await boot({ graceMs: 500 });
  try {
    const a = await join(port, 'Ada'); let b = await join(port, 'Ben');
    await table(a, b, { game: 'vier', mode: 'klassisch', stake: 100 });
    let e = a.wait('end'); b.send({ t: 'leave' });
    assert.deepEqual((await e).winners, [a.id]);
    a.send({ t: 'leave' }); await a.wait((m) => m.t === 'room' && !m.room);
    await table(a, b, { game: 'kicker', mode: '3-1-1', stake: 100 });
    let aw = a.wait('away'); b.ws.terminate(); await aw;
    const t = b.token, id = b.id; b = client(port); await b.ready; b.id = id;
    const g = b.wait('game'); b.send({ t: 'auth', token: t });
    assert.equal((await g).seat, 1);
    e = a.wait('end', 10000); b.ws.terminate();
    assert.deepEqual((await e).winners, [a.id]); // Mindestfrist 8 s nach Rückkehr
    assert.equal(app.db.balance(a.id), 200);
    b = client(port); await b.ready; await b.ask({ t: 'auth', token: t }, 'authed');
    a.send({ t: 'leave' }); await a.wait((m) => m.t === 'room' && !m.room);
    await table(a, b, { game: 'vier', mode: 'blitz', stake: 100 });
    a.ws.terminate(); b.ws.terminate();
    await new Promise((r) => setTimeout(r, 900));
    assert.equal(app.db.balance(a.id), 200); assert.equal(app.rooms.size, 0);
  } finally { app.close(); }
});
test('Minigolf zu dritt mit Aussteiger, Blechschaden löst gemeinsam auf', async () => {
  const { app, port } = await boot();
  try {
    const [a, b, c] = [await join(port, 'Ada'), await join(port, 'Ben'), await join(port, 'Cem')];
    const r = (await a.ask({ t: 'open', game: 'golf', mode: '3', stake: 200 }, (m) => m.t === 'room' && m.room)).room;
    for (const x of [b, c]) await x.ask({ t: 'join', id: r.id }, (m) => m.t === 'room' && m.room);
    for (const x of [a, b, c]) await a.ask({ t: 'ping' }, 'pong'), x.send({ t: 'ready', on: true });
    while (!a.last('room').room.seats.every((s) => s.ready)) await a.ask({ t: 'ping' }, 'pong');
    await a.ask({ t: 'start' }, 'game');
    await new Promise((x) => setTimeout(x, 1350)); // Bahn einblenden
    const s = await b.ask({ t: 'ping' }, 'pong').then(() => { const p = b.wait((m) => m.t === 'g' && m.d.k === 'shot'); [a, b, c][a.last('game').snap.turn].send({ t: 'in', d: { k: 'shot', vx: 0, vy: -300, tick: 5 } }); return p; });
    assert.equal(s.d.balls[s.d.p].strokes, s.d.water.length ? 2 : 1); assert.notEqual(s.d.turn, s.d.p);
    a.send({ t: 'in', d: { k: 'shot', vx: 9999, vy: 0 } }); // ungültig, wird ignoriert
    const out = a.wait((m) => m.t === 'g' && m.d.k === 'out'); c.send({ t: 'leave' }); await out;
    const e = a.wait('end'); b.send({ t: 'leave' });
    assert.deepEqual((await e).deltas, { [a.id]: 400, [b.id]: -200, [c.id]: -200 });
    a.send({ t: 'leave' }); await a.wait((m) => m.t === 'room' && !m.room);
    await table(a, b, { game: 'blech', mode: 'drei', stake: 0 });
    const f = [a, b].map((x) => x.wait((m) => m.d?.k === 'fight'));
    a.send({ t: 'in', d: { k: 'act', a: 0, x: 0, y: -100 } }); b.send({ t: 'in', d: { k: 'act', a: 2, x: 0, y: 40 } });
    const [x, y] = await Promise.all(f); assert.deepEqual(x, y); assert.equal(x.d.acts[1].a, 2);
  } finally { app.close(); }
});

test('Schulden: Namen bleiben, Alter, Verrechnen, Kreis, Teilzahlung, viele Zufallsabende', () => {
  const M = (ts, deltas, game = 'golf') => ({ type: 'match', ts, deltas, game }), P = (ts, f, t, c) => ({ type: 'payment', ts, deltas: { [f]: c, [t]: -c } });
  const d = new Debts([M(1, { a: 200, b: -200 }), M(2, { c: 300, a: -300 }, 'ludo')]);
  assert.deepEqual(d.list().map((p) => [p.from, p.to, p.cents, p.since, p.games]), [['b', 'a', 200, 1, ['golf']], ['a', 'c', 300, 2, ['ludo']]]); // b schuldet weiter a, nicht c
  d.add(M(3, { a: 200, b: -200 }, 'vier')); assert.deepEqual(d.list([{ from: 'b', to: 'a', cents: 250 }])[1], { from: 'b', to: 'a', cents: 150, since: 3, games: ['vier'] }); // älteste zuerst getilgt
  d.add(P(4, 'b', 'a', 400)); assert.equal(d.list().length, 1);
  assert.deepEqual(new Debts([M(1, { a: 100, b: -100 }), M(2, { b: 100, c: -100 }), M(3, { c: 100, a: -100 })]).list(), []);
  const u = ['a', 'b', 'c', 'd', 'e'];
  for (let k = 0; k < 400; k++) {
    const x = new Debts(), bal = {};
    for (let t = 1; t < 40; t++) {
      const l = x.list(); let e;
      if (l.length && Math.random() < 0.3) { const p = l[Math.floor(Math.random() * l.length)]; e = P(t, p.from, p.to, p.cents); }
      else { const s = u.filter(() => Math.random() < 0.6).slice(0, 4); if (s.length < 2) continue; e = M(t, potDeltas(s, s.slice(0, 1 + Math.floor(Math.random() * s.length)), 50 * (1 + Math.floor(Math.random() * 9)))); }
      x.add(e); for (const [q, c] of Object.entries(e.deltas)) bal[q] = (bal[q] || 0) + c;
      const net = {}; for (const p of x.list()) { assert.ok(p.cents > 0 && p.from !== p.to); net[p.from] = (net[p.from] || 0) - p.cents; net[p.to] = (net[p.to] || 0) + p.cents; }
      for (const q of u) assert.equal(net[q] || 0, bal[q] || 0);
    }
  }
  assert.deepEqual(tonight([M(0, { a: -500, b: 500 }), M(9e7, { a: -100, b: 100 }), P(9e7, 'a', 'b', 100)], 9e7 + 5), { a: -100, b: 100 });
});
test('Freunde: Anfrage, Annehmen, Link, Sichtbarkeit, Einladung', async () => {
  const { app, port } = await boot();
  try {
    const [a, b, c] = [await join(port, 'Anna'), await join(port, 'Bert'), await join(port, 'Cleo')];
    const see = (x) => x.last('lobby').users.map((u) => u.name).sort().join();
    const sync = async (...l) => { await new Promise((r) => setTimeout(r, 70)); for (const x of l) await x.ask({ t: 'ping' }, 'pong'); };
    await sync(a, b, c); assert.equal(see(a), 'Anna');
    assert.match((await a.ask({ t: 'fadd', name: 'Niemand' }, 'err')).msg, /gibt es hier nicht/); await new Promise((r) => setTimeout(r, 850));
    assert.match((await b.ask({ t: 'fadd', uid: '__proto__' }, 'err')).msg, /gibt es hier nicht/);
    await a.ask({ t: 'fadd', name: 'bert' }, 'ok'); await sync(a, b); assert.equal(b.last('lobby').wants.length, 1); assert.deepEqual(b.last('lobby').friends, []);
    assert.match((await c.ask({ t: 'fans', uid: a.id, ok: true }, 'err')).msg, /nicht mehr/); // fremde Anfrage
    b.send({ t: 'fans', uid: a.id, ok: true }); await a.wait('ok'); await sync(a, b, c);
    assert.deepEqual([a.last('lobby').friends, b.last('lobby').friends, a.last('lobby').wants], [[b.id], [a.id], []]); assert.equal(see(c), 'Cleo');
    // Chat und Tische sehen nur Freunde
    a.send({ t: 'chat', text: 'hallo' }); await b.wait('chat'); assert.equal(c.last('chat'), undefined);
    const r = (await a.ask({ t: 'open', game: 'golf', mode: Object.keys((await import('../server/games.js')).GAMES.golf.modes)[0] }, (m) => m.t === 'room' && m.room)).room; await sync(a, b, c);
    assert.equal(b.last('lobby').rooms.length, 0, 'nicht eingeladen, nichts zu sehen'); assert.equal(c.last('lobby').rooms.length, 0);
    assert.match((await a.ask({ t: 'invite', uid: c.id }, 'err')).msg, /nicht befreundet/);
    const inv = b.wait('invite'); a.send({ t: 'invite', uid: b.id }); assert.equal((await inv).from, a.id); await sync(b); assert.equal(b.last('lobby').invites.length, 1);
    b.send({ t: 'decline', id: r.id }); await a.wait('ok'); await sync(b); assert.equal(b.last('lobby').invites.length, 0);
    // Persönlicher Link verbindet sofort, falscher Schlüssel nicht
    c.send({ t: 'flink', key: 'falsch' }); await new Promise((q) => setTimeout(q, 350)); await sync(c); assert.deepEqual(c.last('lobby').friends, []);
    c.send({ t: 'flink', key: a.last('authed').key }); await c.wait('ok'); await sync(a, c); assert.equal(see(c), 'Anna,Cleo'); assert.ok(!JSON.stringify([a.last('lobby'), c.last('lobby')]).includes('"key"'));
    a.send({ t: 'fdel', uid: b.id }); await sync(a, b); assert.deepEqual([a.last('lobby').friends, b.last('lobby').friends], [[c.id], []]);
    for (const x of [a, b, c]) x.ws.close();
  } finally { app.close(); }
});

test('Neuanfang: Statistik und Kasse einmal auf null, Konten und Freunde bleiben', () => {
  const f = tmp(), s = new Store(f), [a, b] = ['A1', 'B1'].map((name) => s.addUser({ name, pin: '1234' })); s.befriend(a.id, b.id);
  Object.assign(a, { played: 5, won: 3, g: { golf: 3 } }); s.book({ type: 'match', deltas: { [a.id]: 200, [b.id]: -200 } }); s.d.asks[a.id] = 1; s.d.pending.push({ id: 'p', from: b.id, to: a.id, cents: 50 }); delete s.d.reset; s.save();
  const t = new Store(f), u = t.d.users[a.id]; assert.deepEqual([u.played, u.won, u.g, t.balance(a.id), t.plan(), t.d.pending, t.d.asks, t.fresh], [0, 0, {}, 0, [], [], {}, true]); assert.ok(t.isFriend(a.id, b.id) && t.checkPin(u, '1234'));
  u.played = 1; t.book({ type: 'match', deltas: { [a.id]: 100, [b.id]: -100 } }); t.save(); const v = new Store(f); assert.deepEqual([v.d.users[a.id].played, v.balance(a.id), v.fresh], [1, 100, false]); // nur einmal
});

test('Einladen: feste Spielerzahl, nur Ausgewählte bekommen die Einladung, der Platz ist reserviert', async () => {
  const { app, port } = await boot();
  try {
    const l = []; for (const n of ['Anna', 'Bert', 'Cleo', 'Dora']) l.push(await join(port, n)); const [a, b, c, d] = l, sync = async () => { await new Promise((q) => setTimeout(q, 70)); for (const x of l) await x.ask({ t: 'ping' }, 'pong'); }, inv = (x) => x.last('lobby').invites.length;
    for (const x of l) for (const y of l) if (x.id < y.id) app.db.befriend(x.id, y.id);
    for (const size of [1, 5, 2.5, '2']) assert.match((await a.ask({ t: 'open', game: 'golf', mode: '3', size }, 'err')).msg, /So viele/);
    assert.match((await a.ask({ t: 'open', game: 'vier', mode: 'klassisch', size: 3 }, 'err')).msg, /So viele/); assert.match((await a.ask({ t: 'open', game: 'ludo', mode: 'doppel-lang-stern', size: 2 }, 'err')).msg, /So viele/);
    assert.match((await a.ask({ t: 'open', game: 'golf', mode: '3', size: 2, to: [b.id, c.id] }, 'err')).msg, /nur 1 freien/); assert.match((await a.ask({ t: 'open', game: 'golf', mode: '3', size: 3, to: ['x'] }, 'err')).msg, /befreundet/);
    const w = [b.wait('invite'), c.wait('invite')]; const r = (await a.ask({ t: 'open', game: 'golf', mode: '3', size: 3, to: [b.id, c.id] }, (m) => m.t === 'room' && m.room)).room; await Promise.all(w); await sync();
    assert.deepEqual([inv(b), inv(c), inv(d)], [1, 1, 0]); assert.equal(d.last('invite'), undefined); assert.equal(d.last('lobby').rooms.length, 0); assert.equal(r.max, 3);
    assert.match((await d.ask({ t: 'join', id: r.id }, 'err')).msg, /reserviert/); assert.match((await a.ask({ t: 'invite', uid: d.id }, 'err')).msg, /vergeben/);
    b.send({ t: 'uninvite', uid: c.id }); await sync(); assert.equal(inv(c), 1, 'nur der Wirt nimmt zurück');
    c.send({ t: 'decline', id: r.id }); await a.wait('ok'); const wd = d.wait('invite'); a.send({ t: 'invite', uid: d.id }); await wd; a.send({ t: 'uninvite', uid: d.id }); await sync(); assert.equal(inv(d), 0); a.send({ t: 'invite', uid: d.id }); await sync(); assert.equal(inv(d), 1);
    for (const x of [b, d]) await x.ask({ t: 'join', id: r.id }, (m) => m.t === 'room' && m.room); assert.equal(a.last('game'), undefined);
    const g = [a, b, d].map((x) => x.wait('game')); for (const x of [a, b, d]) x.send({ t: 'ready', on: true }); assert.equal((await Promise.all(g))[0].snap.balls.length, 3, 'startet von allein, sobald alle da und bereit sind');
    for (const x of l) x.ws.close();
  } finally { app.close(); }
});
