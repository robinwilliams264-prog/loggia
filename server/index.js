import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';
import { createApp } from './app.js';
import { openCloud } from './cloud.js';

const file = path.join(process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), 'loggia.json');

let cloud = null;
const dbUrl = (process.env.DATABASE_URL || '').match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0]; // auch wenn der ganze psql-Befehl hineinkopiert wurde
if (process.env.DATABASE_URL?.trim() && !dbUrl) { console.error('DATABASE_URL muss mit postgresql:// anfangen.'); process.exit(1); }
if (dbUrl) {
  try { cloud = await openCloud(dbUrl); } catch (e) { console.error('Die Datenbank ist nicht erreichbar. Stimmt DATABASE_URL?', e.code || e.message); process.exit(1); } // nie mit leerem Stand starten
}

if (process.argv[2] === 'neue-pin') { // node server/index.js neue-pin <Name> <PIN>  (Server vorher stoppen)
  const db = new Store(file, cloud), u = db.byName(process.argv[3] || ''), pin = process.argv[4] || '';
  if (!u || pin.length < 4) { console.error('Aufruf: node server/index.js neue-pin <Name> <PIN mit mind. 4 Zeichen>'); process.exit(1); }
  db.setPin(u, pin); u.tokens = []; db.save(); await cloud?.close();
  console.log(`Neue PIN für ${u.name} gespeichert.`);
  process.exit(0);
}

const cents = (v, d) => (v && Number.isFinite(+v) ? Math.round(+v * 100) : d);
const app = createApp({ file, cloud, temp: !!process.env.RENDER && !cloud && !process.env.DATA_DIR, code: process.env.INVITE_CODE, maxStake: cents(process.env.MAX_STAKE_EUR, 2000), maxDebt: cents(process.env.MAX_DEBT_EUR, 5000) });
const port = +(process.env.PORT || 3000);
app.server.listen(port, () => {
  console.log(`\n  Loggia läuft\n  Dieser Rechner:  http://localhost:${port}`);
  for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`  Im selben WLAN:  http://${l.address}:${port}`);
  console.log(`  Speicher:        ${cloud ? 'Datenbank' : file}`);
  console.log(`  Einladungscode:  ${app.db.d.code}\n`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { app.close(); await Promise.race([cloud?.close(), new Promise((r) => setTimeout(r, 20000))]).catch(() => {}); process.exit(0); });
