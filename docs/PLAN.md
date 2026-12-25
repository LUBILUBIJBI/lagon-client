# Lagon Client – Projektplan & Entscheidungen

Eigener Minecraft-Launcher + Client-Mods (Stück für Stück, ähnlich Lunar Client).
Name: **Lagon Client** (Lubi/LUBILUBIJBI + Dragon), kein Slogan.
Theme: chinesisch inspirierter, moderner **Blitzdrache** (schlangenartig, kein fetter Drache).

## Icon (Phase 0 – fertig, Stand v4 „Neuneck“)

- **Rahmen & Hintergrund (v4):** Keine Kachel / kein Hintergrund mehr – das Icon ist **komplett
  transparent** (auch in allen Zwischenräumen). Das Emblem sitzt in einem **Neuneck-Rahmen**
  (9 Ecken, Spitze oben, runde Ecken) wie der Lunar-Hexagon-Rahmen, nur als Neuneck. Goldener
  Verlauf `#fff2c0 → #f7c14f → #c6861a`; Rahmen-Mittleradius 233, Strichstärke 28 (512er-Raster).
  Emblem per Fit automatisch zentriert und so skaliert, dass 8 Einheiten Abstand zu jeder
  Rahmen-Innenkante bleiben (Faktor ≈ 0.6946).
- **Farben (Palette „Blitz“):** Körper Cyan (`#dff9ff → #56dcff → #1a74f0`), Stacheln Gold
  (`#fff6cc → #ffd257 → #f09a1a`), L Gold (`#fff2c0 → #f7c14f → #b87512`), **Kopf Sonnengelb**
  (`#fff7b0 → #ffdc3c → #ff9f1c`, Verlauf vom Schnauzenansatz zum Kiefer; v5 auf Wunsch statt
  Elektroblau) – leuchtet warm und hebt sich klar vom hellen Cyan-Hals ab.
- **Stacheln (v6, final):** Alle Stacheln sind gold – auch die zwei sichtbaren rückwärtigen
  Stacheln rechts am Stamm. Entfernt bleiben nur die unsichtbaren/verkümmerten rückwärtigen
  Stacheln (Hintergrund-Stacheln mit Spitze im L-Bereich, `in_l_near`, `L_BEHIND_MARGIN = 16`)
  und der blaue Stachel in der Schweifrolle. Die **10 Front-Stacheln, die auf dem L lagen
  (4 auf dem Stamm, 6 über dem Fußbalken), sind wieder drin**: `underMask` schneidet rund um
  jede Stachel-Silhouette einen 10 px breiten transparenten Spalt ins L, dadurch steht jeder
  Stachel als eigener goldener Stachel mit klarer Kante über dem L (kein Verschmelzen).
  Insgesamt 67 Front-Stacheln.
- **Kopf v3 (chinesischer Drache, Kopf nach OBEN):** langgezogene, steil nach oben gerichtete
  Schnauze mit eingerollten Nüstern, Brauengrat, Schlitzauge mit senkrechter Pupille, weit
  aufgerissenes, nach oben offenes Maul (3 Säbelzähne oben, 3 Hakenzähne unten), 3 Mähnen-Locken,
  3-strängiger Kinnbart, eingravierte Detail-Linien. Keine Hörner, keine Whisker.
  `A2_HEAD = (330, 116, -16, 0.78)`; Labor `tools/icon/head_lab.py` (Variante G), Vergleich
  `assets/branding/icon/head-redesign.png`.
- **Form:** großer, weicher Buchstabe **L**; der Drache schlingt sich um den Stamm, webt am
  Fuß-Balken hoch–runter, umrundet die Fußspitze und läuft unten zurück um die linke Ecke in den
  **Blitzschweif**. Runde Ecken am L (`rx=12`).
- **Saubere Linien:** Schuppenlinien sind dunkle Tusche-Schnitte (`#081731`), exakt auf die
  Vorder-Silhouette geclippt (keine goldenen Schnitt-Reste mehr über dem L); Augen- und
  Kopflinien ebenfalls Tusche, Pupille weiß. Echte Transparenz-Lücken zwischen den Schichten
  (Masken `underMask` / `behindMask` / `headGapMask`).
- **Badge (in-game vor dem Namen):** hochauflösende Textur in `assets/branding/badge/`:
  `lagon-badge.svg`, `lagon-badge-{32,64,128,256}.png` (Master 128×128, transparent, weißes
  Emblem im weißen Neuneck-Rahmen), Vorschau `badge-nametag.png` (Nametag/Tab/Chat; im Spiel
  16–24 GUI-Pixel zeichnen → bei GUI-Scale 2–4 scharf).
