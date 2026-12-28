import { h, cap, capSVG, avatarSVG, COLORS, FELD, euro, euroShort, toast, fx, prefs, setPref, mem } from './ui.js';
import { ARTIFACT, openSocket } from './net.js';
import { META } from './meta.js';
import { FIGS, FIG_KEYS, figOf, logoSVG } from './figs.js';
import { ATTACK, DEFENSE, FORM0, TEAMS, cleanForm } from './shared/kicker.js';
import { trikot } from './games/flaggen.js';
import haus from './games/haus.js'; import ludo from './games/ludo.js'; import reversi from './games/reversi.js'; import becher from './games/becher.js'; import golf from './games/golf.js'; import kicker from './games/kicker.js'; import vier from './games/vier.js';
import bowling from './games/bowling.js'; import korb from './games/korb.js'; import rampe from './games/rampe.js'; import blech from './games/blech.js';
const VIEWS = { golf, kicker, vier, bowling, korb, rampe, blech, reversi, becher, ludo, haus };
const EMOTES = ['👏', '🔥', '😄', '😱', '👍', '🍻'];
const app = document.getElementById('app'), netEl = document.getElementById('net');
const S = { tab: 'hof', me: null, lobby: null, room: null, chat: [], unread: 0, game: null, result: null, token: ARTIFACT || mem.token, wish: null };
const user = (id) => S.lobby?.users.find((u) => u.id === id) || { name: '?', color: 'braun', balance: 0 };
// Level: 10 Punkte je Spiel, 25 je Sieg; jedes Level braucht etwas mehr.
const level = (u) => { const xp = (u.played || 0) * 10 + (u.won || 0) * 25; let l = 1, need = 40; let r = xp; while (r >= need) { r -= need; l++; need += 25; } return { l, r, need }; };
const fig = (u) => figOf(u.fig, u.id || u.uid || u.name), avatar = (color, f, size) => h('span', { class: 'capw', svg: avatarSVG(color, f, size) });
const face = (u, size = 36) => avatar(u.color, fig(u), size);

// Einladungslink: #t=Tisch oder #c=Code
const readHash = () => { const q = new URLSearchParams(location.hash.slice(1)); if (q.get('t')) S.wish = q.get('t'); if (q.get('c')) S.code = q.get('c'); if (q.get('f')) S.fkey = q.get('f'); if (location.hash) history.replaceState(null, '', location.pathname); };
readHash();
addEventListener('hashchange', () => { readHash(); friendWish(); joinWish(); });
function friendWish() { if (S.fkey && S.me) { send({ t: 'flink', key: S.fkey }); S.fkey = null; } }
function joinWish() { if (S.wish && S.me && !S.room) { send({ t: 'join', id: S.wish }); S.wish = null; } }

// ---------- Verbindung ----------
let ws, tries = 0, offset = 0, bestRtt = 1e9, stop = false;
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const now = () => Date.now() + offset;
function connect() {
  ws = openSocket();
  const mine = ws;
  ws.onopen = () => { tries = 0; netEl.hidden = true; clock(); if (S.token) send({ t: 'auth', token: S.token }); else renderAll(); };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); on[m.t]?.(m); };
  ws.onclose = () => { if (stop || ws !== mine) return; netEl.hidden = false; setTimeout(connect, Math.min(5000, 300 * 1.7 ** tries++)); };
}
const clock = () => { bestRtt = 1e9; for (let i = 0; i < 4; i++) setTimeout(ping, i * 150); };
const ping = () => send({ t: 'ping', c: performance.now() });
setInterval(ping, 4000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tries = 0; });

const on = {
  clock,
  pong(m) { const rtt = performance.now() - m.c; if (rtt < bestRtt + 8) { bestRtt = Math.min(bestRtt, rtt); offset = m.s + rtt / 2 - Date.now(); } else bestRtt += 1; },
  noauth() { S.token = null; delete mem.token; S.me = null; renderAll(); },
  authed(m) { S.me = m.me; S.code = m.code; S.limits = m.limits; S.online = m.online !== false; S.key = m.key; S.temp = m.temp; friendWish(); if (m.token) { S.token = m.token; mem.token = m.token; if (S.name) mem.name = S.name; } },
  lobby(m) { const first = !S.lobby; S.lobby = m; if (first) { renderAll(); joinWish(); } else refresh(); S.pick?.(); const d = document.querySelector('dialog[data-inv]'); if (d && !(m.invites || []).some((i) => i.id === d.dataset.inv)) d.close(); }, // zurückgezogen oder Tisch weg
  invite(m) { fx('win', 0.5); if (S.game || S.room) toast(`${user(m.from).name} lädt dich zu ${META[m.room.game].name} ein`); else invited(m); },
  chatlog(m) { S.chat = m.list; },
  chat({ c }) { S.chat = [...S.chat, c].slice(-150); if (S.tab === 'chat' && !S.game && !S.room) appendChat(c); else if (c.uid !== S.me) { S.unread++; badge(); } },
  room(m) {
    const was = S.room?.id; S.room = m.room;
    if (m.room) S.invitee = null;
    if (!m.room && S.game && !S.result && !S.ending) closeGame();
    if (!S.game && !S.ending) if (m.room || was) renderAll();
    if (S.me && S.lobby) joinWish();
  },
  game(m) { S.room = m.room; S.lastMode = m.room.mode; startGame(m); },
  g(m) { S.game?.v.on(m.d); },
  end(m) {
    S.ending = true;
    const g = S.game; g?.timer(0);
    setTimeout(() => { S.ending = false; if (S.game === g && g) showResult(m); }, m.game === 'vier' ? 1700 : 900);
  },
  away(m) { if (S.game) { S.game.away = { uid: m.uid, until: m.until }; } },
  back() { if (S.game) S.game.away = null; },
  emote(m) { if (S.game) S.game.say(m.uid, EMOTES[m.e]); },
  err(m) { toast(m.msg, true); const b = document.querySelector('form button[disabled]'); if (b) b.disabled = false; },
  ok(m) { toast(m.msg); },
  replaced() { stop = true; closeGame(); app.replaceChildren(h('main', { class: 'gate' }, h('h1', {}, 'Woanders geöffnet'), h('p', {}, 'Du spielst gerade auf einem anderen Gerät oder in einem anderen Tab.'), h('button', { class: 'pri', onclick: () => location.reload() }, 'Hier weiterspielen'))); },
};

// ---------- Anmeldung ----------
let mode = null;
function gate() {
  if (ARTIFACT) mode = 'register';
  mode ??= !mem.name && (S.code || !installed) ? 'register' : 'login'; // wer hier schon ein Konto hatte, meldet sich nur an
  const reg = mode === 'register', colors = Object.keys(COLORS); let color = colors[Math.floor(Math.random() * colors.length)], who = FIG_KEYS[Math.floor(Math.random() * FIG_KEYS.length)];
  const f = h('form', { onsubmit: (e) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f)); S.name = d.name; e.submitter && (e.submitter.disabled = true);
    send(reg ? { t: 'register', ...d, color, fig: who, adult: d.adult === 'on' } : { t: 'login', ...d });
  } },
  field('Name', { name: 'name', required: true, minlength: 2, maxlength: 16, autocomplete: 'username', value: S.name || mem.name || '' }),
  !ARTIFACT && field('PIN', { name: 'pin', type: 'password', required: true, minlength: 4, maxlength: 64, autocomplete: reg ? 'new-password' : 'current-password' }, reg ? 'Mindestens 4 Zeichen. Merk sie dir: Mit Name und PIN kommst du immer wieder in dein Konto.' : null),
  reg && !ARTIFACT && field('Einladungscode', { name: 'code', required: true, autocomplete: 'off', autocapitalize: 'none', value: S.code || '' }, 'Steht im Einladungslink deiner Freunde.'),
  reg && charPick(who, color, (f, c) => { who = f; color = c; }),
  reg && h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'adult', required: true }), h('span', {}, 'Ich bin mindestens 18')),
  h('button', { class: 'pri' }, reg ? 'Mitspielen' : 'Anmelden'));
  return h('main', { class: 'gate' }, h('div', { class: 'logo', svg: logoSVG(112) }), h('h1', {}, 'Loggia'), h('p', {}, 'Minispiele unter Freunden, jeder am eigenen Handy.'), f,
    !ARTIFACT && h('button', { class: 'link', onclick: () => { mode = reg ? 'login' : 'register'; renderAll(); } }, reg ? 'Ich habe schon ein Konto' : 'Neu hier? Konto anlegen'));
}
const field = (label, attrs, hint) => h('label', { class: 'field' }, h('span', {}, label), h('input', attrs), hint && h('small', {}, hint));
// Charakter und Farbe wählen, oben die große Vorschau
function charPick(cur, col, set) {
  const big = h('div', { class: 'cbig' }), nm = h('b', {}), pick = (box, el) => { for (const b of box.children) b.setAttribute('aria-checked', String(b === el)); };
  const show = () => { big.replaceChildren(avatar(col, cur, 128)); nm.textContent = FIGS[cur][0]; set(cur, col); };
  const figs = h('div', { class: 'cgrid', role: 'radiogroup', 'aria-label': 'Dein Charakter' }, FIG_KEYS.map((k) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), 'aria-label': FIGS[k][0], svg: avatarSVG('#d9cde6', k, 60), onclick: (e) => { cur = k; pick(figs, e.currentTarget); show(); fx('sink'); } }, h('small', {}, FIGS[k][0]))));
  const cols = h('div', { class: 'colors', role: 'radiogroup', 'aria-label': 'Deine Farbe' }, Object.keys(COLORS).map((c) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(c === col), 'aria-label': c, style: `--k:${COLORS[c]}`, onclick: (e) => { col = c; pick(cols, e.currentTarget); show(); fx('tap'); } })));
  show(); return h('div', { class: 'field chars' }, h('span', {}, 'Dein Charakter'), h('div', { class: 'cprev' }, big, nm, cols), figs);
}

