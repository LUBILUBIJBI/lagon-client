package lagon.mods;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import net.minecraft.client.Minecraft;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/**
 * Kleine Performance-Helfer fuer HUD, ClickGUI und Mixins:
 * gecachte Rundungs-Insets, Item-Namen, Key-Namen, schnelle Zahlenformatierung
 * und ein wiederverwendbarer Text-Cache-Slot.
 */
public final class LagonPerf {
    private static final int MAX_RADIUS = 64;
    private static final int[][] ROUND_INSETS = new int[MAX_RADIUS + 1][];
    private static final Map<String, String> ITEM_NAMES = new ConcurrentHashMap<>();
    private static final Map<Integer, String> KEY_NAMES = new ConcurrentHashMap<>();
    private static volatile String cachedLang = null;

    static {
        for (int r = 1; r <= MAX_RADIUS; r++) {
            int[] insets = new int[r];
            for (int row = 0; row < r; row++) {
                double dy = r - row - 0.5;
                insets[row] = (int) Math.round(r - Math.sqrt(Math.max(0.0, (double) r * r - dy * dy)));
            }
            ROUND_INSETS[r] = insets;
        }
    }

    private LagonPerf() {
    }

    public static int[] roundInsets(int radius) {
        if (radius <= 0) return new int[0];
        if (radius <= MAX_RADIUS) return ROUND_INSETS[radius];
        int[] insets = new int[radius];
        for (int row = 0; row < radius; row++) {
            double dy = radius - row - 0.5;
            insets[row] = (int) Math.round(radius - Math.sqrt(Math.max(0.0, (double) radius * radius - dy * dy)));
        }
        return insets;
    }

    /** Anzeigename fuer eine Item-ID (leer, wenn die ID ungueltig ist). */
    public static String itemDisplayName(String idStr) {
        if (idStr == null) return "";
        String cached = ITEM_NAMES.get(idStr);
        if (cached != null) return cached;
        String name = "";
        try {
            Item item = LagonCompat.itemById(idStr);
            if (item != null) {
                String n = new ItemStack(item).getHoverName().getString();
                if (n != null) name = n;
            }
        } catch (Throwable ignored) {
            // ungueltige ID
        }
        ITEM_NAMES.put(idStr, name);
        return name;
    }

    /** Gecachter Tastenname (vermeidet InputConstants-Lookups pro Frame). */
    public static String keyName(int key) {
        String cached = KEY_NAMES.get(key);
        if (cached != null) return cached;
        String name;
        try {
            name = LagonCompat.keyName(key);
        } catch (Throwable ignored) {
            name = "KEY " + key;
        }
        if (name == null) name = "KEY " + key;
        KEY_NAMES.put(key, name);
        return name;
    }

    /** Leert sprachabhaengige Text-Caches (z. B. nach Sprachwechsel). */
    public static void clearTextCaches() {
        ITEM_NAMES.clear();
        KEY_NAMES.clear();
    }

    /** Prueft einmal pro Frame die Spielsprache und leert die Caches bei Wechsel. */
    public static void refreshLanguage(Minecraft mc) {
        String code = "en_us";
        try {
            if (mc != null && mc.options != null && mc.options.languageCode != null) code = mc.options.languageCode;
        } catch (Throwable ignored) { /* Standard */ }
        if (!code.equals(cachedLang)) {
            cachedLang = code;
            clearTextCaches();
        }
    }

    // ------------------------------------------------------------ schnelle Zahlenformate

    public static String f1(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "0.0";
        long r = Math.round(v * 10.0);
        boolean neg = r < 0;
        if (neg) r = -r;
        long whole = r / 10L;
        long frac = r % 10L;
        return (neg ? "-" : "") + whole + "." + frac;
    }

    public static String f2(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "0.00";
        long r = Math.round(v * 100.0);
        boolean neg = r < 0;
        if (neg) r = -r;
        long whole = r / 100L;
        long frac = r % 100L;
        return (neg ? "-" : "") + whole + "." + (frac < 10L ? "0" : "") + frac;
    }

    public static String two(int n) {
        return n >= 0 && n < 10 ? "0" + n : String.valueOf(n);
    }

    public static String pct(float fraction) {
        return Math.round(fraction * 100.0f) + "%";
    }

    /** Text, der nur in festen Abstaenden neu berechnet wird (vermeidet Formatierung pro Frame). */
    public static final class TextSlot {
        public String text = "";
        public long nextUpdate = 0L;

        public boolean due(long now, long intervalMs) {
            if (now >= nextUpdate) {
                nextUpdate = now + intervalMs;
                return true;
            }
            return false;
        }

        public void reset() {
            text = "";
            nextUpdate = 0L;
        }
    }
}
