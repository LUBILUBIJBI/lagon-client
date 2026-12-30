# Lagon Client

The best Minecraft client – all-in-one launcher (Electron) with built-in Fabric client mods, configured in game.

## Download

**[⬇ Lagon Client installieren (Windows, 64 Bit)](https://github.com/LUBILUBIJBI/lagon-client/releases/latest/download/Lagon-Setup.exe)**

Ein Klick, fertig – der Installer richtet Lagon Client als richtige App ein (kein Java, kein Node):

- **Startmenü:** Windows-Taste drücken, „Lagon“ tippen → **Lagon Client** erscheint (wie Lunar Client)
- **Desktop-Verknüpfung** und Eintrag unter **Apps & Features** mit Deinstaller
- Installation pro Benutzer nach `%LOCALAPPDATA%\Programs\lagon-client`, keine Admin-Rechte nötig
- Angezeigt wird die App als **Lagon Client** (Icon + Name, Taskleiste, Startmenü)
- Windows fragt beim ersten Start evtl. nach „Weitere Informationen → Trotzdem ausführen“
  (die Datei ist noch nicht signiert – das ist normal bei kostenlosen Eigenbauten)
- Beim ersten Start wird einmal die Sprache gewählt (Deutsch, English, 中文, Español, Français, Português (Brasil), Русский, 日本語, 한국어)
- Spielordner: `%APPDATA%\.lagon` (in den Einstellungen änderbar)

**Portable Variante (ohne Installation):**
[Lagon.exe herunterladen](https://github.com/LUBILUBIJBI/lagon-client/releases/latest/download/Lagon.exe)
– eine einzelne Datei, Doppelklick, fertig. **Alle Releases:**
[github.com/LUBILUBIJBI/lagon-client/releases](https://github.com/LUBILUBIJBI/lagon-client/releases/latest)

## Features (Stand)

- Frameless Dark-UI, Theme **Inferno** (Rot + Sonnengelb)
- **Spielen:** Version wählen, Offline-Profil oder Microsoft-Login, RAM automatisch/manuell
- **Versionen & Modpacks:** 26.4.1, 26.3, 1.21.11 (mit Fabric), 1.20.1, 1.8.9, 1.7.10 (Vanilla) – Modpacks (Modrinth, eigenes Modpack erstellen, Verwalten) sind direkt in **Versionen** integriert; Gift-Packs erscheinen erst nach dem ersten Spielen einer 1.20.x-Version; automatischer Java-Download
- **Charakter:** 3D-Skin-Vorschau, Skin-Upload (64×64 / 64×32), Modell klassisch/schlank,
  Cape-Upload + Cape-Designer (kostenlos), animierte Capes später als Premium
- **Mods:** Modrinth-Suche mit Icons, Ein-Klick-Installation passend zur Version,
  eigene JAR-Dateien hinzufügen, aktivieren/deaktivieren, entfernen (für Fabric-Instanzen)
- **Modpacks:** in Versionen integriert ? Modrinth-Modpacks installieren, eigenes Modpack erstellen, Mods verwalten, Gift-Packs (Create: Complete/Pure) nach 1.20-Spielstand
- **Lagon Mods:** eingebaute Fabric-Client-Mods **Zoom** und **Fullbright**, eingestellt **im Spiel**
  über das Lagon-Menü (Standard: Rechts-Shift) – Tasten, Stärke, an/aus, automatisch gespeichert in
  `config/lagon-mods.properties`; Quelle in `lagon-mods/`, alle Versionen zusammen bauen mit `lagon-mods/build-all.ps1` (26.4/26.4.1, 26.3, 1.21.11)
- **Stop-Launch:** „Spielen“ wird während Start/Lauf zum Stop-Button (bricht Start ab bzw.
  beendet das Spiel sauber)
- **Microsoft-Login:** Device-Code-Flow, Client-ID in den Einstellungen
- **Echte Windows-App:** Installer mit Startmenü-Eintrag „Lagon Client“, Desktop-Verknüpfung,
  Apps-&-Features-Eintrag und Deinstaller (pro Benutzer, ohne Admin); zusätzlich portable EXE
- **Hintergrund-Drachen:** animierte Inferno-Drachen im Launcher-Hintergrund (Qualit?tsstufen Aus/Niedrig/Mittel/Hoch/Max)
- **Lagon Social:** Lagon Account, Freunde, Global Chat, DMs und Presence (Spielstatus) – Details in `docs/SOCIAL.md`
- **Extras:** Screenshot-Galerie (letzte Ingame-Screenshots mit Vorschau), Mod-Liste einer Version kopieren, Diagnose-Text für Support, Schnellzugriff auf Spielordner/Logs/Versionen & GitHub-Links
- **Lagon-Mods HUD-Editor:** Module lassen sich verschieben und rasten auf ein 4px-Raster bzw. magnetisch an Bildschirmrand/Mitte ein
- **Auto-Update:** Beim Start fragt die App das neueste GitHub-Release ab und lädt es auf Klick
  herunter: die installierte Version führt `Lagon-Setup.exe` still aus und startet neu, die
  portable Version tauscht `Lagon.exe` aus (auch manuell in den Einstellungen)
- Offline-Modus läuft ohne Konto (Einzelspieler / lokale Welten / eigene Server)

## Lagon Social (Account, Freunde & Chat)

- **Lagon Account** getrennt vom Minecraft-Login (Registrieren / Anmelden / Abmelden direkt im Launcher unter **Social**)
- **Freunde:** Anfragen senden/annehmen/ablehnen/zurückziehen/entfernen, Suche, Online-/Offline-/Spielstatus
- **Chat:** Global Chat + Direktnachrichten nur zwischen Freunden, Ungelesen-Badges, Toasts, `@Username`-Hervorhebung, eigene Nachrichten löschen, Status-Text
- **Presence:** Freunde sehen automatisch, welches Modpack / welche Version du gerade spielst
- **Ökosystem:** Sidebar-Account-Widget, Lagon-Account-Schnellzugriff auf der Spielen-Seite, Social-Server-Karte in den Einstellungen, Ctrl+2 Schnellzugriff
- **Standard:** eingebetteter lokaler Server (`127.0.0.1:47821`) – funktioniert sofort auf diesem PC
- **Für Freunde im Internet:** Server öffentlich hosten (`Dockerfile`, `render.yaml`, `railway.toml` oder `docker compose up -d` liegen bereit), erreichbare URL in den Einstellungen eintragen → Schritt-für-Schritt-Anleitung (kostenlos mit Render/Railway/VPS) in [docs/SOCIAL.md](docs/SOCIAL.md)

## Selbst bauen

Voraussetzungen: Node.js + npm, Windows 64 Bit.

```powershell
cd launcher
npm install
npm run build
```

Ergebnis:
- `release/Lagon-Setup.exe` – Installer (richtige App mit Startmenü/Desktop/Deinstaller, ca. 116 MB)
- `release/Lagon.exe` – portable EXE (ca. 105 MB)

`npm run build` startet direkt electron-builder: verpackt die App als ASAR, setzt Lagon-Icon
und Versionsinfos in `Lagon.exe`, legt Assets + adm-zip als `extraResources` dazu und baut
daraus Installer und portable Variante.

**Release auf GitHub:** Tag pushen (z. B. `git tag v0.4.1 && git push --tags`) – der Workflow
`.github/workflows/release.yml` baut `Lagon-Setup.exe` und `Lagon.exe` automatisch und hängt
beide an das Release. Die Download-Links oben zeigen immer auf das neueste Release.

**Auto-Update:** In `launcher/package.json` steht unter `repository.url` das Repo
`LUBILUBIJBI/lagon-client`. Die App liest daraus das Repo und vergleicht ihre Version
(`package.json` → `version`) mit dem neuesten Release-Tag. Für ein Update reicht ein neuer
Tag mit höherer Version – der Rest läuft über GitHub Actions und den Auto-Updater.

## Struktur

```
launcher/        Electron-App (src/main, src/preload, src/renderer)
tools/           Icon-Pipeline (tools/icon), Testmod
assets/          Branding / Icons
docs/            PLAN.md, Screenshots
release/         Build-Ergebnis (Lagon-Setup.exe, Lagon.exe)
```