// ---------- Rahmen ----------
function renderAll() {
  if (stop || S.game) return;
  document.querySelector('dialog')?.close();
  if (!S.me || !S.lobby) { app.replaceChildren(S.token ? h('main', { class: 'gate' }, h('div', { class: 'logo puls', svg: logoSVG(112) })) : gate()); return; }
  if (S.room) { app.replaceChildren(roomView()); return; }
  const me = user(S.me);
  app.replaceChildren(
    h('header', { class: 'top' }, h('div', { class: 'brand' }, h('span', { class: 'zeichen', svg: logoSVG(38) }), h('b', {}, 'Loggia')),
      h('button', { class: 'bal', id: 'bal', 'aria-label': 'Zur Kasse', onclick: () => go('kasse') }, balText(me.balance))),
    h('main', { id: 'main', class: 'tab-' + S.tab }, tabs[S.tab]()),
    h('nav', {}, Object.entries(NAV).filter(([k]) => !ARTIFACT || k !== 'freunde').map(([k, [l, d]]) => h('button', { 'aria-current': S.tab === k ? 'page' : null, 'data-tab': k, onclick: () => go(k) }, h('span', { svg: ic(d) }), h('small', {}, l)))));
  badge(); if (S.tab === 'chat') scrollChat();
}
const balText = (b) => (b === 0 ? 'Quitt' : euro(b, true));
const go = (t) => { S.tab = t; if (t === 'chat') S.unread = 0; fx('tap'); renderAll(); };
function badge() {
  app.querySelector('[data-tab=freunde]')?.toggleAttribute('data-dot', S.lobby.wants.some((w) => w.to === S.me));
  const c = app.querySelector('[data-tab=chat]'), k = app.querySelector('[data-tab=kasse]');
  if (c) c.toggleAttribute('data-dot', S.unread > 0);
  if (k) k.toggleAttribute('data-dot', S.lobby.pending.some((p) => p.to === S.me) || S.lobby.plan.some((p) => p.from === S.me && S.lobby.asks.includes(p.to)));
}
function refresh() {
  if (S.game || S.room) { if (S.result) S.result.update?.(); if (S.room && !S.game) document.getElementById('inv')?.replaceWith(inviteBox()); return; }
  const b = document.getElementById('bal'); if (b) b.textContent = balText(user(S.me).balance);
  if (S.tab === 'hof' || S.tab === 'kasse' || S.tab === 'freunde') { const foc = document.activeElement === addInp; const m = document.getElementById('main'); if (m) { const y = m.scrollTop, cx = m.querySelector('.chipsel')?.scrollLeft || 0; m.replaceChildren(...[tabs[S.tab]()].flat()); m.scrollTop = y; const q = m.querySelector('.chipsel'); if (q) q.scrollLeft = cx; if (foc) addInp.focus(); } }
  badge();
}
const tabs = { hof, freunde, chat: chatTab, kasse, profil };

// ---------- Startseite ----------
const KAT = { alle: ['Alle', '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>'],
  sport: ['Sport', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c4 3.6 4 9.2 0 12.8M18.4 5.6c-4 3.6-4 9.2 0 12.8"/>'], arcade: ['Arcade', '<path d="M7 7h10a5 5 0 0 1 4.8 6.2l-.8 3a2.6 2.6 0 0 1-4.6.8L15 15H9l-1.4 2a2.6 2.6 0 0 1-4.6-.8l-.8-3A5 5 0 0 1 7 7zM8 9.5v3M6.5 11h3M16 11h.01"/>'], brett: ['Brett', '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/>'] };
const NAV = { hof: ['Spiele', KAT.arcade[1]], freunde: ['Freunde', '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 19.5c.6-4 3.2-6 6.5-6s5.9 2 6.5 6M15.5 4.8a3.6 3.6 0 0 1 0 6.4M18 14.2c2 .8 3.2 2.6 3.5 5.3"/>'], chat: ['Chat', '<path d="M5 4h14a2.5 2.5 0 0 1 2.5 2.500v8A2.5 2.5 0 0 1 19 17h-7l-5 4v-4H5a2.5 2.5 0 0 1-2.5-2.500v-8A2.5 2.5 0 0 1 5 4zM7.5 9h9M7.5 12.500h5"/>'],
  kasse: ['Kasse', '<path d="M4 7.500h14.500A2.5 2.5 0 0 1 21 10v7.500a2.5 2.5 0 0 1-2.5 2.500h-13A2.5 2.5 0 0 1 3 17.500V6.500A2.5 2.5 0 0 1 5.5 4H17M16.5 13.800h.01"/>'], profil: ['Profil', '<circle cx="12" cy="8" r="4.2"/><path d="M4 20.500c.8-4.6 3.9-7 8-7s7.2 2.4 8 7"/>'] };
const ic = (d, z = 24) => `<svg viewBox="0 0 24 24" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const favs = () => (mem.favs || '').split(',').filter((k) => META[k]);
function games() {
  const key = KAT[S.kat] ? S.kat : 'alle', f = favs(), l = Object.entries(META).filter(([, m]) => key === 'alle' || m.kat === key).sort(([a], [b]) => f.includes(b) - f.includes(a));
  return h('section', { class: 'games' }, h('div', { class: 'chipsel kats', role: 'group', 'aria-label': 'Kategorie' }, Object.entries(KAT).map(([k, [n, d]]) => h('button', { 'aria-pressed': String(k === key), onclick: () => { S.kat = k; fx('tap'); refresh(); } }, h('span', { svg: ic(d, 18) }), n))),
    h('div', { class: 'grid' }, l.map(([k, m], i) => { const on = f.includes(k);
      return h('div', { class: 'cell' + (i === 0 && l.length % 2 ? ' breit' : '') }, h('button', { class: 'tile', style: `background:${m.bg};color:#fff`, onclick: () => sheet(k) }, h('span', { class: 'art', svg: m.art }), h('span', { class: 'lab' }, h('b', {}, m.name), h('small', {}, `${m.players} Spieler`))),
        h('button', { class: 'herz', 'aria-pressed': String(on), 'aria-label': `${m.name} als Favorit`, onclick: () => { mem.favs = (on ? f.filter((x) => x !== k) : [...f, k]).join(); fx(on ? 'tap' : 'sink'); refresh(); } }, h('span', { svg: ic('<path d="M12 20.300S3.5 15.2 3.5 9.200A4.7 4.7 0 0 1 12 6.500a4.7 4.7 0 0 1 8.5 2.700c0 6-8.5 11.1-8.5 11.100z"/>', 18) }))); })));
}
// Werte je Spiel wie auf Platos Profilseite: Level, Balken, gespielt und gewonnen
const inGame = (u, k) => { const won = u.g?.[k] || 0; return { won, played: Math.max(won, u.p?.[k] || 0) }; };
const stats = (u) => { const l = Object.entries(META).map(([k, m]) => ({ m, ...inGame(u, k) })).filter((q) => q.played).sort((a, b) => b.played - a.played);
  return h('section', {}, h('h2', {}, 'Statistik'), l.length ? h('ul', { class: 'list stats' }, l.map(({ m, won, played }) => { const v = level({ won, played }); return h('li', {}, h('span', { class: 'sart', style: `background:${m.bg}` }, h('span', { svg: m.art }), h('em', {}, v.l)), h('div', { class: 'grow' }, h('div', { class: 'zeile' }, h('b', {}, m.name), h('span', {}, `Level ${v.l}`)), h('div', { class: 'bar' }, h('i', { style: `width:${(v.r / v.need) * 100}%` })), h('small', {}, `${played} gespielt, ${won} gewonnen`))); })) : h('p', { class: 'mut' }, 'Noch kein Spiel gegen andere gespielt.')); };
