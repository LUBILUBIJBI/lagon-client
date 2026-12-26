package lagon.mods;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.Direction;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;

/**
 * Zeichnet alle Lagon-HUD-Module (Keystrokes, CPS, FPS, TPS, Koordinaten,
 * Rüstung, Inventar), das eigene Crosshair und den eigenen Attack-Indicator.
 * Jedes HUD-Modul hat eine eigene, im HUD-Editor verschiebbare Position
 * (gespeichert in config/lagon-mods.properties).
 */
public final class LagonHud {
    private static final int TEXT = 0xFFF5EFE6;
    private static final int GOLD = 0xFFFFC83D;
    private static final int RED = 0xFFFF3B30;
    private static final int GREEN = 0xFF7CFC8A;
    private static final int MUTED = 0xFFB8A7A0;
    private static final int DARK = 0xFF1A0B0B;

    public static final class ModuleBox {
        public final String id;
        public final int x, y, w, h;

        ModuleBox(String id, int x, int y, int w, int h) {
            this.id = id;
            this.x = x;
            this.y = y;
            this.w = w;
            this.h = h;
        }
    }

    private static final List<ModuleBox> boxes = new ArrayList<>();
    private static java.lang.reflect.Field destroyProgressField = null;

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd.MM.yyyy");
    private static final EquipmentSlot[] ARMOR_SLOTS = {
        EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET
    };
    private static final ItemStack[] ARMOR_STACKS = new ItemStack[6];
    private static final String[] ARMOR_TEXTS = new String[6];
    private static final int[] ARMOR_WIDTHS = new int[6];
    private static final int[] ARMOR_COLORS = new int[6];
    private static final String[] HELD_LINES = new String[2];
    private static final int[] HELD_COLORS = new int[2];
    private static final String[] BLOCK_LINES = new String[8];
    private static final int[] BLOCK_COLORS = new int[8];
    private static final String[] EFFECT_LINES = new String[8];
    private static final int[] EFFECT_COLORS = new int[8];
    private static String[] ITEM_COUNTER_LINES = new String[8];
    private static int[] ITEM_COUNTER_COLORS = new int[8];
    private static int heldCount = 0, blockCount = 0, effectCount = 0, itemCounterCount = 0;

    private static final LagonPerf.TextSlot S_FPS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_TPS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_COORDS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_PING = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_CLOCK = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_GAMETIME = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_SESSION = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_MEMORY = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_SPEED = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_PLAYERS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_BIOME = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_COMPASS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_NETHER = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_TOTEMS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_REACH = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_HEALTH = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_XP = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_HELD = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ITEMNAME = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_BLOCK = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_STOPWATCH = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_EFFECTS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_FRAMETIME = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_SATURATION = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ARMORPOINTS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_CHUNK = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ROTATION = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_WEATHER = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_DIFFICULTY = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_SERVER = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_OVERWORLD = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ARROWS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_PEARLS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_GAPPLES = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_CRYSTALS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_XPBOTTLES = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_MOVESTATE = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_AIR = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_DATE = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_FALLDIST = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ABSORPTION = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_LAGONINFO = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_SPRINTSTATUS = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_OFFHAND = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_COOLDOWN = new LagonPerf.TextSlot();
    private static final LagonPerf.TextSlot S_ITEMCOUNTER = new LagonPerf.TextSlot();

    private static long nowMs = 0L;
    private static int fpsColor = TEXT, tpsColor = TEXT, pingColor = TEXT, totemColor = TEXT, cooldownColor = TEXT;
    private static int lastPing = 0;
    private static String coordsLine1 = "", coordsLine2 = null;
    private static int coordsW = 0, coordsH = 14;
    private static String cpsText = "";
    private static int cpsW = 0, cpsLastL = -1, cpsLastR = -1;
    private static Font keyFont = null;
    private static final Map<String, Integer> KEY_WIDTHS = new HashMap<>();
    private static final String[] COUNT_TEXT = new String[65];
    private static final double[] RING_COS = new double[120];
    private static final double[] RING_SIN = new double[120];
    private static String trLang = null;
    private static boolean trDe = false, trZh = false;
    private static final Map<String, String> TR_CACHE = new HashMap<>();

    static {
        for (int i = 0; i < COUNT_TEXT.length; i++) COUNT_TEXT[i] = String.valueOf(i);
        for (int i = 0; i < RING_COS.length; i++) {
            double a = Math.toRadians(i * 3 - 90);
            RING_COS[i] = Math.cos(a);
            RING_SIN[i] = Math.sin(a);
        }
    }

    private LagonHud() {
    }

    public static List<ModuleBox> editBoxes() {
        return boxes;
    }

    // ------------------------------------------------------------ allgemeine Helfer

    private static void fillRound(LagonGraphics g, int x, int y, int w, int h, int radius, int color) {
        if (w <= 0 || h <= 0 || (color >>> 24) == 0) return;
        int r = Math.max(0, Math.min(radius, Math.min(w / 2, h / 2)));
        if (r == 0) {
            g.fill(x, y, x + w, y + h, color);
            return;
        }
        int[] insets = LagonPerf.roundInsets(r);
        for (int row = 0; row < r; row++) {
            int inset = insets[row];
            g.fill(x + inset, y + row, x + w - inset, y + row + 1, color);
            g.fill(x + inset, y + h - row - 1, x + w - inset, y + h - row, color);
        }
        g.fill(x, y + r, x + w, y + h - r, color);
    }

    private static int frameBoxColor = 0x66000000;

    private static int boxColor() {
        return frameBoxColor;
    }

    private static void txt(LagonGraphics g, String text, int x, int y, int color) {
        g.text(Minecraft.getInstance().font, text, x, y, color, true);
    }

    private static void txtC(LagonGraphics g, String text, int x, int y, int w, int h, int color) {
        Font font = Minecraft.getInstance().font;
        g.text(font, text, x + (w - font.width(text)) / 2, y + (h - 8) / 2, color, true);
    }

    private static void push(LagonGraphics g, float x, float y, float scale) {
        g.pushMatrix();
        g.translate(x, y);
        g.scale(scale, scale);
    }

    private static void pop(LagonGraphics g) {
        g.popMatrix();
    }

    private static float clamp(float v, float min, float max) {
        return Math.max(min, Math.min(max, v));
    }

    private static int[] resolvePos(String id, int defX, int defY) {
        int[] p = LagonModsClient.getPos(id);
        int x = p[0] >= 0 ? p[0] : defX;
        int y = p[1] >= 0 ? p[1] : defY;
        return new int[] { x, y };
    }

    private static void editorBox(LagonGraphics g, Font font, String id, String label, int x, int y,
                                  int wLocal, int hLocal, float scale, String hoverId, String dragId) {
        int w = Math.max(1, Math.round(wLocal * scale));
        int h = Math.max(1, Math.round(hLocal * scale));
        boxes.add(new ModuleBox(id, x, y, w, h));
        boolean active = id.equals(dragId);
        boolean hov = active || id.equals(hoverId);
        fillRound(g, x, y, w, h, 3, active ? 0x55FFC83D : (hov ? 0x44FFC83D : 0x2AFFC83D));
        int border = active ? 0xFFFFF0C4 : (hov ? 0xFFFFE6A8 : 0xBBFFC83D);
        g.fill(x, y, x + w, y + 1, border);
        g.fill(x, y + h - 1, x + w, y + h, border);
        g.fill(x, y, x + 1, y + h, border);
        g.fill(x + w - 1, y, x + w, y + h, border);
        int ly = y - 12;
        if (ly < 0) ly = y + h + 2;
        int tw = font.width(label) + 7;
        fillRound(g, x, ly, tw, 11, 2, 0xE6150708);
        g.text(font, label, x + 3, ly + 2, active ? 0xFFFFF0C4 : TEXT, false);
        // Groessen-Griff unten rechts (ziehen = Modul skalieren)
        int hx = x + w - 9, hy = y + h - 9;
        fillRound(g, hx - 1, hy - 1, 11, 11, 3, 0xFFFFF0C4);
        fillRound(g, hx, hy, 9, 9, 2, GOLD);
        g.fill(hx + 2, hy + 5, hx + 7, hy + 6, DARK);
        g.fill(hx + 5, hy + 2, hx + 6, hy + 7, DARK);
    }

    // ------------------------------------------------------------ Einstieg

