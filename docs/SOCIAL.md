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

### Kostenlos online stellen (Freunde auf anderen PCs)

Im Repository liegen fertige Deploy-Dateien: `Dockerfile`, `docker-compose.yml`, `render.yaml` (Render Blueprint) und `railway.toml`.

Wichtig: Für Online-Freunde brauchen **alle** dieselbe öffentlich erreichbare Server-URL. Nach dem Deploy die URL in **Lagon Client → Einstellungen → Lagon Social Server** eintragen und **Server testen** klicken. Sobald eine feste URL existiert, kann sie auch als Standard-URL im Launcher hinterlegt werden.

#### Option A: Render (kostenlos, ohne Kreditkarte)

1. Auf [render.com](https://render.com) mit GitHub anmelden → **New → Blueprint** → Repository `lagon-client` auswählen. Render erkennt `render.yaml` automatisch.
2. Nach dem Deploy die URL kopieren (`https://lagon-social-xxxx.onrender.com`) und im Launcher eintragen.

**Wichtig:** Der kostenlose Render-Webservice schläft nach 15 Minuten Inaktivität ein (erster Aufruf braucht ~1 Minute zum Aufwachen) und hat **keine persistente Platte**. Ohne weitere Einrichtung gehen Accounts/Nachrichten bei Neustart/Redeploy verloren. Für dauerhafte Daten eine dieser Möglichkeiten wählen:
- **GitHub-Backup** (bleibt kostenlos): privates GitHub-Repo anlegen (z. B. `lagon-social-data`) und im Render-Dashboard als Environment-Variablen setzen:
  - `LAGON_GITHUB_TOKEN` = Fine-grained Personal Access Token nur für dieses Repo mit **Contents: Read and write**
  - `LAGON_GITHUB_REPO` = `DEIN_NAME/lagon-social-data`
  - optional `LAGON_GITHUB_PATH` (Standard `lagon-social-data.json`), `LAGON_GITHUB_BRANCH` (Standard `main`)
  - `LAGON_TRUST_PROXY=1` (Render steht hinter einem Proxy; nötig für korrekte IP-Rate-Limits)
  Der Server lädt die Daten beim Start aus GitHub und speichert Änderungen automatisch gebündelt (debounced) zurück.
- Oder Railway/Railway Free mit Volume (unten) bzw. Render-Disk (kostenpflichtig) nutzen.

#### Option B: Railway (Free-Kontingent, Volume)

1. [railway.com](https://railway.com) → **New Project → Deploy from GitHub repo** → `lagon-client` wählen (Dockerfile wird erkannt).
2. Beim Service ein **Volume** anlegen und als Mount-Pfad `/data` eintragen.
3. Environment-Variablen:
   - `LAGON_SOCIAL_DATA=/data/lagon-social-data.json`
   - `LAGON_TRUST_PROXY=1` (Railway steht hinter einem Proxy)
4. Unter **Settings → Networking → Generate Domain** die `https://...up.railway.app`-URL erzeugen, in den Launcher eintragen und testen.

#### Option C: Eigener PC / VPS (dauerhaft, kostenlos möglich)

- **VPS** (z. B. Oracle Cloud „Always Free“ oder eigener Server): Repository klonen und `docker compose up -d` ausführen. Für HTTPS einen Reverse-Proxy (Caddy/Nginx) davor setzen und `LAGON_TRUST_PROXY=1` setzen. Ohne Docker: `node server/lagon-social-server.js --host=0.0.0.0 --port=47821 --data=/pfad/data.json`.
- **Eigener Windows-PC:** `node server/lagon-social-server.js --host=0.0.0.0` starten und Port `47821` im Router freigeben (oder mit Cloudflare Tunnel eine `https://`-URL erzeugen). Läuft nur, solange der PC an ist.
- **Docker-Compose:** `docker compose up -d --build`; Daten liegen im Volume `lagon-social-data`.

#### Sicherheits-Hinweise für öffentliches Hosting

- **`LAGON_TRUST_PROXY=1`** nur setzen, wenn der Server wirklich hinter einem Reverse-Proxy/Managed-Host steht, der `X-Forwarded-For` selbst setzt. Ohne Proxy bleibt es aus, sonst wären Rate-Limits per gefälschtem Header umgehbar.
- `LAGON_GITHUB_TOKEN` ist geheim halten (nur als Hosting-Env-Variable, nie im Repo oder Launcher).
- Backups: JSON-Datei bzw. GitHub-Datei regelmäßig sichern.
- Kostenlose Hosts schlafen oft bei Inaktivität ein – Presence/Online-Status kann dadurch verzögert wirken; Nachrichten/Freundschaften bleiben aber gespeichert.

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
- `X-Forwarded-For` wird nur mit `LAGON_TRUST_PROXY=1` (oder `--trust-proxy`) ausgewertet, damit Rate-Limits nicht per Header umgangen werden können.
- Optionaler GitHub-Backup-Sync (`LAGON_GITHUB_TOKEN`, `LAGON_GITHUB_REPO`) speichert die JSON-Daten in einem (privaten) GitHub-Repository, falls der Host keine persistente Platte hat.
