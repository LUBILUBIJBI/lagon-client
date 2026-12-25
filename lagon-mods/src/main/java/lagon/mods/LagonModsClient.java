package lagon.mods;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Properties;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.CloudStatus;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.server.level.ParticleStatus;

/**
 * Lagon Mods – Client-Einstieg.
 * Liest und speichert die Einstellungen im Spiel (config/lagon-mods.properties).
 * Alle Mods werden im Spiel über das Lagon-Menü (Standard: Rechts-Shift) eingestellt.
 * Tasten sind SDL-Scancodes (Minecraft 26.4.1 / InputConstants.KEY_*).
 */
public final class LagonModsClient implements ClientModInitializer {
    // SDL-Scancodes (Minecraft 26.4.1 nutzt SDL statt GLFW; Werte == InputConstants.KEY_*)
    public static final int KEY_ESCAPE = 41;
    public static final int KEY_SPACE = 44;
    public static final int KEY_LSHIFT = 225;
    public static final int KEY_LCTRL = 224;
    public static final int KEY_RSHIFT = 229;
    public static final int KEY_RALT = 230;

    // ------------------------------------------------------------ Zoom / Fullbright
    public static volatile boolean zoomEnabled = true;
    public static volatile int zoomKey = 226; // Left Alt
    /** Zoom-Stärke 0.10–0.90 (Sichtfeld-Multiplikator = 1 - Stärke). */
    public static volatile float zoomStrength = 0.68f;

    public static volatile boolean fullbright = false;
    public static volatile int fullbrightKey = 65; // F8
    /** Helligkeitsstufe 0–15 (15 = volle Helligkeit). */
    public static volatile int fullbrightLevel = 15;

    public static volatile int openKey = 229; // Right Shift

    // ------------------------------------------------------------ Toggle Sprint
    public static volatile boolean sprintEnabled = false;
    /** 0 = Toggle (Taste schaltet um), 1 = Always Sprint (automatisch beim Vorwärtsgehen). */
    public static volatile int sprintMode = 0;
    public static volatile int sprintKey = 224; // Left Ctrl
    /** Laufzeit-Zustand des Toggle-Sprints (nicht gespeichert). */
    public static volatile boolean sprintToggled = false;

    // ------------------------------------------------------------ FPS Boost
    public static volatile boolean fpsBoost = false;
    private static boolean fpsBoostApplied = false;
    private static ParticleStatus oldParticles = null;
    private static Boolean oldShadows = null;
    private static Integer oldBiomeBlend = null;
    private static CloudStatus oldClouds = null;

    /** Setzt bei aktivem FPS-Boost schonende Grafikoptionen (Partikel, Schatten, Wolken, Biome-Blend). */
    public static void setFpsBoost(Minecraft mc, boolean on) {
        fpsBoost = on;
        if (mc == null || mc.options == null) return;
        Options o = mc.options;
        try {
            if (on) {
                if (fpsBoostApplied) return;
                oldParticles = o.particles().get();
                oldShadows = o.entityShadows().get();
                oldBiomeBlend = o.biomeBlendRadius().get();
                oldClouds = o.cloudStatus().get();
                o.particles().set(ParticleStatus.MINIMAL);
                o.entityShadows().set(false);
                o.biomeBlendRadius().set(0);
                o.cloudStatus().set(CloudStatus.OFF);
                fpsBoostApplied = true;
            } else if (fpsBoostApplied) {
                if (oldParticles != null) o.particles().set(oldParticles);
                if (oldShadows != null) o.entityShadows().set(oldShadows);
                if (oldBiomeBlend != null) o.biomeBlendRadius().set(oldBiomeBlend);
                if (oldClouds != null) o.cloudStatus().set(oldClouds);
                fpsBoostApplied = false;
            }
        } catch (Throwable err) {
            System.err.println("[LagonMods] FPS-Boost fehlgeschlagen: " + err);
        }
    }

    /** Wird jeden Frame aufgerufen und wendet den FPS-Boost bei Bedarf einmalig an. */
    public static void ensureFpsBoost(Minecraft mc) {
        if (fpsBoost && !fpsBoostApplied) setFpsBoost(mc, true);
    }

