import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';
import { createApp } from './app.js';

const file = path.join(process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), 'loggia.json');

if (process.argv[2] === 'neue-pin') { // node server/index.js neue-pin <Name> <PIN>  (Server vorher stoppen)
  const db = new Store(file), u = db.byName(process.argv[3] || ''), pin = process.argv[4] || '';
  if (!u || pin.length < 4) { console.error('Aufruf: node server/index.js neue-pin <Name> <PIN mit mind. 4 Zeichen>'); process.exit(1); }
  db.setPin(u, pin); u.tokens = []; db.save();
  console.log(`Neue PIN für ${u.name} gespeichert.`);
  process.exit(0);
}

const cents = (v, d) => (v && Number.isFinite(+v) ? Math.round(+v * 100) : d);
const app = createApp({ file, code: process.env.INVITE_CODE, maxStake: cents(process.env.MAX_STAKE_EUR, 2000), maxDebt: cents(process.env.MAX_DEBT_EUR, 5000) });
const port = +(process.env.PORT || 3000);
app.server.listen(port, () => {
  console.log(`\n  Loggia läuft\n  Dieser Rechner:  http://localhost:${port}`);
  for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`  Im selben WLAN:  http://${l.address}:${port}`);
  console.log(`  Einladungscode:  ${app.db.d.code}\n`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { app.close(); process.exit(0); });