- **Finale Dateien:** `assets/branding/icon/` → `lagon-icon.svg`, `lagon-icon.ico` (16–256 px),
  `lagon-icon-{16,24,32,48,64,128,256,512}.png` (alle transparent); Vorschau `showcase.png`,
  Vorher/Nachher `icon-redesign.png`.
- **Weißes Client-Icon (für dunkle UI/HUD):** `lagon-icon-white.svg` + `lagon-icon-white-{16…512}.png`
  (reinweißes Emblem im weißen Neuneck-Rahmen, transparent); `lagon-icon-white-plain.svg` ohne
  Rahmen; Vorschau `white-frame-sheet.png`. Schnittlinien werden nur auf die Vordersilhouette
  gelegt, das L bleibt auch in weiß sauber.
- **Quellen/Generator:** `tools/icon/generate_concepts.py` (Geometrie, `compose()` → `LAST_PARTS`)
  und **`tools/icon/build_icons.py`** (einziger Build-Einstieg: Fit, Paletten, SVG/PNG/ICO, Weiß,
  Badge, Sheets → `python tools/icon/build_icons.py`).
- **Weitere Paletten** in `assets/branding/colors/` (Sheet `sheet-colors.png`): Blitz, Karmin
  (Rot + Gold, Kopf Bernstein), Violett (Mystisch), Jade (Grün + Gold, Kopf Smaragd).

## Launcher – Entscheidungen aus dem Fragenkatalog

- **Technik:** Electron + Node.js („wie Lunar“). Node.js wird per winget installiert
  (auf dem Rechner war nur Git, winget, Python, Chrome, .NET-Runtime vorhanden – kein Node/Java).
- **Java:** Launcher lädt die passende Java-Version automatisch pro Minecraft-Version
  (z. B. Java 21+ für moderne Versionen, Java 8 für 1.8.9).
- **Login:** Microsoft (Browser-/Device-Code-Login, Client-ID konfigurierbar) **und** Offline-Modus.
- **Versionen:** alle genannten – 1.7.x, 1.8.x, 1.21.11, 26.x. Fabric (und damit Lagon-Mods)
  nur wo verfügbar (ab 1.14); ältere Versionen starten als Vanilla.
- **Spielordner:** eigener Ordner (z. B. `%APPDATA%\.lagon`) als Standard, `.minecraft` im Launcher wählbar.
- **Mods:** wie Lunar – Lagon-Mods werden **im Spiel** (ClickGUI, Standard Rechts-Shift) ein- und
  ausgeschaltet; Fabric API automatisch;
  **Modrinth + CurseForge** als Unterstützung für Modpacks/Mods.
- **Erste Client-Mods (Reihenfolge):** HUD-Basics (CPS, Keystrokes, FPS, Koordinaten, Rüstung)
  → Bewegung (Toggle Sprint, Zoom, Fullbright, Auto-Sprint) → ClickGUI → Visuelle Extras.
  **Toggle Sprint:** vorhanden, Standard **aus**.
- **Fenster:** rahmenlos, eigenes dunkles Design.
- **Extras:** News/Changelog, Skin-Vorschau, Serverliste (die meistgespielten Server),
  Discord Rich Presence, Screenshot-Galerie.
- **Sprachen:** Deutsch, English, 中文 – beim Installieren wählbar.
- **RAM:** einstellbar mit Auto-Erkennung.
- **Updates:** Auto-Update (z. B. GitHub Releases).

## Launcher – Umsetzungsstand

- **Design „Inferno“:** tiefes Rot-Schwarz mit Sonnengelb und Glut-Rot (löst Nachtblau/Cyan ab),
  goldene Blitz-Akzente in Buttons, Fortschrittsbalken und Navigation.
- **Fertig:** Electron-Shell (rahmenlos, DE/EN/ZH), Offline-Login, Versions-Katalog
  (26.4.1, 1.21.11, 1.8.9, 1.7.10; Fabric-Schalter wo verfügbar), Installer (Java, Client,
  Bibliotheken, Natives, Assets, Fabric), Spielstart mit RAM-Auto/Manuell und Spielordner-Wahl,
  Microsoft-Device-Code-Login (Client-ID in den Einstellungen), Charakter-Seite mit 3D-Vorschau
  (Skin-Upload 64×64/64×32, Modell klassisch/schlank, Cape-Upload + Cape-Designer, Skin-Upload
  ins Microsoft-Konto, Lagon-Standardskin).
