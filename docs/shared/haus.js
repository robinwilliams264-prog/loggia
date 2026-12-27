// Wiehberg: Straßen kaufen, Farben sammeln, bauen, tauschen. Regeln nach Platos "Bankroll".
export const SALARY = 200, BAIL = 150, FLOOR = -500, BONUS = 100, PUBLIC_RENT = 50, CARD_AT = 7, JAIL_AT = 14, SWAP_AT = 21, N = 28, START_CASH = 1000;
export const HOP = 170, DIE_MS = 900;
export const HAUS_MODES = {};
for (const g of [3000, 5000, 7000]) for (const r of [30, 50, 0]) HAUS_MODES[`${g}-${r || 'offen'}`] = { goal: g, rounds: r, label: `${g / 1000}.000 $, ${r ? r + ' Runden' : 'ohne Rundenlimit'}`, info: `Wer zuerst ${g / 1000}.000 $ Vermögen hat, gewinnt.${r ? ` Nach ${r} Runden zählt, wer am meisten hat.` : ''}` };
export const HAUS_GROUPS = [['Ziel', { 3000: '3.000 $', 5000: '5.000 $', 7000: '7.000 $' }], ['Runden', { 30: '30', 50: '50', offen: 'ohne Limit' }]];
// Aufbau wie bei Monopoly: Los unten links, im Uhrzeigersinn, je Seite zwei ganze Farben mit einem Stadtwerk dazwischen, nach und nach teurer.
// Ecken: Los unten links, Ereignis oben links, Knast oben rechts, Traden unten rechts.
export const GROUP_COLORS = ['#8d5a2b', '#48abea', '#b23c80', '#ee8a24', '#f4502f', '#dfa70a', '#139071', '#6a3db4'];
// Viertel und Orte in und um Hannover, von günstig nach teuer, ganz oben die Wiehbergstraße: [Name, Preis, Aufschrift auf dem Feld]
const G = [
  [['Laatzen', 60, 'Laatzen'], ['Mühlenberg', 60, 'Mühlen-|berg']],
  [['Garbsen', 100, 'Garbsen'], ['Sahlkamp', 100, 'Sahl-|kamp'], ['Vahrenheide', 120, 'Vahren-|heide']],
  [['Stöcken', 140, 'Stöcken'], ['Hainholz', 140, 'Hain-|holz'], ['Ricklingen', 160, 'Rick-|lingen']],
  [['Limmer', 180, 'Limmer'], ['Linden', 200, 'Linden']],
  [['Nordstadt', 220, 'Nord-|stadt'], ['Döhren', 220, 'Döhren'], ['Südstadt', 240, 'Süd-|stadt']],
  [['List', 260, 'List'], ['Oststadt', 280, 'Ost-|stadt']],
  [['Kirchrode', 300, 'Kirch-|rode'], ['Waldhausen', 300, 'Wald-|hausen'], ['Isernhagen', 320, 'Isern-|hagen']],
  [['Zooviertel', 350, 'Zoo-|viertel'], ['Wiehbergstraße', 400, 'Wiehberg-|straße']],
];
export const PUB = 8; // Gruppe der Stadtwerke
const pub = [['Hauptbahnhof', 'zug', 'Haupt-|bahnhof'], ['Lindener Hafen', 'schiff', 'Lindener|Hafen'], ['Heizkraftwerk', 'strom', 'Heiz-|kraftwerk'], ['Flughafen', 'flug', 'Flug-|hafen']], corner = [{ t: 'start', name: 'Los' }, { t: 'karte', name: 'Ereignis' }, { t: 'knast', name: 'Knast' }, { t: 'tausch', name: 'Traden' }];
const street = (g, s) => G[g].map(([name, price, feld, kurz = name]) => ({ t: 'stadt', name, kurz, feld: feld.split('|'), price, g, house: 50 * (s + 1) }));
export const BOARD = [0, 1, 2, 3].flatMap((s) => [corner[s], ...street(2 * s, s), { t: 'amt', name: pub[s][0], kurz: pub[s][0], feld: pub[s][2].split('|'), icon: pub[s][1], price: 200, g: PUB }, ...street(2 * s + 1, s)]);
export const groupOf = (g) => BOARD.map((f, i) => (f.g === g ? i : -1)).filter((i) => i >= 0);
const GROUPS = Array.from({ length: 9 }, (_, g) => groupOf(g));
export const usd = (n) => (n < 0 ? '−' : '') + Math.abs(n).toString().replace(/\B(?=(\d{3})+$)/g, '.') + ' $';