    // ------------------------------------------------------------ Free Look
    public static volatile boolean freeLookEnabled = false;
    public static volatile int freeLookKey = 25; // V
    public static volatile boolean freeLookKeyDown = false;
    public static volatile float freeLookYaw = 0f;
    public static volatile float freeLookPitch = 0f;

    // ------------------------------------------------------------ HUD allgemein
    /** Globale HUD-Größe (0.5–2.0). */
    public static volatile float hudScale = 1.0f;
    public static volatile boolean hudBgEnabled = true;
    /** Hintergrundfarbe als RGB (0xRRGGBB). */
    public static volatile int hudBgColor = 0x000000;
    /** Deckkraft des HUD-Hintergrunds (0.0–1.0). */
    public static volatile float hudBgOpacity = 0.55f;

    // ------------------------------------------------------------ HUD-Module
    public static volatile boolean keystrokesEnabled = true;
    /** false = WASD/Maus kompakt, true = komplette Tastatur + alle Maustasten. */
    public static volatile boolean keystrokesFull = false;
    public static volatile boolean keystrokesShowMouse = true;

    public static volatile boolean cpsEnabled = true;
    public static volatile boolean fpsEnabled = true;
    public static volatile boolean tpsEnabled = true;

    public static volatile boolean coordsEnabled = true;
    public static volatile boolean coordsShowDirection = true;

    public static volatile boolean armorEnabled = true;
    public static volatile boolean armorShowDurability = true;

    public static volatile boolean inventoryEnabled = true;
    public static volatile boolean inventoryShowEmpty = true;

    // ------------------------------------------------------------ Crosshair / Attack Indicator
    public static volatile boolean crosshairEnabled = true;
    /** 0 Plus, 1 Punkt, 2 Kreis, 3 X, 4 Quadrat, 5 Custom (Pixel-Editor). */
    public static volatile int crosshairPreset = 0;
    public static volatile float crosshairSize = 1.0f;
    public static volatile int crosshairColor = 0xFFFFFF;
    /** Crosshair-Farbe passt sich an: Gegner rot, freundliche Mobs grün, Blöcke gold. */
    public static volatile boolean crosshairTargets = true;
    /** 11x11-Pixelraster für das eigene Crosshair (121 Zeichen '0'/'1'). */
    public static volatile String crosshairCustom = defaultCustomCrosshair();

    public static volatile boolean attackIndicatorEnabled = true;
    /** 0 = Ring um das Crosshair, 1 = Balken unter dem Crosshair. */
    public static volatile int attackIndicatorStyle = 0;
    public static volatile float attackIndicatorSize = 1.0f;
    public static volatile int attackIndicatorColor = 0xFFFFFF;

    // ------------------------------------------------------------ HUD-Positionen (verschiebbar, -1 = Standard)
    public static volatile int posFpsX = -1, posFpsY = -1;
    public static volatile int posTpsX = -1, posTpsY = -1;
    public static volatile int posCoordsX = -1, posCoordsY = -1;
    public static volatile int posKeystrokesX = -1, posKeystrokesY = -1;
    public static volatile int posCpsX = -1, posCpsY = -1;
    public static volatile int posArmorX = -1, posArmorY = -1;
    public static volatile int posInventoryX = -1, posInventoryY = -1;

    public static int[] getPos(String id) {
        switch (id) {
            case "fps": return new int[] { posFpsX, posFpsY };
            case "tps": return new int[] { posTpsX, posTpsY };
            case "coords": return new int[] { posCoordsX, posCoordsY };
            case "keystrokes": return new int[] { posKeystrokesX, posKeystrokesY };
            case "cps": return new int[] { posCpsX, posCpsY };
            case "armor": return new int[] { posArmorX, posArmorY };
            case "inventory": return new int[] { posInventoryX, posInventoryY };
            default: return new int[] { -1, -1 };
        }
    }