- **Microsoft-Login einrichten:** kostenloses Azure-Konto → „App-Registrierungen“ → „Neue
  Registrierung“ → Kontotyp „Persönliche Microsoft-Konten“ → unter „Authentifizierung“
  „Öffentliche Clientflows zulassen“ auf Ja → „Anwendungs-(Client-)ID“ in den Einstellungen
  eintragen. Kein Client-Secret, keine Redirect-URI nötig. Das Microsoft-Konto braucht ein
  Xbox-Profil und Minecraft: Java Edition (oder Game Pass).
- **Mods (neu, v0.2.0):** Seite „Mods“ mit Instance-/Version-Auswahl, Tabs „Installiert“ und
  „Durchsuchen“; Modrinth-Suche (Fabric, passend zur MC-Version, Icons als Data-URL),
  Ein-Klick-Installation des passenden Release in `versions/<key>/mods` (SHA1-geprüft,
  fabric.mod.json-validiert), eigene JARs hinzufügen, aktivieren/deaktivieren (`.disabled`)
  und entfernen. Kleiner Renderer-Hinweis: Mods brauchen Fabric-Instanzen.
- **Auto-Update (neu):** `updater.js` prüft beim Start GitHub-Releases (`repository.url` in
  package.json), lädt `Lagon.exe.new`, tauscht sie per PowerShell-Hilfsprozess nach dem Beenden
  aus und startet neu; Update-Pill in der Sidebar, Modal mit Fortschritt, Abschnitt in den
  Einstellungen. Logik mit `--smoke-update-modal` getestet (echter GitHub-Austausch erst mit
  Repo/Release möglich). Stolperstein in Smoke-Tests: gleiche `const`-Namen in `executeJavaScript`
  (immer in eine IIFE kapseln).
- **Stop-Launch (neu, v0.3.0):** Der Spielen-Button wird während des Starts/Laufens zum
  roten „Spiel wird beendet…“-Button (Stop-Icon). Beim Start bricht `launch:cancel` ab, bei
  laufendem Spiel beendet `game:stop` den Java-Prozess per `taskkill /T /F`; Status „Spiel
  gestoppt.“ / „Start abgebrochen.“. Beim Schließen des Launchers wird das Spiel mit beendet.
- **Modpacks (neu, v0.3.0):** Menüpunkt „Modpacks“ – Modrinth-Suche (Projekttyp `modpack`,
  Fabric, Icons), Installation als isolierte Instanz `versions/<slug>` (eigener Spielordner
  `versions/<slug>/game`): passende Version wird automatisch gewählt (stabil vor Alpha,
  dann neueste MC-Version, bevorzugt vorhandene Runtimes), `.mrpack` → `modrinth.index.json`,
  Vanilla/Fabric-Basis aus dem gemeinsamen Cache, Mod-Downloads (SHA1-geprüft) + Overrides,
  Loader-Version ggf. aus dem Index. Entfernen über die Modpack-Liste. Echte Installation
  getestet mit „Remarkably Optimized“ (26.4.1, 26 Mods, 121 s).
- **Lagon Mods (v0.3.0 → v0.5.0, im Spiel einstellbar):** eingebaute Fabric-Client-Mods
  **Zoom** (Taste halten, Standard Linke Alt, Stärke 10–90 %) und **Fullbright** (Taste
  umschalten, Standard F8, Stufe 0–15). Einstellungen werden **im Spiel** über das
  Lagon-ClickGUI (Standard Rechts-Shift) gesetzt: Toggle-Schalter, Tastenaufnahme,
  Schieberegler, Konfliktprüfung, alles wird sofort in `config/lagon-mods.properties`
  (Spielordner) gespeichert und beim Start geladen. Die Launcher-Seite „Lagon Mods“ ist nur
  noch Info/Hinweis – der Launcher setzt keine `-Dlagon.mod.*`-Properties mehr und
  überschreibt nichts. Java-Seite `lagon-mods/` (eigenes `build.ps1`, JDK 25, kompiliert gegen
  die 26.4.1-Client-Jar; 26.4.1 nutzt SDL-Scancodes statt GLFW: Links-Alt 226, F8 65,
  Rechts-Shift 229, Maus Links = Button 1). Mixins: `CameraMixin` (`Camera.calculateFov`),
  `LightmapMixin` (`LightmapRenderStateExtractor.extract` → `ambientColor`), `KeyboardInputMixin`
  (`KeyboardHandler.keyPress(JILKeyEvent;)V`). Der Launcher kopiert `lagon-mods.jar` beim Start
  nach `lagon-mods/` (normale Instanzen, geladen per `-Dfabric.addMods=…`) bzw.
  `versions/<key>/game/mods` (Modpacks). Im Spiel getestet (26.4.1, Fabric 0.20.1, Singleplayer):
  Menü öffnet mit Rechts-Shift, Fullbright-Toggle + Tastenaufnahme + Regler speichern, Zoom
  (Linke Alt halten) verkleinert das Sichtfeld, Fullbright hellt die Nacht sichtbar auf, Werte
  überleben einen Neustart; Start-Log: `[LagonMods] geladen … Mixin-Ziele=3/3`.