const banner = (u, size = 104) => h('div', { class: 'banner' }, h('div', { class: 'scene', svg: HERO }), h('div', { class: 'bface' }, face(u, size)), h('h1', {}, u.name), h('p', { class: 'mut' }, FIGS[fig(u)][0]),
  h('div', { class: 'zahlen' }, [['Level', level(u).l], ['Gespielt', u.played || 0], ['Siege', u.won || 0]].map(([n, v]) => h('div', {}, h('b', {}, v), h('small', {}, n)))));
function profilOf(id) {
  if (id === S.me) { go('profil'); return; }
  const u = user(id); if (!u.id) return; fx('tap');
  const d = h('dialog', { class: 'sheet pblatt', onclick: (e) => { if (e.target === d) d.close(); }, onclose: () => d.remove() }, h('div', { class: 'in' }, banner(u), stats(u),
    !ARTIFACT && (u.friend ? h('button', { class: 'pri', onclick: () => { d.close(); S.invitee = u.id; go('hof'); } }, `${u.name} einladen`) : !S.lobby.wants.some((w) => w.from === S.me && w.to === u.id) && h('button', { class: 'pri', onclick: () => { d.close(); send({ t: 'fadd', uid: u.id }); } }, 'Als Freund adden')), h('button', { class: 'link', onclick: () => d.close() }, 'Schließen')));
  document.body.append(d); d.showModal();
}
const HERO = `<svg viewBox="0 0 400 210" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2a6b"/><stop offset=".5" stop-color="#c2527a"/><stop offset=".8" stop-color="#ff9d5c"/><stop offset="1" stop-color="#ffd27a"/></linearGradient><linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3160"/><stop offset="1" stop-color="#2a1f3d"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="210" fill="url(#sky)"/><circle cx="205" cy="128" r="30" fill="#ffe3a0"/><circle cx="205" cy="128" r="70" fill="url(#glow)" opacity=".7"/>
<path d="M0 160h18v-22h20v14h16v-34l12-12 12 12v30h26v-18h24v24h30v-12h12v-26h18v40h30v-20h22v-16h14v30h24v-24h26v12h20v-22h14v-10l10-12 10 12v40h28v60H0z" fill="#5b2f5e"/><g fill="#ffd27a">${[[24, 146], [60, 126], [70, 140], [112, 148], [170, 140], [180, 150], [214, 152], [246, 142], [300, 144], [330, 150], [356, 130], [364, 146]].map(([x, y]) => `<rect x="${x}" y="${y}" width="4" height="6"/>`).join('')}</g>
<path fill-rule="evenodd" fill="url(#wall)" d="M0 0h400v210H0zM16 190V88a54 54 0 0 1 108 0v102zM146 190V88a54 54 0 0 1 108 0v102zM276 190V88a54 54 0 0 1 108 0v102z"/>
<g fill="none" stroke="#8a5c86" stroke-width="5">${[16, 146, 276].map((x) => `<path d="M${x} 190V88a54 54 0 0 1 108 0v102"/>`).join('')}</g><g stroke="#2a1f3d" stroke-width="3"><path d="M0 160h400" stroke-width="5"/>${Array.from({ length: 34 }, (_, i) => `<path d="M${i * 12 + 4} 160v34"/>`).join('')}</g><path d="M0 189h400v21H0z" fill="#1f1630"/>
<path d="M0 16q66 40 133 14t134 2 133-12" fill="none" stroke="#1f1630" stroke-width="2"/>${[[22, 27], [58, 37], [96, 37], [133, 30], [172, 23], [212, 25], [250, 31], [290, 33], [330, 27], [372, 22]].map(([x, y], i) => `<circle cx="${x}" cy="${y + 5}" r="15" fill="url(#glow)" opacity=".8"/><circle class="bulb" style="animation-delay:${i * 0.3}s" cx="${x}" cy="${y + 5}" r="4.5" fill="#ffdf8a"/>`).join('')}
<g fill="#46a868"><path d="M28 190q-18-30-8-44 8 14 10 28 2-24 14-34 4 18-6 36 12-10 18-8-4 14-18 22z"/><path d="M352 190q-14-22-6-36 8 12 9 22 4-20 14-26 2 16-6 28 10-6 14-4-4 12-14 16z"/></g><path d="M20 186h32l-4 22H24zM344 186h32l-4 22h-24z" fill="#c25c40"/></svg>`;
function rank() {
  const key = S.rank || 'alle', val = (u) => (key === 'alle' ? u.won : u.g?.[key] || 0), l = [...S.lobby.users].sort((a, b) => val(b) - val(a) || b.played - a.played).slice(0, 8);
  return h('section', {}, h('h2', {}, 'Rangliste'), h('div', { class: 'chipsel' }, [['alle', 'Alle'], ...Object.entries(META).map(([k, m]) => [k, m.name])].map(([k, n]) => h('button', { 'aria-pressed': String(k === key), onclick: () => { S.rank = k; fx('tap'); refresh(); } }, n))),
    h('ol', { class: 'list ranks' }, l.map((u, i) => h('li', { onclick: () => profilOf(u.id) }, h('span', { class: 'pl p' + (i + 1) }, i + 1), face(u, 38), h('div', { class: 'grow' }, h('b', {}, u.name), h('small', {}, `Level ${level(u).l}`)), h('b', {}, `${val(u)} ${val(u) === 1 ? 'Sieg' : 'Siege'}`)))));
}
function hof() {
  const invs = S.lobby.invites || [], on = S.lobby.users.filter((u) => u.online && u.id !== S.me);
  const me = user(S.me), lv = level(me), owes = S.lobby.plan.filter((p) => p.to === S.me);
  return h('div', {},
    h('div', { class: 'hero' }, h('div', { class: 'scene', svg: HERO }), h('button', { class: 'me', onclick: () => go('profil') }, h('div', { class: 'ring', style: `--v:${lv.r / lv.need}` }, face(me, 56)), h('div', { class: 'grow' }, h('b', {}, me.name), h('span', {}, `Level ${lv.l}`), h('div', { class: 'bar' }, h('i', { style: `width:${(lv.r / lv.need) * 100}%` })), h('span', {}, `Noch ${lv.need - lv.r} Punkte bis Level ${lv.l + 1}`)))),
    owes.length > 0 && h('button', { class: 'owes', onclick: () => go('kasse') }, h('div', { class: 'faces' }, owes.slice(0, 3).map((p) => face(user(p.from), 34))), h('div', { class: 'grow' }, h('b', {}, 'Schulden dir noch Geld'), h('small', {}, owes.map((p) => `${user(p.from).name} ${euroShort(p.cents)}`).join(', ')))),
    S.temp && h('p', { class: 'warn tempw' }, 'Noch ohne festen Speicher: Konten und Kasse gehen verloren, wenn der Server neu startet.'),
    S.invitee && h('div', { class: 'inviting' }, face(user(S.invitee), 34), h('b', { class: 'grow' }, `Such ein Spiel für dich und ${user(S.invitee).name} aus`), h('button', { class: 'sec sm', onclick: () => { S.invitee = null; refresh(); } }, 'Abbrechen')),
    invs.length > 0 && h('section', {}, h('h2', {}, 'Einladungen'), invs.map((i) => { const r = S.lobby.rooms.find((x) => x.id === i.id); return r && h('div', { class: 'pay' }, face(user(i.from), 40), h('div', { class: 'grow' }, h('b', {}, `${user(i.from).name} lädt dich ein`), h('small', {}, tableText(r)), h('small', {}, mitText(r))), h('button', { class: 'pri sm', onclick: () => send({ t: 'join', id: r.id }) }, 'Annehmen'), h('button', { class: 'sec sm', onclick: () => send({ t: 'decline', id: r.id }) }, 'Nein')); })),
    !ARTIFACT && installCard(),
    games(),
    rank(),
    h('section', {}, h('h2', {}, 'Gerade da'), on.length ? h('div', { class: 'who' }, on.map((u) => h('button', { onclick: () => profilOf(u.id) }, face(u, 46), h('small', {}, u.name)))) : h('p', { class: 'mut' }, 'Noch keiner da.'),
      ARTIFACT ? invite() : h('button', { class: 'sec', onclick: friendLink }, 'Freunde einladen')));
}
const tableText = (r) => { const m = META[r.game]; return `${m.name}, ${m.modes[r.mode].name || m.modes[r.mode].label}, ${r.stake ? euroShort(r.stake) + ' Einsatz' : 'ohne Einsatz'}`; };
const ZU = ['', '', 'zweit', 'dritt', 'viert'], pals = () => S.lobby.users.filter((u) => u.id !== S.me && (ARTIFACT || u.friend)).sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
const mitText = (r) => { const l = [...r.seats, ...r.inv].filter((s) => s.uid !== S.me).map((s) => s.name); return `Zu ${ZU[r.max]} mit ${l.length > 1 ? l.slice(0, -1).join(', ') + ' und ' + l.at(-1) : l[0]}`; };
const friendLink = () => share(`${location.origin}/#c=${encodeURIComponent(S.code)}&f=${S.key}`, 'Komm auf die Loggia, wir spielen!');

