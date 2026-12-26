// Kassenlogik, von Server- und Artefakt-Version genutzt. Geld immer in ganzen Cent.
// Pott aufteilen: Rest-Cent gehen an die ersten Gewinner.
export function potDeltas(uids, winners, stake) {
  const pot = stake * uids.length, d = {};
  for (const u of uids) d[u] = -stake;
  winners.forEach((u, i) => { d[u] += Math.floor(pot / winners.length) + (i < pot % winners.length ? 1 : 0); });
  return d;
}
// Wer schickt wem wie viel? Möglichst wenige Zahlungen; schon gemeldete zählen mit.
export function planOf(balances, pending) {
  const b = { ...balances };
  for (const p of pending) { b[p.from] = (b[p.from] || 0) + p.cents; b[p.to] = (b[p.to] || 0) - p.cents; }
  const debt = Object.entries(b).filter(([, c]) => c < 0).map(([u, c]) => [u, -c]);
  const cred = Object.entries(b).filter(([, c]) => c > 0);
  const out = [], big = (x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1);
  while (debt.length && cred.length) {
    debt.sort(big); cred.sort(big);
    const cents = Math.min(debt[0][1], cred[0][1]);
    out.push({ from: debt[0][0], to: cred[0][0], cents });
    debt[0][1] -= cents; cred[0][1] -= cents;
    if (!debt[0][1]) debt.shift();
    if (!cred[0][1]) cred.shift();
  }
  return out;
}
export const euroText = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
export function cleanPaypal(v) {
  const s = String(v ?? '').trim().replace(/^(https?:\/\/)?(www\.)?paypal\.(me|com\/paypalme)\//i, '').replace(/[/?].*$/, '').replace(/^@/, '');
  if (s && !/^[A-Za-z0-9]{1,20}$/.test(s)) throw 'Der PayPal.Me-Name hat nur Buchstaben und Ziffern (höchstens 20)';
  return s;
}
