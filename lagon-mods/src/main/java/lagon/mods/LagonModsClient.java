package lagon.mods;

import net.fabricmc.api.ClientModInitializer;


/**
 * Lagon Mods – Client-Einstieg.
 * Liest die vom Launcher gesetzten System-Properties und hält den Zustand der Mods.
 */
public final class LagonModsClient implements ClientModInitializer {
    // Standardwerte, falls der Launcher keine Properties setzt
    public static boolean zoomEnabled = true;
    public static boolean fullbrightEnabled = true;
    public static int zoomKey = 342;   // GLFW_KEY_LEFT_ALT
    public static int fullbrightKey = 293; // GLFW_KEY_F8
    public static int fullbrightLevel = 15;

    public static volatile boolean zoomKeyDown = false;
    public static volatile boolean fullbright = false;

    @Override
    public void onInitializeClient() {
        try {
            zoomEnabled = Boolean.parseBoolean(prop("lagon.mod.zoom", "true"));
            fullbrightEnabled = Boolean.parseBoolean(prop("lagon.mod.fullbright", "true"));
            zoomKey = intProp("lagon.mod.zoomKey", 342);
            fullbrightKey = intProp("lagon.mod.fullbrightKey", 293);
            fullbrightLevel = Math.max(0, Math.min(16, intProp("lagon.mod.fullbrightLevel", 15)));
        } catch (Throwable err) {
            System.err.println("[LagonMods] Einstellungen konnten nicht gelesen werden: " + err);
        }
        System.out.println("[LagonMods] geladen – Zoom=" + zoomEnabled + " (Taste " + zoomKey + "), Fullbright="
            + fullbrightEnabled + " (Taste " + fullbrightKey + ", Stufe " + fullbrightLevel + ")");
    }

    private static String prop(String key, String fallback) {
        String v = System.getProperty(key);
        return v == null || v.isEmpty() ? fallback : v;
    }

    private static int intProp(String key, int fallback) {
        try {
            return Integer.parseInt(prop(key, String.valueOf(fallback)).trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    /** Momentaner FOV-Multiplikator für den Zoom (1.0 = kein Zoom). */
    public static float zoomFovMultiplier() {
        return zoomEnabled && zoomKeyDown ? 0.32f : 1.0f;
    }
}