    public static void setPos(String id, int x, int y) {
        switch (id) {
            case "fps": posFpsX = x; posFpsY = y; break;
            case "tps": posTpsX = x; posTpsY = y; break;
            case "coords": posCoordsX = x; posCoordsY = y; break;
            case "keystrokes": posKeystrokesX = x; posKeystrokesY = y; break;
            case "cps": posCpsX = x; posCpsY = y; break;
            case "armor": posArmorX = x; posArmorY = y; break;
            case "inventory": posInventoryX = x; posInventoryY = y; break;
            default: break;
        }
    }

    public static void resetPositions() {
        posFpsX = -1; posFpsY = -1;
        posTpsX = -1; posTpsY = -1;
        posCoordsX = -1; posCoordsY = -1;
        posKeystrokesX = -1; posKeystrokesY = -1;
        posCpsX = -1; posCpsY = -1;
        posArmorX = -1; posArmorY = -1;
        posInventoryX = -1; posInventoryY = -1;
        saveConfig();
    }

    // ------------------------------------------------------------ Laufzeit
    public static volatile boolean zoomKeyDown = false;
    public static final Set<Integer> keysDown = ConcurrentHashMap.newKeySet();
    public static final Set<Integer> mouseDown = ConcurrentHashMap.newKeySet();

    private static final ArrayDeque<Long> leftClicks = new ArrayDeque<>();
    private static final ArrayDeque<Long> rightClicks = new ArrayDeque<>();
    private static final Object CLICK_LOCK = new Object();

    private static final ArrayDeque<Long> tickTimes = new ArrayDeque<>();
    private static final Object TICK_LOCK = new Object();
    private static volatile float currentTps = 20.0f;

    private static final String FILE_NAME = "lagon-mods.properties";
    private static Path configFile;

    @Override
    public void onInitializeClient() {
        configFile = FabricLoader.getInstance().getConfigDir().resolve(FILE_NAME);
        loadConfig();
        Mixins selfTest = checkMixins();
        System.out.println("[LagonMods] geladen – Zoom=" + zoomEnabled + " (Taste " + zoomKey + ", Stärke "
            + Math.round(zoomStrength * 100) + "%), Fullbright=" + fullbright + " (Taste " + fullbrightKey
            + ", Stufe " + fullbrightLevel + "), Menü-Taste " + openKey + ", Sprint=" + sprintEnabled
            + " (Modus " + sprintMode + ", Taste " + sprintKey + "), HUD-Scale=" + hudScale
            + ", Datei " + configFile + ", Mixin-Ziele=" + selfTest.loaded + "/" + selfTest.total);
        if (selfTest.error != null) System.err.println("[LagonMods] Mixin-Fehler: " + selfTest.error);
    }

    private static final class Mixins {
        int loaded;
        int total;
        String error;
    }

    /** Lädt die Mixin-Zielklassen früh, damit ein fehlgeschlagener Mixin sofort im Log auffällt. */
    private static Mixins checkMixins() {
        Mixins result = new Mixins();
        String[] targets = {
            "net.minecraft.client.Camera",
            "net.minecraft.client.KeyboardHandler",
            "net.minecraft.client.MouseHandler",
            "net.minecraft.client.renderer.LightmapRenderStateExtractor",
            "net.minecraft.client.gui.Hud",
            "net.minecraft.client.player.LocalPlayer",
            "net.minecraft.client.multiplayer.ClientPacketListener"
        };
        result.total = targets.length;
        for (String target : targets) {
            try {
                Class.forName(target, false, LagonModsClient.class.getClassLoader());
                result.loaded++;
            } catch (Throwable err) {
                if (result.error == null) result.error = target + ": " + err;
            }
        }
        return result;
    }

    // ------------------------------------------------------------ Zoom / Fullbright

    /** Momentaner FOV-Multiplikator für den Zoom (1.0 = kein Zoom). */
    public static float zoomFovMultiplier() {
        if (!zoomEnabled || !zoomKeyDown) return 1.0f;
        return Math.max(0.10f, 1.0f - zoomStrength);
    }

    public static void toggleFullbright() {
        fullbright = !fullbright;
        saveConfig();
    }

    public static void setZoomStrength(float value) {
        zoomStrength = clampFloat(value, 0.10f, 0.90f);
    }

