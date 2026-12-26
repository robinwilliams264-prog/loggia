// Dauerhafter Speicher in einer Postgres-Datenbank (z. B. Neon): der ganze Stand liegt in einer Zeile.
// rev verhindert, dass zwei Server sich gegenseitig überschreiben, etwa während eines Updates.
import pg from 'pg';
import crypto from 'node:crypto';

export async function openCloud(url, { delay = 200, retry = 1000 } = {}) {
  const pool = new pg.Pool({ connectionString: url, max: 1, idleTimeoutMillis: 5000, connectionTimeoutMillis: 20000, query_timeout: 20000 });
  pool.on('error', () => {}); // Neon schläft bei Ruhe ein und trennt dann, die nächste Abfrage verbindet neu
  await pool.query('create table if not exists loggia (id int primary key, rev bigint not null, writer text not null, data text not null)');
  const read = async () => { const r = (await pool.query('select rev, writer, data from loggia where id = 1')).rows[0]; return r ? { rev: Number(r.rev), writer: r.writer, data: JSON.parse(r.data) } : null; };
  let row = await read();
  if (!row) { await pool.query("insert into loggia values (1, 0, '', '{}') on conflict do nothing"); row = await read(); }
  let rev = row.rev, get = null, timer = null, busy = null;
  const c = {
    data: row.data, onLost: null,
    save(f) { get = f; timer ??= setTimeout(() => { timer = null; c.flush(); }, delay); },
    // Schreibt alles Offene; bei Netzfehlern so lange neu, bis es klappt.
    flush() { return (busy ??= run().finally(() => { busy = null; })); },
    // Hat inzwischen ein anderer Server geschrieben? Dann dessen Stand übernehmen.
    async check() { if (get || busy) return; const r = await read(); if (r.rev !== rev && !get && !busy) { rev = r.rev; c.onLost?.(r.data); } },
    async close() { clearTimeout(timer); timer = null; await c.flush(); await pool.end(); },
  };
  async function run() {
    while (get) {
      const json = get(), w = crypto.randomUUID(); get = null;
      for (let wait = retry; ; wait = Math.min(15000, wait * 2)) {
        try {
          const ok = (await pool.query('update loggia set data = $1, rev = rev + 1, writer = $2 where id = 1 and rev = $3', [json, w, rev])).rowCount;
          if (ok) { rev++; break; }
          const r = await read(); rev = r.rev;
          if (r.writer !== w) { console.warn('Speicher: anderer Server hat geschrieben, übernehme dessen Stand'); get = null; c.onLost?.(r.data); } // sonst war es der eigene Versuch, dessen Antwort verloren ging
          break;
        } catch (e) { console.warn('Speicher nicht erreichbar, versuche es weiter:', e.code || e.message); await new Promise((r) => setTimeout(r, wait)); }
      }
    }
  }
  return c;
}
