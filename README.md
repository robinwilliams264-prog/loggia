# Loggia

Elf Minispiele für den Freundeskreis, jeder am eigenen Handy: Minigolf, Tischfußball, Becherwurf, Basketball, Bowling, Kugelrampe, Blechschaden, Vier in Reihe, Reversi, Ludo, Wiehberg. Mit Tischen, Chat, Einsatz, Pott und Kasse.

## Die Spiele

- **Minigolf** (2–4): 3 oder 5 Löcher, zufällig aus 26 Bahnen, mal leicht, mal knifflig. Jede hat ihre eigene Form: Bogen, Rundkurs, Inseln, Herz, Zielscheibe, Eissee, Flipper. Eis, Sand, Schlamm, Pfeilfelder, Portale, Magnete, Windmühle, manchmal zwei Löcher. Reihum schlagen, fremde Bälle wegschießen, höchstens acht Schläge pro Bahn. Trifft einer, dürfen alle nachziehen, die in dieser Runde noch nicht dran waren. Als Einziger drin gibt 3 Punkte, sonst der Erste 2, alle danach 1, wer nicht trifft 0. Bei Gleichstand teilt ihr den Pott.
- **Tischfußball** (2): Tore zum Sieg, Pässe pro Zug und Zahl der Bälle einstellbar. Vor dem Spiel wählt jeder je eine von vier Aufstellungen für Angriff und Verteidigung, danach stehen sie fest; dazu ein Team aus 16 Trikots. Ein angespielter Mitspieler stellt sich von selbst hinter den Ball und die gleiche Seite ist noch mal dran.
- **Wiehberg** (2–4): Viertel in Hannover kaufen, ganze Farben sammeln, bis zu drei Häuser bauen, Miete kassieren, auf dem Traden-Feld Besitz tauschen. Ziel 3.000, 5.000 oder 7.000 $, 30, 50 oder unbegrenzt viele Runden. Allein gegen drei Computer.
- **Ludo** (1–4): einzeln oder im Doppel 2 gegen 2, kurz oder lang, Sternfelder sicher oder aus. Raus geht es mit 6 oder 1, mit allen Figuren im Häuschen hat man drei Versuche. Allein geht es gegen drei Computer.
- **Blechschaden** (2–4): Roboter-Arena von der Seite auf acht Karten. Alle planen gleichzeitig Sprung, Rakete oder eine von zwei Spezialwaffen, die gepunktete Linie zeigt die Flugbahn. Nach ein paar Zügen kommen angekündigte Luftangriffe. Fallen alle im selben Zug aus, gewinnen alle, die noch dabei waren.
- **Becherwurf** (2): 5 Runden mit je zwei Würfen oder bis alle Becher weg sind. Beide drin heißt zwei Bonuswürfe.
- **Basketball** (2–4): reihum je 24 Sekunden auf den Korb werfen, 3 oder 5 Runden. Ein Korb zählt 1 Punkt, ein Swish ohne Ring und Brett 2. In Runde 1 steht der Korb, in Runde 2 fährt er seitlich, ab Runde 3 auch hoch und runter.
- **Kugelrampe** (2–4): reihum immer drei Kugeln, neun pro Runde, wandernde Bonustaschen mit ×2 und ×3, auch ohne Bonus.
- **Reversi** (2): Feld antippen, dann bestätigen.
- **Bowling** (2–4): reihum, jeder wirft sein Frame zu Ende. Die anderen sehen live zu, wie die Kugel geschoben und geworfen wird.
- **Vier in Reihe** (2)

## Starten

Node.js 20 oder neuer installieren, dann in diesem Ordner:

    npm install
    npm start

Im Fenster stehen die Adresse für dein WLAN und der **Einladungscode**. Handy im selben WLAN: Adresse öffnen, Konto anlegen, fertig.

## Von überall spielen

Der Ordner muss auf einem Server laufen, der dauerhaft an ist (kleiner Mietserver, Raspberry Pi oder ein Hoster für Node/Docker). Ein `Dockerfile` liegt bei.