    public static void setFullbrightLevel(int value) {
        fullbrightLevel = Math.max(0, Math.min(15, value));
    }

    public static boolean isUsableKey(int key) {
        return key > 0 && key < 512;
    }

    // ------------------------------------------------------------ Sprint

    /** Wird am Anfang von LocalPlayer.aiStep aufgerufen. */
    public static void applySprint(LocalPlayer player) {
        if (!sprintEnabled || player == null || player.input == null) return;
        if (player.input.keyPresses == null) return;
        boolean forward = player.input.keyPresses.forward() && !player.input.keyPresses.shift();
        if (!forward) return;
        if (sprintMode == 1 || sprintToggled) {
            if (!player.isSprinting()) player.setSprinting(true);
        }
    }

    public static void toggleSprint() {
        sprintToggled = !sprintToggled;
    }

    /** Wird beim Drücken der Sprint-Taste (nur ohne offenes Menü) aufgerufen. */
    public static void handleSprintKey() {
        if (!sprintEnabled || sprintMode != 0) return;
        sprintToggled = !sprintToggled;
    }

    // ------------------------------------------------------------ Eingaben (Keystrokes / CPS)

    public static void onKeyState(int key, boolean down) {
        if (key <= 0 || key >= 512) return;
        if (down) keysDown.add(key);
        else keysDown.remove(key);
    }

    public static boolean isKeyDown(int key) {
        return keysDown.contains(key);
    }

    public static void onMouseButton(int button, boolean down, boolean playing) {
        if (button <= 0) return;
        if (down) mouseDown.add(button);
        else mouseDown.remove(button);
        if (!down || !playing) return;
        long now = System.currentTimeMillis();
        synchronized (CLICK_LOCK) {
            if (button == 1) {
                leftClicks.addLast(now);
                pruneClicks(leftClicks, now);
            } else if (button == 3) {
                rightClicks.addLast(now);
                pruneClicks(rightClicks, now);
            }
        }
    }

    public static boolean isMouseDown(int button) {
        return mouseDown.contains(button);
    }

    private static void pruneClicks(ArrayDeque<Long> queue, long now) {
        while (!queue.isEmpty() && now - queue.peekFirst() > 1000L) queue.pollFirst();
    }

    public static int getCps(boolean left) {
        long now = System.currentTimeMillis();
        synchronized (CLICK_LOCK) {
            ArrayDeque<Long> queue = left ? leftClicks : rightClicks;
            pruneClicks(queue, now);
            return queue.size();
        }
    }

    public static void clearInputState() {
        keysDown.clear();
        mouseDown.clear();
    }

    // ------------------------------------------------------------ TPS (Server-Ticks)

    /** Wird bei jedem ClientboundSetTimePacket (Server-Tick) aufgerufen. */
    public static void onServerTick() {
        long now = System.currentTimeMillis();
        synchronized (TICK_LOCK) {
            if (!tickTimes.isEmpty() && now - tickTimes.peekLast() > 1500L) tickTimes.clear();
            tickTimes.addLast(now);
            while (!tickTimes.isEmpty() && now - tickTimes.peekFirst() > 2000L) tickTimes.pollFirst();
            float tps = tickTimes.size() / 2.0f;
            if (tps > 20.0f) tps = 20.0f;
            currentTps = tps;
        }
    }

    public static float getTps() {
        synchronized (TICK_LOCK) {
            if (!tickTimes.isEmpty() && System.currentTimeMillis() - tickTimes.peekLast() > 3000L) {
                tickTimes.clear();
                currentTps = 20.0f;
            }
        }
        return currentTps;
    }

    // ------------------------------------------------------------ Farben

    public static int hudBgArgb() {
        int alpha = Math.round(clampFloat(hudBgOpacity, 0.0f, 1.0f) * 255.0f);
        return (alpha << 24) | (hudBgColor & 0xFFFFFF);
    }

    public static String colorHex(int rgb) {
        return String.format("#%06X", rgb & 0xFFFFFF);
    }