// ---------- Freunde ----------
function invited(m) {
  document.querySelector('dialog')?.close();
  const u = user(m.from), d = h('dialog', { class: 'ask', 'data-inv': m.room.id, onclose: () => d.remove() }, h('div', { class: 'mid' }, face(u, 96)), h('h2', {}, `${u.name} lädt dich ein`), h('p', {}, tableText(m.room), h('br'), mitText(m.room)),
    h('button', { class: 'pri', onclick: () => { d.close(); send({ t: 'join', id: m.room.id }); } }, 'Annehmen'), h('button', { class: 'sec', onclick: () => { d.close(); send({ t: 'decline', id: m.room.id }); } }, 'Gerade nicht'));
  document.body.append(d); d.showModal();
}
const addInp = h('input', { placeholder: 'Name', 'aria-label': 'Name deines Freundes', maxlength: 16, autocomplete: 'off', autocapitalize: 'none' });
function freunde() {
  const L = S.lobby, inn = L.wants.filter((w) => w.to === S.me), out = L.wants.filter((w) => w.from === S.me), list = L.users.filter((u) => u.friend).sort((a, b) => b.online - a.online || a.name.localeCompare(b.name));
  return h('div', {},
    inn.length > 0 && h('section', {}, h('h2', {}, 'Wollen dich adden'), inn.map((w) => h('div', { class: 'pay' }, face(user(w.from), 40), h('b', { class: 'grow' }, user(w.from).name), h('button', { class: 'pri sm', onclick: () => send({ t: 'fans', uid: w.from, ok: true }) }, 'Annehmen'), h('button', { class: 'sec sm', onclick: () => send({ t: 'fans', uid: w.from, ok: false }) }, 'Ablehnen')))),
    h('section', {}, h('h2', {}, 'Freund adden'), h('form', { class: 'addf', onsubmit: (e) => { e.preventDefault(); if (addInp.value.trim()) { send({ t: 'fadd', name: addInp.value }); addInp.value = ''; addInp.blur(); } } }, addInp, h('button', { class: 'pri sm' }, 'Adden')),
      h('p', { class: 'mut' }, 'Noch kein Konto? Schick deinen Link. Wer sich darüber anmeldet, ist gleich mit dir befreundet.'), h('button', { class: 'sec', onclick: friendLink }, 'Meinen Link schicken')),
    h('section', {}, h('h2', {}, list.length ? `Deine Freunde (${list.length})` : 'Deine Freunde'), !list.length && h('p', { class: 'mut' }, 'Hier stehen deine Freunde, sobald ihr euch geaddet habt.'), list.map((u) => h('div', { class: 'pay' }, h('button', { class: 'dotted' + (u.online ? ' on' : ''), 'aria-label': `Profil von ${u.name}`, onclick: () => profilOf(u.id) }, face(u, 44)), h('div', { class: 'grow' }, h('b', {}, u.name), h('small', {}, `${u.online ? 'online' : 'nicht da'}, Level ${level(u).l}`)),
      h('button', { class: 'pri sm', onclick: () => { S.invitee = u.id; go('hof'); document.getElementById('main').scrollTop = 0; scrollTo(0, 0); } }, 'Einladen'), sure('Entfernen', () => send({ t: 'fdel', uid: u.id }))))),
    out.length > 0 && h('section', {}, h('h2', {}, 'Wartet auf Antwort'), out.map((w) => h('div', { class: 'pay' }, face(user(w.to), 40), h('b', { class: 'grow' }, user(w.to).name), h('button', { class: 'sec sm', onclick: () => send({ t: 'fdel', uid: w.to }) }, 'Zurückziehen')))));
}
// Am Tisch: Freunde dazuholen und Mitspieler adden
function inviteBox() {
  const r = S.room, sit = (id) => r.seats.some((s) => s.uid === id) || r.inv.some((q) => q.uid === id), fr = pals().filter((u) => !sit(u.id)), neu = ARTIFACT ? [] : r.seats.filter((s) => s.uid !== S.me && !user(s.uid).friend && !S.lobby.wants.some((w) => w.from === S.me && w.to === s.uid)), free = r.max - r.seats.length - r.inv.length;
  return h('div', { id: 'inv' }, neu.map((s) => h('div', { class: 'pay' }, face(s, 36), h('b', { class: 'grow' }, `${s.name} ist noch kein Freund`), h('button', { class: 'sec sm', onclick: () => send({ t: 'fadd', uid: s.uid }) }, 'Adden'))),
    free > 0 && !ARTIFACT && h('button', { class: 'sec', onclick: () => share(`${location.origin}/#t=${r.id}&c=${encodeURIComponent(S.code)}&f=${S.key}`, `${META[r.game].name}${r.stake ? ' um ' + euroShort(r.stake) : ''}? Komm an den Tisch!`) }, 'Link zum Tisch schicken'),
    free > 0 && fr.length > 0 && [h('h3', {}, free === 1 ? 'Noch 1 Platz frei: Wen einladen?' : `Noch ${free} Plätze frei: Wen einladen?`), fr.map((u) => h('div', { class: 'pay' }, h('span', { class: 'dotted' + (u.online ? ' on' : '') }, face(u, 36)), h('div', { class: 'grow' }, h('b', {}, u.name), !u.online && h('small', {}, 'nicht da, sieht es beim Öffnen')), h('button', { class: 'pri sm', onclick: () => { fx('tap'); send({ t: 'invite', uid: u.id }); } }, 'Einladen')))]);
}

// ---------- Als App installieren ----------
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let askInstall = null;
if (!ARTIFACT) addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); askInstall = e; if (S.lobby) refresh(); });
function installCard(force) {
  if (installed || (mem.noInstall && !force)) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios && !askInstall && !/Android/.test(navigator.userAgent)) return null;
  return h('div', { class: 'install' }, h('img', { src: '/loggia-192.png', alt: '', width: 52, height: 52 }), h('div', { class: 'grow' }, h('b', {}, 'Loggia als App'),
    h('small', {}, askInstall ? 'Mit eigenem Symbol auf deinem Handy.' : ios ? 'In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“. Danach in der App mit Name und PIN anmelden.' : 'Im Browser-Menü auf „App installieren“ oder „Zum Startbildschirm“ tippen.')),
    askInstall && h('button', { class: 'pri sm', onclick: async () => { const e = askInstall; askInstall = null; await e.prompt(); refresh(); } }, 'Installieren'), !force && h('button', { class: 'sec sm', onclick: () => { mem.noInstall = 1; refresh(); } }, 'Später'));
}
const invite = () => (S.online ? h('div', {}, h('p', { class: 'mut' }, 'Lade Freunde per E-Mail als Bearbeiter ein. Nur dann können sie mitspielen.'), h('claude-share', {}, h('button', { class: 'sec' }, 'Freunde einladen')))
  : h('p', { class: 'warn' }, 'Du bist nicht online verbunden. Allein üben geht trotzdem.'));