- **Echte App / Installer (neu, v0.4.0):** `Lagon-Setup.exe` (NSIS, oneClick, pro Benutzer,
  ohne Admin) installiert nach `%LOCALAPPDATA%\Programs\lagon-client` und legt Startmenü-
  Eintrag „Lagon Client“ (AUMID `client.lagon.launcher` → erscheint bei Windows-Suche), Desktop-
  Verknüpfung, Apps-&-Features-Eintrag und Deinstaller an. Portable `Lagon.exe` bleibt als
  Alternative. Getestet: Silent-Install, `Get-StartApps` zeigt „Lagon Client“, Start des
  installierten Spiels per Smoke-Test. Wichtig: electron-builder direkt aus `launcher/`
  bauen (ohne `--prepackaged`) – nur so bekommt die installierte `Lagon.exe` Lagon-Icon
  und Versionsinfos (ProductName Lagon, 0.4.0) statt Electron-Icon/45.8.2; `app.asar` +
  `extraResources` (lagon-assets, lagon-runtime) werden dabei ebenfalls korrekt gepackt.
- **Auto-Update v2 (neu, v0.4.0):** Repo `LUBILUBIJBI/lagon-client` in package.json.
  Installierte App lädt `Lagon-Setup.exe` nach `%TEMP%\LagonUpdate`, ein Helfer (per
  `cmd /c start` + verstecktem PowerShell, weil direkt detached gestartetes powershell.exe
  unter Windows sofort wieder endet!) wartet auf das Ende des Launchers, installiert still
  (`/S`), startet `Lagon.exe` neu und logs nach `%TEMP%\LagonUpdate\update.log`. Portable
  tauscht `Lagon.exe.new` aus. Fehler behoben: `createWindow()` rief `checkUpdateInBackground()`
  außerhalb ihres Scopes auf (ReferenceError-Dialog nach 2,5 s) → indirekt über
  `triggerBackgroundUpdateCheck`. End-to-End-Helfertest (Install + Neustart) erfolgreich.
- **Noch offen:** Installations-/Starttest 1.21.11 und 26.4.1 (1.8.9/26.4.1 vanilla und
  26.4.1-Fabric mit Lagon-Mods + Sodium wurden gestartet; Lagon-Mods im Spiel verifiziert).
  Lagon-Mods für 1.21.11 (eigener Build gegen die 1.21.11-Jar) und 1.8.9/1.7.10 (Vanilla,
  separate Mod-Loader nötig). Skin/Cape im Spiel (Lagon-Mods, geplant), CurseForge, Extras-Seite.
  Animierte Capes sind als spätere Premium-Funktion vorgemerkt.
- **Download/EXE:** `npm run build` in `launcher/` startet electron-builder direkt
  (`electron-builder --win --x64`, kein `tools/build_exe.js` mehr, Ausgabe nach `release/`)
  und baut `release/Lagon-Setup.exe` (Installer, ca. 116 MB) und `release/Lagon.exe`
  (Portable, ca. 105 MB). GitHub-Workflow `.github/workflows/release.yml` baut beide bei
  Tags `v*` und hängt sie an das Release; README verlinkt die direkten Latest-Downloads
  (`releases/latest/download/Lagon-Setup.exe` bzw. `Lagon.exe`). (Code-Signing fehlt noch →
  SmartScreen-Hinweis „Trotzdem ausführen“.)

## Nächste Schritte (Roadmap)

1. **Icon** – fertig (v6 final).
2. **Launcher** – fertig (v0.5.0): Grundgerüst, Login, Versionen, Start, Charakter-, Mods-,
   Modpacks-, Lagon-Mods-Seite, Stop-Launch, Installer und Auto-Update; GitHub-Repo und
   Release v0.4.0 sind veröffentlicht, v0.5.0 bringt die In-Game-Mod-Einstellungen. Es fehlen
   Extras und Feinschliff.
3. **In-Game** – begonnen: Lagon-Mods (Zoom, Fullbright, ClickGUI) laufen auf Fabric 26.4.1;
   weiter mit HUD (Keystrokes, CPS, FPS, Koordinaten), Bewegung, weiteren ClickGUI-Modulen,
   visuellen Extras und Skin-/Cape-Anzeige im Spiel.