    public static String defaultCustomCrosshair() {
        char[] cells = new char[121];
        Arrays.fill(cells, '0');
        for (int i = 1; i <= 3; i++) {
            cells[5 * 11 + i] = '1';
            cells[5 * 11 + (10 - i)] = '1';
            cells[i * 11 + 5] = '1';
            cells[(10 - i) * 11 + 5] = '1';
        }
        return new String(cells);
    }

    public static boolean customPixel(int col, int row) {
        String grid = crosshairCustom;
        if (grid == null || grid.length() != 121) return false;
        return grid.charAt(row * 11 + col) == '1';
    }

    public static void toggleCustomPixel(int col, int row) {
        if (col < 0 || col > 10 || row < 0 || row > 10) return;
        char[] cells = (crosshairCustom != null && crosshairCustom.length() == 121)
            ? crosshairCustom.toCharArray()
            : defaultCustomCrosshair().toCharArray();
        int index = row * 11 + col;
        cells[index] = cells[index] == '1' ? '0' : '1';
        crosshairCustom = new String(cells);
    }

    // ------------------------------------------------------------ Config

    public static void loadConfig() {
        if (configFile == null || !Files.isRegularFile(configFile)) return;
        Properties p = new Properties();
        try (InputStream in = Files.newInputStream(configFile)) {
            p.load(in);
        } catch (IOException err) {
            System.err.println("[LagonMods] Einstellungen konnten nicht gelesen werden: " + err);
            return;
        }
        zoomEnabled = bool(p, "zoomEnabled", zoomEnabled);
        zoomKey = key(p, "zoomKey", zoomKey);
        zoomStrength = clampFloat(parseFloat(p.getProperty("zoomStrength"), zoomStrength), 0.10f, 0.90f);
        fullbright = bool(p, "fullbright", fullbright);
        fullbrightKey = key(p, "fullbrightKey", fullbrightKey);
        fullbrightLevel = Math.max(0, Math.min(15, parseInt(p.getProperty("fullbrightLevel"), fullbrightLevel)));
        openKey = key(p, "openKey", openKey);

        sprintEnabled = bool(p, "sprintEnabled", sprintEnabled);
        sprintMode = Math.max(0, Math.min(1, parseInt(p.getProperty("sprintMode"), sprintMode)));
        sprintKey = key(p, "sprintKey", sprintKey);

        freeLookEnabled = bool(p, "freeLookEnabled", freeLookEnabled);
        freeLookKey = key(p, "freeLookKey", freeLookKey);
        fpsBoost = bool(p, "fpsBoost", fpsBoost);

        hudScale = clampFloat(parseFloat(p.getProperty("hudScale"), hudScale), 0.5f, 2.0f);
        hudBgEnabled = bool(p, "hudBgEnabled", hudBgEnabled);
        hudBgColor = color(p, "hudBgColor", hudBgColor);
        hudBgOpacity = clampFloat(parseFloat(p.getProperty("hudBgOpacity"), hudBgOpacity), 0.0f, 1.0f);

        keystrokesEnabled = bool(p, "keystrokesEnabled", keystrokesEnabled);
        keystrokesFull = bool(p, "keystrokesFull", keystrokesFull);
        keystrokesShowMouse = bool(p, "keystrokesShowMouse", keystrokesShowMouse);
        cpsEnabled = bool(p, "cpsEnabled", cpsEnabled);
        fpsEnabled = bool(p, "fpsEnabled", fpsEnabled);
        tpsEnabled = bool(p, "tpsEnabled", tpsEnabled);
        coordsEnabled = bool(p, "coordsEnabled", coordsEnabled);
        coordsShowDirection = bool(p, "coordsShowDirection", coordsShowDirection);
        armorEnabled = bool(p, "armorEnabled", armorEnabled);
        armorShowDurability = bool(p, "armorShowDurability", armorShowDurability);
        inventoryEnabled = bool(p, "inventoryEnabled", inventoryEnabled);
        inventoryShowEmpty = bool(p, "inventoryShowEmpty", inventoryShowEmpty);

        posFpsX = posX(p, "fps", posFpsX); posFpsY = posY(p, "fps", posFpsY);
        posTpsX = posX(p, "tps", posTpsX); posTpsY = posY(p, "tps", posTpsY);
        posCoordsX = posX(p, "coords", posCoordsX); posCoordsY = posY(p, "coords", posCoordsY);
        posKeystrokesX = posX(p, "keystrokes", posKeystrokesX); posKeystrokesY = posY(p, "keystrokes", posKeystrokesY);
        posCpsX = posX(p, "cps", posCpsX); posCpsY = posY(p, "cps", posCpsY);
        posArmorX = posX(p, "armor", posArmorX); posArmorY = posY(p, "armor", posArmorY);
        posInventoryX = posX(p, "inventory", posInventoryX); posInventoryY = posY(p, "inventory", posInventoryY);

        crosshairEnabled = bool(p, "crosshairEnabled", crosshairEnabled);
        crosshairPreset = Math.max(0, Math.min(5, parseInt(p.getProperty("crosshairPreset"), crosshairPreset)));
        crosshairSize = clampFloat(parseFloat(p.getProperty("crosshairSize"), crosshairSize), 0.5f, 3.0f);
        crosshairColor = color(p, "crosshairColor", crosshairColor);
        crosshairTargets = bool(p, "crosshairTargets", crosshairTargets);
        String grid = p.getProperty("crosshairCustom");
        if (grid != null) {
            grid = grid.trim();
            if (grid.length() == 121 && grid.matches("[01]+")) crosshairCustom = grid;
        }

        attackIndicatorEnabled = bool(p, "attackIndicatorEnabled", attackIndicatorEnabled);
        attackIndicatorStyle = Math.max(0, Math.min(1, parseInt(p.getProperty("attackIndicatorStyle"), attackIndicatorStyle)));
        attackIndicatorSize = clampFloat(parseFloat(p.getProperty("attackIndicatorSize"), attackIndicatorSize), 0.5f, 2.5f);
        attackIndicatorColor = color(p, "attackIndicatorColor", attackIndicatorColor);
    }