async function share(url, text) {
  try { if (navigator.share) { await navigator.share({ title: 'Loggia', text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link kopiert'); } catch { prompt('Link zum Kopieren:', url); }
}
// Tischfußball: Aufstellung für Angriff und Abwehr, vor dem Spiel gewählt und dann fest
const form = () => { const f = cleanForm((mem.form || '').split(',')) || FORM0; return [f[0], f[1], f[2] || 'de']; };
function formCard() {
  const pitch = (f, atk) => `<svg viewBox="0 0 100 82" aria-hidden="true"><rect x="1" y="1" width="98" height="80" rx="7" fill="#2f8f55"/><path d="M1 21h98M1 61h98" stroke="#fff" stroke-width="20" opacity=".07"/><g fill="none" stroke="#fff" stroke-width="1.6" opacity=".8"><path d="M4 6h92M30 81V60h40v21"/><path d="M36 6a14 14 0 0 0 28 0"/></g><path d="M34 80h32" stroke="#fff" stroke-width="3.4"/>${f.at.map(([x, y]) => `<circle cx="${(50 + x * 0.29).toFixed(1)}" cy="${(80 - y * 0.29).toFixed(1)}" r="5.6" fill="${atk ? '#f5b82e' : '#5b8def'}" stroke="#fff" stroke-width="1.6"/>`).join('')}<circle cx="50" cy="6" r="3.6" fill="#fff" stroke="#2a1f3d" stroke-width="1.3"/></svg>`;
  const row = (w, title, sub, all) => { const box = h('div', { class: 'forms', role: 'group', 'aria-label': title }, Object.entries(all).map(([k, f]) => h('button', { 'data-k': k, 'aria-pressed': String(form()[w] === k), onclick: () => { const q = form(); q[w] = k; mem.form = q.join(); fx('tap'); for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); } }, h('span', { svg: pitch(f, !w) }), h('b', {}, f.label)))); return [h('h3', {}, title), h('p', { class: 'mut fsub' }, sub), box]; };
  const kit = h('div', { class: 'kits', role: 'group', 'aria-label': 'Team' }, Object.entries(TEAMS).map(([k, l]) => { const cv = h('canvas', { width: 96, height: 96, 'aria-hidden': 'true' }), c = cv.getContext('2d'); c.translate(48, 48); trikot(c, k, 45); return h('button', { 'data-k': k, 'aria-pressed': String(form()[2] === k), onclick: () => { const q = form(); q[2] = k; mem.form = q.join(); fx('tap'); for (const b of kit.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); } }, cv, h('b', {}, l)); }));
  return h('div', { class: 'fcard' }, h('h3', {}, 'Team'), kit, row(0, 'Angriff', 'So stehen deine Spieler, wenn du anstößt.', ATTACK), row(1, 'Verteidigung', 'So stehen sie, wenn die Gegenseite anstößt.', DEFENSE), h('p', { class: 'mut fsub' }, 'Beides gilt für das ganze Spiel und lässt sich danach nicht mehr ändern.'));
}
function sheet(game) {
  fx('tap');
  const m = META[game], last = JSON.parse(mem['last_' + game] || '{}'); let mo = m.modes[last.mode] ? last.mode : m.def, stake = last.stake ?? 0, size = last.size || 2; const wen = new Set(S.invitee ? [S.invitee] : []);
  const lo = () => m.modes[mo].min || 2, zahl = h('div', { class: 'seg', role: 'group', 'aria-label': 'Spieler' }, [2, 3, 4].filter((k) => k <= m.max).map((k) => h('button', { 'data-k': k, onclick: () => { size = k; fx('tap'); upd(); } }, `${k} Spieler`)));
  const presets = [0, 50, 100, 200, 500].filter((c) => c <= S.limits.maxStake), info = h('p', { class: 'mut' });
  // Einzelne Auswahl oder mehrere Gruppen, die zusammen den Modus ergeben (z. B. Tore, Pässe, Bälle)
  const groups = (m.groups || [{ label: m.title || 'Modus', opts: Object.fromEntries(Object.entries(m.modes).map(([k, v]) => [k, v.label])) }]).map((g, n) => {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': g.label }, Object.entries(g.opts).map(([k, l]) => h('button', { 'data-k': k, onclick: () => { const q = m.groups ? mo.split('-') : [mo]; q[n] = k; mo = q.join('-'); fx('tap'); upd(); } }, l)));
    return { seg, g };
  });
  const caps = h('div', { class: 'stakes' }, presets.map((c) => h('button', { 'data-c': c, 'aria-label': c ? euroShort(c) : 'ohne Einsatz', onclick: () => { stake = c; own.value = ''; fx('tap'); upd(); }, svg: capSVG(c ? 'gelb' : 'tuerkis', c ? (c < 100 ? c + 'ct' : c / 100 + '€') : '0', 58) })));
  const own = h('input', { inputmode: 'decimal', placeholder: 'eigener Betrag', 'aria-label': 'Eigener Betrag in Euro', value: stake && !presets.includes(stake) ? (stake / 100).toFixed(2).replace('.', ',') : '', oninput: () => { const t = own.value.trim().replace(',', '.'); stake = t === '' ? 0 : /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(+t * 100) : NaN; upd(); } });
  const openB = h('button', { class: 'pri', onclick: () => { fx('tap'); while (wen.size > size - 1) wen.delete([...wen].pop()); eins.hidden = true; zwei.hidden = false; d.scrollTop = 0; wahl(); } }, 'Weiter: Mitspieler wählen');
  const zwei = h('div', { hidden: true });
  let voll = false;
  function wahl() { // zweiter Schritt: genau diese Freunde bekommen die Einladung
    if (zwei.hidden) return;
    const l = pals(), frei = size - 1; for (const u of wen) if (!l.some((x) => x.id === u)) wen.delete(u);
    const tippe = (id) => { voll = false; if (wen.has(id)) wen.delete(id); else if (frei === 1) { wen.clear(); wen.add(id); } else if (wen.size >= frei) { fx('oops', 0.4); voll = true; wahl(); return; } else wen.add(id); fx('tap'); wahl(); };
    const y = d.scrollTop;
    zwei.replaceChildren(h('div', {}, h('h3', {}, frei === 1 ? 'Mit wem spielst du?' : `Mit wem spielst du? ${wen.size} von ${frei} gewählt`), h('p', { class: 'mut fsub' }, `${m.modes[mo].name || m.modes[mo].label}, zu ${ZU[size]}, ${stake ? euroShort(stake) + ' Einsatz' : 'ohne Einsatz'}. Nur wen du hier antippst, der bekommt eine Einladung.`),
      l.length ? h('div', { class: 'mitsp', role: 'group', 'aria-label': 'Mitspieler' }, l.map((u) => h('button', { 'aria-pressed': String(wen.has(u.id)), onclick: () => tippe(u.id) }, h('span', { class: 'dotted' + (u.online ? ' on' : '') }, face(u, 44)), h('div', { class: 'grow' }, h('b', {}, u.name), h('small', {}, u.online ? 'online' : 'nicht da, sieht es beim Öffnen')), h('i', { svg: ic('<path d="M5 12.5l4.5 4.500L19 7.500"/>', 18) })))) : h('p', { class: 'mut' }, ARTIFACT ? 'Noch keine Mitspieler da.' : 'Du hast noch keine Freunde hier. Mach den Tisch auf und schick den Link.'),
      voll && h('p', { class: 'warn', role: 'status' }, `Ihr spielt zu ${ZU[size]}. Tipp erst jemanden ab oder geh zurück und nimm mehr Spieler.`),
      wen.size < frei && l.length > 0 && !ARTIFACT && h('p', { class: 'mut fsub' }, 'Für freie Plätze kannst du gleich am Tisch einen Link schicken.'),
      h('button', { class: 'pri', onclick: () => { mem['last_' + game] = JSON.stringify({ mode: mo, stake, size }); send({ t: 'open', game, mode: mo, stake, size, to: [...wen], form: form() }); d.close(); } }, wen.size ? `${[...wen].map((u) => user(u).name).join(wen.size === 2 ? ' und ' : ', ')} einladen` : 'Tisch ohne Einladung aufmachen'),
      h('button', { class: 'link', onclick: () => { fx('tap'); zwei.hidden = true; eins.hidden = false; voll = false; } }, 'Zurück')));
    d.scrollTop = y;
  }
  const err = h('p', { class: 'warn', hidden: true });
  const d = h('dialog', { class: 'sheet', style: `--c:${m.bg}`, onclick: (e) => { if (e.target === d) d.close(); }, onclose: () => { S.pick = null; d.remove(); } });
  const eins = h('div', {}, h('p', {}, m.how), h('h3', {}, 'Wie viele spielen mit?'), m.max > 2 ? zahl : h('p', { class: 'mut fsub' }, 'Dieses Spiel spielt man zu zweit.'), groups.map(({ seg, g }) => [h('h3', {}, g.label), seg]).flat(), info, game === 'kicker' && formCard(), h('h3', {}, 'Einsatz pro Person'), caps, h('div', { class: 'own' }, own, h('span', {}, '€')), err, openB,
      h('button', { class: 'sec', onclick: () => { d.close(); send({ t: 'open', game, mode: mo, solo: true, form: form() }); } }, 'Allein üben'), h('button', { class: 'link', onclick: () => d.close() }, 'Schließen'));
  d.append(h('div', { class: 'in' }, h('div', { class: 'head', style: `color:${m.fg}` }, h('span', { class: 'art', svg: m.art }), h('h2', {}, m.name)), eins, zwei)); S.pick = wahl;
  function upd() {
    size = Math.max(lo(), Math.min(m.max, size)); for (const b of zahl.children) { b.disabled = +b.dataset.k < lo(); b.setAttribute('aria-pressed', String(+b.dataset.k === size)); }
    groups.forEach(({ seg }, n) => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.k === (m.groups ? mo.split('-')[n] : mo))); });
    for (const b of caps.children) b.setAttribute('aria-pressed', String(+b.dataset.c === stake && !own.value));
    info.textContent = m.modes[mo].info; const bad = !(stake >= 0 && stake <= S.limits.maxStake);
    err.hidden = !bad; err.textContent = Number.isNaN(stake) ? 'Bitte einen Betrag wie 2,50 eingeben' : `Höchstens ${euroShort(S.limits.maxStake)}`;
    openB.disabled = bad;
  }
  upd(); document.body.append(d); d.showModal();
}

