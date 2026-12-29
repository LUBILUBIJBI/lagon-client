package lagon.mods;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Map;
import java.util.Properties;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLongArray;
import java.lang.reflect.Field;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.CameraType;
import net.minecraft.client.CloudStatus;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Enemy;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.projectile.Projectile;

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
    private static Object oldParticles = null;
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
                oldParticles = LagonCompat.getParticles(o);
                oldShadows = o.entityShadows().get();
                oldBiomeBlend = o.biomeBlendRadius().get();
                oldClouds = o.cloudStatus().get();
                LagonCompat.setMinimalParticles(o);
                o.entityShadows().set(false);
                o.biomeBlendRadius().set(0);
                o.cloudStatus().set(CloudStatus.OFF);
                fpsBoostApplied = true;
            } else if (fpsBoostApplied) {
                if (oldParticles != null) LagonCompat.setParticles(o, oldParticles);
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
    /** 0 = Toggle (Standard), 1 = Halten. */
    public static volatile int freeLookMode = 0;
    /** Automatisch in die 3rd-Person-Ansicht wechseln, solange Free Look aktiv ist. */
    public static volatile boolean freeLookThirdPerson = true;
    public static volatile boolean freeLookKeyDown = false;
    public static volatile float freeLookYaw = 0f;
    public static volatile float freeLookPitch = 0f;
    private static CameraType freeLookOldCamera = null;

    /** Aktiviert/deaktiviert Free Look (inkl. automatischem 3rd-Person-Wechsel). */
    public static void setFreeLookActive(Minecraft mc, boolean active) {
        if (freeLookKeyDown == active) return;
        freeLookKeyDown = active;
        if (!active) {
            freeLookYaw = 0f;
            freeLookPitch = 0f;
        }
        try {
            if (mc != null && mc.options != null) {
                if (active && freeLookThirdPerson) {
                    CameraType cur = mc.options.getCameraType();
                    if (cur == CameraType.FIRST_PERSON) {
                        freeLookOldCamera = cur;
                        mc.options.setCameraType(CameraType.THIRD_PERSON_BACK);
                    } else {
                        freeLookOldCamera = null;
                    }
                } else if (!active && freeLookOldCamera != null) {
                    if (mc.options.getCameraType() != freeLookOldCamera) mc.options.setCameraType(freeLookOldCamera);
                    freeLookOldCamera = null;
                }
            }
        } catch (Throwable ignored) { /* Kamera-API abweichend */ }
    }

    // ------------------------------------------------------------ HUD allgemein
    /** Globale HUD-Größe (0.5–2.0). */
    public static volatile float hudScale = 1.0f;
    public static volatile boolean hudBgEnabled = true;
    /** Hintergrundfarbe als RGB (0xRRGGBB). */
    public static volatile int hudBgColor = 0x000000;
    /** Deckkraft des HUD-Hintergrunds (0.0–1.0). */
    public static volatile float hudBgOpacity = 0.72f;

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
    public static volatile int crosshairEnemyColor = 0xFF3B30;
    public static volatile int crosshairFriendlyColor = 0x7CFC8A;
    public static volatile int crosshairBlockColor = 0xFFC83D;
    /** Eigene Form (Preset 0-5) pro Ziel-Kategorie. */
    public static volatile int crosshairEnemyPreset = 3;
    public static volatile int crosshairFriendlyPreset = 0;
    public static volatile int crosshairBlockPreset = 4;
    /** 11x11-Pixelraster für das eigene Crosshair (121 Zeichen '0'/'1'). */
    public static volatile String crosshairCustom = defaultCustomCrosshair();

    public static volatile boolean attackIndicatorEnabled = true;
    /** 0 = Ring um das Crosshair, 1 = Balken unter dem Crosshair. */
    public static volatile int attackIndicatorStyle = 0;
    public static volatile float attackIndicatorSize = 1.0f;
    public static volatile int attackIndicatorColor = 0xFFFFFF;

    // ------------------------------------------------------------ Neue Info-/HUD-Module (30 Stueck)
    public static volatile boolean pingEnabled = false;
    public static volatile boolean clockEnabled = false;
    public static volatile boolean gameTimeEnabled = false;
    public static volatile boolean sessionEnabled = false;
    public static volatile boolean speedEnabled = false;
    public static volatile boolean reachEnabled = false;
    public static volatile boolean totemsEnabled = false;
    public static volatile boolean healthEnabled = false;
    public static volatile boolean xpEnabled = false;
    public static volatile boolean heldEnabled = false;
    public static volatile boolean biomeEnabled = false;
    public static volatile boolean effectsEnabled = false;
    public static volatile boolean compassEnabled = false;
    public static volatile boolean memoryEnabled = false;
    public static volatile boolean netherEnabled = false;
    public static volatile boolean playersEnabled = false;
    public static volatile boolean itemNameEnabled = false;
    public static volatile boolean blockNameEnabled = false;
    public static volatile boolean watermarkEnabled = false;
    public static volatile boolean stopwatchEnabled = false;

    // ------------------------------------------------------------ Visuelle / Funktions-Module
    public static volatile boolean noHurtCamEnabled = false;
    public static volatile boolean noViewBobbingEnabled = false;
    public static volatile boolean noVignetteEnabled = false;
    public static volatile boolean noPortalEnabled = false;
    public static volatile boolean noNauseaEnabled = false;
    public static volatile boolean noFireEnabled = false;
    public static volatile boolean noPowderEnabled = false;
    public static volatile boolean toggleSneakEnabled = false;
    public static volatile boolean autoRespawnEnabled = false;
    public static volatile boolean hitboxesEnabled = false;
    public static volatile float hitboxThickness = 2.0f;
    public static volatile float hitboxPlayerThickness = 2.0f;
    public static volatile float hitboxEnemyThickness = 2.0f;
    public static volatile float hitboxFriendlyThickness = 2.0f;
    public static volatile float hitboxProjectileThickness = 2.0f;
    public static volatile float hitboxItemThickness = 2.0f;
    public static volatile int hitboxPlayerColor = 0xFF3B30;
    public static volatile int hitboxEnemyColor = 0xFFC83D;
    public static volatile int hitboxFriendlyColor = 0x7CFC8A;
    public static volatile int hitboxProjectileColor = 0x32D7E0;
    public static volatile int hitboxItemColor = 0xFFFFFF;

    // ------------------------------------------------------------ Batch 2: weitere Info-/HUD-Module
    public static volatile boolean frameTimeEnabled = false;
    public static volatile boolean saturationEnabled = false;
    public static volatile boolean armorPointsEnabled = false;
    public static volatile boolean chunkEnabled = false;
    public static volatile boolean rotationEnabled = false;
    public static volatile boolean weatherEnabled = false;
    public static volatile boolean difficultyEnabled = false;
    public static volatile boolean serverEnabled = false;
    public static volatile boolean overworldEnabled = false;
    public static volatile boolean arrowsEnabled = false;
    public static volatile boolean pearlsEnabled = false;
    public static volatile boolean gapplesEnabled = false;
    public static volatile boolean crystalsEnabled = false;
    public static volatile boolean xpbottlesEnabled = false;
    public static volatile boolean moveStateEnabled = false;
    public static volatile boolean airEnabled = false;
    public static volatile boolean dateEnabled = false;
    public static volatile boolean fallDistEnabled = false;

    // ------------------------------------------------------------ Batch 2: weitere visuelle Module
    public static volatile boolean noPumpkinEnabled = false;
    public static volatile boolean noSpyglassEnabled = false;
    public static volatile boolean noEffectIconsEnabled = false;
    public static volatile boolean hideHandEnabled = false;
    public static volatile boolean noDarknessEnabled = false;
    public static volatile boolean autoJumpEnabled = false;
    public static volatile boolean noAttackIndicatorEnabled = false;

    // ------------------------------------------------------------ Batch 3: weitere Module
    public static volatile boolean absorptionEnabled = false;
    public static volatile boolean lagonInfoEnabled = false;
    public static volatile boolean sprintStatusEnabled = false;
    public static volatile boolean offhandEnabled = false;
    public static volatile boolean cooldownEnabled = false;
    public static volatile boolean fovEnabled = false;
    public static volatile float fovScale = 1.0f;
    public static volatile boolean noFogEnabled = false;
    public static volatile boolean noGlintEnabled = false;
    public static volatile boolean autoWalkEnabled = false;
    public static volatile boolean hideHotbarEnabled = false;
    // ------------------------------------------------------------ Batch 4: Ausbau (Item Counter, Herzen, Stärke, Armor)
    public static volatile boolean itemCounterEnabled = false;
    public static volatile String itemCounterItems = "minecraft:totem_of_undying";
    public static volatile boolean heartsEnabled = false;
    public static volatile int heartsMaxHearts = 10;
    public static volatile boolean heartsShowHunger = true;
    public static volatile int heartsMaxHunger = 10;
    public static volatile float visualStrength = 1.0f;
    public static volatile boolean armorShowNumbers = true;
    public static volatile boolean armorShowProtection = true;

    /** Alle neuen Modul-Schalter (Property-Name == Feldname) fuer Laden/Speichern. */
    public static final String[] MODULE_BOOLS = {
        "pingEnabled", "clockEnabled", "gameTimeEnabled", "sessionEnabled", "speedEnabled", "reachEnabled",
        "totemsEnabled", "healthEnabled", "xpEnabled", "heldEnabled", "biomeEnabled", "effectsEnabled",
        "compassEnabled", "memoryEnabled", "netherEnabled", "playersEnabled", "itemNameEnabled",
        "blockNameEnabled", "watermarkEnabled", "stopwatchEnabled",
        "noHurtCamEnabled", "noViewBobbingEnabled", "noVignetteEnabled", "noPortalEnabled", "noNauseaEnabled",
        "noFireEnabled", "noPowderEnabled", "toggleSneakEnabled", "autoRespawnEnabled", "hitboxesEnabled",
        "frameTimeEnabled", "saturationEnabled", "armorPointsEnabled", "chunkEnabled", "rotationEnabled",
        "weatherEnabled", "difficultyEnabled", "serverEnabled", "overworldEnabled", "arrowsEnabled",
        "pearlsEnabled", "gapplesEnabled", "crystalsEnabled", "xpbottlesEnabled", "moveStateEnabled",
        "airEnabled", "dateEnabled", "fallDistEnabled",
        "noPumpkinEnabled", "noSpyglassEnabled", "noEffectIconsEnabled", "hideHandEnabled",
        "noDarknessEnabled", "autoJumpEnabled", "noAttackIndicatorEnabled",
        "absorptionEnabled", "lagonInfoEnabled", "sprintStatusEnabled", "offhandEnabled", "cooldownEnabled",
        "fovEnabled", "noFogEnabled", "noGlintEnabled", "autoWalkEnabled", "hideHotbarEnabled",
        "itemCounterEnabled", "heartsEnabled", "heartsShowHunger"
    };

    private static final Field[] MODULE_BOOL_FIELDS = new Field[MODULE_BOOLS.length];

    static {
        for (int i = 0; i < MODULE_BOOLS.length; i++) {
            try {
                MODULE_BOOL_FIELDS[i] = LagonModsClient.class.getField(MODULE_BOOLS[i]);
            } catch (Throwable ignored) {
                MODULE_BOOL_FIELDS[i] = null;
            }
        }
    }

    // ------------------------------------------------------------ HUD-Positionen (verschiebbar, Map statt Einzelfelder)
    private static final String[] POS_IDS = {
        "fps", "tps", "coords", "keystrokes", "cps", "armor", "inventory",
        "ping", "clock", "gameTime", "session", "speed", "reach", "totems", "health", "xp", "held",
        "biome", "effects", "compass", "memory", "nether", "players", "itemName", "blockName", "watermark", "stopwatch",
        "frameTime", "saturation", "armorPoints", "chunk", "rotation", "weather", "difficulty", "server",
        "overworld", "arrows", "pearls", "gapples", "crystals", "xpbottles", "moveState", "air", "date", "fallDist",
        "absorption", "lagonInfo", "sprintStatus", "offhand", "cooldown", "itemCounter", "hearts"
    };
    private static final Map<String, int[]> POSITIONS = new ConcurrentHashMap<>();

    public static int[] getPos(String id) {
        int[] p = POSITIONS.get(id);
        return p != null ? p.clone() : new int[] { -1, -1 };
    }

    /** Positions-X ohne Array-Allokation (fuer HUD-Rendering pro Frame). */
    public static int posX(String id, int fallback) {
        int[] p = POSITIONS.get(id);
        return p != null && p[0] >= 0 ? p[0] : fallback;
    }

    /** Positions-Y ohne Array-Allokation (fuer HUD-Rendering pro Frame). */
    public static int posY(String id, int fallback) {
        int[] p = POSITIONS.get(id);
        return p != null && p[1] >= 0 ? p[1] : fallback;
    }

    public static void setPos(String id, int x, int y) {
        POSITIONS.put(id, new int[] { x, y });
    }

    public static void resetPositions() {
        POSITIONS.clear();
        MODULE_SCALES.clear();
        saveConfig();
    }

    // ------------------------------------------------------------ Keybinds & Groesse pro Modul
    /** Eigene Taste pro Modul (id -> interner Keycode, 0 = keine). */
    public static final Map<String, Integer> MODULE_KEYS = new LinkedHashMap<>();
    private static final Map<String, Float> MODULE_SCALES = new ConcurrentHashMap<>();

    private static final Map<String, Field> MODULE_FIELD_CACHE = new ConcurrentHashMap<>();

    /** Gecachtes oeffentliches Boolean-Feld eines Moduls (z. B. "totems" -> totemsEnabled). */
    static Field moduleEnabledField(String id) {
        if (id == null) return null;
        Field cached = MODULE_FIELD_CACHE.get(id);
        if (cached != null) return cached;
        try {
            Field f = LagonModsClient.class.getField(id + "Enabled");
            MODULE_FIELD_CACHE.put(id, f);
            return f;
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static int moduleKey(String id) {
        Integer v = MODULE_KEYS.get(id);
        return v == null ? 0 : v;
    }

    public static void setModuleKey(String id, int key) {
        if (key <= 0) MODULE_KEYS.remove(id);
        else MODULE_KEYS.put(id, key);
    }

    public static float moduleScale(String id) {
        Float v = MODULE_SCALES.get(id);
        return v == null ? 1.0f : v;
    }

    public static void setModuleScale(String id, float scale) {
        float v = clampFloat(scale, 0.5f, 3.0f);
        if (Math.abs(v - 1.0f) < 0.01f) MODULE_SCALES.remove(id);
        else MODULE_SCALES.put(id, v);
    }

    public static float hitboxThicknessFor(Entity e) {
        if (e instanceof Player) return hitboxPlayerThickness;
        if (e instanceof Enemy) return hitboxEnemyThickness;
        if (e instanceof Projectile) return hitboxProjectileThickness;
        if (e instanceof LivingEntity) return hitboxFriendlyThickness;
        return hitboxItemThickness;
    }

    public static int hitboxColorArgb(Entity e) {
        int rgb;
        if (e instanceof Player) rgb = hitboxPlayerColor;
        else if (e instanceof Enemy) rgb = hitboxEnemyColor;
        else if (e instanceof Projectile) rgb = hitboxProjectileColor;
        else if (e instanceof LivingEntity) rgb = hitboxFriendlyColor;
        else rgb = hitboxItemColor;
        return 0xFF000000 | (rgb & 0xFFFFFF);
    }

    /** Wird bei Tastendruck im Spiel aufgerufen: schaltet Module mit passendem Keybind um. */
    public static void handleModuleKeys(int key) {
        if (key <= 0) return;
        for (Map.Entry<String, Integer> e : MODULE_KEYS.entrySet()) {
            if (e.getValue() != null && e.getValue() == key) {
                toggleModule(e.getKey());
            }
        }
    }

    public static void toggleModule(String id) {
        switch (id) {
            case "keystrokes": keystrokesEnabled = !keystrokesEnabled; break;
            case "cps": cpsEnabled = !cpsEnabled; break;
            case "fps": fpsEnabled = !fpsEnabled; break;
            case "tps": tpsEnabled = !tpsEnabled; break;
            case "coords": coordsEnabled = !coordsEnabled; break;
            case "armor": armorEnabled = !armorEnabled; break;
            case "inventory": inventoryEnabled = !inventoryEnabled; break;
            case "sprint":
                sprintEnabled = !sprintEnabled;
                sprintToggled = false;
                break;
            case "freelook":
                freeLookEnabled = !freeLookEnabled;
                if (!freeLookEnabled) setFreeLookActive(Minecraft.getInstance(), false);
                break;
            case "fpsboost":
                setFpsBoost(Minecraft.getInstance(), !fpsBoost);
                break;
            case "zoom":
                zoomEnabled = !zoomEnabled;
                if (!zoomEnabled) zoomKeyDown = false;
                break;
            case "fullbright": fullbright = !fullbright; break;
            case "crosshair": crosshairEnabled = !crosshairEnabled; break;
            case "attackindicator": attackIndicatorEnabled = !attackIndicatorEnabled; break;
            case "bgEnabled": hudBgEnabled = !hudBgEnabled; break;
            default:
                try {
                    Field f = moduleEnabledField(id);
                    if (f != null) f.setBoolean(null, !f.getBoolean(null));
                } catch (Throwable ignored) { /* unbekanntes Modul */ }
                if ("togglesneak".equals(id) && !toggleSneakEnabled) sneakToggled = false;
                if ("hitboxes".equals(id)) ensureHitboxes(Minecraft.getInstance());
                if ("autoJump".equals(id)) ensureAutoJump(Minecraft.getInstance());
                if ("noGlint".equals(id)) ensureNoGlint(Minecraft.getInstance());
                break;
        }
        saveConfig();
    }

    /** FOV-Modul: ersetzt die Vanilla-FOV (30-120 Grad) statt sie zu multiplizieren; Sprint-Effekt bleibt einfach. */
    public static float applyFov(float vanillaFov, double vanillaBase) {
        if (!fovEnabled || vanillaBase <= 0.0) return vanillaFov;
        float target = (float) Math.max(30.0, Math.min(120.0, 70.0 * fovScale));
        float ratio = (float) (vanillaFov / vanillaBase);
        if (ratio < 0.5f) ratio = 0.5f;
        if (ratio > 1.4f) ratio = 1.4f;
        return Math.max(10.0f, Math.min(140.0f, target * ratio));
    }

    // ------------------------------------------------------------ Laufzeit
    public static volatile boolean zoomKeyDown = false;
    public static volatile int toggleSneakKey = 230; // Right Alt
    public static volatile boolean sneakToggled = false;
    public static volatile int stopwatchKey = 66; // F9
    public static volatile int stopwatchResetKey = 67; // F10
    public static volatile int autoWalkKey = 64; // F7
    public static volatile boolean stopwatchRunning = false;
    public static volatile long stopwatchStart = 0L;
    public static volatile long stopwatchElapsed = 0L;
    public static volatile long sessionStart = System.currentTimeMillis();
    private static boolean hitboxesApplied = false;
    private static int autoJumpApplied = -1;
    private static int noGlintApplied = -1;
    private static Double oldGlintStrength = null;
    public static final Set<Integer> keysDown = ConcurrentHashMap.newKeySet();
    public static final Set<Integer> mouseDown = ConcurrentHashMap.newKeySet();
    private static final AtomicLongArray KEY_BITS = new AtomicLongArray(9);
    private static final AtomicInteger MOUSE_BITS = new AtomicInteger(0);

    private static void clearInputBits() {
        for (int i = 0; i < KEY_BITS.length(); i++) KEY_BITS.set(i, 0L);
        MOUSE_BITS.set(0);
    }

    public static void toggleStopwatch() {
        if (stopwatchRunning) {
            stopwatchElapsed += System.currentTimeMillis() - stopwatchStart;
            stopwatchRunning = false;
        } else {
            stopwatchStart = System.currentTimeMillis();
            stopwatchRunning = true;
        }
    }

    public static void resetStopwatch() {
        stopwatchRunning = false;
        stopwatchElapsed = 0L;
        stopwatchStart = 0L;
    }

    public static long stopwatchMillis() {
        return stopwatchElapsed + (stopwatchRunning ? System.currentTimeMillis() - stopwatchStart : 0L);
    }

    /** Setzt die Vanilla-Option "Auto Jump" passend zum Auto-Jump-Modul. */
    public static void ensureAutoJump(Minecraft mc) {
        if (mc == null || mc.options == null) return;
        int want = autoJumpEnabled ? 1 : 0;
        if (autoJumpApplied == want) return;
        try {
            mc.options.autoJump().set(autoJumpEnabled);
            autoJumpApplied = want;
        } catch (Throwable ignored) {
            // Option in dieser Version nicht verfuegbar
        }
    }

    private static volatile String counterItemsRawSeen = null;
    private static volatile java.util.List<String> counterItemsCached = null;

    /** Item-Counter: Liste der konfigurierten Item-IDs (z. B. minecraft:totem_of_undying). */
    public static java.util.List<String> counterItems() {
        String raw = itemCounterItems;
        java.util.List<String> cached = counterItemsCached;
        if (cached != null && java.util.Objects.equals(raw, counterItemsRawSeen)) return cached;
        java.util.List<String> out = new java.util.ArrayList<>();
        if (raw != null) {
            for (String s : raw.split(",")) {
                s = s.trim();
                if (!s.isEmpty() && !out.contains(s)) out.add(s);
            }
        }
        java.util.List<String> view = java.util.Collections.unmodifiableList(out);
        counterItemsRawSeen = raw;
        counterItemsCached = view;
        return view;
    }

    public static void setCounterItems(java.util.List<String> list) {
        itemCounterItems = String.join(",", list);
        counterItemsRawSeen = null;
        counterItemsCached = null;
        saveConfig();
    }

    /** Faktor fuer "No Visual"-Module: 1 = normal, 0 = komplett aus (visualStrength = 0..1). */
    public static float visualFactor() {
        float s = Math.max(0.0f, Math.min(1.0f, visualStrength));
        return 1.0f - s;
    }

    /** Schaltet den Verzauberungs-Glanz passend zum No-Glint-Modul stumm (0.0). */
    public static void ensureNoGlint(Minecraft mc) {
        if (mc == null || mc.options == null) return;
        int want = noGlintEnabled ? 1 : 0;
        if (noGlintApplied == want) return;
        try {
            if (want == 1) {
                oldGlintStrength = mc.options.glintStrength().get();
                mc.options.glintStrength().set(0.0);
            } else if (oldGlintStrength != null) {
                mc.options.glintStrength().set(oldGlintStrength);
                oldGlintStrength = null;
            }
            noGlintApplied = want;
        } catch (Throwable ignored) {
            // Option in dieser Version nicht verfuegbar
        }
    }

    private static boolean hitboxReflectInit = false;
    private static boolean hitboxReflectOk = false;
    private static Object hitboxDebugKey = null;
    private static java.lang.reflect.Method hitboxIsEnabledMethod = null;
    private static java.lang.reflect.Method hitboxToggleMethod = null;

    /** Schaltet die Vanilla-Entity-Hitboxen (F3+B) passend zum Hitboxes-Modul. */
    public static void ensureHitboxes(Minecraft mc) {
        if (mc == null) return;
        Object debugEntries = LagonCompat.debugEntries(mc);
        if (debugEntries == null) return;
        try {
            if (!hitboxReflectInit) {
                hitboxReflectInit = true;
                // 26.4.1 nutzt ResourceKey<DebugScreenEntry>, 26.3 Identifier -> per Reflection kompatibel
                Class<?> entries = Class.forName("net.minecraft.client.gui.components.debug.DebugScreenEntries");
                hitboxDebugKey = entries.getField("ENTITY_HITBOXES").get(null);
                for (java.lang.reflect.Method m : debugEntries.getClass().getMethods()) {
                    if (m.getParameterCount() != 1) continue;
                    if ("isCurrentlyEnabled".equals(m.getName())) hitboxIsEnabledMethod = m;
                    else if ("toggleStatus".equals(m.getName())) hitboxToggleMethod = m;
                }
                hitboxReflectOk = hitboxIsEnabledMethod != null && hitboxToggleMethod != null;
            }
            if (!hitboxReflectOk) return;
            boolean on = (Boolean) hitboxIsEnabledMethod.invoke(debugEntries, hitboxDebugKey);
            if (hitboxesEnabled != on) {
                hitboxToggleMethod.invoke(debugEntries, hitboxDebugKey);
            }
            hitboxesApplied = hitboxesEnabled;
        } catch (Throwable ignored) {
            hitboxReflectOk = false;
            // Debug-Eintrag in dieser Version nicht verfuegbar
        }
    }

    private static final ArrayDeque<Long> leftClicks = new ArrayDeque<>();
    private static final ArrayDeque<Long> rightClicks = new ArrayDeque<>();
    private static final Object CLICK_LOCK = new Object();

    private static final ArrayDeque<Long> tickTimes = new ArrayDeque<>();
    private static final Object TICK_LOCK = new Object();
    private static volatile float currentTps = 20.0f;

    private static final String FILE_NAME = "lagon-mods.properties";
    private static final String PROFILES_META = "lagon-profiles.properties";
    private static Path configFile;
    private static Path configDirPath;
    private static String activeProfile = "Default";
    private static final List<String> PROFILES = new ArrayList<>();

    // ------------------------------------------------------------ Profile (Presets)
    private static String profileSlug(String name) {
        String s = name.toLowerCase(java.util.Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (s.isEmpty()) s = "profile";
        return s.length() > 32 ? s.substring(0, 32) : s;
    }

    private static Path profileFile(String name) {
        if ("Default".equals(name)) return configDirPath.resolve(FILE_NAME);
        return configDirPath.resolve("lagon-mods-" + profileSlug(name) + ".properties");
    }

    private static void saveProfilesMeta() {
        if (configDirPath == null) return;
        Properties p = new Properties();
        p.setProperty("profiles", String.join(",", PROFILES));
        p.setProperty("active", activeProfile);
        try {
            Files.createDirectories(configDirPath);
            try (OutputStream out = Files.newOutputStream(configDirPath.resolve(PROFILES_META))) {
                p.store(out, "Lagon Mods profiles");
            }
        } catch (IOException err) {
            System.err.println("[LagonMods] Profile konnten nicht gespeichert werden: " + err);
        }
    }

    private static void initProfiles(Path dir) {
        configDirPath = dir;
        PROFILES.clear();
        activeProfile = "Default";
        Path meta = dir.resolve(PROFILES_META);
        if (Files.isRegularFile(meta)) {
            Properties p = new Properties();
            try (InputStream in = Files.newInputStream(meta)) {
                p.load(in);
            } catch (IOException ignored) { /* egal */ }
            String list = p.getProperty("profiles", "Default");
            for (String n : list.split(",")) {
                n = n.trim();
                if (!n.isEmpty() && !PROFILES.contains(n)) PROFILES.add(n);
            }
            String act = p.getProperty("active", "Default").trim();
            if (PROFILES.contains(act)) activeProfile = act;
        }
        if (PROFILES.isEmpty()) PROFILES.add("Default");
        if (!PROFILES.contains(activeProfile)) activeProfile = PROFILES.get(0);
        configFile = profileFile(activeProfile);
        if (!Files.isRegularFile(meta)) saveProfilesMeta();
        try {
            Files.createDirectories(dir);
            if (!Files.isRegularFile(configFile)) saveConfig();
        } catch (Throwable ignored) { /* egal */ }
    }

    public static List<String> profiles() {
        return new ArrayList<>(PROFILES);
    }

    public static int profileCount() {
        return PROFILES.size();
    }

    public static String profileAt(int index) {
        return index >= 0 && index < PROFILES.size() ? PROFILES.get(index) : null;
    }

    public static String activeProfile() {
        return activeProfile;
    }

    public static boolean switchProfile(String name) {
        if (name == null || name.equals(activeProfile) || !PROFILES.contains(name)) return false;
        saveConfig();
        activeProfile = name;
        configFile = profileFile(name);
        if (!Files.isRegularFile(configFile)) {
            // Datei fehlt (z.B. geloescht) -> mit aktuellen Einstellungen neu anlegen
            saveConfig();
        } else {
            loadConfig();
        }
        saveProfilesMeta();
        return true;
    }

    /** Erstellt ein neues Profil als Kopie des aktuellen und aktiviert es. */
    public static String createProfile() {
        String base = "Profile";
        int n = 2;
        String name;
        do {
            name = base + " " + n;
            n++;
        } while (profileNameExists(name));
        try {
            saveConfig();
            Files.createDirectories(configDirPath);
            Path nf = profileFile(name);
            if (Files.isRegularFile(configFile)) Files.copy(configFile, nf, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException err) {
            System.err.println("[LagonMods] Profil konnte nicht erstellt werden: " + err);
        }
        PROFILES.add(name);
        activeProfile = name;
        configFile = profileFile(name);
        saveProfilesMeta();
        loadConfig();
        return name;
    }

    private static boolean profileNameExists(String name) {
        for (String p : PROFILES) if (p.equalsIgnoreCase(name)) return true;
        return false;
    }

    public static boolean renameProfile(String rawNewName) {
        String newName = rawNewName == null ? "" : rawNewName.trim().replace(",", " ");
        if (newName.isEmpty() || newName.length() > 20) return false;
        if (!newName.matches("[A-Za-z0-9 _\\-]+")) return false;
        if (newName.equals(activeProfile)) return true;
        if (profileNameExists(newName)) return false;
        String oldName = activeProfile;
        if (PROFILES.size() > 1) {
            // Default-Name nur behalten, wenn wir wirklich Default sind
        }
        Path newFile = profileFile(newName);
        // Zwei verschiedene Anzeigenamen duerfen nicht auf dieselbe Datei zeigen (z.B. "Mein Profil" vs "Mein-Profil").
        for (String existing : PROFILES) {
            if (existing.equals(oldName)) continue;
            if (profileFile(existing).equals(newFile)) return false;
        }
        saveConfig();
        Path oldFile = profileFile(oldName);
        try {
            if (Files.isRegularFile(oldFile) && !oldFile.equals(newFile)) {
                Files.move(oldFile, newFile, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException err) {
            System.err.println("[LagonMods] Profil konnte nicht umbenannt werden: " + err);
            return false;
        }
        int idx = PROFILES.indexOf(oldName);
        if (idx >= 0) PROFILES.set(idx, newName);
        activeProfile = newName;
        configFile = newFile;
        saveProfilesMeta();
        return true;
    }

    public static boolean deleteActiveProfile() {
        if (PROFILES.size() <= 1) return false;
        String oldName = activeProfile;
        Path oldFile = profileFile(oldName);
        PROFILES.remove(oldName);
        try { Files.deleteIfExists(oldFile); } catch (IOException ignored) { /* egal */ }
        activeProfile = PROFILES.get(0);
        configFile = profileFile(activeProfile);
        if (!Files.isRegularFile(configFile)) saveConfig(); else loadConfig();
        saveProfilesMeta();
        return true;
    }

    /** Uebernimmt die geladenen Profil-Einstellungen sofort im Spiel. */
    public static void applyProfileRuntime(Minecraft mc) {
        setFreeLookActive(mc, false);
        zoomKeyDown = false;
        keysDown.clear();
        mouseDown.clear();
        clearInputBits();
        try {
            boolean wantFps = fpsBoost;
            if (fpsBoostApplied) setFpsBoost(mc, false);
            fpsBoost = wantFps;
            if (wantFps && !fpsBoostApplied) setFpsBoost(mc, true);
        } catch (Throwable ignored) { /* egal */ }
        autoJumpApplied = -1;
        ensureAutoJump(mc);
        try {
            if (noGlintApplied == 1 && oldGlintStrength != null && mc != null && mc.options != null) {
                mc.options.glintStrength().set(oldGlintStrength);
            }
        } catch (Throwable ignored) { /* egal */ }
        noGlintApplied = -1;
        oldGlintStrength = null;
        ensureNoGlint(mc);
        hitboxesApplied = false;
        ensureHitboxes(mc);
        ensureFpsBoost(mc);
    }

    @Override
    public void onInitializeClient() {
        initProfiles(FabricLoader.getInstance().getConfigDir());
        sessionStart = System.currentTimeMillis();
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
        String[] targets = LagonCompat.mixinTargets();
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
        boolean forward = LagonCompat.forwardHeld(player);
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
        int idx = key >>> 6;
        long mask = 1L << (key & 63);
        while (true) {
            long cur = KEY_BITS.get(idx);
            long next = down ? (cur | mask) : (cur & ~mask);
            if (cur == next || KEY_BITS.compareAndSet(idx, cur, next)) break;
        }
        if (down) keysDown.add(key);
        else keysDown.remove(key);
    }

    public static boolean isKeyDown(int key) {
        if (key <= 0 || key >= 512) return false;
        return (KEY_BITS.get(key >>> 6) & (1L << (key & 63))) != 0L;
    }

    public static void onMouseButton(int button, boolean down, boolean playing) {
        if (button <= 0) return;
        if (button < 32) {
            int mask = 1 << button;
            while (true) {
                int cur = MOUSE_BITS.get();
                int next = down ? (cur | mask) : (cur & ~mask);
                if (cur == next || MOUSE_BITS.compareAndSet(cur, next)) break;
            }
        }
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
        if (button <= 0 || button >= 32) return false;
        return (MOUSE_BITS.get() & (1 << button)) != 0;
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
        clearInputBits();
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
        freeLookMode = Math.max(0, Math.min(1, parseInt(p.getProperty("freeLookMode"), freeLookMode)));
        freeLookThirdPerson = bool(p, "freeLookThirdPerson", freeLookThirdPerson);
        fpsBoost = bool(p, "fpsBoost", fpsBoost);
        fovScale = clampFloat(parseFloat(p.getProperty("fovScale"), fovScale), 0.5f, 1.6f);
        armorShowNumbers = bool(p, "armorShowNumbers", armorShowNumbers);
        armorShowProtection = bool(p, "armorShowProtection", armorShowProtection);
        String ci = p.getProperty("itemCounterItems");
        if (ci != null) itemCounterItems = ci.trim();
        heartsMaxHearts = parseInt(p.getProperty("heartsMaxHearts"), heartsMaxHearts) == 20 ? 20 : 10;
        heartsMaxHunger = parseInt(p.getProperty("heartsMaxHunger"), heartsMaxHunger) == 20 ? 20 : 10;
        visualStrength = clampFloat(parseFloat(p.getProperty("visualStrength"), visualStrength), 0.0f, 1.0f);

        hudScale = clampFloat(parseFloat(p.getProperty("hudScale"), hudScale), 0.5f, 2.0f);
        hudBgEnabled = bool(p, "hudBgEnabled", hudBgEnabled);
        hudBgColor = color(p, "hudBgColor", hudBgColor);
        hudBgOpacity = clampFloat(parseFloat(p.getProperty("hudBgOpacity"), hudBgOpacity), 0.0f, 1.0f);
        if (Math.abs(hudBgOpacity - 0.55f) < 0.001f) hudBgOpacity = 0.72f; // alter Standard -> leicht durchsichtig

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

        POSITIONS.clear();
        for (String id : POS_IDS) {
            int x = posX(p, id, -1);
            int y = posY(p, id, -1);
            if (x >= 0 && y >= 0) POSITIONS.put(id, new int[] { x, y });
        }
        for (int i = 0; i < MODULE_BOOLS.length; i++) {
            Field f = MODULE_BOOL_FIELDS[i];
            if (f == null) continue;
            try {
                f.setBoolean(null, bool(p, MODULE_BOOLS[i], f.getBoolean(null)));
            } catch (Throwable ignored) { /* unbekanntes Feld */ }
        }
        toggleSneakKey = key(p, "toggleSneakKey", toggleSneakKey);
        stopwatchKey = key(p, "stopwatchKey", stopwatchKey);
        stopwatchResetKey = key(p, "stopwatchResetKey", stopwatchResetKey);

        crosshairEnabled = bool(p, "crosshairEnabled", crosshairEnabled);
        crosshairPreset = Math.max(0, Math.min(5, parseInt(p.getProperty("crosshairPreset"), crosshairPreset)));
        crosshairSize = clampFloat(parseFloat(p.getProperty("crosshairSize"), crosshairSize), 0.5f, 3.0f);
        crosshairColor = color(p, "crosshairColor", crosshairColor);
        crosshairEnemyColor = color(p, "crosshairEnemyColor", crosshairEnemyColor);
        crosshairFriendlyColor = color(p, "crosshairFriendlyColor", crosshairFriendlyColor);
        crosshairBlockColor = color(p, "crosshairBlockColor", crosshairBlockColor);
        crosshairEnemyPreset = Math.max(0, Math.min(5, parseInt(p.getProperty("crosshairEnemyPreset"), crosshairEnemyPreset)));
        crosshairFriendlyPreset = Math.max(0, Math.min(5, parseInt(p.getProperty("crosshairFriendlyPreset"), crosshairFriendlyPreset)));
        crosshairBlockPreset = Math.max(0, Math.min(5, parseInt(p.getProperty("crosshairBlockPreset"), crosshairBlockPreset)));
        crosshairTargets = bool(p, "crosshairTargets", crosshairTargets);
        hitboxThickness = clampFloat(parseFloat(p.getProperty("hitboxThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxPlayerThickness = clampFloat(parseFloat(p.getProperty("hitboxPlayerThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxEnemyThickness = clampFloat(parseFloat(p.getProperty("hitboxEnemyThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxFriendlyThickness = clampFloat(parseFloat(p.getProperty("hitboxFriendlyThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxProjectileThickness = clampFloat(parseFloat(p.getProperty("hitboxProjectileThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxItemThickness = clampFloat(parseFloat(p.getProperty("hitboxItemThickness"), hitboxThickness), 1.0f, 6.0f);
        hitboxPlayerColor = color(p, "hitboxPlayerColor", hitboxPlayerColor);
        hitboxEnemyColor = color(p, "hitboxEnemyColor", hitboxEnemyColor);
        hitboxFriendlyColor = color(p, "hitboxFriendlyColor", hitboxFriendlyColor);
        hitboxProjectileColor = color(p, "hitboxProjectileColor", hitboxProjectileColor);
        hitboxItemColor = color(p, "hitboxItemColor", hitboxItemColor);
        MODULE_KEYS.clear();
        MODULE_SCALES.clear();
        for (String name : p.stringPropertyNames()) {
            if (name.startsWith("modkey.")) {
                int k = parseInt(p.getProperty(name), 0);
                if (k > 0 && k < 512) MODULE_KEYS.put(name.substring(7), k);
            } else if (name.startsWith("size.")) {
                float v = clampFloat(parseFloat(p.getProperty(name), 1.0f), 0.5f, 3.0f);
                if (Math.abs(v - 1.0f) >= 0.01f) MODULE_SCALES.put(name.substring(5), v);
            }
        }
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
        p.setProperty("freeLookMode", String.valueOf(freeLookMode));
        p.setProperty("freeLookThirdPerson", String.valueOf(freeLookThirdPerson));
        p.setProperty("fpsBoost", String.valueOf(fpsBoost));
        p.setProperty("fovScale", String.valueOf(fovScale));
        p.setProperty("armorShowNumbers", String.valueOf(armorShowNumbers));
        p.setProperty("armorShowProtection", String.valueOf(armorShowProtection));
        p.setProperty("itemCounterItems", itemCounterItems == null ? "" : itemCounterItems);
        p.setProperty("heartsMaxHearts", String.valueOf(heartsMaxHearts));
        p.setProperty("heartsMaxHunger", String.valueOf(heartsMaxHunger));
        p.setProperty("visualStrength", String.valueOf(visualStrength));
        p.setProperty("fovScale", String.valueOf(fovScale));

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

        for (String id : POS_IDS) {
            int[] pos = POSITIONS.get(id);
            p.setProperty("pos." + id + ".x", String.valueOf(pos != null ? pos[0] : -1));
            p.setProperty("pos." + id + ".y", String.valueOf(pos != null ? pos[1] : -1));
        }
        for (int i = 0; i < MODULE_BOOLS.length; i++) {
            Field f = MODULE_BOOL_FIELDS[i];
            if (f == null) continue;
            try {
                p.setProperty(MODULE_BOOLS[i], String.valueOf(f.getBoolean(null)));
            } catch (Throwable ignored) { /* unbekanntes Feld */ }
        }
        p.setProperty("toggleSneakKey", String.valueOf(toggleSneakKey));
        p.setProperty("stopwatchKey", String.valueOf(stopwatchKey));
        p.setProperty("stopwatchResetKey", String.valueOf(stopwatchResetKey));

        p.setProperty("crosshairEnabled", String.valueOf(crosshairEnabled));
        p.setProperty("crosshairPreset", String.valueOf(crosshairPreset));
        p.setProperty("crosshairSize", String.valueOf(crosshairSize));
        p.setProperty("crosshairColor", String.valueOf(crosshairColor));
        p.setProperty("crosshairEnemyColor", String.valueOf(crosshairEnemyColor));
        p.setProperty("crosshairFriendlyColor", String.valueOf(crosshairFriendlyColor));
        p.setProperty("crosshairBlockColor", String.valueOf(crosshairBlockColor));
        p.setProperty("crosshairEnemyPreset", String.valueOf(crosshairEnemyPreset));
        p.setProperty("crosshairFriendlyPreset", String.valueOf(crosshairFriendlyPreset));
        p.setProperty("crosshairBlockPreset", String.valueOf(crosshairBlockPreset));
        p.setProperty("crosshairTargets", String.valueOf(crosshairTargets));
        p.setProperty("hitboxThickness", String.valueOf(hitboxThickness));
        p.setProperty("hitboxPlayerThickness", String.valueOf(hitboxPlayerThickness));
        p.setProperty("hitboxEnemyThickness", String.valueOf(hitboxEnemyThickness));
        p.setProperty("hitboxFriendlyThickness", String.valueOf(hitboxFriendlyThickness));
        p.setProperty("hitboxProjectileThickness", String.valueOf(hitboxProjectileThickness));
        p.setProperty("hitboxItemThickness", String.valueOf(hitboxItemThickness));
        p.setProperty("hitboxPlayerColor", String.valueOf(hitboxPlayerColor));
        p.setProperty("hitboxEnemyColor", String.valueOf(hitboxEnemyColor));
        p.setProperty("hitboxFriendlyColor", String.valueOf(hitboxFriendlyColor));
        p.setProperty("hitboxProjectileColor", String.valueOf(hitboxProjectileColor));
        p.setProperty("hitboxItemColor", String.valueOf(hitboxItemColor));
        for (Map.Entry<String, Integer> e : MODULE_KEYS.entrySet()) {
            p.setProperty("modkey." + e.getKey(), String.valueOf(e.getValue()));
        }
        for (String id : POS_IDS) {
            float ms = moduleScale(id);
            if (Math.abs(ms - 1.0f) >= 0.01f) p.setProperty("size." + id, String.valueOf(ms));
        }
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