- Startbefehl `npm start`, Port kommt aus `PORT` (sonst 3000)
- **Den Ordner `data/` dauerhaft speichern** (Volume/Disk; Ort über `DATA_DIR`). Darin liegen Konten und Kasse. Ohne festen Speicher sind sie nach einem Neustart weg.
- Nur eine Instanz laufen lassen
- HTTPS verwenden, sonst gehen PINs unverschlüsselt durchs Netz

Danach am Handy im Browser „Zum Startbildschirm“ wählen, dann startet Loggia wie eine App.

Am einfachsten geht es mit Render: [Loggia bei Render starten](https://render.com/deploy?repo=https://github.com/robinwilliams264-prog/loggia), dort anmelden, einen Einladungscode ausdenken, bestätigen. Danach in der App ein Konto anlegen und auf „Freunde einladen“ tippen. Der kostenlose Tarif schläft nach 15 Minuten ohne Besuch ein, braucht dann etwa eine Minute zum Aufwachen und vergisst dabei Konten und Kasse. Damit nichts verloren geht, eine kostenlose Postgres-Datenbank anlegen (z. B. bei [Neon](https://neon.com)) und ihre Verbindungsadresse bei Render unter „Environment“ als `DATABASE_URL` eintragen. Die Adresse ist ein Passwort und gehört nicht ins Repo. Im Profil steht dann „Speicher: dauerhaft“.

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `DATABASE_URL` | Postgres-Datenbank statt Datei in `data/` | leer |
| `INVITE_CODE` | eigener Einladungscode | zufällig |
| `MAX_STAKE_EUR` | höchster Einsatz | 20 |
| `MAX_DEBT_EUR` | ab diesem Minus kann man nichts mehr setzen | 50 |

## Freunde

Zum Spielen sucht man erst das Spiel aus, dann die Zahl der Spieler, dann die Freunde. Nur wer ausgewählt ist, bekommt die Einladung und sieht den Tisch. Sind alle Plätze besetzt und alle bereit, geht es von allein los.

Jeder hat ein eigenes Konto (Name und PIN). Freunde addet man im Reiter „Freunde“ per Name oder schickt seinen persönlichen Link: Wer sich darüber anmeldet, ist sofort befreundet. Freunde sehen sich gegenseitig und den gemeinsamen Chat.

## So läuft das Geld

1. Alle tippen auf „2 € setzen“. Der Pott ist damit im Spiel verbucht, noch fließt kein echtes Geld.
2. Der Gewinner bekommt den Pott sofort gutgeschrieben. Die Kasse merkt sich mit Namen, wer wem wie viel schuldet, seit wann und aus welchen Spielen.
3. Bezahlt wird, wann es passt, auch erst Tage später: bar unter euch. „Abend abrechnen“ erinnert alle, die noch etwas offen haben. Einzelne erinnert man mit einer fertigen Nachricht.
4. Der Empfänger bestätigt den Eingang oder tippt selbst auf „Geld ist da“, dann ist der Betrag erledigt.

Schulden zwischen denselben zwei Leuten werden verrechnet, Schulden im Kreis heben sich auf. Im Profil kann jeder ein eigenes Limit pro Abend festlegen. Bei Gleichstand wird der Pott geteilt. Wer aufgibt oder länger als 60 Sekunden weg ist, verliert den Einsatz. Fällt der Server mitten im Spiel aus, zahlt niemand.

Die App bewegt selbst kein Geld und prüft nicht, ob eine Zahlung ankam.

## Artefakt-Version

`node artifact/build.mjs` baut aus demselben Code eine Version, die als Claude-Artefakt ohne eigenen Server läuft (`artifact/dist`). Statt des Servers rechnet das Gerät desjenigen, der den Tisch aufmacht; Konten und Kasse liegen in der Datenbank des Artefakts.

## GitHub Pages

`docs/` ist die Seite für GitHub Pages (Settings, Pages, Branch `main`, Ordner `/docs`). Sie entsteht mit demselben Befehl. Dort läuft kein Server: Man kann allein und gegen den Computer spielen, aber nicht mit Freunden. Für Mehrspieler braucht es einen Server wie oben beschrieben oder die Artefakt-Version.

## Hilfe

- PIN vergessen (Server vorher stoppen): `node server/index.js neue-pin Max 4711`
- Tests: `npm test`