// ---------- Tisch ----------
function roomView() {
  const r = S.room, m = META[r.game], me = r.seats.find((s) => s.uid === S.me), team = m.modes[r.mode].team, all = r.seats.length >= r.min && r.seats.every((s) => s.ready), host = r.host === S.me;
  const empty = Math.max(0, r.max - r.seats.length), frei = Math.max(0, empty - r.inv.length);
  return h('main', { class: 'room', style: `--c:${m.bg};--f:${m.fg}` },
    h('div', { class: 'rhead' }, h('button', { class: 'ghost', onclick: () => send({ t: 'leave' }) }, 'Verlassen'), h('span', { class: 'art', svg: m.art }), h('h1', {}, m.name), h('p', {}, `${m.modes[r.mode].name || m.modes[r.mode].label}. ${m.modes[r.mode].info}`)),
    h('div', { class: 'rbody' },
      r.stake > 0 && h('div', { class: 'pot' }, cap('gelb', euroShort(r.stake * r.seats.length).replace(' ', ''), 96), h('div', {}, h('b', {}, 'Im Pott'), h('small', {}, `Jeder setzt ${euroShort(r.stake)}. ${team ? 'Das Gewinnerteam teilt sich alles.' : 'Wer gewinnt, bekommt alles.'}`))),
      h('ul', { class: 'seats n' + r.max }, r.seats.map((s, i) => h('li', { class: s.ready ? 'ok' : '' }, face(s, 78), h('b', {}, s.name + (s.uid === S.me ? ' (du)' : '')), team && h('small', { class: 'tm' }, `Team ${i % 2 ? 2 : 1}`), h('span', { class: s.ready ? 'yes' : 'mut' }, !s.online ? 'offline' : s.ready ? (r.stake ? 'gesetzt' : 'bereit') : 'überlegt noch'))),
        r.inv.map((q) => h('li', { class: 'free gast' }, face(q, 78), h('b', {}, q.name), h('span', { class: 'mut' }, q.online ? 'eingeladen' : 'eingeladen, nicht da'), host && h('button', { class: 'link', 'aria-label': `Einladung an ${q.name} zurückziehen`, onclick: () => send({ t: 'uninvite', uid: q.uid }) }, 'Zurückziehen'))),
        Array.from({ length: frei }, () => h('li', { class: 'free' }, h('span', { class: 'hole' }), h('span', { class: 'mut' }, 'Platz frei')))),
      r.game === 'kicker' && (me?.ready ? h('p', { class: 'mut mid' }, `Deine Aufstellung: Angriff ${ATTACK[form()[0]].label}, Verteidigung ${DEFENSE[form()[1]].label}, Team ${TEAMS[form()[2]]}`) : formCard()),
      h('button', { class: me?.ready ? 'sec' : 'pri', onclick: () => { const lim = +mem.limit || 0, day = user(S.me).today || 0; if (!me?.ready && lim && r.stake && day - r.stake < -lim) { toast(`Dein Limit für heute Abend sind ${euro(lim)}. Im Profil kannst du es ändern.`); return; } fx('tap'); send({ t: 'ready', on: !me?.ready, form: form() }); } }, me?.ready ? 'Doch nicht' : r.stake ? `${euroShort(r.stake)} setzen` : 'Bereit'),
      team && host && !empty && h('button', { class: 'sec', onclick: () => { fx('tap'); send({ t: 'swap' }); } }, 'Teams tauschen'),
      r.min > 2 && empty > 0 && h('p', { class: 'mut mid' }, `Für dieses Spiel braucht ihr ${r.min} Leute.`),
      host && empty > 0 && r.seats.length >= r.min && [h('button', { class: 'pri', disabled: !all, onclick: () => send({ t: 'start' }) }, `Schon zu ${ZU[r.seats.length]} losspielen`), !all && h('p', { class: 'mut mid' }, 'Geht, sobald alle hier bereit sind.')],
      h('p', { class: 'mut mid' }, empty > 0 ? 'Los geht es von allein, wenn alle Plätze besetzt und alle bereit sind.' : 'Los geht es von allein, wenn alle bereit sind.'), inviteBox()));
}

