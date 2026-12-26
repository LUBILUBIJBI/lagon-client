package lagon.mods;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Locale;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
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

    private LagonHud() {
    }

    public static List<ModuleBox> editBoxes() {
        return boxes;
    }

    // ------------------------------------------------------------ allgemeine Helfer

    private static void fillRound(GuiGraphicsExtractor g, int x, int y, int w, int h, int radius, int color) {
        if (w <= 0 || h <= 0 || (color >>> 24) == 0) return;
        int r = Math.max(0, Math.min(radius, Math.min(w / 2, h / 2)));
        if (r == 0) {
            g.fill(x, y, x + w, y + h, color);
            return;
        }
        for (int row = 0; row < r; row++) {
            double dy = r - row - 0.5;
            int inset = (int) Math.round(r - Math.sqrt(Math.max(0.0, r * r - dy * dy)));
            g.fill(x + inset, y + row, x + w - inset, y + row + 1, color);
            g.fill(x + inset, y + h - row - 1, x + w - inset, y + h - row, color);
        }
        g.fill(x, y + r, x + w, y + h - r, color);
    }

    private static int boxColor() {
        return LagonModsClient.hudBgEnabled ? LagonModsClient.hudBgArgb() : 0x66000000;
    }

    private static void txt(GuiGraphicsExtractor g, String text, int x, int y, int color) {
        g.text(Minecraft.getInstance().font, text, x, y, color, true);
    }

    private static void txtC(GuiGraphicsExtractor g, String text, int x, int y, int w, int h, int color) {
        Font font = Minecraft.getInstance().font;
        g.text(font, text, x + (w - font.width(text)) / 2, y + (h - 8) / 2, color, true);
    }

    private static void push(GuiGraphicsExtractor g, float x, float y, float scale) {
        g.pose().pushMatrix();
        g.pose().translate(x, y);
        g.pose().scale(scale, scale);
    }

    private static void pop(GuiGraphicsExtractor g) {
        g.pose().popMatrix();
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

    private static void editorBox(GuiGraphicsExtractor g, Font font, String id, String label, int x, int y,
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
    }

    // ------------------------------------------------------------ Einstieg

    /** Normales HUD (nur ohne offenes Menü). */
    public static void renderAll(GuiGraphicsExtractor g) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null || mc.level == null || mc.gui == null) return;
        if (mc.gui.screen() != null) return;
        if (mc.options == null) return;
        render(g, mc, false, null, null);
    }

    /** HUD-Editor: zeigt alle Module mit Rahmen, auch während das Lagon-Menü offen ist. */
    public static void renderEditor(GuiGraphicsExtractor g, String hoverId, String dragId) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.player == null || mc.level == null) return;
        render(g, mc, true, hoverId, dragId);
    }

    private static void render(GuiGraphicsExtractor g, Minecraft mc, boolean editor, String hoverId, String dragId) {
        Font font = mc.font;
        LagonModsClient.ensureFpsBoost(mc);
        float scale = clamp(LagonModsClient.hudScale, 0.5f, 2.0f);
        int sw = g.guiWidth();
        int sh = g.guiHeight();
        if (editor) boxes.clear();

        // ---- FPS (Standard oben links)
        if (LagonModsClient.fpsEnabled) {
            int fps = mc.getFps();
            String value = "FPS " + fps;
            int color = fps >= 60 ? GREEN : (fps >= 30 ? GOLD : RED);
            int w = font.width(value) + 8;
            int[] pos = resolvePos("fps", 6, 6);
            if (editor) editorBox(g, font, "fps", "FPS", pos[0], pos[1], w, 14, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            drawTextBox(g, font, value, color);
            pop(g);
        }

        // ---- Koordinaten
        if (LagonModsClient.coordsEnabled) {
            LocalPlayer p = mc.player;
            String line1 = String.format(Locale.ROOT, "XYZ %d %d %d",
                (int) Math.floor(p.getX()), (int) Math.floor(p.getY()), (int) Math.floor(p.getZ()));
            String line2 = null;
            if (LagonModsClient.coordsShowDirection) {
                line2 = "Facing " + facingLetter(p.getDirection());
            }
            int w = font.width(line1);
            if (line2 != null) w = Math.max(w, font.width(line2));
            w += 8;
            int h = line2 != null ? 24 : 14;
            int[] pos = resolvePos("coords", 6, 40);
            if (editor) editorBox(g, font, "coords", "Coords", pos[0], pos[1], w, h, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            drawCoordsBox(g, font, line1, line2);
            pop(g);
        }

        // ---- Keystrokes + CPS
        int ksX = 6, ksY = 0, ksH = 0;
        if (LagonModsClient.keystrokesEnabled) {
            boolean full = LagonModsClient.keystrokesFull;
            boolean mouse = LagonModsClient.keystrokesShowMouse;
            int kw = full ? 223 + (mouse ? 6 + 56 : 0) : 82 + (mouse ? 6 + 62 : 0);
            int kh = full ? 74 : 86;
            int defY = Math.round(sh / 2.0f - (kh * scale) / 2.0f);
            int[] pos = resolvePos("keystrokes", 6, defY);
            ksX = pos[0];
            ksY = pos[1];
            ksH = kh;
            if (editor) editorBox(g, font, "keystrokes", "Keystrokes", pos[0], pos[1], kw, kh, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            if (full) drawFullKeyboard(g, mc, font);
            else drawCompactKeystrokes(g, mc, font);
            pop(g);
        }
        if (LagonModsClient.cpsEnabled) {
            String text = "LMB " + LagonModsClient.getCps(true) + "  RMB " + LagonModsClient.getCps(false);
            int w = font.width(text) + 8;
            int defX = 6;
            int defY = LagonModsClient.keystrokesEnabled ? ksY + Math.round(ksH * scale) + 4 : Math.round(sh / 2.0f + 30);
            if (LagonModsClient.keystrokesEnabled && LagonModsClient.getPos("cps")[0] >= 0
                && LagonModsClient.getPos("cps")[1] < 0) {
                defY = LagonModsClient.getPos("cps")[1] >= 0 ? LagonModsClient.getPos("cps")[1] : defY;
            }
            int[] pos = resolvePos("cps", defX, defY);
            if (editor) editorBox(g, font, "cps", "CPS", pos[0], pos[1], w, 14, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            drawCpsBox(g, font);
            pop(g);
        }

        // ---- Rüstung + Hand/Nebenhand + Schutz (Standard unten links)
        if (LagonModsClient.armorEnabled && mc.player != null) {
            java.util.List<ItemStack> stacks = new java.util.ArrayList<>();
            EquipmentSlot[] armorSlots = { EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET };
            for (EquipmentSlot slot : armorSlots) {
                ItemStack st = mc.player.getItemBySlot(slot);
                if (!st.isEmpty()) stacks.add(st);
            }
            ItemStack off = mc.player.getOffhandItem();
            if (!off.isEmpty()) stacks.add(off);
            ItemStack main = mc.player.getMainHandItem();
            if (!main.isEmpty()) stacks.add(main);
            int prot = LagonModsClient.armorShowProtection ? Math.min(80, mc.player.getArmorValue() * 4) : -1;
            int maxText = 0;
            if (prot >= 0) maxText = Math.max(maxText, font.width("Schutz " + prot + "%"));
            for (ItemStack st : stacks) maxText = Math.max(maxText, font.width(armorText(st)));
            int rows = stacks.size() + (prot >= 0 ? 1 : 0);
            if (rows > 0) {
                int w = maxText > 0 ? 26 + maxText : 18;
                int h = rows * 19 - 1;
                int defY = Math.round(sh - 6 - h * scale);
                int[] pos = resolvePos("armor", 6, defY);
                if (editor) editorBox(g, font, "armor", "Armor", pos[0], pos[1], w, h, scale, hoverId, dragId);
                push(g, pos[0], pos[1], scale);
                int row = 0;
                if (prot >= 0) {
                    String ptxt = "Schutz " + prot + "%";
                    int tw = font.width(ptxt);
                    fillRound(g, 0, 0, 18, 18, 2, boxColor());
                    fillRound(g, 20, 2, tw + 6, 14, 3, boxColor());
                    txt(g, ptxt, 23, 5, prot >= 60 ? GREEN : (prot >= 30 ? GOLD : TEXT));
                    row = 1;
                }
                for (ItemStack st : stacks) {
                    int y = row * 19;
                    fillRound(g, 0, y, 18, 18, 2, boxColor());
                    g.item(st, 1, y + 1);
                    String text = armorText(st);
                    if (!text.isEmpty()) {
                        int tw = font.width(text);
                        int color = TEXT;
                        if (st.isDamageableItem() && st.getMaxDamage() > 0) {
                            float pct = Math.max(0, st.getMaxDamage() - st.getDamageValue()) * 100f / st.getMaxDamage();
                            color = pct >= 60f ? GREEN : (pct >= 30f ? GOLD : RED);
                        }
                        fillRound(g, 20, y + 2, tw + 6, 14, 3, boxColor());
                        txt(g, text, 23, y + 5, color);
                    }
                    row++;
                }
                pop(g);
            }
        }

        // ---- Inventar (Standard rechts mittig)
        if (LagonModsClient.inventoryEnabled) {
            int defX = Math.round(sw - 6 - 162 * scale);
            int defY = Math.round(sh / 2.0f - (72 * scale) / 2.0f);
            int[] pos = resolvePos("inventory", defX, defY);
            if (editor) editorBox(g, font, "inventory", "Inventory", pos[0], pos[1], 162, 72, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            drawInventory(g, mc, font);
            pop(g);
        }
        LagonModsClient.ensureHitboxes(mc);
        LagonModsClient.ensureAutoJump(mc);
        LagonModsClient.ensureNoGlint(mc);

        // ================================================================ Neue Info-/HUD-Module
        LocalPlayer player = mc.player;
        // ---- Wasserzeichen (Mitte oben)
        if (LagonModsClient.watermarkEnabled) {
            String wa = "LAGON", wb = "CLIENT";
            int ww = font.width(wa) + 4 + font.width(wb) + 10;
            int wh = 16;
            int defX = Math.round(sw / 2.0f - (ww * scale) / 2.0f);
            int[] pos = resolvePos("watermark", defX, 6);
            if (editor) editorBox(g, font, "watermark", "Watermark", pos[0], pos[1], ww, wh, scale, hoverId, dragId);
            push(g, pos[0], pos[1], scale);
            fillRound(g, 0, 0, ww, wh, 4, boxColor());
            g.text(font, wa, 5, 4, GOLD, true);
            g.text(font, wb, 5 + font.width(wa) + 4, 4, RED, true);
            pop(g);
        }
        // ---- Ping
        if (LagonModsClient.pingEnabled) {
            int ping = 0;
            try {
                if (mc.getConnection() != null && player != null) {
                    net.minecraft.client.multiplayer.PlayerInfo pi = mc.getConnection().getPlayerInfo(player.getUUID());
                    if (pi != null) ping = pi.getLatency();
                }
            } catch (Throwable ignored) { /* offline */ }
            int color = ping <= 80 ? GREEN : (ping <= 150 ? GOLD : RED);
            lineModule(g, mc, font, "ping", "Ping " + ping + " ms", color, 6, true, scale, editor, hoverId, dragId);
        }
        // ---- Uhrzeit (echte Zeit)
        if (LagonModsClient.clockEnabled) {
            String t = LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss"));
            lineModule(g, mc, font, "clock", "Time " + t, TEXT, 23, true, scale, editor, hoverId, dragId);
        }
        // ---- Minecraft-Zeit (Tag + Uhrzeit)
        if (LagonModsClient.gameTimeEnabled && mc.level != null) {
            try {
                long t = mc.level.getOverworldClockTime();
                long day = Math.floorDiv(t, 24000L) + 1L;
                long tod = Math.floorMod(t, 24000L);
                int hours = (int) ((tod / 1000L + 6L) % 24L);
                int mins = (int) ((tod % 1000L) * 60L / 1000L);
                String s = String.format(Locale.ROOT, "Day %d · %02d:%02d", day, hours, mins);
                lineModule(g, mc, font, "gameTime", s, GOLD, 40, true, scale, editor, hoverId, dragId);
            } catch (Throwable ignored) { /* egal */ }
        }
        // ---- Session-Zeit
        if (LagonModsClient.sessionEnabled) {
            long sec = Math.max(0L, (System.currentTimeMillis() - LagonModsClient.sessionStart) / 1000L);
            String s = String.format(Locale.ROOT, "Session %02d:%02d:%02d", sec / 3600L, (sec / 60L) % 60L, sec % 60L);
            lineModule(g, mc, font, "session", s, TEXT, 57, true, scale, editor, hoverId, dragId);
        }
        // ---- Speicher (RAM)
        if (LagonModsClient.memoryEnabled) {
            Runtime rt = Runtime.getRuntime();
            long used = (rt.totalMemory() - rt.freeMemory()) / 1048576L;
            long max = rt.maxMemory() / 1048576L;
            lineModule(g, mc, font, "memory", "RAM " + used + " / " + max + " MB", TEXT, 74, true, scale, editor, hoverId, dragId);
        }
        // ---- Geschwindigkeit
        if (LagonModsClient.speedEnabled && player != null) {
            double sp = Math.hypot(player.getDeltaMovement().x, player.getDeltaMovement().z) * 20.0;
            lineModule(g, mc, font, "speed", String.format(Locale.ROOT, "Speed %.2f m/s", sp), TEXT, 91, true, scale, editor, hoverId, dragId);
        }
        // ---- Spieleranzahl
        if (LagonModsClient.playersEnabled) {
            int count = 0;
            try { if (mc.getConnection() != null) count = mc.getConnection().getOnlinePlayers().size(); } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "players", "Players " + count, TEXT, 108, true, scale, editor, hoverId, dragId);
        }
        // ---- Biom
        if (LagonModsClient.biomeEnabled && player != null && mc.level != null) {
            String biome = "?";
            try {
                String reg = mc.level.getBiome(player.blockPosition()).getRegisteredName();
                int idx = reg.indexOf(':');
                String raw = idx >= 0 ? reg.substring(idx + 1) : reg;
                raw = raw.replace('_', ' ');
                if (!raw.isEmpty()) biome = Character.toUpperCase(raw.charAt(0)) + raw.substring(1);
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "biome", "Biome: " + biome, TEXT, 70, false, scale, editor, hoverId, dragId);
        }
        // ---- Blickrichtung / Kompass
        if (LagonModsClient.compassEnabled && player != null) {
            int yaw = Math.round(((player.getYRot() % 360f) + 360f) % 360f);
            lineModule(g, mc, font, "compass", "Facing " + facingLetter(player.getDirection()) + " " + yaw + "°", GOLD, 87, false, scale, editor, hoverId, dragId);
        }
        // ---- Nether-Koordinaten
        if (LagonModsClient.netherEnabled && player != null) {
            boolean inNether = false;
            try { inNether = mc.level != null && mc.level.dimension() == net.minecraft.world.level.Level.NETHER; } catch (Throwable ignored) { /* egal */ }
            String s;
            if (inNether) {
                long ox = (long) Math.floor(player.getX() * 8.0);
                long oz = (long) Math.floor(player.getZ() * 8.0);
                s = "Overworld " + ox + ", " + oz;
            } else {
                long nx = (long) Math.floor(player.getX() / 8.0);
                long nz = (long) Math.floor(player.getZ() / 8.0);
                s = "Nether " + nx + ", " + nz;
            }
            lineModule(g, mc, font, "nether", s, TEXT, 104, false, scale, editor, hoverId, dragId);
        }
        // ---- Totem-Zähler
        if (LagonModsClient.totemsEnabled && player != null) {
            int totems = 0;
            try {
                Inventory inv = player.getInventory();
                for (int i = 0; i < 36; i++) {
                    ItemStack st = inv.getItem(i);
                    if (!st.isEmpty() && st.is(Items.TOTEM_OF_UNDYING)) totems += st.getCount();
                }
                ItemStack off = player.getOffhandItem();
                if (!off.isEmpty() && off.is(Items.TOTEM_OF_UNDYING)) totems += off.getCount();
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "totems", "Totems " + totems, totems > 0 ? GOLD : TEXT, 121, false, scale, editor, hoverId, dragId);
        }
        // ---- Reach (Distanz zum Ziel)
        if (LagonModsClient.reachEnabled && player != null) {
            String s = "Reach -";
            try {
                if (mc.hitResult != null) {
                    double d = mc.hitResult.getLocation().distanceTo(player.getEyePosition());
                    s = String.format(Locale.ROOT, "Reach %.2f", d);
                }
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "reach", s, TEXT, 138, false, scale, editor, hoverId, dragId);
        }
        // ---- Leben & Hunger
        if (LagonModsClient.healthEnabled && player != null) {
            String s = "HP " + Math.round(player.getHealth()) + "/" + Math.round(player.getMaxHealth()) + "  Food " + player.getFoodData().getFoodLevel() + "/20";
            lineModule(g, mc, font, "health", s, TEXT, 155, false, scale, editor, hoverId, dragId);
        }
        // ---- XP-Level
        if (LagonModsClient.xpEnabled && player != null) {
            String s = "XP " + player.experienceLevel + " (" + Math.round(player.experienceProgress * 100f) + "%)";
            lineModule(g, mc, font, "xp", s, GREEN, 172, false, scale, editor, hoverId, dragId);
        }
        // ---- Haltbarkeit der Hand-Items
        if (LagonModsClient.heldEnabled && player != null) {
            java.util.List<String> lines = new java.util.ArrayList<>();
            for (int hand = 0; hand < 2; hand++) {
                ItemStack st = hand == 0 ? player.getMainHandItem() : player.getOffhandItem();
                if (st.isEmpty()) continue;
                if (st.isDamageableItem() && st.getMaxDamage() > 0) {
                    int rem = Math.max(0, st.getMaxDamage() - st.getDamageValue());
                    int pct = Math.round(rem * 100f / st.getMaxDamage());
                    lines.add((hand == 0 ? "Main " : "Off ") + pct + "%");
                } else if (hand == 0) {
                    lines.add("Main " + st.getHoverName().getString());
                }
            }
            if (!lines.isEmpty()) {
                simpleModule(g, mc, font, "held", lines.toArray(new String[0]), null, 189, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Item-Name in der Hand
        if (LagonModsClient.itemNameEnabled && player != null) {
            ItemStack st = player.getMainHandItem();
            String name = st.isEmpty() ? "-" : st.getHoverName().getString();
            if (name.length() > 28) name = name.substring(0, 27) + "…";
            lineModule(g, mc, font, "itemName", "Hand: " + name, TEXT, 206, false, scale, editor, hoverId, dragId);
        }
        // ---- Lade: Block-Infos (Name, Koordinaten, Licht, Tool, Abbauzeit, Time to go)
        if (LagonModsClient.blockNameEnabled && player != null && mc.level != null) {
            java.util.List<String> bl = new java.util.ArrayList<>();
            java.util.List<Integer> bc = new java.util.ArrayList<>();
            try {
                if (mc.hitResult != null && mc.hitResult.getType() == HitResult.Type.BLOCK) {
                    net.minecraft.core.BlockPos bp = ((BlockHitResult) mc.hitResult).getBlockPos();
                    net.minecraft.world.level.block.state.BlockState state = mc.level.getBlockState(bp);
                    bl.add(state.getBlock().getName().getString());
                    bc.add(GOLD);
                    bl.add("X " + bp.getX() + "  Y " + bp.getY() + "  Z " + bp.getZ());
                    bc.add(TEXT);
                    int light = 0;
                    try { light = mc.level.getMaxLocalRawBrightness(bp); } catch (Throwable ignored) { /* egal */ }
                    bl.add("Light " + light + "/15");
                    bc.add(GOLD);
                    boolean correct = false;
                    try { correct = player.hasCorrectToolForDrops(state); } catch (Throwable ignored) { /* egal */ }
                    bl.add("Tool: " + (correct ? "OK" : "Falsch"));
                    bc.add(correct ? GREEN : RED);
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
                        bl.add("Break: unendlich");
                        bc.add(TEXT);
                        bl.add("To go: unendlich");
                        bc.add(GOLD);
                    } else {
                        bl.add(String.format(Locale.ROOT, "Break: %.2fs", seconds));
                        bc.add(TEXT);
                        bl.add(String.format(Locale.ROOT, "To go: %.2fs", Math.max(0f, seconds * (1f - mined))));
                        bc.add(GOLD);
                    }
                } else {
                    bl.add("Block: -");
                    bc.add(TEXT);
                }
            } catch (Throwable ignored) {
                bl.clear();
                bc.clear();
                bl.add("Block: -");
                bc.add(TEXT);
            }
            if (!bl.isEmpty()) {
                int[] cols = new int[bc.size()];
                for (int i = 0; i < cols.length; i++) cols[i] = bc.get(i);
                simpleModule(g, mc, font, "blockName", bl.toArray(new String[0]), cols, 190, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Stoppuhr
        if (LagonModsClient.stopwatchEnabled) {
            long ms = LagonModsClient.stopwatchMillis();
            String s = String.format(Locale.ROOT, "Timer %02d:%02d.%d", (ms / 60000L) % 100L, (ms / 1000L) % 60L, (ms / 100L) % 10L);
            lineModule(g, mc, font, "stopwatch", s, LagonModsClient.stopwatchRunning ? GOLD : TEXT, 240, false, scale, editor, hoverId, dragId);
        }
        // ---- Potion-Effekte
        if (LagonModsClient.effectsEnabled && player != null) {
            java.util.List<String> lines = new java.util.ArrayList<>();
            java.util.List<Integer> cols = new java.util.ArrayList<>();
            try {
                int shown = 0;
                for (MobEffectInstance eff : player.getActiveEffects()) {
                    if (shown >= 8) break;
                    String name = eff.getEffect().value().getDisplayName().getString();
                    int amp = eff.getAmplifier();
                    String lvl = amp <= 0 ? "" : (amp == 1 ? " II" : amp == 2 ? " III" : amp == 3 ? " IV" : " " + (amp + 1));
                    String dur;
                    if (eff.isInfiniteDuration()) dur = "∞";
                    else {
                        int sec = Math.max(0, eff.getDuration() / 20);
                        dur = String.format(Locale.ROOT, "%d:%02d", sec / 60, sec % 60);
                    }
                    lines.add(name + lvl + "  " + dur);
                    cols.add(TEXT);
                    shown++;
                }
            } catch (Throwable ignored) { /* egal */ }
            if (!lines.isEmpty()) {
                int[] colorArr = new int[cols.size()];
                for (int i = 0; i < colorArr.length; i++) colorArr[i] = cols.get(i);
                simpleModule(g, mc, font, "effects", lines.toArray(new String[0]), colorArr, 150, true, scale, editor, hoverId, dragId);
            }
        }

        // ================================================================ Batch 2: weitere Info-Module
        if (LagonModsClient.frameTimeEnabled) {
            double ms = 1000.0 / Math.max(1, mc.getFps());
            lineModule(g, mc, font, "frameTime", String.format(Locale.ROOT, "Frame %.1f ms", ms), TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.saturationEnabled && player != null) {
            lineModule(g, mc, font, "saturation", String.format(Locale.ROOT, "Saturation %.1f", player.getFoodData().getSaturationLevel()), TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.armorPointsEnabled && player != null) {
            lineModule(g, mc, font, "armorPoints", "Armor " + player.getArmorValue(), GOLD, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.chunkEnabled && player != null) {
            long cx = (long) Math.floor(player.getX() / 16.0);
            long cz = (long) Math.floor(player.getZ() / 16.0);
            lineModule(g, mc, font, "chunk", "Chunk " + cx + ", " + cz, TEXT, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.rotationEnabled && player != null) {
            String s = String.format(Locale.ROOT, "Yaw %.1f  Pitch %.1f", player.getYRot(), player.getXRot());
            lineModule(g, mc, font, "rotation", s, TEXT, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.weatherEnabled && mc.level != null) {
            String w = "Clear";
            try {
                if (mc.level.isThundering()) w = "Thunder";
                else if (mc.level.isRaining()) w = "Rain";
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "weather", "Weather: " + w, TEXT, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.difficultyEnabled && mc.level != null) {
            String d = "?";
            try { d = mc.level.getDifficulty().getDisplayName().getString(); } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "difficulty", "Difficulty: " + d, TEXT, 227, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.serverEnabled) {
            String s = "Server: Multiplayer";
            try {
                if (mc.hasSingleplayerServer()) s = "Server: Singleplayer";
                else if (mc.getConnection() != null && mc.getConnection().getServerData() != null) {
                    String n = mc.getConnection().getServerData().name;
                    s = "Server: " + (n != null && !n.isEmpty() ? n : mc.getConnection().getServerData().ip);
                }
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "server", s, TEXT, 244, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.overworldEnabled && player != null) {
            long ox = (long) Math.floor(player.getX() * 8.0);
            long oz = (long) Math.floor(player.getZ() * 8.0);
            lineModule(g, mc, font, "overworld", "Overworld " + ox + ", " + oz, TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.arrowsEnabled && player != null) {
            lineModule(g, mc, font, "arrows", "Arrows " + countItem(player, Items.ARROW, Items.SPECTRAL_ARROW), TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.pearlsEnabled && player != null) {
            lineModule(g, mc, font, "pearls", "Pearls " + countItem(player, Items.ENDER_PEARL), TEXT, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.gapplesEnabled && player != null) {
            lineModule(g, mc, font, "gapples", "Gapples " + countItem(player, Items.GOLDEN_APPLE, Items.ENCHANTED_GOLDEN_APPLE), GOLD, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.crystalsEnabled && player != null) {
            lineModule(g, mc, font, "crystals", "Crystals " + countItem(player, Items.END_CRYSTAL), GOLD, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.xpbottlesEnabled && player != null) {
            lineModule(g, mc, font, "xpbottles", "XP Bottles " + countItem(player, Items.EXPERIENCE_BOTTLE), GREEN, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.moveStateEnabled && player != null) {
            String st = "Walking";
            try {
                if (player.isSprinting()) st = "Sprinting";
                else if (player.isShiftKeyDown()) st = "Sneaking";
                else if (player.isSwimming()) st = "Swimming";
                else if (player.getAbilities().flying) st = "Flying";
                else if (!player.onGround()) st = "Airborne";
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "moveState", "State: " + st, TEXT, 227, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.airEnabled && player != null) {
            lineModule(g, mc, font, "air", "Air " + player.getAirSupply() + "/" + player.getMaxAirSupply(), TEXT, 244, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.dateEnabled) {
            String d = java.time.LocalDate.now().format(DateTimeFormatter.ofPattern("dd.MM.yyyy"));
            lineModule(g, mc, font, "date", "Date " + d, TEXT, 125, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.fallDistEnabled && player != null) {
            lineModule(g, mc, font, "fallDist", String.format(Locale.ROOT, "Fall %.1f blocks", player.fallDistance), TEXT, 142, true, scale, editor, hoverId, dragId);
        }
        // ---- Batch 3
        if (LagonModsClient.absorptionEnabled && player != null) {
            lineModule(g, mc, font, "absorption", String.format(Locale.ROOT, "Absorption %.1f", player.getAbsorptionAmount()), GOLD, 159, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.lagonInfoEnabled) {
            String ver = "0.3.0";
            try {
                ver = net.fabricmc.loader.api.FabricLoader.getInstance().getModContainer("lagonmods")
                    .map(c -> c.getMetadata().getVersion().getFriendlyString()).orElse(ver);
            } catch (Throwable ignored) { /* egal */ }
            lineModule(g, mc, font, "lagonInfo", "Lagon Mods " + ver, GOLD, 176, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.sprintStatusEnabled) {
            String s;
            if (!LagonModsClient.sprintEnabled) s = "Sprint: Vanilla";
            else if (LagonModsClient.sprintMode == 1) s = "Sprint: Always";
            else s = "Sprint: Toggle " + (LagonModsClient.sprintToggled ? "ON" : "OFF");
            lineModule(g, mc, font, "sprintStatus", s, LagonModsClient.sprintEnabled ? GOLD : TEXT, 193, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.offhandEnabled && player != null) {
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
            lineModule(g, mc, font, "offhand", s, TEXT, 210, true, scale, editor, hoverId, dragId);
        }
        if (LagonModsClient.cooldownEnabled && player != null) {
            int pct = Math.round(player.getAttackStrengthScale(0f) * 100f);
            lineModule(g, mc, font, "cooldown", "Cooldown " + pct + "%", pct >= 100 ? GREEN : GOLD, 227, true, scale, editor, hoverId, dragId);
        }
        // ---- Item Counter (beliebige Items, im Menue hinzufuegbar)
        if (LagonModsClient.itemCounterEnabled && player != null) {
            java.util.List<String> items = LagonModsClient.counterItems();
            java.util.List<String> lines = new java.util.ArrayList<>();
            java.util.List<Integer> cols = new java.util.ArrayList<>();
            for (String idStr : items) {
                try {
                    net.minecraft.resources.Identifier rl = net.minecraft.resources.Identifier.parse(idStr);
                    net.minecraft.world.item.Item item = net.minecraft.core.registries.BuiltInRegistries.ITEM.getValue(rl);
                    if (item == null) continue;
                    String name = new ItemStack(item).getHoverName().getString();
                    int count = countItem(player, item);
                    lines.add(name + ": " + count);
                    cols.add(count > 0 ? GOLD : MUTED);
                } catch (Throwable ignored) { /* ungueltige ID */ }
            }
            if (!lines.isEmpty()) {
                int[] colorArr = new int[cols.size()];
                for (int i = 0; i < colorArr.length; i++) colorArr[i] = cols.get(i);
                simpleModule(g, mc, font, "itemCounter", lines.toArray(new String[0]), colorArr, 121, false, scale, editor, hoverId, dragId);
            }
        }
        // ---- Herzen + Absorption + Hunger (custom Groesse)
        if (LagonModsClient.heartsEnabled && player != null) {
            renderHearts(g, mc, font, player, scale, editor, hoverId, dragId);
        }
    }

    private static final String[] HEART_MASK = { "0110110", "1111111", "1111111", "0111110", "0011100", "0001000" };
    private static final String[] FOOD_MASK = { "0011100", "0111110", "0111110", "0011100", "0001100", "0000100" };

    private static void drawPixelIcon(GuiGraphicsExtractor g, int x, int y, String[] mask, int full, int empty, int state) {
        for (int r = 0; r < mask.length; r++) {
            String row = mask[r];
            for (int c = 0; c < row.length(); c++) {
                if (row.charAt(c) != '1') continue;
                boolean filled = state == 2 || (state == 1 && c <= 3);
                g.fill(x + c, y + r, x + c + 1, y + r + 1, filled ? full : empty);
            }
        }
    }

    private static void renderHearts(GuiGraphicsExtractor g, Minecraft mc, Font font, LocalPlayer player, float scale,
                                     boolean editor, String hoverId, String dragId) {
        int totalH = LagonModsClient.heartsMaxHearts == 20 ? 20 : 10;
        boolean hunger = LagonModsClient.heartsShowHunger;
        int totalF = LagonModsClient.heartsMaxHunger == 20 ? 20 : 10;
        int perRow = 10, stepX = 8, stepY = 7;
        double maxHp = Math.max(1.0, player.getMaxHealth());
        double hp = Math.max(0.0, player.getHealth());
        double unit = maxHp / totalH;
        double heartFill = (hp / maxHp) * totalH;
        double absorption = Math.max(0.0, player.getAbsorptionAmount());
        int absHearts = (int) Math.ceil(absorption / unit);
        int heartRows = (totalH + absHearts + perRow - 1) / perRow;
        double foodFill = (player.getFoodData().getFoodLevel() / 20.0) * totalF;
        int foodRows = hunger ? (totalF + perRow - 1) / perRow : 0;
        int w = (perRow - 1) * stepX + 7 + 8;
        int h = 3 + heartRows * stepY + (hunger ? 2 + foodRows * stepY : 0) + 2;
        int sw = g.guiWidth(), sh = g.guiHeight();
        int defX = Math.round(sw / 2.0f - (w * scale) / 2.0f);
        int defY = Math.max(4, Math.round(sh - 42 - h * scale));
        int[] pos = resolvePos("hearts", defX, defY);
        if (editor) editorBox(g, font, "hearts", "Hearts", pos[0], pos[1], w, h, scale, hoverId, dragId);
        push(g, pos[0], pos[1], scale);
        fillRound(g, 0, 0, w, h, 3, boxColor());
        int totalDraw = totalH + absHearts;
        int idx = 0;
        for (int i = 0; i < totalDraw; i++, idx++) {
            int row = idx / perRow, col = idx % perRow;
            int x = 4 + col * stepX, y = 3 + row * stepY;
            if (i < totalH) {
                double f = heartFill - i;
                int st = f >= 0.999 ? 2 : (f >= 0.5 ? 1 : 0);
                drawPixelIcon(g, x, y, HEART_MASK, 0xFFFF3B30, 0x553A1818, st);
            } else {
                double f = (absorption / unit) - (i - totalH);
                int st = f >= 0.999 ? 2 : (f >= 0.5 ? 1 : 0);
                drawPixelIcon(g, x, y, HEART_MASK, 0xFFFFC83D, 0x55403010, st);
            }
        }
        if (hunger) {
            int baseY = 3 + heartRows * stepY + 2;
            idx = 0;
            for (int i = 0; i < totalF; i++, idx++) {
                int row = idx / perRow, col = idx % perRow;
                int x = 4 + col * stepX, y = baseY + row * stepY;
                double f = foodFill - i;
                int st = f >= 0.999 ? 2 : (f >= 0.5 ? 1 : 0);
                drawPixelIcon(g, x, y, FOOD_MASK, 0xFFD98A3D, 0x55302018, st);
            }
        }
        pop(g);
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

    private static int countItem(LocalPlayer p, net.minecraft.world.item.Item... items) {
        int total = 0;
        try {
            Inventory inv = p.getInventory();
            for (int i = 0; i < 36; i++) {
                ItemStack st = inv.getItem(i);
                if (st.isEmpty()) continue;
                for (net.minecraft.world.item.Item it : items) {
                    if (st.is(it)) { total += st.getCount(); break; }
                }
            }
            ItemStack off = p.getOffhandItem();
            if (!off.isEmpty()) {
                for (net.minecraft.world.item.Item it : items) {
                    if (off.is(it)) { total += off.getCount(); break; }
                }
            }
        } catch (Throwable ignored) { /* egal */ }
        return total;
    }

    private static void lineModule(GuiGraphicsExtractor g, Minecraft mc, Font font, String id, String text, int color,
                                   int defY, boolean rightAlign, float scale, boolean editor, String hoverId, String dragId) {
        simpleModule(g, mc, font, id, new String[] { text }, new int[] { color }, defY, rightAlign, scale, editor, hoverId, dragId);
    }

    private static void simpleModule(GuiGraphicsExtractor g, Minecraft mc, Font font, String id, String[] lines, int[] colors,
                                     int defY, boolean rightAlign, float scale, boolean editor, String hoverId, String dragId) {
        if (lines == null || lines.length == 0) return;
        int w = 0;
        for (String s : lines) w = Math.max(w, font.width(s));
        w += 8;
        int h = lines.length * 10 + 4;
        int sw = g.guiWidth();
        int defX = rightAlign ? Math.round(sw - 6 - w * scale) : 6;
        int[] pos = resolvePos(id, defX, defY);
        if (editor) editorBox(g, font, id, id, pos[0], pos[1], w, h, scale, hoverId, dragId);
        push(g, pos[0], pos[1], scale);
        fillRound(g, 0, 0, w, h, 3, boxColor());
        for (int i = 0; i < lines.length; i++) {
            int c = colors != null && i < colors.length ? colors[i] : TEXT;
            txt(g, lines[i], 4, 3 + i * 10, c);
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

    private static void drawTextBox(GuiGraphicsExtractor g, Font font, String text, int color) {
        int w = font.width(text) + 8;
        fillRound(g, 0, 0, w, 14, 3, boxColor());
        txt(g, text, 4, 3, color);
    }

    private static void drawCoordsBox(GuiGraphicsExtractor g, Font font, String line1, String line2) {
        int w = font.width(line1);
        if (line2 != null) w = Math.max(w, font.width(line2));
        int h = line2 != null ? 24 : 14;
        fillRound(g, 0, 0, w + 8, h, 3, boxColor());
        txt(g, line1, 4, 3, TEXT);
        if (line2 != null) txt(g, line2, 4, 13, GOLD);
    }

    private static void drawCpsBox(GuiGraphicsExtractor g, Font font) {
        String text = "LMB " + LagonModsClient.getCps(true) + "  RMB " + LagonModsClient.getCps(false);
        int w = font.width(text) + 8;
        fillRound(g, 0, 0, w, 14, 3, boxColor());
        txt(g, text, 4, 3, TEXT);
    }

    // ------------------------------------------------------------ Keystrokes

    private static void keyBox(GuiGraphicsExtractor g, Font font, int x, int y, int w, int h, String label, boolean pressed) {
        fillRound(g, x, y, w, h, 3, pressed ? GOLD : boxColor());
        txtC(g, label, x, y, w, h, pressed ? DARK : TEXT);
    }

    private static void drawCompactKeystrokes(GuiGraphicsExtractor g, Minecraft mc, Font font) {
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

    private static void drawMouseWidget(GuiGraphicsExtractor g, Font font, int x, int y, int w, int h, int gap) {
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

    private static void drawFullKeyboard(GuiGraphicsExtractor g, Minecraft mc, Font font) {
        int kh = 14, gap = 1;
        int index = 0;
        int y = 0;
        for (int row = 0; row < KB_ROWS.length; row++) {
            int x = 0;
            for (int c = 0; c < KB_ROWS[row]; c++, index++) {
                int scan = KB_KEYS[index][0];
                int w = KB_KEYS[index][1];
                keyBox(g, font, x, y, w, kh, KB_LABELS[index], LagonModsClient.isKeyDown(scan));
                x += w + gap;
            }
            y += kh + gap;
        }
        if (LagonModsClient.keystrokesShowMouse) {
            drawMouseWidget(g, font, 223 + 6, 0, 56, 16, 2);
        }
    }

    // ------------------------------------------------------------ Inventar

    private static void drawInventory(GuiGraphicsExtractor g, Minecraft mc, Font font) {
        if (mc.player == null) return;
        Inventory inv = mc.player.getInventory();
        int selected = inv.getSelectedSlot();
        int box = boxColor();
        for (int row = 0; row < 4; row++) {
            for (int col = 0; col < 9; col++) {
                int x = col * 18;
                int y = row * 18;
                if (row < 3) {
                    // Nur Hauptinventar (Slots 9-35), Hotbar wird NICHT angezeigt
                    int slot = 9 + row * 9 + col;
                    ItemStack stack = inv.getItem(slot);
                    if (!stack.isEmpty() || LagonModsClient.inventoryShowEmpty) {
                        fillRound(g, x, y, 18, 18, 2, box);
                    }
                    if (!stack.isEmpty()) {
                        g.item(stack, x + 1, y + 1);
                        int count = stack.getCount();
                        if (count > 1) {
                            g.text(font, String.valueOf(count), x + 2, y + 2, 0xFFFFFFFF, true);
                        }
                    }
                } else {
                    // Hotbar-Tasten 1-9 als Keycaps
                    String label = String.valueOf(col + 1);
                    boolean sel = col == selected;
                    int bx = x + 1, by = y + 2, bw = 16, bh = 14;
                    fillRound(g, bx, by, bw, bh, 2, sel ? GOLD : box);
                    int tx = bx + (bw - font.width(label)) / 2;
                    g.text(font, label, tx, by + 3, sel ? DARK : TEXT, true);
                }
            }
        }
    }

    // ------------------------------------------------------------ Rüstung

    private static void drawArmor(GuiGraphicsExtractor g, Minecraft mc, Font font, EquipmentSlot[] slots) {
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
    public static void renderCrosshair(GuiGraphicsExtractor g, boolean drawCrosshair) {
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

    private static void drawCrosshairPreset(GuiGraphicsExtractor g, int cx, int cy) {
        int col = color(LagonModsClient.crosshairColor);
        if (LagonModsClient.crosshairTargets) {
            Minecraft mc = Minecraft.getInstance();
            if (mc != null) {
                if (mc.crosshairPickEntity instanceof LivingEntity) {
                    col = mc.crosshairPickEntity instanceof net.minecraft.world.entity.monster.Enemy ? RED : GREEN;
                } else if (mc.hitResult != null && mc.hitResult.getType() == net.minecraft.world.phys.HitResult.Type.BLOCK) {
                    col = GOLD;
                }
            }
        }
        float size = clamp(LagonModsClient.crosshairSize, 0.5f, 3.0f);
        int t = Math.max(1, Math.round(size));
        int gap = Math.max(1, Math.round(3.0f * size));
        int len = Math.max(2, Math.round(5.0f * size));
        int preset = Math.max(0, Math.min(5, LagonModsClient.crosshairPreset));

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

    private static void drawAttackIndicator(GuiGraphicsExtractor g, Minecraft mc, int cx, int cy) {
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
            for (int deg = 0; deg < 360; deg += 3) {
                double a = Math.toRadians(deg - 90);
                int px = (int) Math.round(cx + Math.cos(a) * radius - thickness / 2.0);
                int py = (int) Math.round(cy + Math.sin(a) * radius - thickness / 2.0);
                g.fill(px, py, px + thickness, py + thickness, track);
            }
            int sweep = Math.round(360.0f * progress);
            for (int deg = 0; deg < sweep; deg++) {
                double a0 = Math.toRadians(deg - 90);
                int px = (int) Math.round(cx + Math.cos(a0) * radius - thickness / 2.0);
                int py = (int) Math.round(cy + Math.sin(a0) * radius - thickness / 2.0);
                g.fill(px, py, px + thickness, py + thickness, col);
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
