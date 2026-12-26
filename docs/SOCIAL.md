# Lagon Social – Lagon Account, Freunde & Chat

Lagon Social ist das integrierte Ökosystem für **Lagon Accounts**, **Freunde**, **Chat** und **Presence** im Lagon Client.

## Lagon Account

- Ein **Lagon Account** ist unabhängig vom Minecraft-Login (Offline-Profil / Microsoft).
- Registrierung direkt im Launcher unter **Social** (Benutzername 3–16 Zeichen: `A–Z`, `0–9`, `_`; Passwort mindestens 6 Zeichen).
- Der Account wird für Freundschaftsanfragen, Direktnachrichten, den Global Chat und den Status („Spielt …“) verwendet.
- Der Anmelde-Token wird lokal in `%APPDATA%\Lagon Client\config.json` gespeichert (nicht in der öffentlichen Config-Ausgabe sichtbar). Passwörter werden auf dem Server nur als gesalzener `scrypt`-Hash gespeichert.
- **Abmelden** löscht den Token lokal und beendet die Server-Sitzung.

## Freunde & Chat

- **Freunde:** per Benutzername hinzufügen, Anfragen annehmen/ablehnen, ausgehende Anfragen zurückziehen, Freunde entfernen, filtern.
- **Status:** Online / Offline / „Spielt <Modpack/Version>“; eigener Status-Text (z. B. „AFK“) kann gesetzt werden.
- **Presence:** Startet das Spiel über den Launcher, wird der Spielstatus automatisch an Freunde gemeldet (Modpack-Name + Minecraft-Version). Beim Beenden/Abbrechen wird er zurückgesetzt.
- **Global Chat:** alle angemeldeten Lagon Accounts; Nachrichten werden serverseitig gespeichert und automatisch aktualisiert.
- **Direktnachrichten:** nur zwischen Freunden; mit Ungelesen-Zählern, Lesen-Markierung und Löschen eigener Nachrichten.
- **Benachrichtigungen:** Badge am Social-Eintrag, Toasts bei neuen Nachrichten/Freundschaftsanfragen, Sidebar-Account-Widget.
- **`@Username`-Erwähnungen** im Chat werden hervorgehoben.

## Server

### Lokal (Standard)

Ohne weitere Einstellungen startet der Launcher einen **eingebetteten lokalen Server** auf `http://127.0.0.1:47821` (Daten in `%APPDATA%\Lagon Client\lagon-social-data.json`). Das funktioniert sofort auf diesem PC – gut zum Testen und für mehrere Lagon-Installationen auf derselben Maschine.

> Für Freunde auf anderen PCs wird ein gemeinsam erreichbarer Server benötigt.

### Eigener Server für Freunde im Internet / LAN

Im Repository liegt ein eigenständiger, abhängigkeitsfreier Node.js-Server:

```powershell
# Standard: nur lokal erreichbar (127.0.0.1:47821)
node server/lagon-social-server.js

# Für Freunde im LAN / Internet: auf allen Interfaces binden
$env:HOST = '0.0.0.0'
$env:PORT = '47821'
$env:LAGON_SOCIAL_DATA = 'C:\lagon-social\data.json'
node server/lagon-social-server.js
```

Alternativ mit Argumenten:

```powershell
node server/lagon-social-server.js --host=0.0.0.0 --port=47821 --data=C:\lagon-social\data.json
```

Danach in **Lagon Client → Einstellungen → Lagon Social Server** die erreichbare URL eintragen (z. B. `http://deine-server-adresse:47821`) und **Server testen** klicken. Der Server muss von allen Clients aus erreichbar sein (Firewall/Portfreigabe bzw. Reverse-Proxy mit HTTPS empfohlen; für HTTPS einfach die `https://`-URL eintragen).

**Health-Check:** `GET /api/health` liefert Version, Benutzer- und Online-Zahl.

**Datenspeicher:** JSON-Datei (`lagon-social-data.json`, atomar geschrieben, max. 5000 Nachrichten). Backup einfach über Dateikopie. Bei beschädigter Datei wird sie als `.corrupt-<timestamp>` gesichert und neu begonnen.

## API-Überblick

| Methode | Pfad | Zweck |
| --- | --- | --- |
| GET | `/api/health` | Status/Version |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Account & Sitzung |
| POST | `/api/sync` | Freunde, Anfragen, Ungelesen-Zähler, Presence (Heartbeat) |
| POST | `/api/presence` | Spielstatus aktualisieren |
| POST | `/api/account/status` | eigenen Status setzen |
| GET/POST | `/api/messages` | Nachrichten lesen/senden (`with=<username>` für DM) |
| DELETE | `/api/messages/:id` | eigene Nachricht löschen |
| POST | `/api/read` | Lesestand setzen |
| POST | `/api/friends/request|accept|decline|cancel|remove` | Freundschaften verwalten |

## Sicherheit & Grenzen

- Passwörter: `scrypt` + zufälliges Salt, Vergleich in konstanter Zeit.
- Tokens: 256 Bit zufällig, nur als SHA-256-Hash auf dem Server gespeichert, 30 Tage gültig.
- Rate-Limits für Login/Registrierung, Nachrichten und Freundschaftsanfragen.
- Eingaben werden serverseitig validiert und begrenzt (Username, Passwort, Status 60 Zeichen, Nachricht 400 Zeichen, Body 64 KB).
- Der eingebettete Server lauscht nur auf `127.0.0.1`. Für öffentliches Hosting den Server hinter HTTPS/Reverse-Proxy betreiben; es gibt bewusst keine E-Mail/Passwort-Reset-Funktion (Account ist kostenlos und ohne E-Mail).