// ---------- Spiel ----------
function closeGame() { if (!S.game) return; S.game.stop(); S.game = null; S.result = null; S.ending = false; }
function startGame(m) {
  closeGame();
  document.querySelector('dialog')?.close();
  const r = m.room, pal = Object.keys(COLORS), colors = [];
  for (const s of r.seats) colors.push(colors.includes(s.color) ? pal.find((c) => !colors.includes(c) && !r.seats.some((x) => x.color === c)) : s.color);
  const BOTS = ['roboter', 'alien', 'astro']; let nb = 0; const figs = r.seats.map((s) => (s.bot ? BOTS[nb++ % 3] : fig(s)));
  const names = r.seats.map((s) => s.name), box = h('div', { class: 'field-box' }), ctl = h('div', { class: 'ctl' }), st = h('p', { class: 'status' }), clock = h('span', { class: 'clock' }), aw = h('div', { class: 'away', hidden: true });
  const felder = FELD[r.game], pal2 = r.game === 'ludo' && r.seats.length === 2 ? [felder[0], felder[2]] : m.snap.black === 1 ? [felder[1], felder[0]] : felder;
  const chips = r.seats.map((s, i) => h('div', { class: 'chip', style: `--p:${COLORS[pal2[i]]};--pt:${/Gelb|Weiss|Orange/.test(pal2[i]) ? '#2a1f3d' : '#fff'}` }, h('div', { class: 'av' }, avatar(colors[i], figs[i], 44), h('b', {}, '')), h('span', { class: 'nm' }, s.name), s.uid === S.me ? h('span', { class: 'dran' }, 'Dein Zug') : null, h('div', { class: 'zeit' }, h('i', {})), h('span', { class: 'geld' })));
  const mid = h('div', { class: 'vsm' }, r.seats.length === 2 ? 'VS' : '');
  const emo = h('div', { class: 'emos', hidden: true }, EMOTES.map((e, i) => h('button', { onclick: () => { send({ t: 'emote', e: i }); emo.hidden = true; } }, e)));
  const root = h('div', { class: 'game g-' + r.game + (['golf', 'bowling', 'korb', 'becher', 'rampe', 'kicker'].includes(r.game) ? ' voll' : '') },
    h('div', { class: 'gtop' }, h('button', { class: 'ghost', 'aria-label': 'Spiel verlassen', onclick: quit }, '✕'), h('div', { class: 'chips n' + chips.length }, chips.length === 2 ? [chips[0], mid, chips[1]] : chips), h('div', { class: 'gpot' }, r.stake ? cap('gelb', euroShort(r.stake * r.seats.length).replace(' ', ''), 42) : null, clock)),
    st, box, ctl, r.solo ? null : h('div', { class: 'gbot' }, h('button', { class: 'ghost', onclick: () => { emo.hidden = !emo.hidden; } }, 'Zuruf'), emo), aw);
  if (!m.snap.again && r.seats.length > 1) { const vs = h('div', { class: 'vs n' + r.seats.length, 'aria-hidden': 'true' }, r.seats.map((s, i) => [i ? h('i', {}, r.seats.length === 2 ? 'VS' : '') : null, h('div', { style: `animation-delay:${i * 0.07}s` }, avatar(colors[i], figs[i], r.seats.length === 2 ? 112 : 84), h('b', {}, s.uid === S.me ? 'Du' : s.name))])); root.append(vs); setTimeout(() => vs.remove(), 1500); }
  app.replaceChildren(root);
  let deadline = 0, span = 0, raf, last = performance.now(), noteT;
  const status = (t) => { st.textContent = t; };
  const g = S.game = {
    look: r.seats.map((s, i) => [colors[i], figs[i]]),
    away: null, timer(d) { deadline = d; span = d ? Math.max(1, d - now()) : 0; if (!d) clock.textContent = ''; root.classList.toggle('tickt', !!d); },
    say(uid, t) { const i = r.seats.findIndex((s) => s.uid === uid); if (i < 0) return; chips[i].querySelector('.bub')?.remove(); const b = h('span', { class: 'bub' }, t); chips[i].append(b); setTimeout(() => b.remove(), 2400); fx('tap'); },
    stop() { cancelAnimationFrame(raf); clearTimeout(noteT); g.v.destroy(); },
  };
  g.v = new VIEWS[r.game]({ box, mode: r.mode, seat: m.seat, names, colors: r.seats.map((_, i) => pal2[i]), letters: figs, figs, now, send: (d) => send({ t: 'in', d }), status,
    note(t) { status(t); }, controls: (...e) => ctl.replaceChildren(...e),
    setScores(s) { s.forEach((v, i) => { const b = chips[i].querySelector('.av > b'); if (b.textContent !== String(v)) b.textContent = v; }); },
    setTurn(i) { chips.forEach((c, k) => c.classList.toggle('turn', k === i)); }, setGeld(i, a, b) { const g = chips[i].lastChild, k = a + '|' + b; if (g.dataset.k !== k) { g.dataset.k = k; g.replaceChildren(h('u', {}, a), h('em', {}, b)); } }, setMid(...t) { mid.replaceChildren(...t.filter((q) => q !== '')); }, setTimer: (d) => g.timer(d),
    setClock(s) { clock.textContent = s === null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } }, m.snap);
  const loop = (t) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (deadline) { const s = Math.max(0, Math.ceil((deadline - now()) / 1000)), txt = s > 59 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s); if (clock.textContent !== txt) { clock.textContent = txt; clock.classList.toggle('hot', s <= 5); } root.style.setProperty('--z', Math.max(0, Math.min(1, (deadline - now()) / span)).toFixed(3)); }
    aw.hidden = !g.away;
    if (g.away) aw.textContent = `${user(g.away.uid).name} ist kurz weg. Noch ${Math.max(0, Math.ceil((g.away.until - now()) / 1000))} s, dann zählt es als aufgegeben.`;
    if (dt > 0) g.v.frame(dt);
  };
  raf = requestAnimationFrame(loop);
  function quit() {
    if (r.solo) { closeGame(); send({ t: 'leave' }); S.room = null; renderAll(); return; }
    const d = h('dialog', { class: 'ask', onclose: () => d.remove() }, h('h2', {}, 'Aufgeben?'), h('p', {}, r.stake ? `Dein Einsatz von ${euroShort(r.stake)} bleibt im Pott.` : 'Das Spiel zählt dann als verloren.'),
      h('button', { class: 'pri', onclick: () => d.close() }, 'Weiterspielen'), h('button', { class: 'sec', onclick: () => { d.close(); closeGame(); S.room = null; send({ t: 'leave' }); renderAll(); } }, 'Aufgeben'));
    document.body.append(d); d.showModal();
  }
}
function showResult(m) {
  document.querySelector('dialog')?.close();
  const solo = m.solo, won = m.winners.includes(S.me), draw = m.winners.length === m.uids.length && m.uids.length > 1, bot = solo && m.uids.length > 1;
  const cents = m.deltas[S.me] || 0, i = m.uids.indexOf(S.me);
  const title = m.cancelled ? 'Abgebrochen' : solo && !bot ? 'Fertig!' : draw ? 'Unentschieden' : won ? 'Gewonnen!' : 'Verloren';
  fx(m.cancelled || draw ? 'tap' : won ? 'win' : 'lose');
  const pay = h('div', { class: 'payslot' }), names = m.winners.map((u) => user(u).name).join(' und ');
  const el = h('div', { class: 'result ' + (won && !draw ? 'won' : '') }, won && !draw && !m.cancelled ? h('div', { class: 'rain', 'aria-hidden': 'true' }, Array.from({ length: 16 }, (_, k) => h('i', { style: `left:${(k * 61) % 100}%;animation-delay:${(k % 8) * 0.13}s`, svg: capSVG(Object.keys(COLORS)[k % 8], '', 22 + (k % 3) * 9) }))) : null,
    h('div', { class: 'rbox' }, !(m.stake && cents) && !m.cancelled && S.game?.look ? h('div', { class: 'champ' }, (draw ? m.uids.map((_, k) => k) : m.winSeats || [i]).filter((k) => S.game.look[k]).map((k) => avatar(...S.game.look[k], draw ? 84 : 128))) : null, m.stake && !m.cancelled && cents ? h('div', { class: 'bigcap', svg: capSVG(cents > 0 ? 'gelb' : '#6b5f80', euro(cents, true).replace(' ', '').replace(',00', ''), 150) }) : null,
      h('h1', {}, title), h('p', {}, m.cancelled ? 'Niemand zahlt etwas.' : solo && !bot ? `${m.scores[i]} ${m.game === 'golf' ? 'Schläge' : 'Punkte'}` : draw ? 'Jeder behält seinen Einsatz.' : m.reason === 'aufgegeben' && won ? 'Die Gegenseite hat aufgegeben.' : `${bot ? (won ? (m.winners.length > 1 ? 'Dein Team' : 'Du') : m.winners.length > 1 ? 'Das andere Team' : m.uids.length > 2 ? `Computer ${m.winSeats?.[0] ?? ''}`.trim() : 'Der Übungsgegner') : won && m.winners.length === 1 ? 'Du' : names}: ${m.reason}.`),
      m.scores && m.uids.length > 1 && h('ul', { class: 'scores' }, m.uids.map((u, k) => h('li', { class: (m.winSeats || []).includes(k) && !draw ? 'top1' : '' }, S.game?.look?.[k] && avatar(...S.game.look[k], 34), h('span', { class: 'grow' }, u === 'bot' ? (m.uids.length > 2 ? `Computer ${k}` : 'Übungsgegner') : user(u).name), h('b', {}, m.scores[k])))),
      pay,
      h('button', { class: 'pri', onclick: () => { closeGame(); if (solo) send({ t: 'open', game: m.game, mode: S.lastMode, solo: true, form: form() }); else renderAll(); } }, solo ? 'Nochmal' : S.room ? 'Revanche' : 'Weiter'),
      h('button', { class: 'sec', onclick: () => { closeGame(); send({ t: 'leave' }); S.room = null; renderAll(); } }, 'Zurück zur Loggia')));
  S.result = { update() {
    if (!m.stake || !cents) return;
    const l = S.lobby.plan.filter((p) => (cents > 0 ? p.to : p.from) === S.me && m.uids.includes(cents > 0 ? p.from : p.to));
    pay.replaceChildren(...l.map((p) => h('p', { class: 'due' }, cents > 0 ? `${user(p.from).name} schuldet dir jetzt ${euro(p.cents)}` : `Du schuldest ${user(p.to).name} jetzt ${euro(p.cents)}`)), l.length ? h('small', {}, 'Bezahlen könnt ihr später in der Kasse.') : '');
  } };
  S.result.update(); app.querySelector('.game')?.append(el);
}

// ---------- Kasse ----------
const days = (ts) => { const d = (t) => new Date(t).setHours(0, 0, 0, 0); return Math.max(0, Math.round((d(Date.now()) - d(ts)) / 864e5)); };
const since = (ts) => { const n = days(ts); return n === 0 ? 'seit heute' : n === 1 ? 'seit gestern' : `seit ${n} Tagen, ${new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`; };
const why = (p) => h('small', { class: days(p.since) >= 7 ? 'no' : '' }, since(p.since) + (p.games.length ? ` (${p.games.map((g) => META[g]?.name).filter(Boolean).join(', ')})` : ''));
// Zwei Tipps, damit nichts aus Versehen abgehakt wird
const sure = (label, f) => { let on = false; const b = h('button', { class: 'sec sm', onclick: () => { if (on) { f(); return; } on = true; b.textContent = 'Sicher?'; b.className = 'pri sm'; setTimeout(() => { on = false; b.textContent = label; b.className = 'sec sm'; }, 3500); } }, label); return b; };
async function remind(p) {
  const text = `Hi ${user(p.from).name}, von der Loggia sind noch ${euro(p.cents)} offen. Gib sie mir einfach beim nächsten Mal bar.`;
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Nachricht kopiert, du kannst sie jetzt einfügen'); } catch { prompt('Nachricht zum Kopieren:', text); }
}
function payRow(p) {
  const to = user(p.to);
  return h('div', { class: 'pay' }, face(to, 40), h('div', { class: 'grow' }, h('b', {}, `${euro(p.cents)} an ${to.name}`), why(p), S.lobby.asks.includes(p.to) && h('small', { class: 'no' }, 'Bitte jetzt bezahlen')),
    h('button', { class: 'pri sm', onclick: () => send({ t: 'paid', to: p.to, cents: p.cents }) }, 'Bar bezahlt'));
}
const getRow = (p) => h('div', { class: 'pay' }, face(user(p.from), 40), h('div', { class: 'grow' }, h('b', {}, `${user(p.from).name}: ${euro(p.cents)}`), why(p)),
  h('button', { class: 'sec sm', onclick: () => remind(p) }, 'Erinnern'), sure('Geld ist da', () => send({ t: 'got', from: p.from, cents: p.cents })));
