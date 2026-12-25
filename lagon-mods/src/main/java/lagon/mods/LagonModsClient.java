package lagon.mods;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import com.mojang.blaze3d.platform.InputConstants;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.loader.api.FabricLoader;

/**
 * Lagon Mods – Client-Einstieg.
 * Liest und speichert die Einstellungen im Spiel (config/lagon-mods.properties).
 * Alle Mods werden im Spiel über das Lagon-Menü (Standard: Rechts-Shift) eingestellt.
 * Tasten sind SDL-Scancodes (Minecraft 26.4.1 / InputConstants.KEY_*).
 */
public final class LagonModsClient implements ClientModInitializer {
    // SDL-Scancodes (Minecraft 26.4.1 nutzt SDL statt GLFW; Werte == InputConstants.KEY_*)
    public static final int KEY_ESCAPE = 41;

    // Standardwerte (werden aus der Config-Datei im Spielordner überschrieben)
    public static volatile boolean zoomEnabled = true;
    public static volatile int zoomKey = 226; // Left Alt (InputConstants.KEY_LALT)
    /** Zoom-Stärke 0.10–0.90 (Sichtfeld-Multiplikator = 1 - Stärke). */
    public static volatile float zoomStrength = 0.68f;

    public static volatile boolean fullbright = false;
    public static volatile int fullbrightKey = 65; // F8 (InputConstants.KEY_F8)
    /** Helligkeitsstufe 0–15 (15 = volle Helligkeit). */
    public static volatile int fullbrightLevel = 15;

    public static volatile int openKey = 229; // Right Shift (InputConstants.KEY_RSHIFT)

    public static volatile boolean zoomKeyDown = false;

    private static final String FILE_NAME = "lagon-mods.properties";
    private static Path configFile;

    @Override
    public void onInitializeClient() {
        configFile = FabricLoader.getInstance().getConfigDir().resolve(FILE_NAME);
        loadConfig();
        Mixins selfTest = checkMixins();
        System.out.println("[LagonMods] geladen – Zoom=" + zoomEnabled + " (Taste " + zoomKey + ", Stärke "
            + Math.round(zoomStrength * 100) + "%), Fullbright=" + fullbright + " (Taste " + fullbrightKey
            + ", Stufe " + fullbrightLevel + "), Menü-Taste " + openKey + ", Datei " + configFile
            + ", Mixin-Ziele=" + selfTest.loaded + "/" + selfTest.total);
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
            "net.minecraft.client.renderer.LightmapRenderStateExtractor"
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

    private static int parseInt(String value, int fallback) {
        try {
            return Integer.parseInt(value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static float parseFloat(String value, float fallback) {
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
