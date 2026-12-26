# Loggia

Sechs Minispiele für den Freundeskreis, jeder am eigenen Handy: Minigolf, Tischfußball, Bowling, Kugelrampe, Blechschaden, Vier in Reihe. Mit Tischen, Chat, Einsatz, Pott und Kasse.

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
- Region in eurer Nähe wählen, das zählt bei Blechschaden

Danach am Handy im Browser „Zum Startbildschirm“ wählen, dann startet Loggia wie eine App.

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `INVITE_CODE` | eigener Einladungscode | zufällig |
| `MAX_STAKE_EUR` | höchster Einsatz | 20 |
| `MAX_DEBT_EUR` | ab diesem Minus kann man nichts mehr setzen | 50 |

## So läuft das Geld

1. Alle tippen auf „2 € setzen“. Der Pott ist damit im Spiel verbucht, noch fließt kein echtes Geld.
2. Der Gewinner bekommt den Pott sofort gutgeschrieben und kann ihn „auszahlen lassen“.
3. Die Verlierer bekommen die Aufforderung mit einem PayPal.Me-Link, Betrag schon eingetragen.
4. Der Empfänger bestätigt den Eingang, dann ist der Betrag erledigt.

Spiele und Gegenspiele werden verrechnet, es bleiben also möglichst wenige Überweisungen. Bei Gleichstand wird der Pott geteilt. Wer aufgibt oder länger als 60 Sekunden weg ist, verliert den Einsatz. Fällt der Server mitten im Spiel aus, zahlt niemand.

Die App bewegt selbst kein Geld und prüft nicht, ob eine Zahlung ankam. PayPal verlangt für Spiele mit Einsatz und Gewinn eine Genehmigung; das gilt auch für private Runden.

## Artefakt-Version

`node artifact/build.mjs` baut aus demselben Code eine Version, die als Claude-Artefakt ohne eigenen Server läuft (`artifact/dist`). Statt des Servers rechnet das Gerät desjenigen, der den Tisch aufmacht; Konten und Kasse liegen in der Datenbank des Artefakts.

## Hilfe

- PIN vergessen (Server vorher stoppen): `node server/index.js neue-pin Max 4711`
- Tests: `npm test`