    /** Normales HUD (nur ohne offenes Menü). */
    public static void renderAll(LagonGraphics g) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null || mc.level == null) return;
        if (LagonCompat.screen(mc) != null) return;
        if (mc.options == null) return;
        render(g, mc, false, null, null);
    }

    /** HUD-Editor: zeigt alle Module mit Rahmen, auch während das Lagon-Menü offen ist. */
    public static void renderEditor(LagonGraphics g, String hoverId, String dragId) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null || mc.level == null) return;
        render(g, mc, true, hoverId, dragId);
    }

    private static void render(LagonGraphics g, Minecraft mc, boolean editor, String hoverId, String dragId) {
        Font font = mc.font;
        long now = System.currentTimeMillis();
        nowMs = now;
        LagonPerf.refreshLanguage(mc);
        LocalPlayer player = mc.player;
        LagonModsClient.ensureFpsBoost(mc);
        float scale = clamp(LagonModsClient.hudScale * 0.78f, 0.35f, 2.0f);
        int sw = g.guiWidth();
        int sh = g.guiHeight();
        frameBoxColor = LagonModsClient.hudBgEnabled ? LagonModsClient.hudBgArgb() : 0x66000000;
        int boxCol = frameBoxColor;
        if (editor) boxes.clear();

        // ---- FPS (Standard oben links)
        if (LagonModsClient.fpsEnabled) {
            if (S_FPS.due(now, 100L)) {
                int fps = mc.getFps();
                S_FPS.text = "FPS " + fps;
                fpsColor = fps >= 60 ? GREEN : (fps >= 30 ? GOLD : RED);
            }
            float sc = scale * LagonModsClient.moduleScale("fps");
            int w = font.width(S_FPS.text) + 8;
            int px = LagonModsClient.posX("fps", 6);
            int py = LagonModsClient.posY("fps", 6);
            if (editor) editorBox(g, font, "fps", "FPS", px, py, w, 14, sc, hoverId, dragId);
            push(g, px, py, sc);
            fillRound(g, 0, 0, w, 14, 3, boxCol);
            txt(g, S_FPS.text, 4, 3, fpsColor);
            pop(g);
        }

        // ---- TPS (direkt unter FPS)
        if (LagonModsClient.tpsEnabled) {
            if (S_TPS.due(now, 250L)) {
                float tps = LagonModsClient.getTps();
                S_TPS.text = "TPS " + LagonPerf.f1(tps);
                tpsColor = tps >= 19.5f ? GREEN : (tps >= 15.0f ? GOLD : RED);
            }
            float sc = scale * LagonModsClient.moduleScale("tps");
            int w = font.width(S_TPS.text) + 8;
            int px = LagonModsClient.posX("tps", 6);
            int py = LagonModsClient.posY("tps", 23);
            if (editor) editorBox(g, font, "tps", "TPS", px, py, w, 14, sc, hoverId, dragId);
            push(g, px, py, sc);
            fillRound(g, 0, 0, w, 14, 3, boxCol);
            txt(g, S_TPS.text, 4, 3, tpsColor);
            pop(g);
        }

        // ---- Koordinaten
        if (LagonModsClient.coordsEnabled) {
            if (S_COORDS.due(now, 50L)) {
                int bx = (int) Math.floor(player.getX());
                int by = (int) Math.floor(player.getY());
                int bz = (int) Math.floor(player.getZ());
                coordsLine1 = "XYZ " + bx + " " + by + " " + bz;
                coordsLine2 = LagonModsClient.coordsShowDirection ? "Facing " + facingLetter(player.getDirection()) : null;
                int w = font.width(coordsLine1);
                if (coordsLine2 != null) w = Math.max(w, font.width(coordsLine2));
                coordsW = w + 8;
                coordsH = coordsLine2 != null ? 24 : 14;
            }
            float sc = scale * LagonModsClient.moduleScale("coords");
            int px = LagonModsClient.posX("coords", 6);
            int py = LagonModsClient.posY("coords", 40);
            if (editor) editorBox(g, font, "coords", "Coords", px, py, coordsW, coordsH, sc, hoverId, dragId);
            push(g, px, py, sc);
            fillRound(g, 0, 0, coordsW, coordsH, 3, boxCol);
            txt(g, coordsLine1, 4, 3, TEXT);
            if (coordsLine2 != null) txt(g, coordsLine2, 4, 13, GOLD);
            pop(g);
        }

        // ---- Keystrokes + CPS
        int ksX = 6, ksY = 0, ksH = 0;
        if (LagonModsClient.keystrokesEnabled) {
            boolean full = LagonModsClient.keystrokesFull;
            boolean mouse = LagonModsClient.keystrokesShowMouse;
            int kw = full ? 223 + (mouse ? 6 + 56 : 0) : 82 + (mouse ? 6 + 62 : 0);
            int kh = full ? 74 : 86;
            float sc = scale * LagonModsClient.moduleScale("keystrokes");
            int defY = Math.round(sh / 2.0f - (kh * sc) / 2.0f);
            int px = LagonModsClient.posX("keystrokes", 6);
            int py = LagonModsClient.posY("keystrokes", defY);
            ksX = px;
            ksY = py;
            ksH = kh;
            if (editor) editorBox(g, font, "keystrokes", "Keystrokes", px, py, kw, kh, sc, hoverId, dragId);
            push(g, px, py, sc);
            if (full) drawFullKeyboard(g, mc, font);
            else drawCompactKeystrokes(g, mc, font);
            pop(g);
        }
        if (LagonModsClient.cpsEnabled) {
            int lmb = LagonModsClient.getCps(true);
            int rmb = LagonModsClient.getCps(false);
            if (lmb != cpsLastL || rmb != cpsLastR || cpsW <= 0) {
                cpsLastL = lmb;
                cpsLastR = rmb;
                cpsText = "LMB " + lmb + "  RMB " + rmb;
                cpsW = font.width(cpsText) + 8;
            }
            float sc = scale * LagonModsClient.moduleScale("cps");
            int defX = 6;
            int defY = LagonModsClient.keystrokesEnabled
                ? ksY + Math.round(ksH * scale * LagonModsClient.moduleScale("keystrokes")) + 4
                : Math.round(sh / 2.0f + 30);
            int px = LagonModsClient.posX("cps", defX);
            int py = LagonModsClient.posY("cps", defY);
            if (editor) editorBox(g, font, "cps", "CPS", px, py, cpsW, 14, sc, hoverId, dragId);
            push(g, px, py, sc);
            fillRound(g, 0, 0, cpsW, 14, 3, boxCol);
            txt(g, cpsText, 4, 3, TEXT);
            pop(g);
        }

        // ---- Rüstung + Hand/Nebenhand + Schutz (Standard unten links)
        if (LagonModsClient.armorEnabled && player != null) {
            int stackCount = 0;
            for (EquipmentSlot slot : ARMOR_SLOTS) {
                ItemStack st = player.getItemBySlot(slot);
                if (!st.isEmpty()) {
                    ARMOR_STACKS[stackCount] = st;
                    stackCount++;
                }
            }
            ItemStack off = player.getOffhandItem();
            if (!off.isEmpty()) { ARMOR_STACKS[stackCount] = off; stackCount++; }
            ItemStack main = player.getMainHandItem();
            if (!main.isEmpty()) { ARMOR_STACKS[stackCount] = main; stackCount++; }
            int prot = LagonModsClient.armorShowProtection ? Math.min(80, player.getArmorValue() * 4) : -1;
            String protText = prot >= 0 ? tr("protection") + " " + prot + "%" : null;
            int protW = protText != null ? font.width(protText) : 0;
            int maxText = protW;
            for (int i = 0; i < stackCount; i++) {
                ItemStack st = ARMOR_STACKS[i];
                String text = armorText(st);
                ARMOR_TEXTS[i] = text;
                int color = TEXT;
                if (st.isDamageableItem() && st.getMaxDamage() > 0) {
                    float pct = Math.max(0, st.getMaxDamage() - st.getDamageValue()) * 100f / st.getMaxDamage();
                    color = pct >= 60f ? GREEN : (pct >= 30f ? GOLD : RED);
                }
                ARMOR_COLORS[i] = color;
                int tw = text.isEmpty() ? 0 : font.width(text);
                ARMOR_WIDTHS[i] = tw;
                if (tw > maxText) maxText = tw;
            }
            int rows = stackCount + (prot >= 0 ? 1 : 0);
            if (rows > 0) {
                int w = maxText > 0 ? 26 + maxText : 18;
                int h = rows * 19 - 1;
                float sc = scale * LagonModsClient.moduleScale("armor");
                int defY = Math.round(sh - 6 - h * sc);
                int px = LagonModsClient.posX("armor", 6);
                int py = LagonModsClient.posY("armor", defY);
                if (editor) editorBox(g, font, "armor", "Armor", px, py, w, h, sc, hoverId, dragId);
                push(g, px, py, sc);
                int row = 0;
                if (protText != null) {
                    fillRound(g, 0, 0, 18, 18, 1, boxCol);
                    fillRound(g, 20, 2, protW + 6, 14, 2, boxCol);
                    txt(g, protText, 23, 5, prot >= 60 ? GREEN : (prot >= 30 ? GOLD : TEXT));
                    row = 1;
                }
                for (int i = 0; i < stackCount; i++) {
                    int y = row * 19;
                    ItemStack st = ARMOR_STACKS[i];
                    fillRound(g, 0, y, 18, 18, 1, boxCol);
                    g.item(st, 1, y + 1);
                    String text = ARMOR_TEXTS[i];
                    if (!text.isEmpty()) {
                        int tw = ARMOR_WIDTHS[i];
                        fillRound(g, 20, y + 2, tw + 6, 14, 2, boxCol);
                        txt(g, text, 23, y + 5, ARMOR_COLORS[i]);
                    }
                    row++;
                }
                pop(g);
            }
        }

        // ---- Inventar (Standard rechts mittig)
        if (LagonModsClient.inventoryEnabled) {
            float sc = scale * LagonModsClient.moduleScale("inventory");
            int defX = Math.round(sw - 6 - 162 * sc);
            int defY = Math.round(sh / 2.0f - (72 * sc) / 2.0f);
            int px = LagonModsClient.posX("inventory", defX);
            int py = LagonModsClient.posY("inventory", defY);
            if (editor) editorBox(g, font, "inventory", "Inventory", px, py, 162, 72, sc, hoverId, dragId);
            push(g, px, py, sc);
            drawInventory(g, mc, font, boxCol);
            pop(g);
        }
        LagonModsClient.ensureHitboxes(mc);
        LagonModsClient.ensureAutoJump(mc);
        LagonModsClient.ensureNoGlint(mc);

        // ================================================================ Neue Info-/HUD-Module
        // ---- Wasserzeichen (Mitte oben)
        if (LagonModsClient.watermarkEnabled) {
            int waW = font.width("LAGON");
            String wa = "LAGON", wb = "CLIENT";
            int ww = waW + 4 + font.width(wb) + 10;
            int wh = 16;
            float sc = scale * LagonModsClient.moduleScale("watermark");
            int defX = Math.round(sw / 2.0f - (ww * sc) / 2.0f);
            int px = LagonModsClient.posX("watermark", defX);
            int py = LagonModsClient.posY("watermark", 6);
            if (editor) editorBox(g, font, "watermark", "Watermark", px, py, ww, wh, sc, hoverId, dragId);
            push(g, px, py, sc);
            fillRound(g, 0, 0, ww, wh, 4, boxCol);
            g.text(font, wa, 5, 4, GOLD, true);
            g.text(font, wb, 5 + waW + 4, 4, RED, true);
            pop(g);
        }
        // ---- Ping
        if (LagonModsClient.pingEnabled) {
            if (S_PING.due(now, 500L)) {
                int ping = 0;
                try {
                    if (mc.getConnection() != null && player != null) {
                        net.minecraft.client.multiplayer.PlayerInfo pi = mc.getConnection().getPlayerInfo(player.getUUID());
                        if (pi != null) ping = pi.getLatency();
                    }
                } catch (Throwable ignored) { /* offline */ }
                lastPing = ping;
                S_PING.text = "Ping " + ping + " ms";
                pingColor = ping <= 80 ? GREEN : (ping <= 150 ? GOLD : RED);
            }
            lineModule(g, mc, font, "ping", S_PING.text, pingColor, 6, true, scale, editor, hoverId, dragId);
        }
        // ---- Uhrzeit (echte Zeit)
        if (LagonModsClient.clockEnabled) {
            if (S_CLOCK.due(now, 250L)) {
                S_CLOCK.text = "Time " + LocalTime.now().format(TIME_FMT);
            }
            lineModule(g, mc, font, "clock", S_CLOCK.text, TEXT, 23, true, scale, editor, hoverId, dragId);
        }
        // ---- Minecraft-Zeit (Tag + Uhrzeit)
        if (LagonModsClient.gameTimeEnabled && mc.level != null) {
            if (S_GAMETIME.due(now, 250L)) {
                try {
                    long t = LagonCompat.overworldClockTime(mc.level);
                    long day = Math.floorDiv(t, 24000L) + 1L;
                    long tod = Math.floorMod(t, 24000L);
                    int hours = (int) ((tod / 1000L + 6L) % 24L);
                    int mins = (int) ((tod % 1000L) * 60L / 1000L);
                    S_GAMETIME.text = "Day " + day + " · " + LagonPerf.two(hours) + ":" + LagonPerf.two(mins);
                } catch (Throwable ignored) { /* egal */ }
            }
            lineModule(g, mc, font, "gameTime", S_GAMETIME.text, GOLD, 40, true, scale, editor, hoverId, dragId);
        }
        // ---- Session-Zeit
        if (LagonModsClient.sessionEnabled) {
            if (S_SESSION.due(now, 250L)) {
                long sec = Math.max(0L, (now - LagonModsClient.sessionStart) / 1000L);
                S_SESSION.text = "Session " + LagonPerf.two((int) (sec / 3600L)) + ":" + LagonPerf.two((int) ((sec / 60L) % 60L)) + ":" + LagonPerf.two((int) (sec % 60L));
            }
            lineModule(g, mc, font, "session", S_SESSION.text, TEXT, 57, true, scale, editor, hoverId, dragId);
        }
        // ---- Speicher (RAM)
        if (LagonModsClient.memoryEnabled) {
            if (S_MEMORY.due(now, 500L)) {
                Runtime rt = Runtime.getRuntime();
                long used = (rt.totalMemory() - rt.freeMemory()) / 1048576L;
                long max = rt.maxMemory() / 1048576L;
                S_MEMORY.text = "RAM " + used + " / " + max + " MB";
            }
            lineModule(g, mc, font, "memory", S_MEMORY.text, TEXT, 74, true, scale, editor, hoverId, dragId);
        }
        // ---- Geschwindigkeit
        if (LagonModsClient.speedEnabled && player != null) {
            if (S_SPEED.due(now, 50L)) {
                double sp = Math.hypot(player.getDeltaMovement().x, player.getDeltaMovement().z) * 20.0;
                S_SPEED.text = "Speed " + LagonPerf.f2(sp) + " m/s";
            }
            lineModule(g, mc, font, "speed", S_SPEED.text, TEXT, 91, true, scale, editor, hoverId, dragId);
        }
        // ---- Spieleranzahl
        if (LagonModsClient.playersEnabled) {
            if (S_PLAYERS.due(now, 500L)) {
                int count = 0;
                try { if (mc.getConnection() != null) count = mc.getConnection().getOnlinePlayers().size(); } catch (Throwable ignored) { /* egal */ }
                S_PLAYERS.text = "Players " + count;
            }
            lineModule(g, mc, font, "players", S_PLAYERS.text, TEXT, 108, true, scale, editor, hoverId, dragId);
        }
        // ---- Biom
        if (LagonModsClient.biomeEnabled && player != null && mc.level != null) {
            if (S_BIOME.due(now, 500L)) {
                String biome = "?";
                try {
                    String reg = LagonCompat.biomeName(mc.level, player.blockPosition());
                    int idx = reg.indexOf(':');
                    String raw = idx >= 0 ? reg.substring(idx + 1) : reg;
                    raw = raw.replace('_', ' ');
                    if (!raw.isEmpty()) biome = Character.toUpperCase(raw.charAt(0)) + raw.substring(1);
                } catch (Throwable ignored) { /* egal */ }
                S_BIOME.text = "Biome: " + biome;
            }
            lineModule(g, mc, font, "biome", S_BIOME.text, TEXT, 70, false, scale, editor, hoverId, dragId);
        }
        // ---- Blickrichtung / Kompass
        if (LagonModsClient.compassEnabled && player != null) {
            if (S_COMPASS.due(now, 50L)) {
                int yaw = Math.round(((player.getYRot() % 360f) + 360f) % 360f);
                S_COMPASS.text = "Facing " + facingLetter(player.getDirection()) + " " + yaw + "°";
            }
            lineModule(g, mc, font, "compass", S_COMPASS.text, GOLD, 87, false, scale, editor, hoverId, dragId);
        }
        // ---- Nether-Koordinaten
        if (LagonModsClient.netherEnabled && player != null) {
            if (S_NETHER.due(now, 100L)) {
                boolean inNether = false;
                try { inNether = mc.level != null && mc.level.dimension() == net.minecraft.world.level.Level.NETHER; } catch (Throwable ignored) { /* egal */ }
                String s;
                long py = (long) Math.floor(player.getY());
                if (inNether) {
                    long ox = (long) Math.floor(player.getX() * 8.0);
                    long oz = (long) Math.floor(player.getZ() * 8.0);
                    s = "Overworld " + ox + ", " + py + ", " + oz;
                } else {
                    long nx = (long) Math.floor(player.getX() / 8.0);
                    long nz = (long) Math.floor(player.getZ() / 8.0);
                    s = "Nether " + nx + ", " + py + ", " + nz;
                }
                S_NETHER.text = s;
            }
            lineModule(g, mc, font, "nether", S_NETHER.text, TEXT, 104, false, scale, editor, hoverId, dragId);
        }
        // ---- Totem-Zähler
        if (LagonModsClient.totemsEnabled && player != null) {
            if (S_TOTEMS.due(now, 100L)) {
                int totems = countItem(player, Items.TOTEM_OF_UNDYING);
                S_TOTEMS.text = "Totems " + totems;
                totemColor = totems > 0 ? GOLD : TEXT;
            }
            lineModule(g, mc, font, "totems", S_TOTEMS.text, totemColor, 121, false, scale, editor, hoverId, dragId);
        }
        // ---- Reach (Distanz zum Ziel)
        if (LagonModsClient.reachEnabled && player != null) {
            if (S_REACH.due(now, 50L)) {
                String s = "Reach -";
                try {
                    if (mc.hitResult != null) {
                        double d = mc.hitResult.getLocation().distanceTo(player.getEyePosition());
                        s = "Reach " + LagonPerf.f2(d);
                    }
                } catch (Throwable ignored) { /* egal */ }
                S_REACH.text = s;
            }
            lineModule(g, mc, font, "reach", S_REACH.text, TEXT, 138, false, scale, editor, hoverId, dragId);
        }
        // ---- Leben & Hunger
        if (LagonModsClient.healthEnabled && player != null) {
            if (S_HEALTH.due(now, 50L)) {
                S_HEALTH.text = "HP " + Math.round(player.getHealth()) + "/" + Math.round(player.getMaxHealth())
                    + "  Food " + player.getFoodData().getFoodLevel() + "/20";
            }
            lineModule(g, mc, font, "health", S_HEALTH.text, TEXT, 155, false, scale, editor, hoverId, dragId);
        }
        // ---- XP-Level
        if (LagonModsClient.xpEnabled && player != null) {
            if (S_XP.due(now, 50L)) {
                S_XP.text = "XP " + player.experienceLevel + " (" + Math.round(player.experienceProgress * 100f) + "%)";
            }
            lineModule(g, mc, font, "xp", S_XP.text, GREEN, 172, false, scale, editor, hoverId, dragId);
        }
        // ---- Haltbarkeit der Hand-Items
        if (LagonModsClient.heldEnabled && player != null) {
            if (S_HELD.due(now, 100L)) {
                heldCount = 0;
                for (int hand = 0; hand < 2; hand++) {
                    ItemStack st = hand == 0 ? player.getMainHandItem() : player.getOffhandItem();
                    if (st.isEmpty()) continue;
                    if (st.isDamageableItem() && st.getMaxDamage() > 0) {
                        int rem = Math.max(0, st.getMaxDamage() - st.getDamageValue());
                        int pct = Math.round(rem * 100f / st.getMaxDamage());
                        HELD_LINES[heldCount] = (hand == 0 ? "Main " : "Off ") + pct + "%";
                        HELD_COLORS[heldCount] = TEXT;
                        heldCount++;
                    } else if (hand == 0) {
                        HELD_LINES[heldCount] = "Main " + st.getHoverName().getString();
                        HELD_COLORS[heldCount] = TEXT;
                        heldCount++;
                    }
                }
            }
            if (heldCount > 0) {
                simpleModule(g, mc, font, "held", HELD_LINES, heldCount, HELD_COLORS, 189, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Item-Name in der Hand
        if (LagonModsClient.itemNameEnabled && player != null) {
            if (S_ITEMNAME.due(now, 100L)) {
                ItemStack st = player.getMainHandItem();
                String name = st.isEmpty() ? "-" : st.getHoverName().getString();
                if (name.length() > 28) name = name.substring(0, 27) + "…";
                S_ITEMNAME.text = "Hand: " + name;
            }
            lineModule(g, mc, font, "itemName", S_ITEMNAME.text, TEXT, 206, false, scale, editor, hoverId, dragId);
        }
        // ---- Lade: Block-Infos (Name, Koordinaten, Licht, Tool, Abbauzeit, Time to go)
        if (LagonModsClient.blockNameEnabled && player != null && mc.level != null) {
            if (S_BLOCK.due(now, 100L)) {
                blockCount = 0;
                try {
                    if (mc.hitResult != null && mc.hitResult.getType() == HitResult.Type.BLOCK) {
                        net.minecraft.core.BlockPos bp = ((BlockHitResult) mc.hitResult).getBlockPos();
                        net.minecraft.world.level.block.state.BlockState state = mc.level.getBlockState(bp);
                        BLOCK_LINES[blockCount] = state.getBlock().getName().getString();
                        BLOCK_COLORS[blockCount++] = GOLD;
                        BLOCK_LINES[blockCount] = "X " + bp.getX() + "  Y " + bp.getY() + "  Z " + bp.getZ();
                        BLOCK_COLORS[blockCount++] = TEXT;
                        int light = 0;
                        try { light = mc.level.getMaxLocalRawBrightness(bp); } catch (Throwable ignored) { /* egal */ }
                        BLOCK_LINES[blockCount] = "Light " + light + "/15";
                        BLOCK_COLORS[blockCount++] = GOLD;
                        boolean correct = false;
                        try { correct = player.hasCorrectToolForDrops(state); } catch (Throwable ignored) { /* egal */ }
                        BLOCK_LINES[blockCount] = "Tool: " + (correct ? "OK" : tr("wrong"));
                        BLOCK_COLORS[blockCount++] = correct ? GREEN : RED;
                        float progress = 0f;
                        try { progress = state.getDestroyProgress(player, mc.level, bp); } catch (Throwable ignored) { /* egal */ }
                        float seconds = progress <= 0.00001f ? -1f : 1.0f / (progress * 20.0f);
                        float mined = 0f;
                        try {
                            if (mc.gameMode != null && mc.gameMode.isDestroying()) {
                                if (destroyProgressField == null) {
                                    destroyProgressField = mc.gameMode.getClass().getDeclaredField("destroyProgress");
                                    destroyProgressField.setAccessible(true);
                                }
                                mined = destroyProgressField.getFloat(mc.gameMode);
                            }
                        } catch (Throwable ignored) { /* egal */ }
                        mined = Math.max(0f, Math.min(1f, mined));
                        if (seconds < 0f) {
                            BLOCK_LINES[blockCount] = "Break: unendlich";
                            BLOCK_COLORS[blockCount++] = TEXT;
                            BLOCK_LINES[blockCount] = "To go: unendlich";
                            BLOCK_COLORS[blockCount++] = GOLD;
                        } else {
                            BLOCK_LINES[blockCount] = "Break: " + LagonPerf.f2(seconds) + "s";
                            BLOCK_COLORS[blockCount++] = TEXT;
                            BLOCK_LINES[blockCount] = "To go: " + LagonPerf.f2(Math.max(0f, seconds * (1f - mined))) + "s";
                            BLOCK_COLORS[blockCount++] = GOLD;
                        }
                    } else {
                        BLOCK_LINES[blockCount] = "Block: -";
                        BLOCK_COLORS[blockCount++] = TEXT;
                    }
                } catch (Throwable ignored) {
                    blockCount = 0;
                    BLOCK_LINES[blockCount] = "Block: -";
                    BLOCK_COLORS[blockCount++] = TEXT;
                }
            }
            if (blockCount > 0) {
                simpleModule(g, mc, font, "blockName", BLOCK_LINES, blockCount, BLOCK_COLORS, 190, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Stoppuhr
        if (LagonModsClient.stopwatchEnabled) {
            if (S_STOPWATCH.due(now, 50L)) {
                long ms = LagonModsClient.stopwatchMillis();
                S_STOPWATCH.text = "Timer " + LagonPerf.two((int) ((ms / 60000L) % 100L)) + ":"
                    + LagonPerf.two((int) ((ms / 1000L) % 60L)) + "." + ((ms / 100L) % 10L);
            }
            lineModule(g, mc, font, "stopwatch", S_STOPWATCH.text, LagonModsClient.stopwatchRunning ? GOLD : TEXT, 240, false, scale, editor, hoverId, dragId);
        }
        // ---- Potion-Effekte
        if (LagonModsClient.effectsEnabled && player != null) {
            if (S_EFFECTS.due(now, 250L)) {
                effectCount = 0;
                try {
                    for (MobEffectInstance eff : player.getActiveEffects()) {
                        if (effectCount >= 8) break;
                        String name = LagonCompat.effectName(eff);
                        int amp = eff.getAmplifier();
                        String lvl = amp <= 0 ? "" : (amp == 1 ? " II" : amp == 2 ? " III" : amp == 3 ? " IV" : " " + (amp + 1));
                        String dur;
                        if (eff.isInfiniteDuration()) dur = "∞";
                        else {
                            int sec = Math.max(0, eff.getDuration() / 20);
                            dur = (sec / 60) + ":" + LagonPerf.two(sec % 60);
                        }
                        EFFECT_LINES[effectCount] = name + lvl + "  " + dur;
                        EFFECT_COLORS[effectCount] = TEXT;
                        effectCount++;
                    }
                } catch (Throwable ignored) { /* egal */ }
            }
            if (effectCount > 0) {
                simpleModule(g, mc, font, "effects", EFFECT_LINES, effectCount, EFFECT_COLORS, 150, true, scale, editor, hoverId, dragId);
            }
        }

        // ================================================================ Batch 2: weitere Info-Module
        if (LagonModsClient.frameTimeEnabled) {
            if (S_FRAMETIME.due(now, 100L)) {
                double ms = 1000.0 / Math.max(1, mc.getFps());
                S_FRAMETIME.text = "Frame " + LagonPerf.f1(ms) + " ms";
            }
            lineModule(g, mc, font, "frameTime", S_FRAMETIME.text, TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.saturationEnabled && player != null) {
            if (S_SATURATION.due(now, 50L)) {
                S_SATURATION.text = "Saturation " + LagonPerf.f1(player.getFoodData().getSaturationLevel());
            }
            lineModule(g, mc, font, "saturation", S_SATURATION.text, TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.armorPointsEnabled && player != null) {
            if (S_ARMORPOINTS.due(now, 100L)) {
                S_ARMORPOINTS.text = "Armor " + player.getArmorValue();
            }
            lineModule(g, mc, font, "armorPoints", S_ARMORPOINTS.text, GOLD, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.chunkEnabled && player != null) {
            if (S_CHUNK.due(now, 100L)) {
                long cx = (long) Math.floor(player.getX() / 16.0);
                long cz = (long) Math.floor(player.getZ() / 16.0);
                S_CHUNK.text = "Chunk " + cx + ", " + cz;
            }
            lineModule(g, mc, font, "chunk", S_CHUNK.text, TEXT, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.rotationEnabled && player != null) {
            if (S_ROTATION.due(now, 50L)) {
                S_ROTATION.text = "Yaw " + LagonPerf.f1(player.getYRot()) + "  Pitch " + LagonPerf.f1(player.getXRot());
            }
            lineModule(g, mc, font, "rotation", S_ROTATION.text, TEXT, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.weatherEnabled && mc.level != null) {
            if (S_WEATHER.due(now, 500L)) {
                String w = "Clear";
                try {
                    if (mc.level.isThundering()) w = "Thunder";
                    else if (mc.level.isRaining()) w = "Rain";
                } catch (Throwable ignored) { /* egal */ }
                S_WEATHER.text = "Weather: " + w;
            }
            lineModule(g, mc, font, "weather", S_WEATHER.text, TEXT, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.difficultyEnabled && mc.level != null) {
            if (S_DIFFICULTY.due(now, 1000L)) {
                String d = "?";
                try { d = mc.level.getDifficulty().getDisplayName().getString(); } catch (Throwable ignored) { /* egal */ }
                S_DIFFICULTY.text = "Difficulty: " + d;
            }
            lineModule(g, mc, font, "difficulty", S_DIFFICULTY.text, TEXT, 227, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.serverEnabled) {
            if (S_SERVER.due(now, 1000L)) {
                String s = "Server: Multiplayer";
                try {
                    if (mc.hasSingleplayerServer()) s = "Server: Singleplayer";
                    else if (mc.getConnection() != null && mc.getConnection().getServerData() != null) {
                        String n = mc.getConnection().getServerData().name;
                        s = "Server: " + (n != null && !n.isEmpty() ? n : mc.getConnection().getServerData().ip);
                    }
                } catch (Throwable ignored) { /* egal */ }
                S_SERVER.text = s;
            }
            lineModule(g, mc, font, "server", S_SERVER.text, TEXT, 244, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.overworldEnabled && player != null) {
            if (S_OVERWORLD.due(now, 100L)) {
                long ox = (long) Math.floor(player.getX() * 8.0);
                long oz = (long) Math.floor(player.getZ() * 8.0);
                S_OVERWORLD.text = "Overworld " + ox + ", " + (long) Math.floor(player.getY()) + ", " + oz;
            }
            lineModule(g, mc, font, "overworld", S_OVERWORLD.text, TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.arrowsEnabled && player != null) {
            if (S_ARROWS.due(now, 150L)) {
                S_ARROWS.text = "Arrows " + countItem(player, Items.ARROW, Items.SPECTRAL_ARROW);
            }
            lineModule(g, mc, font, "arrows", S_ARROWS.text, TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.pearlsEnabled && player != null) {
            if (S_PEARLS.due(now, 150L)) {
                S_PEARLS.text = "Pearls " + countItem(player, Items.ENDER_PEARL);
            }
            lineModule(g, mc, font, "pearls", S_PEARLS.text, TEXT, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.gapplesEnabled && player != null) {
            if (S_GAPPLES.due(now, 150L)) {
                S_GAPPLES.text = "Gapples " + countItem(player, Items.GOLDEN_APPLE, Items.ENCHANTED_GOLDEN_APPLE);
            }
            lineModule(g, mc, font, "gapples", S_GAPPLES.text, GOLD, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.crystalsEnabled && player != null) {
            if (S_CRYSTALS.due(now, 150L)) {
                S_CRYSTALS.text = "Crystals " + countItem(player, Items.END_CRYSTAL);
            }
            lineModule(g, mc, font, "crystals", S_CRYSTALS.text, GOLD, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.xpbottlesEnabled && player != null) {
            if (S_XPBOTTLES.due(now, 150L)) {
                S_XPBOTTLES.text = "XP Bottles " + countItem(player, Items.EXPERIENCE_BOTTLE);
            }
            lineModule(g, mc, font, "xpbottles", S_XPBOTTLES.text, GREEN, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.moveStateEnabled && player != null) {
            if (S_MOVESTATE.due(now, 100L)) {
                String st = "Walking";
                try {
                    if (player.isSprinting()) st = "Sprinting";
                    else if (player.isShiftKeyDown()) st = "Sneaking";
                    else if (player.isSwimming()) st = "Swimming";
                    else if (player.getAbilities().flying) st = "Flying";
                    else if (!player.onGround()) st = "Airborne";
                } catch (Throwable ignored) { /* egal */ }
                S_MOVESTATE.text = "State: " + st;
            }
            lineModule(g, mc, font, "moveState", S_MOVESTATE.text, TEXT, 227, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.airEnabled && player != null) {
            if (S_AIR.due(now, 50L)) {
                S_AIR.text = "Air " + player.getAirSupply() + "/" + player.getMaxAirSupply();
            }
            lineModule(g, mc, font, "air", S_AIR.text, TEXT, 244, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.dateEnabled) {
            if (S_DATE.due(now, 1000L)) {
                S_DATE.text = "Date " + java.time.LocalDate.now().format(DATE_FMT);
            }
            lineModule(g, mc, font, "date", S_DATE.text, TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.fallDistEnabled && player != null) {
            if (S_FALLDIST.due(now, 50L)) {
                S_FALLDIST.text = "Fall " + LagonPerf.f1(player.fallDistance) + " blocks";
            }
            lineModule(g, mc, font, "fallDist", S_FALLDIST.text, TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        // ---- Batch 3
        if (LagonModsClient.absorptionEnabled && player != null) {
            if (S_ABSORPTION.due(now, 50L)) {
                S_ABSORPTION.text = "Absorption " + LagonPerf.f1(player.getAbsorptionAmount());
            }
            lineModule(g, mc, font, "absorption", S_ABSORPTION.text, GOLD, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.lagonInfoEnabled) {
            if (S_LAGONINFO.due(now, 60000L)) {
                String ver = "0.4.0";
                try {
                    ver = net.fabricmc.loader.api.FabricLoader.getInstance().getModContainer("lagonmods")
                        .map(c -> c.getMetadata().getVersion().getFriendlyString()).orElse(ver);
                } catch (Throwable ignored) { /* egal */ }
                S_LAGONINFO.text = "Lagon Mods " + ver;
            }
            lineModule(g, mc, font, "lagonInfo", S_LAGONINFO.text, GOLD, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.sprintStatusEnabled) {
            if (S_SPRINTSTATUS.due(now, 100L)) {
                String s;
                if (!LagonModsClient.sprintEnabled) s = "Sprint: Vanilla";
                else if (LagonModsClient.sprintMode == 1) s = "Sprint: Always";
                else s = "Sprint: Toggle " + (LagonModsClient.sprintToggled ? "ON" : "OFF");
                S_SPRINTSTATUS.text = s;
            }
            lineModule(g, mc, font, "sprintStatus", S_SPRINTSTATUS.text, LagonModsClient.sprintEnabled ? GOLD : TEXT, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.offhandEnabled && player != null) {
            if (S_OFFHAND.due(now, 100L)) {
                ItemStack off = player.getOffhandItem();
                String s = "Off: -";
                if (!off.isEmpty()) {
                    if (off.isDamageableItem() && off.getMaxDamage() > 0) {
                        int rem = Math.max(0, off.getMaxDamage() - off.getDamageValue());
                        s = "Off: " + Math.round(rem * 100f / off.getMaxDamage()) + "%";
                    } else {
                        s = "Off: " + off.getHoverName().getString();
                    }
                    if (s.length() > 34) s = s.substring(0, 33) + "…";
                }
                S_OFFHAND.text = s;
            }
            lineModule(g, mc, font, "offhand", S_OFFHAND.text, TEXT, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.cooldownEnabled && player != null) {
            if (S_COOLDOWN.due(now, 50L)) {
                int pct = Math.round(player.getAttackStrengthScale(0f) * 100f);
                S_COOLDOWN.text = "Cooldown " + pct + "%";
                cooldownColor = pct >= 100 ? GREEN : GOLD;
            }
            lineModule(g, mc, font, "cooldown", S_COOLDOWN.text, cooldownColor, 227, true, scale, editor, hoverId, dragId);
        }
        // ---- Item Counter (beliebige Items, im Menue hinzufuegbar)
        if (LagonModsClient.itemCounterEnabled && player != null) {
            if (S_ITEMCOUNTER.due(now, 100L)) {
                itemCounterCount = 0;
                for (String idStr : LagonModsClient.counterItems()) {
                    String name = LagonPerf.itemDisplayName(idStr);
                    if (name.isEmpty()) continue;
                    net.minecraft.world.item.Item item = LagonCompat.itemById(idStr);
                    if (item == null) continue;
                    int count = countItem(player, item);
                    if (itemCounterCount >= ITEM_COUNTER_LINES.length) {
                        ITEM_COUNTER_LINES = java.util.Arrays.copyOf(ITEM_COUNTER_LINES, ITEM_COUNTER_LINES.length * 2);
                        ITEM_COUNTER_COLORS = java.util.Arrays.copyOf(ITEM_COUNTER_COLORS, ITEM_COUNTER_COLORS.length * 2);
                    }
                    ITEM_COUNTER_LINES[itemCounterCount] = name + ": " + count;
                    ITEM_COUNTER_COLORS[itemCounterCount] = count > 0 ? GOLD : MUTED;
                    itemCounterCount++;
                }
            }
            if (itemCounterCount > 0) {
                simpleModule(g, mc, font, "itemCounter", ITEM_COUNTER_LINES, itemCounterCount, ITEM_COUNTER_COLORS, 121, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Herzen + Absorption + Hunger (custom Groesse)
        if (LagonModsClient.heartsEnabled && player != null) {
            renderHearts(g, mc, font, player, scale, editor, hoverId, dragId);
        }
    }

    private static String tr(String key) {
        String code = "en_us";
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc != null && mc.options != null && mc.options.languageCode != null) {
                code = mc.options.languageCode;
            }
        } catch (Throwable ignored) { /* Standardsprache */ }
        if (!code.equals(trLang)) {
            trLang = code;
            String low = code.toLowerCase(Locale.ROOT);
            trDe = low.startsWith("de");
            trZh = low.startsWith("zh");
            TR_CACHE.clear();
            LagonPerf.clearTextCaches();
        }
        String cached = TR_CACHE.get(key);
        if (cached != null) return cached;
        String value;
        switch (key) {
            case "protection": value = trDe ? "Schutz" : (trZh ? "保护" : "Protection"); break;
            case "wrong": value = trDe ? "Falsch" : (trZh ? "错误" : "Wrong"); break;
            default: value = key; break;
        }
        TR_CACHE.put(key, value);
        return value;
    }

    private static String fmtNum(double v) {
        if (Math.abs(v - Math.rint(v)) < 0.05) return String.valueOf(Math.round(v));
        return LagonPerf.f1(v);
    }

    /** Zeigt Zahlen links neben den Vanilla-Herzen und rechts neben der Hunger-Leiste (keine doppelten Icons). */
    private static void renderHearts(LagonGraphics g, Minecraft mc, Font font, LocalPlayer player, float scale,
                                     boolean editor, String hoverId, String dragId) {
        int sw = g.guiWidth(), sh = g.guiHeight();
        double maxHp = Math.max(1.0, player.getMaxHealth());
        double hp = Math.max(0.0, player.getHealth());
        float pct = (float) (hp / maxHp);
        int hpColor = pct >= 0.6f ? GREEN : (pct >= 0.3f ? GOLD : RED);
        String hpTxt = fmtNum(hp);
        int heartsLeft = sw / 2 - 91;
        int barY = sh - 39;
        int hx = heartsLeft - 4 - font.width(hpTxt);
        g.text(font, hpTxt, hx, barY, hpColor, true);
        double absorption = Math.max(0.0, player.getAbsorptionAmount());
        if (absorption > 0.05) {
            String absTxt = "+" + fmtNum(absorption);
            g.text(font, absTxt, hx - 3 - font.width(absTxt), barY, GOLD, true);
        }
        if (LagonModsClient.heartsShowHunger) {
            int food = player.getFoodData().getFoodLevel();
            String foodTxt = String.valueOf(food);
            int fx = sw / 2 + 91 + 4;
            g.text(font, foodTxt, fx, barY, food >= 14 ? GREEN : (food >= 6 ? GOLD : RED), true);
        }
    }

    private static String armorText(ItemStack st) {
        if (st == null || st.isEmpty()) return "";
        if (st.isDamageableItem() && st.getMaxDamage() > 0) {
            int rem = Math.max(0, st.getMaxDamage() - st.getDamageValue());
            boolean pct = LagonModsClient.armorShowDurability;
            boolean num = LagonModsClient.armorShowNumbers;
            if (!pct && !num) return "";
            String p = Math.round(rem * 100f / st.getMaxDamage()) + "%";
            if (pct && num) return rem + "/" + st.getMaxDamage() + " (" + p + ")";
            if (num) return rem + "/" + st.getMaxDamage();
            return p;
        }
        String name = st.getHoverName().getString();
        return name.length() > 18 ? name.substring(0, 17) + "…" : name;
    }

    private static int countItem(LocalPlayer p, net.minecraft.world.item.Item item) {
        int total = 0;
        try {
            Inventory inv = p.getInventory();
            for (int i = 0; i < 36; i++) {
                ItemStack st = inv.getItem(i);
                if (!st.isEmpty() && st.is(item)) total += st.getCount();
            }
            ItemStack off = p.getOffhandItem();
            if (!off.isEmpty() && off.is(item)) total += off.getCount();
        } catch (Throwable ignored) { /* egal */ }
        return total;
    }

    private static int countItem(LocalPlayer p, net.minecraft.world.item.Item first, net.minecraft.world.item.Item second) {
        int total = 0;
        try {
            Inventory inv = p.getInventory();
            for (int i = 0; i < 36; i++) {
                ItemStack st = inv.getItem(i);
                if (!st.isEmpty() && (st.is(first) || st.is(second))) total += st.getCount();
            }
            ItemStack off = p.getOffhandItem();
            if (!off.isEmpty() && (off.is(first) || off.is(second))) total += off.getCount();
        } catch (Throwable ignored) { /* egal */ }
        return total;
    }

    private static void lineModule(LagonGraphics g, Minecraft mc, Font font, String id, String text, int color,
                                   int defY, boolean rightAlign, float scale, boolean editor, String hoverId, String dragId) {
        if (text == null || text.isEmpty()) return;
        float sc = clamp(scale * LagonModsClient.moduleScale(id), 0.25f, 6.0f);
        int w = font.width(text) + 8;
        int sw = g.guiWidth();
        int defX = rightAlign ? Math.round(sw - 6 - w * sc) : 6;
        int px = LagonModsClient.posX(id, defX);
        int py = LagonModsClient.posY(id, defY);
        if (editor) editorBox(g, font, id, id, px, py, w, 14, sc, hoverId, dragId);
        push(g, px, py, sc);
        fillRound(g, 0, 0, w, 14, 2, boxColor());
        txt(g, text, 4, 3, color);
        pop(g);
    }

    private static void simpleModule(LagonGraphics g, Minecraft mc, Font font, String id, String[] lines, int lineCount,
                                     int[] colors, int defY, boolean rightAlign, float scale, boolean editor,
                                     String hoverId, String dragId) {
        if (lines == null || lineCount <= 0) return;
        float sc = clamp(scale * LagonModsClient.moduleScale(id), 0.25f, 6.0f);
        int w = 0;
        for (int i = 0; i < lineCount; i++) {
            String line = lines[i];
            if (line != null) w = Math.max(w, font.width(line));
        }
        w += 8;
        int h = lineCount * 10 + 4;
        int sw = g.guiWidth();
        int defX = rightAlign ? Math.round(sw - 6 - w * sc) : 6;
        int px = LagonModsClient.posX(id, defX);
        int py = LagonModsClient.posY(id, defY);
        if (editor) editorBox(g, font, id, id, px, py, w, h, sc, hoverId, dragId);
        push(g, px, py, sc);
        fillRound(g, 0, 0, w, h, 2, boxColor());
        for (int i = 0; i < lineCount; i++) {
            String line = lines[i];
            if (line == null) continue;
            int c = colors != null && i < colors.length ? colors[i] : TEXT;
            txt(g, line, 4, 3 + i * 10, c);
        }
        pop(g);
    }

    private static String facingLetter(Direction dir) {
        if (dir == null) return "?";
        switch (dir) {
            case NORTH: return "N";
            case EAST: return "E";
            case SOUTH: return "S";
            case WEST: return "W";
            default: return dir.getName().toUpperCase(Locale.ROOT);
        }
    }

    // ------------------------------------------------------------ Text-Module

    private static void drawTextBox(LagonGraphics g, Font font, String text, int color) {
        int w = font.width(text) + 8;
        fillRound(g, 0, 0, w, 14, 2, boxColor());
        txt(g, text, 4, 3, color);
    }

    private static void drawCoordsBox(LagonGraphics g, Font font, String line1, String line2) {
        int w = font.width(line1);
        if (line2 != null) w = Math.max(w, font.width(line2));
        int h = line2 != null ? 24 : 14;
        fillRound(g, 0, 0, w + 8, h, 3, boxColor());
        txt(g, line1, 4, 3, TEXT);
        if (line2 != null) txt(g, line2, 4, 13, GOLD);
    }

    private static void drawCpsBox(LagonGraphics g, Font font) {
        String text = "LMB " + LagonModsClient.getCps(true) + "  RMB " + LagonModsClient.getCps(false);
        int w = font.width(text) + 8;
        fillRound(g, 0, 0, w, 14, 3, boxColor());
        txt(g, text, 4, 3, TEXT);
    }

    // ------------------------------------------------------------ Keystrokes

    private static int keyLabelWidth(Font font, String label) {
        if (keyFont != font) {
            keyFont = font;
            KEY_WIDTHS.clear();
        }
        Integer w = KEY_WIDTHS.get(label);
        if (w == null) {
            w = font.width(label);
            KEY_WIDTHS.put(label, w);
        }
        return w;
    }

    private static void keyBox(LagonGraphics g, Font font, int x, int y, int w, int h, String label, boolean pressed, int radius) {
        fillRound(g, x, y, w, h, radius, pressed ? GOLD : boxColor());
        int tw = keyLabelWidth(font, label);
        g.text(font, label, x + (w - tw) / 2, y + (h - 8) / 2, pressed ? DARK : TEXT, true);
    }

    private static void keyBox(LagonGraphics g, Font font, int x, int y, int w, int h, String label, boolean pressed) {
        keyBox(g, font, x, y, w, h, label, pressed, 2);
    }

    private static void drawCompactKeystrokes(LagonGraphics g, Minecraft mc, Font font) {
        int kw = 26, kh = 20, gap = 2;
        boolean w = mc.options.keyUp.isDown();
        boolean a = mc.options.keyLeft.isDown();
        boolean s = mc.options.keyDown.isDown();
        boolean d = mc.options.keyRight.isDown();
        boolean shift = mc.options.keyShift.isDown();
        boolean space = mc.options.keyJump.isDown();
        boolean sprint = mc.player != null && mc.player.isSprinting();

        keyBox(g, font, kw + gap, 0, kw, kh, "W", w);
        keyBox(g, font, 0, kh + gap, kw, kh, "A", a);
        keyBox(g, font, kw + gap, kh + gap, kw, kh, "S", s);
        keyBox(g, font, (kw + gap) * 2, kh + gap, kw, kh, "D", d);
        int y3 = (kh + gap) * 2;
        keyBox(g, font, 0, y3, 40, kh, "SHIFT", shift);
        keyBox(g, font, 42, y3, 40, kh, "SPRINT", sprint);
        int y4 = (kh + gap) * 3;
        keyBox(g, font, 0, y4, kw * 3 + gap * 2, kh, "SPACE", space);

        if (LagonModsClient.keystrokesShowMouse) {
            drawMouseWidget(g, font, 88, 0, 62, 20, 2);
        }
    }

    private static void drawMouseWidget(LagonGraphics g, Font font, int x, int y, int w, int h, int gap) {
        int half = (w - gap) / 2;
        keyBox(g, font, x, y, w, h, "LMB", LagonModsClient.isMouseDown(1));
        keyBox(g, font, x, y + h + gap, w, h, "RMB", LagonModsClient.isMouseDown(3));
        int y3 = y + (h + gap) * 2;
        keyBox(g, font, x, y3, half, h, "MMB", LagonModsClient.isMouseDown(2));
        keyBox(g, font, x + half + gap, y3, w - half - gap, h, "MB4", LagonModsClient.isMouseDown(4));
        keyBox(g, font, x, y3 + h + gap, w, h, "MB5", LagonModsClient.isMouseDown(5));
    }

    private static final int[][] KB_KEYS = {
        {30, 15}, {31, 15}, {32, 15}, {33, 15}, {34, 15}, {35, 15}, {36, 15}, {37, 15}, {38, 15}, {39, 15}, {45, 15}, {46, 15}, {42, 15},
        {43, 15}, {20, 15}, {26, 15}, {8, 15}, {21, 15}, {23, 15}, {28, 15}, {24, 15}, {12, 15}, {18, 15}, {19, 15}, {47, 15}, {48, 15}, {49, 15},
        {57, 15}, {4, 15}, {22, 15}, {7, 15}, {9, 15}, {10, 15}, {11, 15}, {13, 15}, {14, 15}, {15, 15}, {51, 15}, {52, 15}, {40, 15},
        {225, 15}, {29, 15}, {27, 15}, {6, 15}, {25, 15}, {5, 15}, {17, 15}, {16, 15}, {54, 15}, {55, 15}, {56, 15}, {229, 15},
        {224, 24}, {227, 22}, {226, 22}, {44, 90}, {230, 22}, {228, 24}
    };
    private static final String[] KB_LABELS = {
        "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "Bk",
        "Tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "\\",
        "Cap", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "Ent",
        "Sft", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "Sft",
        "Ctl", "Win", "Alt", "Space", "Alt", "Ctl"
    };
    private static final int[] KB_ROWS = {13, 14, 13, 12, 6};

    private static void drawFullKeyboard(LagonGraphics g, Minecraft mc, Font font) {
        int kh = 14, gap = 1;
        int index = 0;
        int y = 0;
        for (int row = 0; row < KB_ROWS.length; row++) {
            int x = 0;
            for (int c = 0; c < KB_ROWS[row]; c++, index++) {
                int scan = KB_KEYS[index][0];
                int w = KB_KEYS[index][1];
                keyBox(g, font, x, y, w, kh, KB_LABELS[index], LagonModsClient.isKeyDown(scan), 1);
                x += w + gap;
            }
            y += kh + gap;
        }
        if (LagonModsClient.keystrokesShowMouse) {
            drawMouseWidget(g, font, 223 + 6, 0, 56, 16, 2);
        }
    }

    // ------------------------------------------------------------ Inventar

    private static void drawInventory(LagonGraphics g, Minecraft mc, Font font, int box) {
        if (mc.player == null) return;
        Inventory inv = mc.player.getInventory();
        int selected = LagonCompat.selectedSlot(inv);
        for (int row = 0; row < 4; row++) {
            for (int col = 0; col < 9; col++) {
                int x = col * 18;
                int y = row * 18;
                boolean hotbar = row == 3;
                int slot = hotbar ? col : 9 + row * 9 + col;
                ItemStack stack = inv.getItem(slot);
                boolean sel = hotbar && col == selected;
                if (!stack.isEmpty() || LagonModsClient.inventoryShowEmpty) {
                    fillRound(g, x, y, 18, 18, 1, sel ? 0xCCFFC83D : box);
                }
                if (sel) {
                    // Ausgewaehlter Hotbar-Slot: goldener Rahmen
                    g.fill(x, y, x + 18, y + 1, GOLD);
                    g.fill(x, y + 17, x + 18, y + 18, GOLD);
                    g.fill(x, y, x + 1, y + 18, GOLD);
                    g.fill(x + 17, y, x + 18, y + 18, GOLD);
                }
                if (!stack.isEmpty()) {
                    g.item(stack, x + 1, y + 1);
                    int count = stack.getCount();
                    if (count > 1) {
                        g.text(font, count < COUNT_TEXT.length ? COUNT_TEXT[count] : String.valueOf(count), x + 2, y + 2, 0xFFFFFFFF, true);
                    }
                }
            }
        }
    }

    // ------------------------------------------------------------ Rüstung

    private static void drawArmor(LagonGraphics g, Minecraft mc, Font font, EquipmentSlot[] slots) {
        if (mc.player == null) return;
        int row = 0;
        for (EquipmentSlot slot : slots) {
            ItemStack stack = mc.player.getItemBySlot(slot);
            if (stack.isEmpty()) continue;
            int y = row * 19;
            fillRound(g, 0, y, 18, 18, 2, boxColor());
            g.item(stack, 1, y + 1);
            if (LagonModsClient.armorShowDurability && stack.isDamageableItem() && stack.getMaxDamage() > 0) {
                int remaining = Math.max(0, stack.getMaxDamage() - stack.getDamageValue());
                float pct = remaining * 100.0f / stack.getMaxDamage();
                String s = Math.round(pct) + "%";
                int color = pct >= 60f ? GREEN : (pct >= 30f ? GOLD : RED);
                int tw = font.width(s);
                fillRound(g, 20, y + 2, tw + 6, 14, 3, boxColor());
                txt(g, s, 23, y + 5, color);
            }
            row++;
        }
    }

    // ------------------------------------------------------------ Crosshair / Attack Indicator

    public static boolean canReplaceCrosshair(Minecraft mc) {
        if (mc == null || mc.player == null || mc.level == null || mc.options == null) return false;
        if (!mc.options.getCameraType().isFirstPerson()) return false;
        if (mc.gameMode != null && mc.gameMode.getPlayerMode() == GameType.SPECTATOR) return false;
        return true;
    }

    /** Wird aus Hud.extractCrosshair heraus aufgerufen. */
    public static void renderCrosshair(LagonGraphics g, boolean drawCrosshair) {
        Minecraft mc = Minecraft.getInstance();
        if (!canReplaceCrosshair(mc)) return;
        int cx = g.guiWidth() / 2;
        int cy = g.guiHeight() / 2;
        if (drawCrosshair) {
            drawCrosshairPreset(g, cx, cy);
        }
        if (LagonModsClient.attackIndicatorEnabled) {
            drawAttackIndicator(g, mc, cx, cy);
        }
    }

    private static int color(int rgb) {
        return 0xFF000000 | (rgb & 0xFFFFFF);
    }

    private static void drawCrosshairPreset(LagonGraphics g, int cx, int cy) {
        int col = color(LagonModsClient.crosshairColor);
        int preset = Math.max(0, Math.min(5, LagonModsClient.crosshairPreset));
        if (LagonModsClient.crosshairTargets) {
            Minecraft mc = Minecraft.getInstance();
            if (mc != null) {
                if (mc.crosshairPickEntity instanceof LivingEntity) {
                    boolean enemy = mc.crosshairPickEntity instanceof net.minecraft.world.entity.monster.Enemy;
                    if (enemy) {
                        col = color(LagonModsClient.crosshairEnemyColor);
                        preset = Math.max(0, Math.min(5, LagonModsClient.crosshairEnemyPreset));
                    } else {
                        col = color(LagonModsClient.crosshairFriendlyColor);
                        preset = Math.max(0, Math.min(5, LagonModsClient.crosshairFriendlyPreset));
                    }
                } else if (mc.hitResult != null && mc.hitResult.getType() == net.minecraft.world.phys.HitResult.Type.BLOCK) {
                    col = color(LagonModsClient.crosshairBlockColor);
                    preset = Math.max(0, Math.min(5, LagonModsClient.crosshairBlockPreset));
                }
            }
        }
        float size = clamp(LagonModsClient.crosshairSize, 0.5f, 3.0f);
        int t = Math.max(1, Math.round(size));
        int gap = Math.max(1, Math.round(3.0f * size));
        int len = Math.max(2, Math.round(5.0f * size));

        switch (preset) {
            case 0: {
                int x1 = cx - t / 2;
                int y1 = cy - t / 2;
                int x2 = x1 + t;
                int y2 = y1 + t;
                g.fill(x1 - gap - len, y1, x1 - gap, y2, col);
                g.fill(x2 + gap, y1, x2 + gap + len, y2, col);
                g.fill(x1, y1 - gap - len, x2, y1 - gap, col);
                g.fill(x1, y2 + gap, x2, y2 + gap + len, col);
                break;
            }
            case 1: {
                int d = Math.max(1, Math.round(2.0f * size));
                int x = cx - d / 2;
                int y = cy - d / 2;
                g.fill(x, y, x + d, y + d, col);
                break;
            }
            case 2: {
                int r = Math.max(2, Math.round(4.0f * size));
                int reach = r + t + 1;
                for (int dy = -reach; dy <= reach; dy++) {
                    for (int dx = -reach; dx <= reach; dx++) {
                        double dist = Math.hypot(dx, dy);
                        if (Math.abs(dist - r) <= t * 0.5 + 0.35) {
                            g.fill(cx + dx, cy + dy, cx + dx + 1, cy + dy + 1, col);
                        }
                    }
                }
                break;
            }
            case 3: {
                int diagLen = Math.max(2, Math.round(5.0f * size));
                int diagGap = Math.max(1, Math.round(2.0f * size));
                for (int i = -diagLen; i <= diagLen; i++) {
                    if (Math.abs(i) < diagGap) continue;
                    if (t == 1) {
                        g.fill(cx + i, cy + i, cx + i + 1, cy + i + 1, col);
                        g.fill(cx + i, cy - i, cx + i + 1, cy - i + 1, col);
                    } else {
                        int off = t / 2;
                        g.fill(cx + i - off, cy + i - off, cx + i - off + t, cy + i - off + t, col);
                        g.fill(cx + i - off, cy - i - off, cx + i - off + t, cy - i - off + t, col);
                    }
                }
                break;
            }
            case 4: {
                int r = Math.max(3, Math.round(5.0f * size));
                g.fill(cx - r, cy - r, cx + r, cy - r + t, col);
                g.fill(cx - r, cy + r - t, cx + r, cy + r, col);
                g.fill(cx - r, cy - r, cx - r + t, cy + r, col);
                g.fill(cx + r - t, cy - r, cx + r, cy + r, col);
                break;
            }
            default: {
                int cell = Math.max(1, Math.round(size));
                for (int row = 0; row < 11; row++) {
                    for (int colIdx = 0; colIdx < 11; colIdx++) {
                        if (LagonModsClient.customPixel(colIdx, row)) {
                            int px = cx - 5 * cell + colIdx * cell;
                            int py = cy - 5 * cell + row * cell;
                            g.fill(px, py, px + cell, py + cell, col);
                        }
                    }
                }
                break;
            }
        }
    }

    private static void drawAttackIndicator(LagonGraphics g, Minecraft mc, int cx, int cy) {
        LocalPlayer player = mc.player;
        if (player == null) return;
        float progress = clamp(player.getAttackStrengthScale(0f), 0.0f, 1.0f);
        if (progress >= 0.999f) return;

        int col = color(LagonModsClient.attackIndicatorColor);
        float size = clamp(LagonModsClient.attackIndicatorSize, 0.5f, 2.5f);

        if (LagonModsClient.attackIndicatorStyle == 0) {
            double radius = Math.max(8.0, 11.0 * size);
            int thickness = Math.max(2, Math.round(2.5f * size));
            int track = 0x55000000;
            int filled = Math.round(progress * RING_COS.length);
            for (int i = 0; i < RING_COS.length; i++) {
                int px = (int) Math.round(cx + RING_COS[i] * radius - thickness / 2.0);
                int py = (int) Math.round(cy + RING_SIN[i] * radius - thickness / 2.0);
                g.fill(px, py, px + thickness, py + thickness, i < filled ? col : track);
            }
        } else {
            int w = Math.max(24, Math.round(46.0f * size));
            int h = Math.max(3, Math.round(4.0f * size));
            int bx = cx - w / 2;
            int by = cy + Math.max(10, Math.round(14.0f * size));
            g.fill(bx - 1, by - 1, bx + w + 1, by + h + 1, 0x99000000);
            int filled = Math.max(1, Math.round(w * progress));
            g.fill(bx, by, bx + filled, by + h, col);
        }
    }
}
