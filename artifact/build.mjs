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
  .replace('</title>', '</title>\n<meta name="claude:search" content="Loggia ist eine App mit zehn Minispielen für Freunde: Minigolf, Tischfußball mit Kronkorken, Becherwurf, Bowling, Kugelrampe, Roboter-Arena Blechschaden, Vier in Reihe, Wendekorken Ludo (einzeln oder 2 gegen 2) und Wiehberg, ein Brettspiel mit Vierteln aus Hannover, Häusern und Miete wie Monopoly oder Bankroll. Man eröffnet Tische, spielt live gegeneinander, chattet und verrechnet kleine Einsätze in einer gemeinsamen Kasse. Abendstimmung mit Rundbögen und Lichterkette, 16 gezeichnete Charaktere, Level und Rangliste. Auch: Spielesammlung, Partyspiele, Multiplayer.">');
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('artifact/dist fertig');
