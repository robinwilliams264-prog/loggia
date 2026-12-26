// Braucht eine leere Postgres-Datenbank in TEST_DATABASE_URL, sonst wird der Test übersprungen.
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import WebSocket from 'ws';
import { openCloud } from '../server/cloud.js';
import { createApp } from '../server/app.js';
const url = process.env.TEST_DATABASE_URL;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { const cloud = await openCloud(url, { delay: 20, retry: 50 }), app = createApp({ cloud, code: 'hof' }); await new Promise((r) => app.server.listen(0, r)); return { cloud, app, port: app.server.address().port }; }
const talk = (port, m, t) => new Promise((ok, no) => { const ws = new WebSocket(`ws://localhost:${port}/ws`); ws.on('open', () => ws.send(JSON.stringify(m))); ws.on('message', (d) => { const x = JSON.parse(d); if (x.t === t) ok({ ws, x }); }); ws.on('close', () => no(new Error('getrennt'))); ws.on('error', no); setTimeout(() => no(new Error('Zeit')), 5000).unref(); });
const reg = (name) => ({ t: 'register', name, pin: '1234', code: 'hof', adult: true });

test('Datenbank: Neustart behält alles, Trennung heilt, zwei Server überschreiben sich nicht', { skip: !url }, async () => {
  const db = new pg.Client(url); await db.connect(); await db.query('drop table if exists loggia');
  const one = await up(); const { ws } = await talk(one.port, reg('Anna'), 'authed');
  ws.send(JSON.stringify({ t: 'chat', text: 'a\u0000b \ud800 ä' })); await nap(150);
  await db.query("select pg_terminate_backend(pid) from pg_stat_activity where pid <> pg_backend_pid() and datname = current_database()"); // Leitung weg
  const u = Object.values(one.app.db.d.users)[0]; one.app.db.book({ type: 'match', deltas: { [u.id]: 200, x: -200 } }); one.app.db.save();
  await one.cloud.close(); one.app.close();
  const two = await up(); assert.equal(two.app.db.balance(u.id), 200); assert.equal(two.app.db.d.chat.length, 1);
  await talk(two.port, { t: 'login', name: 'Anna', pin: '1234' }, 'authed');
  // Update: neuer Server startet, der alte schreibt noch, dann kommt der erste Besucher auf den neuen
  const neu = await up(); await talk(two.port, reg('Bert'), 'authed'); await nap(150); await two.cloud.close(); two.app.close();
  await talk(neu.port, { t: 'auth', token: 'x' }, 'noauth').catch(() => {}); await nap(300);
  await talk(neu.port, { t: 'login', name: 'Bert', pin: '1234' }, 'authed');
  // Beide schreiben zugleich: der Verlierer übernimmt den Stand, statt ihn zu überschreiben
  const alt = await up(); await alt.cloud.check(); await talk(neu.port, reg('Cleo'), 'authed'); await nap(100); alt.app.db.addUser({ name: 'Weg', pin: '1234' }); await nap(200);
  assert.ok(alt.app.db.byName('Cleo')); assert.ok(!alt.app.db.byName('Weg'));
  await alt.cloud.close(); alt.app.close(); await neu.cloud.close(); neu.app.close();
  const row = JSON.parse((await db.query('select data from loggia')).rows[0].data); assert.deepEqual(Object.values(row.users).map((q) => q.name), ['Anna', 'Bert', 'Cleo']); await db.end();
});
