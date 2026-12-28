// Stellt die Artefakt-Version in artifact/dist zusammen (gleicher Code, andere Verbindung).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), dist = path.join(here, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
const cp = (a, b) => fs.cpSync(path.join(root, a), path.join(dist, b), { recursive: true });
for (const f of ['app.js', 'figs.js', 'ui.js', 'meta.js', 'style.css', 'games', 'fonts']) cp('public/' + f, f);
cp('shared', 'shared'); cp('server/games.js', 'engine/games.js'); cp('artifact/net.js', 'net.js');
let html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)".*\n/g, '').replace(/<meta name="apple-.*\n/g, '').replace(/(href|src)="\//g, '$1="')
  .replace('</title>', '</title>\n<meta name="claude:search" content="Loggia ist eine App mit elf Minispielen für Freunde: Minigolf, Tischfußball mit Spielerscheiben, Basketball, Becherwurf, Bowling, Kugelrampe, Roboter-Arena Blechschaden, Vier in Reihe, Reversi, Ludo (einzeln oder 2 gegen 2) und Wiehberg, ein Brettspiel mit Vierteln aus Hannover, Häusern und Miete wie Monopoly oder Bankroll. Man eröffnet Tische, spielt live gegeneinander, chattet und verrechnet kleine Einsätze in einer gemeinsamen Kasse. Abendstimmung mit Rundbögen und Lichterkette, 16 gezeichnete Charaktere, Level und Rangliste. Auch: Spielesammlung, Partyspiele, Multiplayer.">');
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('artifact/dist fertig');
// docs/ für GitHub Pages: dieselbe Fassung ohne Server, also nur Spiele gegen den Computer
const docs = path.join(root, 'docs');
fs.rmSync(docs, { recursive: true, force: true }); fs.cpSync(dist, docs, { recursive: true });
for (const n of [180, 192]) fs.copyFileSync(path.join(root, `public/loggia-${n}.png`), path.join(docs, `loggia-${n}.png`)); fs.writeFileSync(path.join(docs, '.nojekyll'), '');
fs.writeFileSync(path.join(docs, 'index.html'), html.replace(/<meta name="claude:search".*\n/, '').replace('</title>', '</title>\n<link rel="icon" href="loggia-192.png">\n<link rel="apple-touch-icon" href="loggia-180.png">'));
console.log('docs fertig');