export const hasSet = (S, i) => { const f = BOARD[i], o = S.own[i]; return f.t === 'stadt' && o >= 0 && GROUPS[f.g].every((k) => S.own[k] === o); };
const FACT = [0.2, 1, 1.8, 2.6]; // Miete im Verhältnis zum Preis, ohne bis drei Häuser
export function rentAt(i, houses, set, publics = 1) { const f = BOARD[i]; return f.t === 'amt' ? PUBLIC_RENT * publics : Math.round((f.price * FACT[houses] * (set && !houses ? 2 : 1)) / 10) * 10; }
export const rent = (S, i) => rentAt(i, S.h[i], hasSet(S, i), GROUPS[PUB].filter((k) => S.own[k] === S.own[i]).length);
export const worth = (i, h) => BOARD[i].price + h * (BOARD[i].house || 0);
export const net = (S, p) => S.cash[p] + S.own.reduce((a, o, i) => a + (o === p ? worth(i, S.h[i]) : 0), 0);
export const canBuild = (S, p, i) => BOARD[i]?.t === 'stadt' && S.own[i] === p && hasSet(S, i) && S.h[i] < 3 && S.cash[p] >= BOARD[i].house;
// Verkauft wird erst ein Haus, dann das Grundstück: immer 80 % vom Kaufpreis. Ein Grundstück geht nur weg, wenn in der Farbe nichts steht.
export function sellPrice(S, p, i) { if (S.own[i] !== p) return 0; if (S.h[i]) return BOARD[i].house * 0.8; return BOARD[i].t === 'stadt' && GROUPS[BOARD[i].g].some((k) => S.h[k]) ? 0 : BOARD[i].price * 0.8; }
export const canSwap = (S, i) => S.own[i] >= 0 && (BOARD[i].t === 'amt' || !GROUPS[BOARD[i].g].some((k) => S.h[k]));
const at = (name) => BOARD.findIndex((f) => f.name === name);
export const CARDS = [ // Geld bekommen, Geld zahlen, irgendwo hinspringen
  ['Lottogewinn', 'Du bekommst 200 $', { cash: 200 }], ['Erbschaft', 'Du erbst 100 $', { cash: 100 }], ['Steuer zurück', 'Das Finanzamt zahlt dir 150 $', { cash: 150 }],
  ['Geburtstag', 'Jeder schenkt dir 50 $', { each: 50 }], ['Zinsen', 'Die Bank zahlt dir 50 $', { cash: 50 }],
  ['Strafzettel', 'Du zahlst 50 $', { cash: -50 }], ['Arztrechnung', 'Du zahlst 100 $', { cash: -100 }], ['Runde ausgeben', 'Du zahlst jedem 50 $', { each: -50 }],
  ['Steuerprüfung', 'Du zahlst 10 % von deinem Geld', { tax: 0.1 }], ['Reparaturen', 'Du zahlst 40 $ pro Haus', { repair: 40 }],
  ['Vor auf Los', 'Kassiere dort 200 $', { to: 0 }], ['Ab in den Knast', 'Geh direkt dorthin, ohne Geld von Los', { jail: true }], ['Ab zum Bahnhof', 'Kommst du über Los, kassierst du 200 $', { to: at('Hauptbahnhof') }],
  ['Wiehbergstraße', 'Rücke direkt dorthin vor', { to: at('Wiehbergstraße') }], ['3 Felder vor', 'Rücke 3 Felder vor', { step: 3 }], ['3 Felder zurück', 'Geh 3 Felder zurück', { step: -3 }],
  ['Traden', 'Rücke vor zum Traden', { to: SWAP_AT }], ['Schnäppchen', 'Rücke vor zum nächsten freien Feld', { free: true }],
];
// Wie viel ein Besitz für einen Spieler wert ist: fast volle Farben zählen mehr.
export function score(S, p) {
  let v = 0;
  GROUPS.forEach((l, g) => { const m = l.filter((i) => S.own[i] === p), sum = m.reduce((a, i) => a + BOARD[i].price, 0); if (g === PUB) v += m.length * (200 + 40 * m.length); else v += sum * (m.length === l.length ? 2.4 : m.length > 1 ? 1.25 : 1); });
  return v;
}
const swapped = (S, a, b) => { const own = [...S.own]; [own[a], own[b]] = [own[b], own[a]]; return { ...S, own }; };
export const gain = (S, p, a, b) => score(swapped(S, a, b), p) - score(S, p) + BONUS;
export const mine = (S, p) => S.own.map((o, i) => (o === p ? i : -1)).filter((i) => i >= 0);
export const bot = {
  buy: (S, p, i) => { const f = BOARD[i], c = S.cash[p] - f.price; return c >= 120 || (c >= 0 && GROUPS[f.g].filter((k) => S.own[k] === p).length > 0) || (c >= 0 && f.t === 'stadt' && GROUPS[f.g].filter((k) => S.own[k] >= 0 && S.own[k] === S.own[GROUPS[f.g].find((q) => S.own[q] >= 0)]).length === GROUPS[f.g].length - 1); },
  build: (S, p) => { const l = mine(S, p).filter((i) => canBuild(S, p, i) && S.cash[p] - BOARD[i].house >= 180).sort((a, b) => S.h[a] - S.h[b] || BOARD[b].price - BOARD[a].price); return l.length ? l[0] : -1; },
  offer: (S, p) => { let b = -1, bg = 60; for (const a of mine(S, p)) if (canSwap(S, a)) S.own.forEach((o, i) => { if (o >= 0 && o !== p && canSwap(S, i)) { const g = gain(S, p, a, i), q = gain(S, o, i, a); if (q > 40 && g > bg) { bg = g; b = a; } } }); return b; },
  bid: (S, p, a) => { let b = -1, bg = 40; for (const i of mine(S, p)) if (canSwap(S, i)) { const g = gain(S, p, i, a), q = gain(S, S.own[a], a, i); if (g > 40 && q > 0 && g > bg) { bg = g; b = i; } } return b; },
  pick: (S, p, a, bids) => { let b = -1, bg = 30; bids.forEach((i, o) => { if (i >= 0) { const g = gain(S, p, a, i); if (g > bg) { bg = g; b = o; } } }); return b; },
  sell: (S, p) => mine(S, p).filter((i) => sellPrice(S, p, i) > 0).sort((a, b) => sellPrice(S, p, a) - sellPrice(S, p, b)).find((i, k, l) => S.cash[p] + sellPrice(S, p, i) >= FLOOR || k === l.length - 1) ?? -1,
};
// Dauer der Anzeige je Ereignis; der Server wartet so lange, bevor der nächste Zug zählt
export const evMs = (d) => ({ roll: DIE_MS + Math.abs(d.steps || 0) * HOP + 250, move: Math.min(12, Math.abs(d.steps || 0)) * HOP + 250, rent: 1100, card: 1900, cash: 800, buy: 700, build: 500, sell: 450, jail: 1000, deal: 1400, out: 1300 }[d.k] || 0);