    public static void saveConfig() {
        if (configFile == null) return;
        Properties p = new Properties();
        p.setProperty("zoomEnabled", String.valueOf(zoomEnabled));
        p.setProperty("zoomKey", String.valueOf(zoomKey));
        p.setProperty("zoomStrength", String.valueOf(zoomStrength));
        p.setProperty("fullbright", String.valueOf(fullbright));
        p.setProperty("fullbrightKey", String.valueOf(fullbrightKey));
        p.setProperty("fullbrightLevel", String.valueOf(fullbrightLevel));
        p.setProperty("openKey", String.valueOf(openKey));

        p.setProperty("sprintEnabled", String.valueOf(sprintEnabled));
        p.setProperty("sprintMode", String.valueOf(sprintMode));
        p.setProperty("sprintKey", String.valueOf(sprintKey));

        p.setProperty("freeLookEnabled", String.valueOf(freeLookEnabled));
        p.setProperty("freeLookKey", String.valueOf(freeLookKey));
        p.setProperty("fpsBoost", String.valueOf(fpsBoost));

        p.setProperty("hudScale", String.valueOf(hudScale));
        p.setProperty("hudBgEnabled", String.valueOf(hudBgEnabled));
        p.setProperty("hudBgColor", String.valueOf(hudBgColor));
        p.setProperty("hudBgOpacity", String.valueOf(hudBgOpacity));

        p.setProperty("keystrokesEnabled", String.valueOf(keystrokesEnabled));
        p.setProperty("keystrokesFull", String.valueOf(keystrokesFull));
        p.setProperty("keystrokesShowMouse", String.valueOf(keystrokesShowMouse));
        p.setProperty("cpsEnabled", String.valueOf(cpsEnabled));
        p.setProperty("fpsEnabled", String.valueOf(fpsEnabled));
        p.setProperty("tpsEnabled", String.valueOf(tpsEnabled));
        p.setProperty("coordsEnabled", String.valueOf(coordsEnabled));
        p.setProperty("coordsShowDirection", String.valueOf(coordsShowDirection));
        p.setProperty("armorEnabled", String.valueOf(armorEnabled));
        p.setProperty("armorShowDurability", String.valueOf(armorShowDurability));
        p.setProperty("inventoryEnabled", String.valueOf(inventoryEnabled));
        p.setProperty("inventoryShowEmpty", String.valueOf(inventoryShowEmpty));

        p.setProperty("pos.fps.x", String.valueOf(posFpsX)); p.setProperty("pos.fps.y", String.valueOf(posFpsY));
        p.setProperty("pos.tps.x", String.valueOf(posTpsX)); p.setProperty("pos.tps.y", String.valueOf(posTpsY));
        p.setProperty("pos.coords.x", String.valueOf(posCoordsX)); p.setProperty("pos.coords.y", String.valueOf(posCoordsY));
        p.setProperty("pos.keystrokes.x", String.valueOf(posKeystrokesX)); p.setProperty("pos.keystrokes.y", String.valueOf(posKeystrokesY));
        p.setProperty("pos.cps.x", String.valueOf(posCpsX)); p.setProperty("pos.cps.y", String.valueOf(posCpsY));
        p.setProperty("pos.armor.x", String.valueOf(posArmorX)); p.setProperty("pos.armor.y", String.valueOf(posArmorY));
        p.setProperty("pos.inventory.x", String.valueOf(posInventoryX)); p.setProperty("pos.inventory.y", String.valueOf(posInventoryY));

        p.setProperty("crosshairEnabled", String.valueOf(crosshairEnabled));
        p.setProperty("crosshairPreset", String.valueOf(crosshairPreset));
        p.setProperty("crosshairSize", String.valueOf(crosshairSize));
        p.setProperty("crosshairColor", String.valueOf(crosshairColor));
        p.setProperty("crosshairTargets", String.valueOf(crosshairTargets));
        p.setProperty("crosshairCustom", crosshairCustom == null ? defaultCustomCrosshair() : crosshairCustom);

        p.setProperty("attackIndicatorEnabled", String.valueOf(attackIndicatorEnabled));
        p.setProperty("attackIndicatorStyle", String.valueOf(attackIndicatorStyle));
        p.setProperty("attackIndicatorSize", String.valueOf(attackIndicatorSize));
        p.setProperty("attackIndicatorColor", String.valueOf(attackIndicatorColor));
        try {
            Path dir = configFile.getParent();
            if (dir != null) Files.createDirectories(dir);
            try (OutputStream out = Files.newOutputStream(configFile)) {
                p.store(out, "Lagon Mods - im Spiel ueber Rechts-Shift einstellbar");
            }
        } catch (IOException err) {
            System.err.println("[LagonMods] Einstellungen konnten nicht gespeichert werden: " + err);
        }
    }