function kasse() {
  const me = user(S.me), L = S.lobby, mine = L.plan.filter((p) => p.from === S.me), get = L.plan.filter((p) => p.to === S.me), rest = L.plan.filter((p) => p.from !== S.me && p.to !== S.me), inn = L.pending.filter((p) => p.to === S.me), out = L.pending.filter((p) => p.from === S.me), sum = (a) => a.reduce((x, p) => x + p.cents, 0);
  return h('div', {},
    h('div', { class: 'stand ' + (me.balance < 0 ? 'neg' : '') }, h('small', {}, 'Dein Stand'), h('strong', {}, balText(me.balance)), h('p', {}, get.length && mine.length ? `Du bekommst ${euro(sum(get))} und zahlst ${euro(sum(mine))}.` : me.balance > 0 ? 'So viel bekommst du noch.' : me.balance < 0 ? 'So viel schuldest du noch.' : 'Keine offenen Beträge.')),
    inn.length > 0 && h('section', {}, h('h2', {}, 'Angekommen?'), inn.map((p) => h('div', { class: 'pay' }, face(user(p.from), 40), h('div', { class: 'grow' }, h('b', {}, `${euro(p.cents)} von ${user(p.from).name}`), h('small', {}, 'bar bekommen?')), h('button', { class: 'pri sm', onclick: () => send({ t: 'confirm', id: p.id, ok: true }) }, 'Ja, ist da'), h('button', { class: 'sec sm', onclick: () => send({ t: 'confirm', id: p.id, ok: false }) }, 'Nein')))),
    get.length > 0 && h('section', { class: 'owe' }, h('h2', {}, 'Schulden dir noch Geld'), get.map(getRow)),
    mine.length > 0 && h('section', {}, h('h2', {}, 'Du schuldest noch'), mine.map(payRow)),
    out.length > 0 && h('section', {}, h('h2', {}, 'Wartet auf Bestätigung'), out.map((p) => h('div', { class: 'pay' }, face(user(p.to), 40), h('b', { class: 'grow' }, `${euro(p.cents)} an ${user(p.to).name}`), h('button', { class: 'sec sm', onclick: () => send({ t: 'confirm', id: p.id, ok: false }) }, 'Zurückziehen')))),
    rest.length > 0 && h('section', {}, h('h2', {}, 'Offen bei den anderen'), h('ul', { class: 'list' }, rest.map((p) => h('li', {}, face(user(p.from), 34), h('div', { class: 'grow' }, h('b', {}, `${user(p.from).name} an ${user(p.to).name}`), why(p)), h('b', {}, euro(p.cents)))))),
    L.plan.length > 0 && h('section', {}, h('button', { class: 'pri', onclick: () => send({ t: 'settle' }) }, 'Abend abrechnen'), h('p', { class: 'mut' }, 'Erinnert alle, die noch etwas offen haben.')),
    h('section', {}, h('h2', {}, 'Alle Stände'), h('ul', { class: 'list' }, [...L.users].sort((a, b) => b.balance - a.balance).map((u) => h('li', {}, face(u, 34), h('div', { class: 'grow' }, h('b', {}, u.name), h('small', {}, `${u.won} von ${u.played} gewonnen`)), h('b', { class: u.balance > 0 ? 'yes' : u.balance < 0 ? 'no' : 'mut' }, balText(u.balance)))))),
    L.ledger.length > 0 && h('section', {}, h('h2', {}, 'Letzte Buchungen'), h('ul', { class: 'list slim' }, L.ledger.map((e) => {
      const d = new Date(e.ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
      if (e.type === 'payment') { const f = Object.keys(e.deltas).find((u) => e.deltas[u] > 0), t = Object.keys(e.deltas).find((u) => e.deltas[u] < 0); return h('li', {}, h('span', { class: 'grow' }, `${user(f).name} hat ${user(t).name} bezahlt`), h('span', {}, euro(Math.abs(e.deltas[f]))), h('small', {}, d)); }
      const n = Object.keys(e.deltas).length;
      return h('li', {}, h('span', { class: 'grow' }, `${META[e.game]?.name}: ${e.winners.length === n ? 'unentschieden' : e.winners.map((u) => user(u).name).join(', ')}`), h('span', {}, `Pott ${euro(e.stake * n)}`), h('small', {}, d));
    }))));
}

// ---------- Chat und Profil ----------
const line = (c) => { const u = user(c.uid), mine = c.uid === S.me; return h('li', { class: mine ? 'mine' : '' }, !mine && face(u, 32), h('div', {}, !mine && h('small', {}, u.name), h('p', {}, c.text))); };
function chatTab() {
  const inp = h('input', { placeholder: 'Nachricht', 'aria-label': 'Nachricht', maxlength: 400, autocomplete: 'off' });
  return h('div', { class: 'chat' }, h('ul', { id: 'log' }, S.chat.length ? S.chat.map(line) : h('li', { class: 'mut none' }, 'Noch nichts los. Schreib was!')),
    h('form', { onsubmit: (e) => { e.preventDefault(); if (inp.value.trim()) send({ t: 'chat', text: inp.value }); inp.value = ''; } }, inp, h('button', { class: 'pri sm' }, 'Senden')));
}
function appendChat(c) { const l = document.getElementById('log'); if (!l) return; l.querySelector('.none')?.remove(); l.append(line(c)); scrollChat(); }
const scrollChat = () => { const l = document.getElementById('log'); if (l) l.scrollTop = l.scrollHeight; };
function profil() {
  const me = user(S.me); let color = me.color, who = fig(me);
  const limit = h('input', { inputmode: 'decimal', placeholder: 'z. B. 10', value: +mem.limit ? String(mem.limit / 100).replace('.', ',') : '', onchange: () => { const v = Math.round(parseFloat(limit.value.replace(',', '.')) * 100); if (v > 0) { mem.limit = v; toast(`Limit: ${euro(v)} pro Abend`); } else { delete mem.limit; limit.value = ''; toast('Kein eigenes Limit'); } } });
  const sw = (k, l, s) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs[k], onchange: (e) => { setPref(k, e.target.checked); if (e.target.checked) fx('sink'); } }), h('span', {}, l, s && h('small', {}, s)));
  return h('div', {}, banner(me), stats(me),
    h('details', { class: 'aussehen' }, h('summary', {}, 'Aussehen ändern'), h('form', { onsubmit: (e) => { e.preventDefault(); send({ t: 'profile', color, fig: who }); } }, charPick(who, color, (f, c) => { who = f; color = c; }), h('button', { class: 'pri' }, 'Speichern'))),
    h('label', { class: 'field' }, h('span', {}, 'Mein Limit pro Abend'), limit, h('small', {}, 'So viel willst du an einem Abend höchstens verlieren. Leer heißt kein eigenes Limit. Gilt nur auf diesem Gerät.')),
    sw('sound', 'Ton'), sw('buzz', 'Vibration', 'Auf iPhones je nach Version nur schwach oder gar nicht'),
    !ARTIFACT && installCard(true), !ARTIFACT && h('p', { class: 'mut' }, S.temp ? 'Speicher: nur vorübergehend. Konten und Kasse gehen bei einem Neustart verloren.' : 'Speicher: dauerhaft'),
    !ARTIFACT && h('p', { class: 'mut' }, `Einladungscode: ${S.code}`), !ARTIFACT && h('button', { class: 'link', onclick: () => { delete mem.token; send({ t: 'logout', token: S.token }); setTimeout(() => location.reload(), 150); } }, 'Abmelden'));
}

connect(); renderAll();
if (!ARTIFACT && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