    private static boolean bool(Properties p, String key, boolean fallback) {
        String v = p.getProperty(key);
        return v == null || v.isEmpty() ? fallback : Boolean.parseBoolean(v.trim());
    }

    private static int key(Properties p, String name, int fallback) {
        int v = parseInt(p.getProperty(name), fallback);
        return isUsableKey(v) ? v : fallback;
    }

    private static int color(Properties p, String name, int fallback) {
        String v = p.getProperty(name);
        if (v == null || v.isEmpty()) return fallback & 0xFFFFFF;
        try {
            String s = v.trim();
            if (s.startsWith("#")) s = s.substring(1);
            if (s.startsWith("0x") || s.startsWith("0X")) s = s.substring(2);
            return Integer.parseInt(s, 16) & 0xFFFFFF;
        } catch (Exception e) {
            return fallback & 0xFFFFFF;
        }
    }

    private static int posX(Properties p, String id, int fallback) {
        return parseInt(p.getProperty("pos." + id + ".x"), fallback);
    }

    private static int posY(Properties p, String id, int fallback) {
        return parseInt(p.getProperty("pos." + id + ".y"), fallback);
    }

    private static int parseInt(String value, int fallback) {
        if (value == null) return fallback;
        try {
            return Integer.parseInt(value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static float parseFloat(String value, float fallback) {
        if (value == null) return fallback;
        try {
            return Float.parseFloat(value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static float clampFloat(float value, float min, float max) {
        return Math.max(min, Math.min(max, value));
    }
}
