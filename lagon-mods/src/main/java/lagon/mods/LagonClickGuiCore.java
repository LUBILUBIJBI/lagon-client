package lagon.mods;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/**
 * Lagon ClickGUI – im Spiel mit Rechts-Shift (einstellbar) erreichbar.
 * Links Kategorien (HUD, Bewegung, Crosshair, Anpassung), rechts Module mit
 * Einstellungen (Toggle, Slider, Tastenaufnahme, Presets, Farben, Pixel-Editor).
 * Alles wird automatisch in config/lagon-mods.properties gespeichert.
 */
public class LagonClickGuiCore extends Screen {
    private static final int GOLD = 0xFFFFC83D;
    private static final int GOLD_SOFT = 0xFFB8862B;
    private static final int RED = 0xFFFF3B30;
    private static final int RED_SOFT = 0xFFFF6B5A;
    private static final int TEXT = 0xFFF5EFE6;
    private static final int MUTED = 0xFFB8A7A0;
    private static final int DARK = 0xFF1A0B0B;
    private static final int CARD_BG = 0xFF1D0E0F;
    private static final int CARD_BORDER = 0xFF3B1D1F;
    private static final int BOX_BG = 0xFF281315;
    private static final int BOX_BORDER = 0xFF55282A;

    private static final int ROW_SLIDER = 30;
    private static final int ROW_CHOICE = 30;
    private static final int ROW_SUB = 24;
    private static final int ROW_KEY = 26;
    private static final int ROW_SWATCH = 42;
    private static final int ROW_GRID = 174;

    private static final String[] FLAT_MODS = {
        "keystrokes", "cps", "fps", "tps", "coords", "armor", "inventory",
        "crosshair", "attackindicator", "sprint", "freelook", "fpsboost", "zoom", "fullbright",
        "watermark", "clock", "ping", "gameTime", "session", "memory", "speed", "players", "biome",
        "compass", "nether", "totems", "itemCounter", "reach", "health", "hearts", "xp", "held", "itemName", "blockName",
        "stopwatch", "effects", "togglesneak", "autoRespawn", "hitboxes", "noHurtCam", "noViewBobbing",
        "noVignette", "noPortal", "noNausea", "noFire", "noPowder",
        "frameTime", "saturation", "armorPoints", "chunk", "rotation", "weather", "difficulty", "server",
        "overworld", "arrows", "pearls", "gapples", "crystals", "xpbottles", "offhand",
        "moveState", "air", "date", "fallDist",
        "noPumpkin", "noSpyglass", "noEffectIcons", "hideHand", "noDarkness", "autoJump", "noAttackIndicator",
        "absorption", "lagonInfo", "sprintStatus", "cooldown", "fov", "noFog", "noGlint",
        "autoWalk", "hideHotbar"
    };
    private static final String[] UNUSED_CATEGORIES = { "hud", "movement", "crosshair", "style" };

    private static final int[] SWATCHES = {
        0xFFFFFF, 0x000000, 0x8A8A8A, 0xFF3B30, 0xFFC83D, 0xFF8C1A,
        0x35C759, 0xA8E05F, 0x32D7E0, 0x3D7BFF, 0xA855F7, 0xFF5FA2
    };

    private static final class Hit {
        String action;
        int x, y, w, h;
        boolean clipped;
        boolean sidebar;
    }

    private String category = "hud";
    private final Set<String> expanded = new HashSet<>();
    private final List<Hit> hits = new ArrayList<>();
    private int hitCount = 0;
    private final Map<String, int[]> sliderRects = new HashMap<>();
    private final int[] gridRect = new int[6];
    private boolean gridRectValid = false;

    // Caches fuer Frame-Rendering (vermeiden Allokationen/String-Lookups pro Frame)
    private String trLang = null;
    private String trRawCode = null;
    private boolean trDe = false, trZh = false;
    private final Map<String, String> trCache = new HashMap<>();
    private final Map<String, String> modTitleCache = new HashMap<>();
    private final Map<String, String> modDescCache = new HashMap<>();
    private final Map<String, String> modHayCache = new HashMap<>();
    private final Map<String, Map<String, String>> actionCache = new HashMap<>();
    private String filteredQuery = null;
    private final List<String> filteredMods = new ArrayList<>();
    private String wrapCacheKey = null;
    private String[] wrapCacheLines = new String[2];
    private String[] shapeOptions = null;
    private final Map<String, String> upperCache = new HashMap<>();

    private String activeSlider = null;
    private String capturing = null;
    private String notice = null;
    private long noticeUntil = 0L;
    private float scroll = 0f;
    private float contentHeight = 0f;
    private int contentLeft, contentTop, contentRight, contentBottom;

    protected boolean editMode = false;
    private String draggingId = null;
    private int dragOffX = 0, dragOffY = 0;
    private String editorHoverId = null;
    private String resizingId = null;
    private float resizeStartScale = 1.0f;
    private double resizeStartMouseX = 0.0;
    private int resizeStartW = 1;
    private String selectedModule = null;
    private String searchQuery = "";
    private boolean searchFocused = false;
    private int[] searchRect = null;
    private String profileEditText = null;
    private float sidebarScroll = 0f;
    private float sidebarContentHeight = 0f;
    private int sidebarLeft, sidebarTop, sidebarRight, sidebarBottom;
    private boolean drawingSidebar = false;

    public LagonClickGuiCore() {
        super(Component.literal("Lagon Mods"));
    }

    /** Das Spiel läuft weiter, das Menü ist ein Overlay wie bei Lunar Client. */
    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public void onClose() {
        capturing = null;
        activeSlider = null;
        editMode = false;
        draggingId = null;
        LagonModsClient.zoomKeyDown = false;
        LagonModsClient.setFreeLookActive(Minecraft.getInstance(), false);
        LagonModsClient.saveConfig();
        super.onClose();
    }

    private static boolean inside(double mx, double my, int x, int y, int w, int h) {
        return mx >= x && mx < x + w && my >= y && my < y + h;
    }

    private void hit(String action, int x, int y, int w, int h, boolean clipped) {
        Hit entry;
        if (hitCount < hits.size()) {
            entry = hits.get(hitCount);
        } else {
            entry = new Hit();
            hits.add(entry);
        }
        entry.action = action;
        entry.x = x; entry.y = y; entry.w = w; entry.h = h;
        entry.clipped = clipped;
        entry.sidebar = drawingSidebar;
        hitCount++;
    }

    private String cachedAction(String head, String id) {
        Map<String, String> map = actionCache.get(head);
        if (map == null) { map = new HashMap<>(); actionCache.put(head, map); }
        String v = map.get(id);
        if (v == null) { v = head + id; map.put(id, v); }
        return v;
    }

    private String modTitle(String id) {
        String v = modTitleCache.get(id);
        if (v == null) { v = tr("mod." + id); modTitleCache.put(id, v); }
        return v;
    }

    private String modDesc(String id) {
        String v = modDescCache.get(id);
        if (v == null) { v = tr("desc." + id); modDescCache.put(id, v); }
        return v;
    }

    private String modHay(String id) {
        String v = modHayCache.get(id);
        if (v == null) {
            v = (modTitle(id) + " " + modDesc(id) + " " + id).toLowerCase(Locale.ROOT);
            modHayCache.put(id, v);
        }
        return v;
    }

    private void updateFilteredMods() {
        String q = searchQuery.trim().toLowerCase(Locale.ROOT);
        if (q.equals(filteredQuery)) return;
        filteredQuery = q;
        filteredMods.clear();
        if (q.isEmpty()) {
            for (String id : FLAT_MODS) filteredMods.add(id);
            return;
        }
        for (String id : FLAT_MODS) {
            if (modHay(id).contains(q)) filteredMods.add(id);
        }
    }

    private String[] shapeOptions() {
        if (shapeOptions == null) {
            shapeOptions = new String[] { tr("presetPlus"), tr("presetDot"), tr("presetCircle"), tr("presetX"),
                tr("presetSquare"), tr("presetCustom") };
        }
        return shapeOptions;
    }

    private String upperLabel(String label) {
        if (label == null) return "";
        String v = upperCache.get(label);
        if (v == null) { v = label.toUpperCase(Locale.ROOT); upperCache.put(label, v); }
        return v;
    }

    private String[] wrapDescription(String desc, int w) {
        String key = w + "|" + desc;
        if (key.equals(wrapCacheKey)) return wrapCacheLines;
        String[] out = new String[2];
        int n = 0;
        String curLine = "";
        for (String word : desc.split(" ")) {
            String test = curLine.isEmpty() ? word : curLine + " " + word;
            if (font.width(test) > w && !curLine.isEmpty()) {
                out[n++] = curLine;
                curLine = word;
                if (n >= 2) break;
            } else {
                curLine = test;
            }
        }
        if (n < 2 && !curLine.isEmpty()) out[n++] = curLine;
        wrapCacheKey = key;
        wrapCacheLines = out;
        return out;
    }

    // ================================================================ Rendering

    private boolean isCompact() {
        return this.width < 760;
    }

    /** Kompakte Panel-Groesse: laesst mehr vom Spiel sichtbar als das alte 1060x600-Fenster. */
    private int panelW() {
        int margin = this.width >= 700 ? Math.round(this.width * 0.14f) : Math.round(this.width * 0.04f);
        int w = Math.min(900, this.width - Math.max(6, margin));
        return Math.max(120, w);
    }

    private int panelH() {
        int h = Math.min(480, Math.max(160, Math.round(this.height * 0.88f)));
        return Math.min(h, Math.max(120, this.height - 8));
    }

    private int headerHeight() {
        return isCompact() ? 30 : 34;
    }

    private int headerTitleY(int y) {
        return y + (isCompact() ? 5 : 7);
    }

    private int headerDescY(int y) {
        return y + (isCompact() ? 15 : 18);
    }

    private int headerToggleY(int y) {
        return y + (isCompact() ? 8 : 10);
    }

    protected void fillBackdrop(LagonGraphics g) {
        g.fill(0, 0, this.width, this.height, editMode ? 0x55000000 : 0x99000000);
    }

    protected void drawClickGui(LagonGraphics g, int mx, int my) {
        renderGui(g, mx, my);
    }

    private void renderEditMode(LagonGraphics g, int mx, int my) {
        LagonHud.renderEditor(g, editorHoverId, draggingId);
        editorHoverId = null;
        for (LagonHud.ModuleBox b : LagonHud.editBoxes()) {
            boolean onHandle = inside(mx, my, b.x + b.w - 12, b.y + b.h - 12, 14, 14);
            if (onHandle) {
                hit("resize:" + b.id, b.x + b.w - 12, b.y + b.h - 12, 14, 14, false);
                continue;
            }
            if (inside(mx, my, b.x, b.y, b.w, b.h)) editorHoverId = b.id;
            hit("edit:" + b.id, b.x, b.y, b.w, b.h, false);
        }
        // Hinweis-Leiste oben
        int barW = Math.min(this.width - 20, 430);
        int barH = 26;
        int bx = (this.width - barW) / 2;
        int by = 6;
        fillRound(g, bx - 1, by - 1, barW + 2, barH + 2, 7, 0xAAFFC83D);
        fillRound(g, bx, by, barW, barH, 6, 0xF7150708);
        String done = tr("done");
        int dw = font.width(done) + 16;
        int dx = bx + barW - 6 - dw;
        fillRound(g, dx, by + 4, dw, 18, 4, GOLD);
        g.text(font, done, dx + 8, by + 9, DARK);
        hit("hudeditdone", dx, by + 4, dw, 18, false);
        String reset = tr("resetPos");
        int rw = font.width(reset) + 12;
        int rx = dx - 5 - rw;
        fillRound(g, rx, by + 4, rw, 18, 4, BOX_BORDER);
        fillRound(g, rx + 1, by + 5, rw - 2, 16, 3, BOX_BG);
        g.text(font, reset, rx + 6, by + 9, TEXT);
        hit("hudreset", rx, by + 4, rw, 18, false);
        int hx = bx + 8;
        String editHint = tr("editHint");
        int hintMax = Math.max(10, rx - 6 - hx);
        if (font.width(editHint) > hintMax) editHint = font.plainSubstrByWidth(editHint, Math.max(8, hintMax - 6)) + "…";
        g.text(font, editHint, hx, by + 9, TEXT);
    }

    private void renderGui(LagonGraphics g, int mx, int my) {
        hitCount = 0;
        gridRectValid = false;
        refreshLanguage();

        if (editMode) {
            renderEditMode(g, mx, my);
            return;
        }
        boolean compact = isCompact();

        int pw = panelW();
        int ph = panelH();
        int px = (this.width - pw) / 2;
        int py = (this.height - ph) / 2;

        // Panel mit Glow (kompakter als frueher, damit mehr vom Spiel sichtbar bleibt)
        fillRound(g, px - 4, py - 4, pw + 8, ph + 8, 12, 0x26FF3B30);
        fillRound(g, px - 2, py - 2, pw + 4, ph + 4, 9, 0x55FFC83D);
        fillRound(g, px, py, pw, ph, 8, 0xF7150708);
        g.fillGradient(px + 2, py + 2, px + pw - 2, py + 56, 0x30FF3B30, 0x00FF3B30);

        // Kopfzeile
        int padX = compact ? 8 : 12;
        int headerY = py + (compact ? 7 : 9);
        shadowText(g, "LAGON", px + padX, headerY, GOLD);
        g.text(font, "MODS", px + padX + font.width("LAGON") + 4, headerY, RED);
        String hint = compact ? "ESC" : tr("closeHint");
        g.text(font, hint, px + pw - padX - font.width(hint), headerY + 1, MUTED);
        int dividerY = py + (compact ? 26 : 32);
        g.fillGradient(px + padX, dividerY, px + pw - padX, dividerY + 1, RED, GOLD);
        boolean showNotice = notice != null && System.currentTimeMillis() < noticeUntil;

        // Flache Liste wie bei Lunar: keine Kategorien, alle Module untereinander
        int cx = px + padX;
        int cy = dividerY + (compact ? 6 : 8);
        int cw = pw - padX * 2;
        int ch = py + ph - (compact ? 6 : 8) - cy;
        if (showNotice) {
            g.text(font, notice, cx, py + ph - 11, RED_SOFT);
        } else if (!compact) {
            g.text(font, tr("savedHint"), cx, py + ph - 11, MUTED);
        }

        // ---------------- Linke Seite: Profile + HUD-Schnellzugriff / Mod-Editor
        int sidebarW = Math.min(250, Math.max(130, Math.round(cw * 0.31f)));
        sidebarW = Math.min(sidebarW, Math.max(0, cw - 110));
        int gapCol = 8;
        int gridW = Math.max(60, cw - sidebarW - gapCol);

        int sx = cx;
        sidebarLeft = sx;
        sidebarTop = cy;
        sidebarRight = sx + sidebarW;
        sidebarBottom = cy + ch;
        fillRound(g, sx - 4, cy - 4, sidebarW + 8, ch + 8, 8, 0x55000000);
        fillRound(g, sx, cy, sidebarW, ch, 7, 0xAA120809);
        boolean overSide = inside(mx, my, sx, cy, sidebarW, ch);
        int smx = overSide ? mx : -10000;
        int smy = overSide ? my : -10000;
        g.enableScissor(sx + 1, cy + 1, sx + sidebarW - 1, cy + ch - 1);
        drawingSidebar = true;
        int sy = cy + 8 - Math.round(sidebarScroll);
        int syEnd = drawSidebarContent(g, sx + 10, sy, Math.max(60, sidebarW - 20), smx, smy);
        drawingSidebar = false;
        sidebarContentHeight = syEnd - (cy + 8 - Math.round(sidebarScroll));
        g.disableScissor();
        float maxSide = Math.max(0f, sidebarContentHeight - (ch - 16));
        if (sidebarScroll > maxSide) sidebarScroll = maxSide;
        if (sidebarScroll < 0f) sidebarScroll = 0f;
        if (maxSide > 1f) {
            int barH = Math.max(20, Math.round((ch - 8) * ((ch - 16) / Math.max(ch - 16, sidebarContentHeight))));
            int barY = cy + 4 + Math.round(((ch - 8) - barH) * (sidebarScroll / maxSide));
            fillRound(g, sx + sidebarW - 4, barY, 3, barH, 1, 0xAAFFC83D);
        }

        // ---------------- Rechte Seite: Suche + Mod-Raster (immer 3 pro Reihe)
        int gx = cx + sidebarW + gapCol;
        contentLeft = gx;
        contentTop = cy;
        contentRight = gx + gridW;
        contentBottom = cy + ch;
        fillRound(g, gx - 4, cy - 4, gridW + 8, ch + 8, 8, 0x55000000);
        boolean overContent = inside(mx, my, gx, cy, gridW, ch);
        int emx = overContent ? mx : -10000;
        int emy = overContent ? my : -10000;

        g.enableScissor(gx, cy, gx + gridW, cy + ch);
        int contentStartY = cy - Math.round(scroll);
        int y = contentStartY;
        int cardX = gx + 2;
        int cardW = gridW - 4;
        int sbH = compact ? 20 : 22;
        drawSearchBar(g, cardX, y, cardW, sbH, emx, emy);
        y += sbH + 6;
        int listTop = y;

        updateFilteredMods();
        int gap = cardW >= 420 ? 8 : 6;
        int cols = cardW >= 250 ? 3 : (cardW >= 170 ? 2 : 1);
        int cwCard = (cardW - gap * (cols - 1)) / cols;
        int chCard = Math.max(78, Math.min(98, Math.round(cwCard * 0.46f)));
        int modCount = filteredMods.size();
        if (modCount == 0) {
            String none = tr("noResults");
            g.text(font, none, cardX + (cardW - font.width(none)) / 2, y + 14, MUTED);
            y += 38;
        } else {
            int visibleTop = cy;
            int visibleBottom = cy + ch;
            int index = 0;
            for (String id : filteredMods) {
                int row = index / cols;
                int cardTop = listTop + row * (chCard + gap);
                int cardBottom = cardTop + chCard;
                if (cardBottom >= visibleTop && cardTop <= visibleBottom) {
                    int col = index % cols;
                    drawGridCard(g, id, cardX + col * (cwCard + gap), cardTop, cwCard, chCard, emx, emy);
                }
                index++;
            }
            int rows = (modCount + cols - 1) / cols;
            y = listTop + rows * (chCard + gap);
        }
        contentHeight = y - contentStartY;
        g.disableScissor();

        float maxScroll = Math.max(0f, contentHeight - ch);
        if (scroll > maxScroll) scroll = maxScroll;
        if (scroll < 0f) scroll = 0f;
        if (maxScroll > 1f) {
            int barH = Math.max(20, Math.round(ch * (ch / Math.max(ch, contentHeight))));
            int barY = cy + Math.round((ch - barH) * (scroll / maxScroll));
            fillRound(g, gx + gridW - 3, barY, 3, barH, 1, 0xAAFFC83D);
        }
    }

    private void sidebarSection(LagonGraphics g, String label, int x, int y, int w) {
        g.text(font, upperLabel(label), x, y, GOLD_SOFT);
        g.fill(x, y + 11, x + w, y + 12, 0x33FFC83D);
    }

    private int sidebarButton(LagonGraphics g, String label, String action, int x, int y, int w, int h, boolean active, boolean disabled, int mx, int my) {
        boolean hov = !disabled && inside(mx, my, x, y, w, h);
        fillRound(g, x - 1, y - 1, w + 2, h + 2, 6, active ? 0xFFFFF0C4 : (hov ? GOLD_SOFT : BOX_BORDER));
        fillRound(g, x, y, w, h, 5, active ? GOLD : (disabled ? 0x66201012 : (hov ? 0xFF3A2416 : BOX_BG)));
        String text = label;
        if (font.width(text) > w - 8) text = font.plainSubstrByWidth(text, w - 14) + "…";
        g.text(font, text, x + (w - font.width(text)) / 2, y + (h - 8) / 2, disabled ? MUTED : (active ? DARK : TEXT));
        if (!disabled) hit(action, x - 1, y - 1, w + 2, h + 2, true);
        return h;
    }

    private int drawSidebarContent(LagonGraphics g, int x, int y, int w, int mx, int my) {
        int cy = y;
        if (selectedModule != null) {
            return drawSidebarModule(g, selectedModule, x, y, w, mx, my);
        }
        // ---- Profile
        sidebarSection(g, tr("profiles"), x, cy, w);
        cy += 18;
        int profileCount = LagonModsClient.profileCount();
        String active = LagonModsClient.activeProfile();
        for (int pi = 0; pi < profileCount; pi++) {
            String name = LagonModsClient.profileAt(pi);
            if (name == null) continue;
            boolean act = name.equals(active);
            String label = (act ? "● " : "○ ") + name;
            cy += sidebarButton(g, label, cachedAction("profile:", name), x, cy, w, 22, act, false, mx, my) + 4;
        }
        int bgap = 4;
        if (w < 170) {
            int half = (w - bgap) / 2;
            sidebarButton(g, "+ " + tr("profileNew"), "profilenew", x, cy, half, 22, false, false, mx, my);
            sidebarButton(g, tr("profileRename"), "profilerename", x + half + bgap, cy, half, 22, false, false, mx, my);
            cy += 26;
            sidebarButton(g, tr("profileDelete"), "profiledelete", x, cy, w, 22, false, profileCount <= 1, mx, my);
            cy += 26;
        } else {
            int bw3 = (w - bgap * 2) / 3;
            sidebarButton(g, "+ " + tr("profileNew"), "profilenew", x, cy, bw3, 22, false, false, mx, my);
            sidebarButton(g, tr("profileRename"), "profilerename", x + bw3 + bgap, cy, bw3, 22, false, false, mx, my);
            sidebarButton(g, tr("profileDelete"), "profiledelete", x + (bw3 + bgap) * 2, cy, bw3, 22, false, profileCount <= 1, mx, my);
            cy += 26;
        }
        if (profileEditText != null) {
            fillRound(g, x - 1, cy - 1, w + 2, 24, 6, GOLD);
            fillRound(g, x, cy, w, 22, 5, 0xFF241012);
            boolean empty = profileEditText.isEmpty();
            String txt = empty ? tr("profileRename") + "…" : (profileEditText + "_");
            if (font.width(txt) > w - 12) txt = font.plainSubstrByWidth(txt, Math.max(8, w - 18)) + "…";
            g.text(font, txt, x + 6, cy + 7, empty ? MUTED : TEXT);
            cy += 26;
            g.text(font, tr("profileEditHint"), x, cy, MUTED);
            cy += 12;
        }
        cy += 8;
        // ---- HUD / Background: HUD-Editor (Anordnen) direkt oben, damit er ohne Scrollen erreichbar ist
        sidebarSection(g, tr("hudQuick"), x, cy, w);
        cy += 18;
        int half = (w - 6) / 2;
        sidebarButton(g, tr("arrange"), "hudedit", x, cy, half, 22, true, false, mx, my);
        sidebarButton(g, tr("resetPos"), "hudreset", x + half + 6, cy, half, 22, false, false, mx, my);
        cy += 26;
        cy += drawSub(g, x, cy, w, tr("bgEnabledLabel"), LagonModsClient.hudBgEnabled, "bgEnabled", mx, my);
        cy += drawSwatchRow(g, x, cy, w, tr("bgColor"), "hudBgColor", LagonModsClient.hudBgColor, mx, my);
        cy += drawSlider(g, x, cy, w, tr("bgOpacity"),
            Math.round(LagonModsClient.hudBgOpacity * 100f) + "%", LagonModsClient.hudBgOpacity, "hudBgOpacity", mx, my);
        cy += drawSlider(g, x, cy, w, tr("hudSizeGlobal"),
            Math.round(LagonModsClient.hudScale * 100f) + "%",
            (LagonModsClient.hudScale - 0.5f) / 1.5f, "hudScale", mx, my);
        cy += drawKeyRow(g, x, cy, w, tr("menuKey"), "openKey", LagonModsClient.openKey, mx, my);
        cy += 6;
        String tip = tr("sidebarTip");
        if (font.width(tip) > w) tip = font.plainSubstrByWidth(tip, Math.max(8, w - 6)) + "…";
        g.text(font, tip, x, cy, MUTED);
        cy += 16;
        return cy;
    }

    private int drawSidebarModule(LagonGraphics g, String id, int x, int y, int w, int mx, int my) {
        int cy = y;
        boolean enabled = isEnabled(id);
        int bw = font.width("‹ " + tr("back")) + 16;
        boolean bh = inside(mx, my, x, cy, bw, 20);
        fillRound(g, x - 1, cy - 1, bw + 2, 22, 5, bh ? GOLD_SOFT : BOX_BORDER);
        fillRound(g, x, cy, bw, 20, 4, bh ? 0xFF3A2416 : BOX_BG);
        String back = "‹ " + tr("back");
        g.text(font, back, x + 8, cy + 6, TEXT);
        hit("backtolist", x - 1, cy - 1, bw + 2, 22, true);
        // Toggle rechts
        String state = tr(enabled ? "on" : "off");
        int tw = 54;
        int tx = x + w - tw;
        boolean th = inside(mx, my, tx, cy, tw, 20);
        fillRound(g, tx - 1, cy - 1, tw + 2, 22, 6, enabled ? 0xFFFFF0C4 : (th ? GOLD_SOFT : BOX_BORDER));
        fillRound(g, tx, cy, tw, 20, 5, enabled ? GOLD : (th ? 0xFF3A2416 : BOX_BG));
        g.text(font, state, tx + (tw - font.width(state)) / 2, cy + 6, enabled ? DARK : TEXT);
        hit(cachedAction("toggle:", id), tx - 1, cy - 1, tw + 2, 22, true);
        cy += 28;
        String title = modTitle(id);
        if (font.width(title) > w) title = font.plainSubstrByWidth(title, w - 6) + "…";
        shadowText(g, title, x, cy, enabled ? TEXT : MUTED);
        cy += 13;
        String desc = modDesc(id);
        String[] descLines = wrapDescription(desc, w);
        for (int li = 0; li < 2; li++) {
            String line = descLines[li];
            if (line == null) break;
            g.text(font, line, x, cy, MUTED);
            cy += 10;
        }
        cy += 4;
        g.fillGradient(x, cy, x + w, cy + 1, RED, GOLD);
        cy += 7;
        cy += drawKeyRow(g, x, cy, w, tr("keybind"), cachedAction("modKey:", id), LagonModsClient.moduleKey(id), mx, my);
        if (hasSettings(id)) {
            cy += 4;
            cy += drawSettings(g, id, x, cy, w, mx, my);
        }
        cy += 8;
        return cy;
    }

    private void drawSearchBar(LagonGraphics g, int x, int y, int w, int h, int mx, int my) {
        if (searchRect == null) searchRect = new int[4];
        searchRect[0] = x; searchRect[1] = y; searchRect[2] = w; searchRect[3] = h;
        boolean focused = searchFocused;
        int ty = y + (h - 8) / 2;
        fillRound(g, x - 1, y - 1, w + 2, h + 2, 6, focused ? GOLD : BOX_BORDER);
        fillRound(g, x, y, w, h, 5, BOX_BG);
        String txt = searchQuery.isEmpty() ? tr("searchPlaceholder") : searchQuery;
        int txtW = Math.max(10, w - 34);
        if (font.width(txt) > txtW) txt = font.plainSubstrByWidth(txt, txtW) + "…";
        g.text(font, txt, x + 8, ty, searchQuery.isEmpty() ? MUTED : TEXT);
        if (!searchQuery.isEmpty()) {
            String xTxt = "x";
            int bx = x + w - 20;
            int by = y + (h - 16) / 2;
            boolean hov = inside(mx, my, bx, by, 16, 16);
            fillRound(g, bx, by, 16, 16, 4, hov ? 0xFF4A2A2C : BOX_BG);
            g.text(font, xTxt, bx + 5, by + 4, TEXT);
            hit("searchclear", bx, by, 16, 16, true);
        }
        hit("search", x, y, w, h, true);
    }

    private int drawGridCard(LagonGraphics g, String id, int x, int y, int w, int h, int mx, int my) {
        boolean enabled = isEnabled(id);
        boolean hover = inside(mx, my, x, y, w, h);
        fillRound(g, x - 1, y - 1, w + 2, h + 2, 6, enabled ? 0xAAFFC83D : (hover ? 0x88FFC83D : CARD_BORDER));
        fillRound(g, x, y, w, h, 5, hover ? 0xFF241012 : CARD_BG);
        fillRound(g, x + 1, y + 8, 2, h - 16, 1, enabled ? GOLD : 0xFF4A3334);
        int padL = w < 140 ? 8 : 10;
        int textW = Math.max(20, w - padL - 8);
        // Mod-Name oben
        String title = modTitle(id);
        if (font.width(title) > textW) title = font.plainSubstrByWidth(title, Math.max(10, textW - 6)) + "…";
        shadowText(g, title, x + padL, y + 7, enabled ? TEXT : MUTED);
        String desc = modDesc(id);
        if (font.width(desc) > textW) desc = font.plainSubstrByWidth(desc, Math.max(10, textW - 6)) + "…";
        g.text(font, desc, x + padL, y + 19, MUTED);
        int mk = LagonModsClient.moduleKey(id);
        if (mk > 0) {
            String ks = tr("keybind") + ": " + LagonPerf.keyName(mk);
            if (font.width(ks) > textW) ks = font.plainSubstrByWidth(ks, Math.max(10, textW - 6)) + "…";
            g.text(font, ks, x + padL, y + 30, GOLD_SOFT);
        }
        // Unten: An/Aus + Einstellungen
        int btnH = 20;
        int btnY = y + h - btnH - 6;
        int margin = w < 140 ? 5 : 8, gap = w < 140 ? 3 : 4;
        int toggleW = Math.max(30, Math.min(54, Math.round((w - margin * 2 - gap) * 0.36f)));
        int setW = Math.max(20, w - margin * 2 - gap - toggleW);
        int tx = x + margin;
        boolean thov = inside(mx, my, tx, btnY, toggleW, btnH);
        fillRound(g, tx - 1, btnY - 1, toggleW + 2, btnH + 2, 6, enabled ? 0xFFFFF0C4 : (thov ? GOLD_SOFT : BOX_BORDER));
        fillRound(g, tx, btnY, toggleW, btnH, 5, enabled ? GOLD : (thov ? 0xFF3A2416 : BOX_BG));
        String stateLabel = tr(enabled ? "on" : "off");
        g.text(font, stateLabel, tx + (toggleW - font.width(stateLabel)) / 2, btnY + 6, enabled ? DARK : TEXT);
        int sx = tx + toggleW + gap;
        boolean shov = inside(mx, my, sx, btnY, setW, btnH);
        fillRound(g, sx - 1, btnY - 1, setW + 2, btnH + 2, 6, shov ? GOLD : BOX_BORDER);
        fillRound(g, sx, btnY, setW, btnH, 5, shov ? 0xFF3A2416 : BOX_BG);
        String setLabel = tr("settings");
        if (font.width(setLabel) > setW - 6) setLabel = font.plainSubstrByWidth(setLabel, Math.max(8, setW - 12)) + "…";
        g.text(font, setLabel, sx + Math.max(3, (setW - font.width(setLabel)) / 2), btnY + 6, TEXT);
        hit(cachedAction("open:", id), x, y, w, h, true);
        hit(cachedAction("toggle:", id), tx - 1, btnY - 1, toggleW + 2, btnH + 2, true);
        hit(cachedAction("open:", id), sx - 1, btnY - 1, setW + 2, btnH + 2, true);
        return h;
    }

    private int drawModuleDetail(LagonGraphics g, String id, int x, int y, int w, int mx, int my) {
        boolean enabled = isEnabled(id);
        int settingsH = hasSettings(id) ? (4 + settingsHeight(id)) : 0;
        int totalH = 62 + ROW_KEY + settingsH + 10;
        fillRound(g, x - 1, y - 1, w + 2, totalH + 2, 7, CARD_BORDER);
        fillRound(g, x, y, w, totalH, 6, CARD_BG);
        String back = "‹ " + tr("back");
        int bw = font.width(back) + 16;
        boolean bh = inside(mx, my, x + 10, y + 10, bw, 20);
        fillRound(g, x + 9, y + 9, bw + 2, 22, 5, bh ? GOLD_SOFT : BOX_BORDER);
        fillRound(g, x + 10, y + 10, bw, 20, 4, bh ? 0xFF3A2416 : BOX_BG);
        g.text(font, back, x + 18, y + 16, TEXT);
        hit("backtolist", x + 9, y + 9, bw + 2, 22, true);
        String title = modTitle(id);
        shadowText(g, title, x + bw + 24, y + 10, enabled ? TEXT : MUTED);
        g.text(font, modDesc(id), x + bw + 24, y + 25, MUTED);
        int tx = x + w - 14 - 34;
        int ty = y + 13;
        drawToggle(g, tx, ty, enabled);
        hit(cachedAction("toggle:", id), tx - 46, ty - 5, 86, 24, true);
        g.fillGradient(x + 12, y + 46, x + w - 12, y + 47, RED, GOLD);
        int cy = y + 62;
        cy += drawKeyRow(g, x + 14, cy, w - 28, tr("keybind"), cachedAction("modKey:", id), LagonModsClient.moduleKey(id), mx, my);
        if (hasSettings(id)) {
            cy += 4;
            cy += drawSettings(g, id, x + 14, cy, w - 28, mx, my);
        }
        return y + totalH;
    }

    private int drawModuleCard(LagonGraphics g, String id, int x, int y, int w, int mx, int my) {
        int headerH = headerHeight();
        boolean compact = isCompact();
        boolean hasSet = hasSettings(id);
        boolean exp = hasSet && expanded.contains(id);
        int sh = exp ? settingsHeight(id) : 0;
        int totalH = headerH + (exp ? sh + 10 : 0);
        boolean enabled = isEnabled(id);
        boolean hover = inside(mx, my, x, y, w, headerH);

        fillRound(g, x - 1, y - 1, w + 2, totalH + 2, 7, exp ? 0xCCFFC83D : (hover ? 0x99FFC83D : CARD_BORDER));
        fillRound(g, x, y, w, totalH, 6, CARD_BG);
        fillRound(g, x + 1, y + (compact ? 6 : 8), 2, compact ? 22 : 24, 1, enabled ? GOLD : 0xFF4A3334);

        String title = modTitle(id);
        int titleY = headerTitleY(y);
        shadowText(g, title, x + 14, titleY, enabled ? TEXT : MUTED);
        if (hasSet) {
            g.text(font, exp ? "-" : "+", x + 16 + font.width(title), titleY, MUTED);
        }
        g.text(font, modDesc(id), x + 14, headerDescY(y), MUTED);

        int tx = x + w - (compact ? 12 : 14) - 34;
        int ty = headerToggleY(y);
        drawToggle(g, tx, ty, enabled);
        if (hasSet) {
            hit(cachedAction("expand:", id), x, y, w, headerH, true);
        }
        hit(cachedAction("toggle:", id), tx - 46, ty - 5, 86, 24, true);

        if (exp) {
            g.fillGradient(x + 14, y + headerH - 3, x + w - 14, y + headerH - 2, RED, GOLD);
            drawSettings(g, id, x + 14, y + headerH, w - 28, mx, my);
        }
        return totalH;
    }

    private void drawToggle(LagonGraphics g, int tx, int ty, boolean enabled) {
        String onOff = tr(enabled ? "on" : "off");
        g.text(font, onOff, tx - 6 - font.width(onOff), ty + 3, enabled ? GOLD : MUTED);
        fillRound(g, tx, ty, 34, 14, 7, enabled ? GOLD : 0xFF3A2A2B);
        int knobX = enabled ? tx + 34 - 12 : tx + 2;
        fillRound(g, knobX, ty + 2, 10, 10, 5, enabled ? DARK : 0xFFD6C4BC);
    }

    private boolean hasSettings(String id) {
        switch (id) {
            case "keystrokes": case "coords": case "armor": case "inventory":
            case "sprint": case "togglesneak": case "freelook": case "fov": case "zoom": case "fullbright":
            case "crosshair": case "attackindicator": case "itemCounter": case "hearts": case "hitboxes":
            case "noPortal": case "noNausea": case "noSpyglass": case "noFire": case "noPowder": case "noPumpkin":
                return true;
            default:
                return false;
        }
    }

    private int settingsHeight(String id) {
        switch (id) {
            case "keystrokes": return ROW_CHOICE + ROW_SUB;
            case "coords": return ROW_SUB;
            case "armor": return ROW_SUB * 3;
            case "inventory": return ROW_SUB;
            case "itemCounter": return ROW_CHOICE + LagonModsClient.counterItems().size() * ROW_SUB;
            case "hearts": return ROW_SUB;
            case "hitboxes": return ROW_SLIDER * 5 + ROW_SWATCH * 5;
            case "noPortal": case "noNausea": case "noSpyglass": case "noFire": case "noPowder": case "noPumpkin":
                return ROW_SLIDER;
            case "sprint": return ROW_CHOICE + ROW_KEY;
            case "togglesneak": return ROW_KEY;
            case "freelook": return ROW_CHOICE + ROW_SUB + ROW_KEY;
            case "fov": return ROW_SLIDER;
            case "zoom": case "fullbright": return ROW_KEY + ROW_SLIDER;
            case "crosshair": return ROW_CHOICE + ROW_SLIDER + ROW_SWATCH * 4 + ROW_CHOICE * 3 + ROW_SUB
                + (crosshairNeedsGrid() ? ROW_GRID : 0);
            case "attackindicator": return ROW_CHOICE + ROW_SLIDER + ROW_SWATCH;
            default: return 0;
        }
    }

    private int drawSettings(LagonGraphics g, String id, int x, int y, int w, int mx, int my) {
        int cy = y;
        switch (id) {
            case "keystrokes":
                cy += drawChoice(g, x, cy, w, tr("layout"), "keystrokesLayout",
                    new String[] { tr("layoutWasd"), tr("layoutFull") }, LagonModsClient.keystrokesFull ? 1 : 0, mx, my);
                cy += drawSub(g, x, cy, w, tr("showMouse"), LagonModsClient.keystrokesShowMouse,
                    "keystrokesShowMouse", mx, my);
                break;
            case "coords":
                cy += drawSub(g, x, cy, w, tr("showDirection"), LagonModsClient.coordsShowDirection,
                    "coordsShowDirection", mx, my);
                break;
            case "armor":
                cy += drawSub(g, x, cy, w, tr("showDurability"), LagonModsClient.armorShowDurability,
                    "armorShowDurability", mx, my);
                cy += drawSub(g, x, cy, w, tr("showNumbers"), LagonModsClient.armorShowNumbers,
                    "armorShowNumbers", mx, my);
                cy += drawSub(g, x, cy, w, tr("showProtection"), LagonModsClient.armorShowProtection,
                    "armorShowProtection", mx, my);
                break;
            case "itemCounter":
                cy += drawItemCounterSettings(g, x, cy, w, mx, my);
                break;
            case "hearts":
                cy += drawSub(g, x, cy, w, tr("heartsShowHunger"), LagonModsClient.heartsShowHunger,
                    "heartsShowHunger", mx, my);
                break;
            case "hitboxes":
                cy += drawSlider(g, x, cy, w, tr("hbPlayer") + " · " + tr("thickness"),
                    LagonPerf.f1(LagonModsClient.hitboxPlayerThickness) + "x",
                    (LagonModsClient.hitboxPlayerThickness - 1.0f) / 5.0f, "hitboxPlayerThickness", mx, my);
                cy += drawSlider(g, x, cy, w, tr("hbEnemy") + " · " + tr("thickness"),
                    LagonPerf.f1(LagonModsClient.hitboxEnemyThickness) + "x",
                    (LagonModsClient.hitboxEnemyThickness - 1.0f) / 5.0f, "hitboxEnemyThickness", mx, my);
                cy += drawSlider(g, x, cy, w, tr("hbFriendly") + " · " + tr("thickness"),
                    LagonPerf.f1(LagonModsClient.hitboxFriendlyThickness) + "x",
                    (LagonModsClient.hitboxFriendlyThickness - 1.0f) / 5.0f, "hitboxFriendlyThickness", mx, my);
                cy += drawSlider(g, x, cy, w, tr("hbProjectile") + " · " + tr("thickness"),
                    LagonPerf.f1(LagonModsClient.hitboxProjectileThickness) + "x",
                    (LagonModsClient.hitboxProjectileThickness - 1.0f) / 5.0f, "hitboxProjectileThickness", mx, my);
                cy += drawSlider(g, x, cy, w, tr("hbItem") + " · " + tr("thickness"),
                    LagonPerf.f1(LagonModsClient.hitboxItemThickness) + "x",
                    (LagonModsClient.hitboxItemThickness - 1.0f) / 5.0f, "hitboxItemThickness", mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("hbPlayer"), "hitboxPlayerColor", LagonModsClient.hitboxPlayerColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("hbEnemy"), "hitboxEnemyColor", LagonModsClient.hitboxEnemyColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("hbFriendly"), "hitboxFriendlyColor", LagonModsClient.hitboxFriendlyColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("hbProjectile"), "hitboxProjectileColor", LagonModsClient.hitboxProjectileColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("hbItem"), "hitboxItemColor", LagonModsClient.hitboxItemColor, mx, my);
                break;
            case "noPortal": case "noNausea": case "noSpyglass": case "noFire": case "noPowder": case "noPumpkin":
                cy += drawSlider(g, x, cy, w, tr("strengthLabel"),
                    Math.round(LagonModsClient.visualStrength * 100f) + "%",
                    LagonModsClient.visualStrength, "visualStrength", mx, my);
                break;
            case "inventory":
                cy += drawSub(g, x, cy, w, tr("showEmpty"), LagonModsClient.inventoryShowEmpty,
                    "inventoryShowEmpty", mx, my);
                break;
            case "sprint":
                cy += drawChoice(g, x, cy, w, tr("sprintMode"), "sprintMode",
                    new String[] { tr("sprintToggle"), tr("sprintAlways") }, LagonModsClient.sprintMode, mx, my);
                cy += drawKeyRow(g, x, cy, w, tr("sprintKey"), "sprintKey", LagonModsClient.sprintKey, mx, my);
                break;
            case "fov":
                cy += drawSlider(g, x, cy, w, tr("fovLabel"),
                    Math.round(70f * LagonModsClient.fovScale) + "°",
                    (LagonModsClient.fovScale - 0.5f) / 1.1f, "fovScale", mx, my);
                break;
            case "togglesneak":
                cy += drawKeyRow(g, x, cy, w, tr("sneakKey"), "toggleSneakKey", LagonModsClient.toggleSneakKey, mx, my);
                break;
            case "freelook":
                cy += drawChoice(g, x, cy, w, tr("mode"), "freeLookMode",
                    new String[] { tr("modeToggle"), tr("modeHold") }, LagonModsClient.freeLookMode, mx, my);
                cy += drawSub(g, x, cy, w, tr("autoThirdPerson"), LagonModsClient.freeLookThirdPerson,
                    "freeLookThirdPerson", mx, my);
                cy += drawKeyRow(g, x, cy, w, tr("key"), "freeLookKey", LagonModsClient.freeLookKey, mx, my);
                break;
            case "zoom":
                cy += drawKeyRow(g, x, cy, w, tr("key"), "zoomKey", LagonModsClient.zoomKey, mx, my);
                cy += drawSlider(g, x, cy, w, tr("strength"),
                    Math.round(LagonModsClient.zoomStrength * 100f) + "%",
                    (LagonModsClient.zoomStrength - 0.10f) / 0.80f, "zoomStrength", mx, my);
                break;
            case "fullbright":
                cy += drawKeyRow(g, x, cy, w, tr("key"), "fullbrightKey", LagonModsClient.fullbrightKey, mx, my);
                cy += drawSlider(g, x, cy, w, tr("brightness"),
                    LagonModsClient.fullbrightLevel + "/15",
                    LagonModsClient.fullbrightLevel / 15.0f, "fullbrightLevel", mx, my);
                break;
            case "crosshair":
                cy += drawChoice(g, x, cy, w, tr("preset"), "crosshairPreset",
                    shapeOptions(), LagonModsClient.crosshairPreset, mx, my);
                cy += drawSlider(g, x, cy, w, tr("size"),
                    LagonPerf.f2(LagonModsClient.crosshairSize) + "x",
                    (LagonModsClient.crosshairSize - 0.5f) / 2.5f, "crosshairSize", mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("color"), "crosshairColor", LagonModsClient.crosshairColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("chEnemy"), "crosshairEnemyColor", LagonModsClient.crosshairEnemyColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("chFriendly"), "crosshairFriendlyColor", LagonModsClient.crosshairFriendlyColor, mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("chBlock"), "crosshairBlockColor", LagonModsClient.crosshairBlockColor, mx, my);
                String[] shapes = shapeOptions();
                cy += drawChoice(g, x, cy, w, tr("chEnemyShape"), "crosshairEnemyPreset", shapes, LagonModsClient.crosshairEnemyPreset, mx, my);
                cy += drawChoice(g, x, cy, w, tr("chFriendlyShape"), "crosshairFriendlyPreset", shapes, LagonModsClient.crosshairFriendlyPreset, mx, my);
                cy += drawChoice(g, x, cy, w, tr("chBlockShape"), "crosshairBlockPreset", shapes, LagonModsClient.crosshairBlockPreset, mx, my);
                cy += drawSub(g, x, cy, w, tr("targetColors"), LagonModsClient.crosshairTargets, "crosshairTargets", mx, my);
                if (crosshairNeedsGrid()) {
                    drawCustomGrid(g, x, cy, w, mx, my);
                    cy += ROW_GRID;
                }
                break;
            case "attackindicator":
                cy += drawChoice(g, x, cy, w, tr("attackStyle"), "attackIndicatorStyle",
                    new String[] { tr("attackRing"), tr("attackBar") }, LagonModsClient.attackIndicatorStyle, mx, my);
                cy += drawSlider(g, x, cy, w, tr("size"),
                    LagonPerf.f2(LagonModsClient.attackIndicatorSize) + "x",
                    (LagonModsClient.attackIndicatorSize - 0.5f) / 2.0f, "attackIndicatorSize", mx, my);
                cy += drawSwatchRow(g, x, cy, w, tr("color"), "attackIndicatorColor", LagonModsClient.attackIndicatorColor, mx, my);
                break;
            default:
                break;
        }
        return cy - y;
    }

    private int drawStyleCategory(LagonGraphics g, int x, int y, int w, int mx, int my) {
        int startY = y;
        int headH = headerHeight();

        // --- Hintergrund (Farbe + Deckkraft)
        int bgH = headH + ROW_SWATCH + ROW_SLIDER + 10;
        boolean hover = inside(mx, my, x, y, w, headH);
        fillRound(g, x - 1, y - 1, w + 2, bgH + 2, 7, hover ? 0x99FFC83D : CARD_BORDER);
        fillRound(g, x, y, w, bgH, 6, CARD_BG);
        fillRound(g, x + 1, y + (isCompact() ? 6 : 8), 2, isCompact() ? 22 : 24, 1, LagonModsClient.hudBgEnabled ? GOLD : 0xFF4A3334);
        shadowText(g, tr("mod.background"), x + 14, headerTitleY(y), TEXT);
        g.text(font, tr("desc.background"), x + 14, headerDescY(y), MUTED);
        int tx = x + w - (isCompact() ? 12 : 14) - 34;
        int ty = headerToggleY(y);
        drawToggle(g, tx, ty, LagonModsClient.hudBgEnabled);
        hit("toggle:bgEnabled", tx - 46, ty - 5, 86, 24, true);
        int cy = y + headH;
        cy += drawSwatchRow(g, x + 14, cy, w - 28, tr("bgColor"), "hudBgColor", LagonModsClient.hudBgColor, mx, my);
        cy += drawSlider(g, x + 14, cy, w - 28, tr("bgOpacity"),
            Math.round(LagonModsClient.hudBgOpacity * 100f) + "%", LagonModsClient.hudBgOpacity, "hudBgOpacity", mx, my);
        y += bgH + 6;

        // --- HUD-Größe
        int scaleH = headH + ROW_SLIDER + 10;
        hover = inside(mx, my, x, y, w, headH);
        fillRound(g, x - 1, y - 1, w + 2, scaleH + 2, 7, hover ? 0x99FFC83D : CARD_BORDER);
        fillRound(g, x, y, w, scaleH, 6, CARD_BG);
        fillRound(g, x + 1, y + (isCompact() ? 6 : 8), 2, isCompact() ? 22 : 24, 1, GOLD);
        shadowText(g, tr("mod.hudscale"), x + 14, headerTitleY(y), TEXT);
        g.text(font, tr("desc.hudscale"), x + 14, headerDescY(y), MUTED);
        cy = y + headH;
        drawSlider(g, x + 14, cy, w - 28, tr("size"),
            Math.round(LagonModsClient.hudScale * 100f) + "%",
            (LagonModsClient.hudScale - 0.5f) / 1.5f, "hudScale", mx, my);
        y += scaleH + 6;

        // --- Menü-Taste
        int keyH = headH + ROW_KEY + 10;
        hover = inside(mx, my, x, y, w, headH);
        fillRound(g, x - 1, y - 1, w + 2, keyH + 2, 7, hover ? 0x99FFC83D : CARD_BORDER);
        fillRound(g, x, y, w, keyH, 6, CARD_BG);
        fillRound(g, x + 1, y + (isCompact() ? 6 : 8), 2, isCompact() ? 22 : 24, 1, RED_SOFT);
        shadowText(g, tr("mod.menukey"), x + 14, headerTitleY(y), TEXT);
        g.text(font, tr("desc.menukey"), x + 14, headerDescY(y), MUTED);
        cy = y + headH;
        drawKeyRow(g, x + 14, cy, w - 28, tr("menuKey"), "openKey", LagonModsClient.openKey, mx, my);
        y += keyH + 6;

        // --- HUD anordnen (Drag & Drop Editor)
        int layH = headH + 30 + 10;
        hover = inside(mx, my, x, y, w, headH);
        fillRound(g, x - 1, y - 1, w + 2, layH + 2, 7, hover ? 0x99FFC83D : CARD_BORDER);
        fillRound(g, x, y, w, layH, 6, CARD_BG);
        fillRound(g, x + 1, y + (isCompact() ? 6 : 8), 2, isCompact() ? 22 : 24, 1, GOLD);
        shadowText(g, tr("mod.hudlayout"), x + 14, headerTitleY(y), TEXT);
        g.text(font, tr("desc.hudlayout"), x + 14, headerDescY(y), MUTED);
        cy = y + headH + 6;
        String arrange = tr("arrange");
        int abw = font.width(arrange) + 18;
        int abx = x + w - 14 - abw;
        int aby = cy;
        boolean ahov = inside(mx, my, abx, aby, abw, 18);
        fillRound(g, abx - 1, aby - 1, abw + 2, 20, 5, 0xFFFFF0C4);
        fillRound(g, abx, aby, abw, 18, 4, ahov ? 0xFFFFE08A : GOLD);
        g.text(font, arrange, abx + 9, aby + 5, DARK);
        hit("hudedit", abx - 1, aby - 1, abw + 2, 20, true);
        String reset = tr("resetPos");
        int rbw = font.width(reset) + 14;
        int rbx = abx - 6 - rbw;
        boolean hov = inside(mx, my, rbx, aby, rbw, 18);
        fillRound(g, rbx - 1, aby - 1, rbw + 2, 20, 5, hov ? GOLD_SOFT : BOX_BORDER);
        fillRound(g, rbx, aby, rbw, 18, 4, hov ? 0xFF3A2416 : BOX_BG);
        g.text(font, reset, rbx + 7, aby + 5, TEXT);
        hit("hudreset", rbx - 1, aby - 1, rbw + 2, 20, true);
        y += layH;

        return y - startY;
    }

    // ------------------------------------------------------------ Setting-Rows

    private int drawSlider(LagonGraphics g, int x, int y, int w, String label, String valueText,
                           float t, String id, int mx, int my) {
        t = Math.max(0f, Math.min(1f, t));
        int[] rect = sliderRects.get(id);
        if (rect == null) { rect = new int[4]; sliderRects.put(id, rect); }
        rect[0] = x; rect[1] = y + 16; rect[2] = w; rect[3] = 10;
        int valW = font.width(valueText);
        String lbl = label;
        int maxLbl = Math.max(16, w - valW - 6);
        if (font.width(lbl) > maxLbl) lbl = font.plainSubstrByWidth(lbl, Math.max(8, maxLbl - 4)) + "…";
        g.text(font, lbl, x, y + 2, MUTED);
        g.text(font, valueText, x + w - valW, y + 2, TEXT);
        int ty = y + 19;
        boolean hover = inside(mx, my, x - 4, y + 12, w + 8, 16);
        fillRound(g, x, ty, w, 4, 2, 0xFF3B2325);
        int filled = Math.max(4, Math.round(w * t));
        fillRound(g, x, ty, Math.min(w, filled), 4, 2, GOLD);
        boolean active = id.equals(activeSlider);
        int knob = x + Math.round((w - 7) * t);
        fillRound(g, knob, ty - 4, 7, 12, 3, active ? 0xFFFFF4DA : (hover ? 0xFFFFE9B5 : 0xFFE6D5C8));
        hit(cachedAction("slider:", id), x - 4, y + 12, w + 8, 16, true);
        return ROW_SLIDER;
    }

    private int drawChoice(LagonGraphics g, int x, int y, int w, String label, String id,
                           String[] options, int current, int mx, int my) {
        if (w < 340 && options != null && options.length > 0) {
            int idx = Math.max(0, Math.min(options.length - 1, current));
            String val = options[idx] + "  ›";
            int bw = Math.min(Math.round(w * 0.56f), font.width(val) + 14);
            int bx = x + w - bw;
            int by = y + 4;
            boolean hov = inside(mx, my, bx, by, bw, 20);
            String lbl = label;
            int maxLbl = Math.max(20, bx - x - 6);
            if (font.width(lbl) > maxLbl) lbl = font.plainSubstrByWidth(lbl, maxLbl - 4) + "…";
            g.text(font, lbl, x, y + 9, MUTED);
            fillRound(g, bx - 1, by - 1, bw + 2, 22, 5, hov ? GOLD : BOX_BORDER);
            fillRound(g, bx, by, bw, 20, 4, hov ? 0xFF3A2416 : BOX_BG);
            String txt = val;
            if (font.width(txt) > bw - 8) txt = font.plainSubstrByWidth(txt, bw - 14) + "…";
            g.text(font, txt, bx + 7, by + 6, TEXT);
            hit("choice:" + id + ":" + ((idx + 1) % options.length), bx - 1, by - 1, bw + 2, 22, true);
            return ROW_CHOICE;
        }
        g.text(font, label, x, y + 9, MUTED);
        int gap = 4;
        int total = 0;
        for (String s : options) total += font.width(s) + 14 + gap;
        total -= gap;
        int bx = x + w - total;
        int by = y + 4;
        for (int i = 0; i < options.length; i++) {
            String s = options[i];
            int bw = font.width(s) + 14;
            boolean sel = i == current;
            boolean hov = inside(mx, my, bx, by, bw, 18);
            fillRound(g, bx - 1, by - 1, bw + 2, 20, 5, sel ? 0xFFFFF0C4 : (hov ? GOLD_SOFT : BOX_BORDER));
            fillRound(g, bx, by, bw, 18, 4, sel ? GOLD : (hov ? 0xFF3A2416 : BOX_BG));
            g.text(font, s, bx + 7, by + 5, sel ? DARK : TEXT);
            hit("choice:" + id + ":" + i, bx - 1, by - 1, bw + 2, 20, true);
            bx += bw + gap;
        }
        return ROW_CHOICE;
    }

    private int drawSub(LagonGraphics g, int x, int y, int w, String label, boolean on, String id, int mx, int my) {
        String lbl = label;
        int maxLbl = Math.max(16, w - 44);
        if (font.width(lbl) > maxLbl) lbl = font.plainSubstrByWidth(lbl, Math.max(8, maxLbl - 4)) + "…";
        g.text(font, lbl, x, y + 8, MUTED);
        int tx = x + w - 34;
        int ty = y + 5;
        boolean hov = inside(mx, my, tx - 6, ty - 4, 44, 22);
        fillRound(g, tx, ty, 34, 14, 7, on ? GOLD : (hov ? 0xFF4A3335 : 0xFF3A2A2B));
        int knobX = on ? tx + 34 - 12 : tx + 2;
        fillRound(g, knobX, ty + 2, 10, 10, 5, on ? DARK : 0xFFD6C4BC);
        hit(cachedAction("sub:", id), tx - 8, ty - 5, 46, 24, true);
        return ROW_SUB;
    }

    private int drawKeyRow(LagonGraphics g, int x, int y, int w, String label, String id, int currentKey, int mx, int my) {
        int bw = Math.min(150, Math.max(64, Math.round(w * 0.42f)));
        String lbl = label;
        if (font.width(lbl) > Math.max(20, w - bw - 8)) lbl = font.plainSubstrByWidth(lbl, Math.max(10, w - bw - 12)) + "…";
        g.text(font, lbl, x, y + 9, MUTED);
        int bh = 18;
        int bx = x + w - bw;
        int by = y + 4;
        boolean cap = id.equals(capturing);
        boolean hov = inside(mx, my, bx, by, bw, bh);
        fillRound(g, bx - 1, by - 1, bw + 2, bh + 2, 5, cap ? GOLD : (hov ? GOLD_SOFT : BOX_BORDER));
        fillRound(g, bx, by, bw, bh, 4, cap ? 0xFF3A2410 : BOX_BG);
        String text = cap ? tr("pressKey") : (currentKey <= 0 ? tr("keyNone") : LagonPerf.keyName(currentKey));
        g.text(font, text, bx + 8, by + 5, cap ? GOLD : TEXT);
        hit(cachedAction("key:", id), bx - 1, by - 1, bw + 2, bh + 2, true);
        return ROW_KEY;
    }

    private int drawSwatchRow(LagonGraphics g, int x, int y, int w, String label, String id, int currentColor, int mx, int my) {
        String lbl = label;
        if (font.width(lbl) > w) lbl = font.plainSubstrByWidth(lbl, Math.max(8, w - 6)) + "…";
        g.text(font, lbl, x, y + 2, MUTED);
        int gap = w < 180 ? 2 : 4;
        int n = SWATCHES.length;
        int cell = Math.max(6, Math.min(16, (w - (n - 1) * gap) / n));
        int total = n * cell + (n - 1) * gap;
        int sx = x + Math.max(0, (w - total) / 2);
        int sy = y + 18 + Math.max(0, (16 - cell) / 2);
        for (int i = 0; i < n; i++) {
            int color = SWATCHES[i];
            int px = sx + i * (cell + gap);
            boolean sel = (color & 0xFFFFFF) == (currentColor & 0xFFFFFF);
            boolean hov = inside(mx, my, px, sy, cell, cell);
            if (sel) {
                fillRound(g, px - 2, sy - 2, cell + 4, cell + 4, 4, GOLD);
            } else if (hov) {
                fillRound(g, px - 1, sy - 1, cell + 2, cell + 2, 3, 0xFFE6D5C8);
            }
            fillRound(g, px, sy, cell, cell, 2, 0xFF000000 | color);
            hit("swatch:" + id + ":" + color, px - 2, sy - 2, cell + 4, cell + 4, true);
        }
        return ROW_SWATCH;
    }

    private int drawItemCounterSettings(LagonGraphics g, int x, int y, int w, int mx, int my) {
        int cy = y;
        boolean hov = inside(mx, my, x, cy, w, 20);
        fillRound(g, x - 1, cy - 1, w + 2, 22, 5, hov ? GOLD_SOFT : BOX_BORDER);
        fillRound(g, x, cy, w, 20, 4, hov ? 0xFF3A2416 : BOX_BG);
        String addLabel = "+ " + tr("addHeldItem");
        g.text(font, addLabel, x + (w - font.width(addLabel)) / 2, cy + 6, TEXT);
        hit("itemadd", x - 1, cy - 1, w + 2, 22, true);
        cy += ROW_CHOICE;
        java.util.List<String> items = LagonModsClient.counterItems();
        for (int i = 0; i < items.size(); i++) {
            String id = items.get(i);
            String name = itemNameOf(id);
            if (name.length() > 26) name = name.substring(0, 25) + "…";
            g.text(font, name, x, cy + 7, TEXT);
            String rem = tr("removeItem");
            int bw = font.width(rem) + 14;
            int bx = x + w - bw;
            boolean rh = inside(mx, my, bx, cy + 3, bw, 18);
            fillRound(g, bx - 1, cy + 2, bw + 2, 20, 5, rh ? GOLD_SOFT : BOX_BORDER);
            fillRound(g, bx, cy + 3, bw, 18, 4, rh ? 0xFF3A2416 : BOX_BG);
            g.text(font, rem, bx + 7, cy + 8, TEXT);
            hit("itemremove:" + i, bx - 1, cy + 2, bw + 2, 20, true);
            cy += ROW_SUB;
        }
        return cy - y;
    }

    private static String itemNameOf(String idStr) {
        String name = LagonPerf.itemDisplayName(idStr);
        return name.isEmpty() ? idStr : name;
    }

    private static boolean crosshairNeedsGrid() {
        return LagonModsClient.crosshairPreset == 5
            || (LagonModsClient.crosshairTargets && (LagonModsClient.crosshairEnemyPreset == 5
            || LagonModsClient.crosshairFriendlyPreset == 5 || LagonModsClient.crosshairBlockPreset == 5));
    }

    private void drawCustomGrid(LagonGraphics g, int x, int y, int w, int mx, int my) {
        String gridTitle = tr("gridTitle");
        if (font.width(gridTitle) > w) gridTitle = font.plainSubstrByWidth(gridTitle, Math.max(8, w - 6)) + "…";
        g.text(font, gridTitle, x, y + 2, MUTED);
        int gap = 1;
        int cell = Math.max(6, Math.min(12, (w - 10 - 10 * gap) / 11));
        int gridW = 11 * cell + 10 * gap;
        int gx = x + Math.max(0, (w - gridW) / 2);
        int gy = y + 14;
        fillRound(g, gx - 5, gy - 5, gridW + 10, gridW + 10, 7, BOX_BORDER);
        fillRound(g, gx - 4, gy - 4, gridW + 8, gridW + 8, 6, 0xFF120809);
        int previewColor = 0xFF000000 | (LagonModsClient.crosshairColor & 0xFFFFFF);
        for (int row = 0; row < 11; row++) {
            for (int col = 0; col < 11; col++) {
                int px = gx + col * (cell + gap);
                int py = gy + row * (cell + gap);
                boolean on = LagonModsClient.customPixel(col, row);
                boolean hov = inside(mx, my, px, py, cell, cell);
                int fill = on ? previewColor : (hov ? 0xFF4A2A2C : 0xFF2A1618);
                fillRound(g, px, py, cell, cell, Math.min(2, cell / 3), fill);
            }
        }
        gridRect[0] = gx; gridRect[1] = gy; gridRect[2] = gridW; gridRect[3] = gridW; gridRect[4] = cell; gridRect[5] = gap;
        gridRectValid = true;
        hit("grid", gx, gy, gridW, gridW, true);
        String hint = tr("gridHint");
        if (font.width(hint) > w) hint = font.plainSubstrByWidth(hint, Math.max(8, w - 6)) + "…";
        g.text(font, hint, x + Math.max(0, (w - font.width(hint)) / 2), gy + gridW + 6, MUTED);
    }

    // ------------------------------------------------------------ Zeichnen-Helfer

    private void fillRound(LagonGraphics g, int x, int y, int w, int h, int radius, int color) {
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

    private void shadowText(LagonGraphics g, String text, int x, int y, int color) {
        g.text(font, text, x + 1, y + 1, 0x99000000);
        g.text(font, text, x, y, color);
    }

    // ================================================================ Input

    protected boolean handleMouseClicked(double mx, double my, int button) {
        if (button != 1) return true;
        if (editMode) {
            for (int i = hitCount - 1; i >= 0; i--) {
                Hit h = hits.get(i);
                if (!inside(mx, my, h.x, h.y, h.w, h.h)) continue;
                if (h.action.startsWith("resize:")) {
                    resizingId = h.action.substring(7);
                    resizeStartScale = LagonModsClient.moduleScale(resizingId);
                    resizeStartMouseX = mx;
                    resizeStartW = 1;
                    for (LagonHud.ModuleBox b : LagonHud.editBoxes()) {
                        if (b.id.equals(resizingId)) { resizeStartW = Math.max(1, b.w); break; }
                    }
                    return true;
                }
                if (h.action.startsWith("edit:")) {
                    draggingId = h.action.substring(5);
                    dragOffX = (int) Math.round(mx) - h.x;
                    dragOffY = (int) Math.round(my) - h.y;
                    return true;
                }
                if ("hudreset".equals(h.action)) {
                    LagonModsClient.resetPositions();
                    draggingId = null;
                    return true;
                }
                if ("hudeditdone".equals(h.action)) {
                    editMode = false;
                    draggingId = null;
                    LagonModsClient.saveConfig();
                    return true;
                }
            }
            return true;
        }
        if (capturing != null) {
            capturing = null;
            return true;
        }
        if (searchFocused && searchRect != null && !inside(mx, my, searchRect[0], searchRect[1], searchRect[2], searchRect[3])) {
            searchFocused = false;
        }

        for (int i = hitCount - 1; i >= 0; i--) {
            Hit h = hits.get(i);
            if (h.sidebar) {
                if (my < sidebarTop || my >= sidebarBottom) continue;
            } else if (h.clipped && (my < contentTop || my >= contentBottom)) continue;
            if (inside(mx, my, h.x, h.y, h.w, h.h)) {
                handleAction(h.action, mx, my);
                return true;
            }
        }
        // Klick außerhalb des Panels schließt das Menü
        int pw = panelW();
        int ph = panelH();
        int px = (this.width - pw) / 2;
        int py = (this.height - ph) / 2;
        if (!inside(mx, my, px, py, pw, ph)) {
            onClose();
        }
        return true;
    }

    private void handleAction(String action, double mx, double my) {
        // Klick auf eine andere Aktion beendet die Profil-Umbenennung (Tippen landet nicht mehr im Namensfeld).
        if (profileEditText != null && !"profilerename".equals(action)) profileEditText = null;
        if ("itemadd".equals(action)) {
            try {
                Minecraft mc = Minecraft.getInstance();
                if (mc != null && mc.player != null) {
                    net.minecraft.world.item.ItemStack held = mc.player.getMainHandItem();
                    if (!held.isEmpty()) {
                        String idStr = LagonCompat.itemId(held.getItem());
                        java.util.List<String> list = new ArrayList<>(LagonModsClient.counterItems());
                        if (!list.contains(idStr)) {
                            list.add(idStr);
                            LagonModsClient.setCounterItems(list);
                        }
                    }
                }
            } catch (Throwable ignored) { /* egal */ }
            return;
        }
        if (action.startsWith("itemremove:")) {
            try {
                int idx = Integer.parseInt(action.substring(11));
                java.util.List<String> list = new ArrayList<>(LagonModsClient.counterItems());
                if (idx >= 0 && idx < list.size()) {
                    list.remove(idx);
                    LagonModsClient.setCounterItems(list);
                }
            } catch (Throwable ignored) { /* egal */ }
            return;
        }
        if ("search".equals(action)) {
            searchFocused = true;
            selectedModule = null;
            return;
        }
        if ("searchclear".equals(action)) {
            searchQuery = "";
            searchFocused = true;
            scroll = 0f;
            return;
        }
        if ("backtolist".equals(action)) {
            selectedModule = null;
            searchFocused = false;
            sidebarScroll = 0f;
            return;
        }
        if (action.startsWith("open:")) {
            selectedModule = action.substring(5);
            searchFocused = false;
            profileEditText = null;
            sidebarScroll = 0f;
            return;
        }
        if ("profilenew".equals(action)) {
            LagonModsClient.createProfile();
            LagonModsClient.applyProfileRuntime(Minecraft.getInstance());
            profileEditText = null;
            sidebarScroll = 0f;
            return;
        }
        if ("profilerename".equals(action)) {
            // Leer starten, damit Tippen den alten Namen ersetzt statt ihn anzuhaengen.
            profileEditText = "";
            sidebarScroll = 0f;
            return;
        }
        if ("profiledelete".equals(action)) {
            if (LagonModsClient.deleteActiveProfile()) {
                LagonModsClient.applyProfileRuntime(Minecraft.getInstance());
            }
            profileEditText = null;
            sidebarScroll = 0f;
            return;
        }
        if (action.startsWith("profile:")) {
            String pname = action.substring(8);
            if (LagonModsClient.switchProfile(pname)) {
                LagonModsClient.applyProfileRuntime(Minecraft.getInstance());
                LagonModsClient.saveConfig();
            }
            profileEditText = null;
            sidebarScroll = 0f;
            return;
        }
        if ("hudedit".equals(action)) {
            editMode = true;
            draggingId = null;
            editorHoverId = null;
            scroll = 0f;
            return;
        }
        if ("hudreset".equals(action)) {
            LagonModsClient.resetPositions();
            resizingId = null;
            draggingId = null;
            return;
        }
        if ("hudeditdone".equals(action)) {
            editMode = false;
            draggingId = null;
            LagonModsClient.saveConfig();
            return;
        }
        if (action.startsWith("cat:")) {
            category = action.substring(4);
            scroll = 0f;
            return;
        }
        if (action.startsWith("expand:")) {
            String id = action.substring(7);
            if (!expanded.remove(id)) expanded.add(id);
            return;
        }
        if (action.startsWith("toggle:")) {
            toggleModule(action.substring(7));
            return;
        }
        if (action.startsWith("slider:")) {
            activeSlider = action.substring(7);
            applySlider(activeSlider, mx);
            return;
        }
        if (action.startsWith("sub:")) {
            toggleSub(action.substring(4));
            return;
        }
        if (action.startsWith("choice:")) {
            String[] parts = action.substring(7).split(":");
            if (parts.length == 2) {
                int idx;
                try { idx = Integer.parseInt(parts[1]); } catch (Exception e) { return; }
                applyChoice(parts[0], idx);
            }
            return;
        }
        if (action.startsWith("key:")) {
            capturing = action.substring(4);
            activeSlider = null;
            return;
        }
        if (action.startsWith("swatch:")) {
            String[] parts = action.substring(7).split(":");
            if (parts.length == 2) {
                int color;
                try { color = Integer.parseInt(parts[1]); } catch (Exception e) { return; }
                applyColor(parts[0], color);
            }
            return;
        }
        if ("grid".equals(action) && gridRectValid) {
            int gx = gridRect[0], gy = gridRect[1], cell = gridRect[4], gap = gridRect[5];
            int step = cell + gap;
            int lx = (int) Math.floor(mx) - gx;
            int ly = (int) Math.floor(my) - gy;
            if (lx >= 0 && ly >= 0) {
                int col = lx / step, row = ly / step;
                if (col < 11 && row < 11 && lx % step < cell && ly % step < cell) {
                    LagonModsClient.toggleCustomPixel(col, row);
                    LagonModsClient.saveConfig();
                }
            }
        }
    }

    protected boolean handleMouseDragged(double mx, double my, int button) {
        if (editMode && resizingId != null) {
            double factor = (resizeStartW + (mx - resizeStartMouseX)) / Math.max(1.0, (double) resizeStartW);
            float ns = (float) (resizeStartScale * factor);
            ns = Math.max(0.5f, Math.min(3.0f, ns));
            LagonModsClient.setModuleScale(resizingId, ns);
            return true;
        }
        if (editMode && draggingId != null) {
            LagonHud.ModuleBox box = null;
            for (LagonHud.ModuleBox b : LagonHud.editBoxes()) {
                if (b.id.equals(draggingId)) {
                    box = b;
                    break;
                }
            }
            int nx = (int) Math.round(mx) - dragOffX;
            int ny = (int) Math.round(my) - dragOffY;
            int maxX = box != null ? Math.max(0, this.width - box.w) : Math.max(0, this.width - 20);
            int maxY = box != null ? Math.max(0, this.height - box.h) : Math.max(0, this.height - 20);
            if (box != null) {
                // Magnetisch an Bildschirmrand/Mitte (6px) und sonst auf 4px-Raster einrasten
                int[] xs = { 0, Math.max(0, (this.width - box.w) / 2), maxX };
                int[] ys = { 0, Math.max(0, (this.height - box.h) / 2), maxY };
                boolean snapX = false, snapY = false;
                for (int s : xs) if (Math.abs(nx - s) <= 6) { nx = s; snapX = true; break; }
                for (int s : ys) if (Math.abs(ny - s) <= 6) { ny = s; snapY = true; break; }
                if (!snapX) nx = Math.round(nx / 4f) * 4;
                if (!snapY) ny = Math.round(ny / 4f) * 4;
            }
            nx = Math.max(0, Math.min(maxX, nx));
            ny = Math.max(0, Math.min(maxY, ny));
            LagonModsClient.setPos(draggingId, nx, ny);
            return true;
        }
        if (activeSlider != null) {
            applySlider(activeSlider, mx);
            return true;
        }
        return false;
    }

    protected boolean handleMouseReleased(int button) {
        if (editMode && resizingId != null && button == 1) {
            resizingId = null;
            LagonModsClient.saveConfig();
            return true;
        }
        if (editMode && draggingId != null && button == 1) {
            draggingId = null;
            LagonModsClient.saveConfig();
            return true;
        }
        if (activeSlider != null && button == 1) {
            activeSlider = null;
            LagonModsClient.saveConfig();
            return true;
        }
        return false;
    }

    protected boolean handleMouseScrolled(double mx, double my, double scrollY) {
        if (editMode) return true;
        if (sidebarRight > sidebarLeft && inside(mx, my, sidebarLeft, sidebarTop, sidebarRight - sidebarLeft, sidebarBottom - sidebarTop)) {
            float maxSide = Math.max(0f, sidebarContentHeight - ((sidebarBottom - sidebarTop) - 16));
            sidebarScroll = Math.max(0f, Math.min(maxSide, sidebarScroll - (float) scrollY * 26f));
            return true;
        }
        if (inside(mx, my, contentLeft, contentTop, contentRight - contentLeft, contentBottom - contentTop)) {
            int ch = contentBottom - contentTop;
            float max = Math.max(0f, contentHeight - ch);
            scroll = Math.max(0f, Math.min(max, scroll - (float) scrollY * 26f));
            return true;
        }
        return false;
    }

    private void applySlider(String id, double mouseX) {
        int[] r = sliderRects.get(id);
        if (r == null) return;
        double t = (mouseX - r[0]) / (double) Math.max(1, r[2]);
        t = Math.max(0.0, Math.min(1.0, t));
        float f = (float) t;
        switch (id) {
            case "zoomStrength": LagonModsClient.setZoomStrength(0.10f + 0.80f * f); break;
            case "fullbrightLevel": LagonModsClient.setFullbrightLevel((int) Math.round(15.0 * t)); break;
            case "hudScale": LagonModsClient.hudScale = 0.5f + 1.5f * f; break;
            case "hudBgOpacity": LagonModsClient.hudBgOpacity = f; break;
            case "crosshairSize": LagonModsClient.crosshairSize = 0.5f + 2.5f * f; break;
            case "attackIndicatorSize": LagonModsClient.attackIndicatorSize = 0.5f + 2.0f * f; break;
            case "fovScale": LagonModsClient.fovScale = 0.5f + 1.1f * f; break;
            case "hitboxPlayerThickness": LagonModsClient.hitboxPlayerThickness = 1.0f + 5.0f * f; break;
            case "hitboxEnemyThickness": LagonModsClient.hitboxEnemyThickness = 1.0f + 5.0f * f; break;
            case "hitboxFriendlyThickness": LagonModsClient.hitboxFriendlyThickness = 1.0f + 5.0f * f; break;
            case "hitboxProjectileThickness": LagonModsClient.hitboxProjectileThickness = 1.0f + 5.0f * f; break;
            case "hitboxItemThickness": LagonModsClient.hitboxItemThickness = 1.0f + 5.0f * f; break;
            case "visualStrength": LagonModsClient.visualStrength = f; break;
            default: break;
        }
    }

    private boolean isEnabled(String id) {
        switch (id) {
            case "keystrokes": return LagonModsClient.keystrokesEnabled;
            case "cps": return LagonModsClient.cpsEnabled;
            case "fps": return LagonModsClient.fpsEnabled;
            case "tps": return LagonModsClient.tpsEnabled;
            case "coords": return LagonModsClient.coordsEnabled;
            case "armor": return LagonModsClient.armorEnabled;
            case "inventory": return LagonModsClient.inventoryEnabled;
            case "sprint": return LagonModsClient.sprintEnabled;
            case "freelook": return LagonModsClient.freeLookEnabled;
            case "fpsboost": return LagonModsClient.fpsBoost;
            case "zoom": return LagonModsClient.zoomEnabled;
            case "fullbright": return LagonModsClient.fullbright;
            case "crosshair": return LagonModsClient.crosshairEnabled;
            case "attackindicator": return LagonModsClient.attackIndicatorEnabled;
            default: return reflectEnabled(id);
        }
    }

    private static boolean reflectEnabled(String id) {
        try {
            Field f = LagonModsClient.moduleEnabledField(id);
            return f != null && f.getBoolean(null);
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static void reflectToggle(String fieldName) {
        try {
            java.lang.reflect.Field f = LagonModsClient.class.getField(fieldName);
            f.setBoolean(null, !f.getBoolean(null));
        } catch (Throwable ignored) {
            // unbekanntes Modul
        }
    }

    private void toggleModule(String id) {
        LagonModsClient.toggleModule(id);
    }

    private void toggleSub(String id) {
        switch (id) {
            case "bgEnabled": LagonModsClient.hudBgEnabled = !LagonModsClient.hudBgEnabled; break;
            case "keystrokesShowMouse": LagonModsClient.keystrokesShowMouse = !LagonModsClient.keystrokesShowMouse; break;
            case "coordsShowDirection": LagonModsClient.coordsShowDirection = !LagonModsClient.coordsShowDirection; break;
            case "armorShowDurability": LagonModsClient.armorShowDurability = !LagonModsClient.armorShowDurability; break;
            case "inventoryShowEmpty": LagonModsClient.inventoryShowEmpty = !LagonModsClient.inventoryShowEmpty; break;
            case "armorShowNumbers": LagonModsClient.armorShowNumbers = !LagonModsClient.armorShowNumbers; break;
            case "armorShowProtection": LagonModsClient.armorShowProtection = !LagonModsClient.armorShowProtection; break;
            case "heartsShowHunger": LagonModsClient.heartsShowHunger = !LagonModsClient.heartsShowHunger; break;
            case "crosshairTargets": LagonModsClient.crosshairTargets = !LagonModsClient.crosshairTargets; break;
            case "freeLookThirdPerson": {
                boolean was = LagonModsClient.freeLookKeyDown;
                if (was) LagonModsClient.setFreeLookActive(Minecraft.getInstance(), false);
                LagonModsClient.freeLookThirdPerson = !LagonModsClient.freeLookThirdPerson;
                if (was && LagonModsClient.freeLookEnabled) LagonModsClient.setFreeLookActive(Minecraft.getInstance(), true);
                break;
            }
            default: break;
        }
        LagonModsClient.saveConfig();
    }

    private void applyChoice(String id, int idx) {
        switch (id) {
            case "keystrokesLayout": LagonModsClient.keystrokesFull = idx == 1; break;
            case "sprintMode":
                LagonModsClient.sprintMode = idx == 1 ? 1 : 0;
                LagonModsClient.sprintToggled = false;
                break;
            case "crosshairPreset": LagonModsClient.crosshairPreset = Math.max(0, Math.min(5, idx)); break;
            case "crosshairEnemyPreset": LagonModsClient.crosshairEnemyPreset = Math.max(0, Math.min(5, idx)); break;
            case "crosshairFriendlyPreset": LagonModsClient.crosshairFriendlyPreset = Math.max(0, Math.min(5, idx)); break;
            case "crosshairBlockPreset": LagonModsClient.crosshairBlockPreset = Math.max(0, Math.min(5, idx)); break;
            case "freeLookMode":
                if (LagonModsClient.freeLookMode != (idx == 1 ? 1 : 0)) {
                    LagonModsClient.setFreeLookActive(Minecraft.getInstance(), false);
                    LagonModsClient.freeLookMode = idx == 1 ? 1 : 0;
                }
                break;
            case "attackIndicatorStyle": LagonModsClient.attackIndicatorStyle = idx == 1 ? 1 : 0; break;
            case "heartsMax": LagonModsClient.heartsMaxHearts = idx == 1 ? 20 : 10; break;
            case "heartsMaxHunger": LagonModsClient.heartsMaxHunger = idx == 1 ? 20 : 10; break;
            default: break;
        }
        LagonModsClient.saveConfig();
    }

    private void applyColor(String id, int color) {
        int rgb = color & 0xFFFFFF;
        switch (id) {
            case "crosshairColor": LagonModsClient.crosshairColor = rgb; break;
            case "crosshairEnemyColor": LagonModsClient.crosshairEnemyColor = rgb; break;
            case "crosshairFriendlyColor": LagonModsClient.crosshairFriendlyColor = rgb; break;
            case "crosshairBlockColor": LagonModsClient.crosshairBlockColor = rgb; break;
            case "hitboxPlayerColor": LagonModsClient.hitboxPlayerColor = rgb; break;
            case "hitboxEnemyColor": LagonModsClient.hitboxEnemyColor = rgb; break;
            case "hitboxFriendlyColor": LagonModsClient.hitboxFriendlyColor = rgb; break;
            case "hitboxProjectileColor": LagonModsClient.hitboxProjectileColor = rgb; break;
            case "hitboxItemColor": LagonModsClient.hitboxItemColor = rgb; break;
            case "attackIndicatorColor": LagonModsClient.attackIndicatorColor = rgb; break;
            case "hudBgColor": LagonModsClient.hudBgColor = rgb; break;
            default: break;
        }
        LagonModsClient.saveConfig();
    }

    protected boolean handleKeyPressed(int key) {
        if (editMode) {
            if (key == LagonModsClient.KEY_ESCAPE || key == LagonModsClient.openKey) {
                editMode = false;
                draggingId = null;
                resizingId = null;
                LagonModsClient.saveConfig();
            }
            return true;
        }
        if (profileEditText != null) {
            if (key == LagonModsClient.KEY_ESCAPE) {
                profileEditText = null;
                return true;
            }
            if (key == 40) { // Enter
                if (profileEditText.isEmpty()) {
                    profileEditText = null;
                    return true;
                }
                if (LagonModsClient.renameProfile(profileEditText)) {
                    profileEditText = null;
                    LagonModsClient.applyProfileRuntime(Minecraft.getInstance());
                    LagonModsClient.saveConfig();
                } else {
                    notice = tr("profileInvalid");
                    noticeUntil = System.currentTimeMillis() + 2200L;
                }
                return true;
            }
            if (key == 42) {
                if (!profileEditText.isEmpty()) profileEditText = profileEditText.substring(0, profileEditText.length() - 1);
                return true;
            }
            boolean shift = LagonModsClient.isKeyDown(LagonModsClient.KEY_LSHIFT) || LagonModsClient.isKeyDown(LagonModsClient.KEY_RSHIFT);
            char pch = keyToSearchChar(key, shift);
            if (pch != 0 && profileEditText.length() < 20) profileEditText += pch;
            return true;
        }
        if (searchFocused) {
            if (key == LagonModsClient.KEY_ESCAPE) {
                searchFocused = false;
                return true;
            }
            if (key == 42) {
                if (!searchQuery.isEmpty()) searchQuery = searchQuery.substring(0, searchQuery.length() - 1);
                scroll = 0f;
                return true;
            }
            boolean shift = LagonModsClient.isKeyDown(LagonModsClient.KEY_LSHIFT) || LagonModsClient.isKeyDown(LagonModsClient.KEY_RSHIFT);
            char ch = keyToSearchChar(key, shift);
            if (ch != 0 && searchQuery.length() < 32) {
                searchQuery += ch;
                scroll = 0f;
                return true;
            }
            return true;
        }
        if (capturing != null) {
            if (key == LagonModsClient.KEY_ESCAPE) {
                capturing = null;
                return true;
            }
            String cap = capturing;
            if (cap.startsWith("modKey:")) {
                String mid = cap.substring(7);
                if (key == 42) {
                    LagonModsClient.setModuleKey(mid, 0);
                    capturing = null;
                    LagonModsClient.saveConfig();
                    return true;
                }
                if (!LagonModsClient.isUsableKey(key) || key == LagonModsClient.openKey) {
                    capturing = null;
                    notice = tr("noticeTaken");
                    noticeUntil = System.currentTimeMillis() + 2200L;
                    return true;
                }
                LagonModsClient.setModuleKey(mid, key);
                capturing = null;
                LagonModsClient.saveConfig();
                return true;
            }
            boolean conflict = false;
            if ("zoomKey".equals(cap)) {
                conflict = key == LagonModsClient.fullbrightKey || key == LagonModsClient.openKey || key == LagonModsClient.sprintKey || key == LagonModsClient.freeLookKey || key == LagonModsClient.toggleSneakKey;
            } else if ("fullbrightKey".equals(cap)) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.openKey || key == LagonModsClient.sprintKey || key == LagonModsClient.freeLookKey || key == LagonModsClient.toggleSneakKey;
            } else if ("openKey".equals(cap)) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.fullbrightKey || key == LagonModsClient.sprintKey || key == LagonModsClient.freeLookKey || key == LagonModsClient.toggleSneakKey;
            } else if ("sprintKey".equals(cap)) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.fullbrightKey || key == LagonModsClient.openKey || key == LagonModsClient.freeLookKey || key == LagonModsClient.toggleSneakKey;
            } else if ("freeLookKey".equals(cap)) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.fullbrightKey || key == LagonModsClient.openKey || key == LagonModsClient.sprintKey || key == LagonModsClient.toggleSneakKey;
            } else if ("toggleSneakKey".equals(cap)) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.fullbrightKey || key == LagonModsClient.openKey || key == LagonModsClient.sprintKey || key == LagonModsClient.freeLookKey;
            }
            if (conflict || !LagonModsClient.isUsableKey(key)) {
                capturing = null;
                notice = tr("noticeTaken");
                noticeUntil = System.currentTimeMillis() + 2200L;
                return true;
            }
            if ("zoomKey".equals(cap)) LagonModsClient.zoomKey = key;
            else if ("fullbrightKey".equals(cap)) LagonModsClient.fullbrightKey = key;
            else if ("openKey".equals(cap)) LagonModsClient.openKey = key;
            else if ("sprintKey".equals(cap)) {
                LagonModsClient.sprintKey = key;
                LagonModsClient.sprintToggled = false;
            } else if ("freeLookKey".equals(cap)) {
                LagonModsClient.freeLookKey = key;
                LagonModsClient.freeLookKeyDown = false;
                LagonModsClient.freeLookYaw = 0f;
                LagonModsClient.freeLookPitch = 0f;
            } else if ("toggleSneakKey".equals(cap)) {
                LagonModsClient.toggleSneakKey = key;
                LagonModsClient.sneakToggled = false;
            }
            capturing = null;
            LagonModsClient.saveConfig();
            return true;
        }
        if (key == LagonModsClient.KEY_ESCAPE) {
            if (selectedModule != null) {
                selectedModule = null;
                scroll = 0f;
                return true;
            }
            onClose();
            return true;
        }
        if (key == LagonModsClient.openKey) {
            onClose();
            return true;
        }
        return false;
    }

    private static char keyToSearchChar(int key, boolean shift) {
        if (key >= 4 && key <= 29) {
            char c = (char) ('a' + (key - 4));
            return shift ? Character.toUpperCase(c) : c;
        }
        if (key == 39) return '0';
        if (key >= 30 && key <= 38) return (char) ('1' + (key - 30));
        if (key == 44) return ' ';
        if (key == 45) return '-';
        if (key == 46) return '=';
        return 0;
    }

    // ================================================================ Texte

    private static String keyName(int key) {
        return LagonCompat.keyName(key);
    }



    private void refreshLanguage() {
        String raw = "en_us";
        try {
            Minecraft mc = this.minecraft;
            if (mc != null && mc.options != null && mc.options.languageCode != null) {
                raw = mc.options.languageCode;
            }
        } catch (Throwable ignored) {
            // Standardsprache
        }
        if (raw.equals(trRawCode)) return;
        trRawCode = raw;
        String code = raw.toLowerCase(Locale.ROOT);
        trLang = code;
        trDe = code.startsWith("de");
        trZh = code.startsWith("zh");
        trCache.clear();
        modTitleCache.clear();
        modDescCache.clear();
        modHayCache.clear();
        upperCache.clear();
        shapeOptions = null;
        wrapCacheKey = null;
        filteredQuery = null;
        LagonPerf.clearTextCaches();
    }

    private String tr(String key) {
        refreshLanguage();
        String v = trCache.get(key);
        if (v != null) return v;
        v = translate(key, trDe, trZh);
        trCache.put(key, v);
        return v;
    }

    private String translate(String key, boolean de, boolean zh) {
        switch (key) {
            case "closeHint": return de ? "Esc / Menü-Taste zum Schließen" : zh ? "Esc / 菜单键关闭" : "Esc / menu key to close";
            case "savedHint": return de ? "Wird automatisch gespeichert" : zh ? "自动保存" : "Saved automatically";
            case "noticeTaken": return de ? "Taste ist schon belegt" : zh ? "按键已被占用" : "Key already in use";
            case "pressKey": return de ? "Drücke Taste…" : zh ? "请按键…" : "Press a key…";
            case "on": return de ? "AN" : zh ? "开" : "ON";
            case "off": return de ? "AUS" : zh ? "关" : "OFF";
            case "catHud": return "HUD";
            case "catMovement": return de ? "Bewegung" : zh ? "移动" : "Movement";
            case "catCrosshair": return "Crosshair";
            case "catStyle": return de ? "Anpassung" : zh ? "外观" : "Customize";
            case "menuKey": return de ? "Menü-Taste" : zh ? "菜单按键" : "Menu key";

            // Module
            case "mod.keystrokes": return "Keystrokes";
            case "desc.keystrokes": return de ? "WASD, komplette Tastatur & Maus inkl. Seitentasten" : zh ? "WASD、完整键盘和鼠标（含侧键）" : "WASD, full keyboard & mouse incl. side buttons";
            case "mod.cps": return "CPS";
            case "desc.cps": return de ? "Klicks pro Sekunde (Links / Rechts)" : zh ? "每秒点击次数（左/右）" : "Clicks per second (left / right)";
            case "mod.fps": return "FPS";
            case "desc.fps": return de ? "Bildrate" : zh ? "帧率" : "Frames per second";
            case "mod.tps": return "TPS";
            case "desc.tps": return de ? "Server-Ticks pro Sekunde" : zh ? "服务器每秒刻数" : "Server ticks per second";
            case "mod.coords": return de ? "Koordinaten" : zh ? "坐标" : "Coordinates";
            case "desc.coords": return de ? "XYZ & Blickrichtung" : zh ? "XYZ 与朝向" : "XYZ & facing direction";
            case "mod.armor": return de ? "Rüstung" : zh ? "护甲" : "Armor";
            case "desc.armor": return de ? "Getragene Rüstung mit Haltbarkeit" : zh ? "已装备护甲与耐久度" : "Worn armor with durability";
            case "mod.inventory": return de ? "Inventar" : zh ? "物品栏" : "Inventory";
            case "desc.inventory": return de ? "Alle Slots, Items & Anzahl oben links" : zh ? "所有槽位、物品与左上角数量" : "All slots, items & stack count top-left";
            case "mod.sprint": return "Toggle Sprint";
            case "desc.sprint": return de ? "Sprint per Taste oder immer (Always Sprint)" : zh ? "按键或始终疾跑（Always Sprint）" : "Sprint by key or always (Always Sprint)";
            case "mod.fpsboost": return "FPS Boost";
            case "desc.fpsboost": return de ? "Partikel, Schatten, Wolken & Biome-Blend reduzieren" : zh ? "减少粒子、阴影、云和生物群系过渡" : "Reduce particles, shadows, clouds & biome blend";
            case "mod.freelook": return "Free Look";
            case "desc.freelook": return de ? "Kamera frei umsehen (Toggle/Halten, optional 3rd Person)" : zh ? "自由转动视角（切换/按住，可选第三人称）" : "Look around freely (toggle/hold, optional third person)";
            case "mod.zoom": return "Zoom";
            case "desc.zoom": return de ? "Halten zoomt heran" : zh ? "按住以缩放视野" : "Hold to zoom in";
            case "mod.fullbright": return "Fullbright";
            case "desc.fullbright": return de ? "Macht die Welt hell" : zh ? "照亮世界" : "Lights up the world";
            case "mod.crosshair": return "Custom Crosshair";
            case "desc.crosshair": return de ? "Form & Farbe pro Ziel (Normal/Gegner/Freund/Block) + eigenes malen" : zh ? "每个目标自定义形状与颜色 + 手绘" : "Shape & color per target (normal/enemy/friendly/block) + custom paint";
            case "mod.attackindicator": return "Attack Indicator";
            case "desc.attackindicator": return de ? "Eigener Angriffs-Indikator (Ring oder Balken)" : zh ? "自定义攻击指示器（圆环或条）" : "Custom attack indicator (ring or bar)";
            case "mod.background": return de ? "Hintergrund" : zh ? "背景" : "Background";
            case "desc.background": return de ? "Farbe & Deckkraft für alle HUD-Module" : zh ? "所有 HUD 模块的颜色与不透明度" : "Color & opacity for all HUD modules";
            case "mod.hudscale": return de ? "HUD-Größe" : zh ? "HUD 大小" : "HUD Size";
            case "desc.hudscale": return de ? "Globale Größe aller Lagon-HUD-Module" : zh ? "所有 Lagon HUD 模块的全局大小" : "Global size of all Lagon HUD modules";
            case "mod.menukey": return de ? "Menü-Taste" : zh ? "菜单按键" : "Menu Key";
            case "desc.menukey": return de ? "Öffnet dieses Menü im Spiel" : zh ? "在游戏中打开此菜单" : "Opens this menu in game";

            // Einstellungen
            case "layout": return "Layout";
            case "layoutWasd": return "WASD";
            case "layoutFull": return de ? "Vollständig" : zh ? "完整" : "Full";
            case "showMouse": return de ? "Maus-Buttons (inkl. Seitentasten)" : zh ? "鼠标按键（含侧键）" : "Mouse buttons (incl. side buttons)";
            case "showDirection": return de ? "Blickrichtung anzeigen" : zh ? "显示朝向" : "Show facing direction";
            case "showDurability": return de ? "Haltbarkeit in % anzeigen" : zh ? "显示耐久度 %" : "Show durability in %";
            case "showEmpty": return de ? "Leere Slots anzeigen" : zh ? "显示空槽位" : "Show empty slots";
            case "sprintMode": return de ? "Modus" : zh ? "模式" : "Mode";
            case "sprintToggle": return "Toggle";
            case "sprintAlways": return "Always Sprint";
            case "sprintKey": return de ? "Sprint-Taste (Toggle)" : zh ? "疾跑键（切换）" : "Sprint key (toggle)";
            case "key": return de ? "Taste" : zh ? "按键" : "Key";
            case "strength": return de ? "Stärke" : zh ? "强度" : "Strength";
            case "brightness": return de ? "Helligkeit" : zh ? "亮度" : "Brightness";
            case "preset": return "Preset";
            case "presetPlus": return "Plus";
            case "presetDot": return de ? "Punkt" : zh ? "点" : "Dot";
            case "presetCircle": return de ? "Kreis" : zh ? "圆" : "Circle";
            case "presetX": return "X";
            case "presetSquare": return de ? "Quadrat" : zh ? "方形" : "Square";
            case "presetCustom": return "Custom";
            case "size": return de ? "Größe" : zh ? "大小" : "Size";
            case "color": return de ? "Farbe" : zh ? "颜色" : "Color";
            case "gridTitle": return de ? "Eigenes Crosshair (Pixel anklicken)" : zh ? "自定义准星（点击像素）" : "Custom crosshair (click pixels)";
            case "gridHint": return de ? "Klicke auf Pixel, um dein Crosshair zu malen" : zh ? "点击像素绘制你的准星" : "Click pixels to paint your crosshair";
            case "attackStyle": return de ? "Stil" : zh ? "样式" : "Style";
            case "attackRing": return de ? "Ring" : zh ? "圆环" : "Ring";
            case "attackBar": return de ? "Balken" : zh ? "条" : "Bar";
            case "bgColor": return de ? "Hintergrundfarbe" : zh ? "背景颜色" : "Background color";
            case "bgOpacity": return de ? "Deckkraft" : zh ? "不透明度" : "Opacity";
            case "mod.hudlayout": return de ? "HUD anordnen" : zh ? "排列 HUD" : "Arrange HUD";
            case "desc.hudlayout": return de ? "Verschieben & an der Ecke größer/kleiner ziehen" : zh ? "拖动移动，拖角缩放" : "Move & drag corner to resize";
            case "arrange": return de ? "Anordnen" : zh ? "排列" : "Arrange";
            case "resetPos": return de ? "Zurücksetzen" : zh ? "重置" : "Reset";
            case "editHint": return de ? "Ziehen = verschieben (4px-Raster) · Ecke = Größe · Esc = fertig" : zh ? "拖动移动（4px 网格）· 拖角缩放 · Esc 完成" : "Drag = move (4px grid) · corner = resize · Esc = done";
            case "done": return de ? "Fertig" : zh ? "完成" : "Done";
            case "targetColors": return de ? "Ziel-Farben (Gegner/Freund/Block)" : zh ? "目标颜色（敌人/友好/方块）" : "Target colors (enemy/friendly/block)";
            case "sneakKey": return de ? "Sneak-Taste" : zh ? "潜行键" : "Sneak key";
            case "mod.ping": return "Ping";
            case "desc.ping": return de ? "Zeigt deinen Ping in ms" : zh ? "显示延迟 (ms)" : "Shows your ping in ms";
            case "mod.clock": return de ? "Uhrzeit" : zh ? "时间" : "Clock";
            case "desc.clock": return de ? "Echte Uhrzeit (HH:MM:SS)" : zh ? "真实时间 (HH:MM:SS)" : "Real time (HH:MM:SS)";
            case "mod.gameTime": return de ? "Minecraft-Zeit" : zh ? "游戏时间" : "Minecraft Time";
            case "desc.gameTime": return de ? "Tag und Tageszeit im Spiel" : zh ? "游戏中的天数与时间" : "In-game day and time";
            case "mod.session": return "Session";
            case "desc.session": return de ? "Spielzeit seit dem Start" : zh ? "启动后的游戏时长" : "Time since game start";
            case "mod.memory": return "RAM";
            case "desc.memory": return de ? "Belegter und maximaler Speicher" : zh ? "已用与最大内存" : "Used and max memory";
            case "mod.speed": return "Speed";
            case "desc.speed": return de ? "Bewegungsgeschwindigkeit in m/s" : zh ? "移动速度 (m/s)" : "Movement speed in m/s";
            case "mod.players": return de ? "Spieler" : zh ? "玩家" : "Players";
            case "desc.players": return de ? "Spieler auf dem Server" : zh ? "服务器上的玩家" : "Players on the server";
            case "mod.biome": return de ? "Biom" : zh ? "生物群系" : "Biome";
            case "desc.biome": return de ? "Aktuelles Biom" : zh ? "当前生物群系" : "Current biome";
            case "mod.compass": return de ? "Kompass" : zh ? "指南针" : "Compass";
            case "desc.compass": return de ? "Blickrichtung + Gradzahl" : zh ? "朝向与角度" : "Facing direction + degrees";
            case "mod.nether": return de ? "Nether-Koordinaten" : zh ? "下界坐标" : "Nether Coords";
            case "desc.nether": return de ? "XYZ: im Nether Oberwelt-Koordinaten, sonst Nether-Koordinaten" : zh ? "XYZ：下界显示主世界坐标，否则显示下界坐标" : "XYZ: overworld coords in the Nether, otherwise Nether coords";
            case "mod.totems": return "Totems";
            case "desc.totems": return de ? "Anzahl Totems im Inventar" : zh ? "物品栏中的图腾数量" : "Totem count in inventory";
            case "mod.reach": return "Reach";
            case "desc.reach": return de ? "Entfernung zum Ziel" : zh ? "到目标的距离" : "Distance to target";
            case "mod.health": return de ? "Leben & Hunger" : zh ? "生命与饥饿" : "Health & Food";
            case "desc.health": return de ? "HP und Hungerwert" : zh ? "生命值和饥饿值" : "HP and hunger level";
            case "mod.xp": return "XP-Level";
            case "desc.xp": return de ? "Erfahrungsstufe und Fortschritt" : zh ? "经验等级与进度" : "Experience level and progress";
            case "mod.held": return de ? "Haltbarkeit" : zh ? "耐久度" : "Durability";
            case "desc.held": return de ? "Haltbarkeit der Hand-Items in %" : zh ? "手持物品耐久百分比" : "Durability of held items in %";
            case "mod.itemName": return de ? "Item-Name" : zh ? "物品名称" : "Item Name";
            case "desc.itemName": return de ? "Name des Items in der Hand" : zh ? "手持物品的名称" : "Name of the held item";
            case "mod.blockName": return "Lade";
            case "desc.blockName": return de ? "Block-Infos: Name, Koordinaten, Licht, Tool & Abbauzeit" : zh ? "方块信息：名称、坐标、光照、工具与破坏时间" : "Block info: name, coords, light, tool & break time";
            case "mod.watermark": return de ? "Wasserzeichen" : zh ? "水印" : "Watermark";
            case "desc.watermark": return de ? "Lagon-Wasserzeichen oben" : zh ? "顶部 Lagon 水印" : "Lagon watermark at top";
            case "mod.stopwatch": return de ? "Stoppuhr" : zh ? "秒表" : "Stopwatch";
            case "desc.stopwatch": return de ? "F9 Start/Stop · F10 Reset" : zh ? "F9 开始/停止 · F10 重置" : "F9 start/stop · F10 reset";
            case "mod.effects": return de ? "Effekte" : zh ? "状态效果" : "Effects";
            case "desc.effects": return de ? "Aktive Potion-Effekte mit Zeit" : zh ? "当前药水效果与时间" : "Active potion effects with time";
            case "mod.togglesneak": return "Toggle Sneak";
            case "desc.togglesneak": return de ? "Schleichen per Taste umschalten" : zh ? "按键切换潜行" : "Toggle sneaking with a key";
            case "mod.autoRespawn": return "Auto Respawn";
            case "desc.autoRespawn": return de ? "Todesbildschirm automatisch bestätigen" : zh ? "自动确认死亡界面" : "Automatically confirm death screen";
            case "mod.hitboxes": return "Hitboxes";
            case "desc.hitboxes": return de ? "Eigene Hitboxen mit Farbe & Dicke pro Kategorie" : zh ? "按类别自定义碰撞箱颜色与粗细" : "Custom hitboxes with color & thickness per category";
            case "mod.noHurtCam": return "No Hurt Cam";
            case "desc.noHurtCam": return de ? "Kamera-Wackeln bei Schaden aus" : zh ? "关闭受伤镜头抖动" : "Disable hurt camera tilt";
            case "mod.noViewBobbing": return "No View Bobbing";
            case "desc.noViewBobbing": return de ? "Geh-Wackeln der Kamera aus" : zh ? "关闭行走镜头晃动" : "Disable view bobbing";
            case "mod.noVignette": return "No Vignette";
            case "desc.noVignette": return de ? "Dunkle Ränder (Vignette) aus" : zh ? "关闭暗角" : "Disable vignette";
            case "mod.noPortal": return "No Portal Overlay";
            case "desc.noPortal": return de ? "Nether-Portal-Overlay aus" : zh ? "关闭传送门特效" : "Disable portal overlay";
            case "mod.noNausea": return "No Nausea";
            case "desc.noNausea": return de ? "Verwirrungs-Overlay aus" : zh ? "关闭反胃特效" : "Disable nausea overlay";
            case "mod.noFire": return "No Fire Overlay";
            case "desc.noFire": return de ? "Feuer-Overlay aus" : zh ? "关闭火焰遮罩" : "Disable fire overlay";
            case "mod.noPowder": return "No Powder Snow";
            case "desc.noPowder": return de ? "Pulverschnee-Overlay aus" : zh ? "关闭细雪遮罩" : "Disable powder snow overlay";
            case "mod.frameTime": return "Frame Time";
            case "desc.frameTime": return de ? "Millisekunden pro Frame" : zh ? "每帧耗时 (毫秒)" : "Milliseconds per frame";
            case "mod.saturation": return de ? "Sättigung" : zh ? "饱和度" : "Saturation";
            case "desc.saturation": return de ? "Hunger-Sättigung" : zh ? "饥饿饱和度" : "Food saturation";
            case "mod.armorPoints": return de ? "Rüstungspunkte" : zh ? "护甲值" : "Armor Points";
            case "desc.armorPoints": return de ? "Rüstungswert als Zahl" : zh ? "以数字显示护甲值" : "Numeric armor value";
            case "mod.chunk": return "Chunk";
            case "desc.chunk": return de ? "Aktuelle Chunk-Koordinaten" : zh ? "当前区块坐标" : "Current chunk coordinates";
            case "mod.rotation": return de ? "Rotation" : zh ? "视角" : "Rotation";
            case "desc.rotation": return de ? "Yaw und Pitch in Grad" : zh ? "偏航与俯仰角度" : "Yaw and pitch in degrees";
            case "mod.weather": return de ? "Wetter" : zh ? "天气" : "Weather";
            case "desc.weather": return de ? "Klar, Regen oder Gewitter" : zh ? "晴天、下雨或雷暴" : "Clear, rain or thunder";
            case "mod.difficulty": return de ? "Schwierigkeit" : zh ? "难度" : "Difficulty";
            case "desc.difficulty": return de ? "Schwierigkeitsstufe der Welt" : zh ? "世界难度" : "World difficulty";
            case "mod.server": return de ? "Server" : zh ? "服务器" : "Server";
            case "desc.server": return de ? "Singleplayer oder Servername" : zh ? "单人游戏或服务器名称" : "Singleplayer or server name";
            case "mod.overworld": return de ? "Oberwelt-Koordinaten" : zh ? "主世界坐标" : "Overworld Coords";
            case "desc.overworld": return de ? "X/Z mal 8 für die Oberwelt" : zh ? "X/Z 乘以 8 换算主世界" : "X/Z multiplied by 8 for the Overworld";
            case "mod.arrows": return de ? "Pfeile" : zh ? "箭矢" : "Arrows";
            case "desc.arrows": return de ? "Anzahl Pfeile im Inventar" : zh ? "物品栏中的箭矢数量" : "Arrow count in inventory";
            case "mod.pearls": return "Ender Pearls";
            case "desc.pearls": return de ? "Anzahl Ender Pearls" : zh ? "末影珍珠数量" : "Ender pearl count";
            case "mod.gapples": return "Golden Apples";
            case "desc.gapples": return de ? "Anzahl Goldene Äpfel" : zh ? "金苹果数量" : "Golden apple count";
            case "mod.crystals": return "End Crystals";
            case "desc.crystals": return de ? "Anzahl Endkristalle" : zh ? "末影水晶数量" : "End crystal count";
            case "mod.xpbottles": return de ? "XP-Flaschen" : zh ? "经验瓶" : "XP Bottles";
            case "desc.xpbottles": return de ? "Anzahl Erfahrungsflaschen" : zh ? "经验瓶数量" : "XP bottle count";
            case "mod.moveState": return de ? "Bewegung" : zh ? "移动状态" : "Movement";
            case "desc.moveState": return de ? "Sprinten, Schleichen, Schwimmen…" : zh ? "疾跑、潜行、游泳…" : "Sprinting, sneaking, swimming…";
            case "mod.air": return de ? "Luft" : zh ? "氧气" : "Air";
            case "desc.air": return de ? "Luftvorrat unter Wasser" : zh ? "水下氧气值" : "Air supply underwater";
            case "mod.date": return de ? "Datum" : zh ? "日期" : "Date";
            case "desc.date": return de ? "Heutiges Datum" : zh ? "今天的日期" : "Today's date";
            case "mod.fallDist": return de ? "Fallhöhe" : zh ? "下落高度" : "Fall Distance";
            case "desc.fallDist": return de ? "Aktuelle Fallhöhe in Blöcken" : zh ? "当前下落高度（方块）" : "Current fall distance in blocks";
            case "mod.noPumpkin": return "No Pumpkin Overlay";
            case "desc.noPumpkin": return de ? "Kürbis-Overlay aus" : zh ? "关闭南瓜遮罩" : "Disable pumpkin overlay";
            case "mod.noSpyglass": return "No Spyglass Overlay";
            case "desc.noSpyglass": return de ? "Fernrohr-Overlay aus" : zh ? "关闭望远镜遮罩" : "Disable spyglass overlay";
            case "mod.noEffectIcons": return "No Effect Icons";
            case "desc.noEffectIcons": return de ? "Vanilla-Effekt-Icons ausblenden" : zh ? "隐藏原版状态图标" : "Hide vanilla effect icons";
            case "mod.hideHand": return de ? "Hand ausblenden" : zh ? "隐藏手部" : "Hide Hand";
            case "desc.hideHand": return de ? "Erste-Person-Hand ausblenden" : zh ? "隐藏第一人称手部" : "Hide first-person hand";
            case "mod.noDarkness": return "No Darkness";
            case "desc.noDarkness": return de ? "Dunkelheitseffekt (Warden) aus" : zh ? "关闭黑暗效果" : "Disable darkness effect";
            case "mod.autoJump": return "Auto Jump";
            case "desc.autoJump": return de ? "Vanilla Auto-Jump an/aus" : zh ? "开关原版自动跳跃" : "Toggle vanilla auto-jump";
            case "mod.noAttackIndicator": return "No Attack Indicator";
            case "desc.noAttackIndicator": return de ? "Vanilla-Angriffsindikator aus" : zh ? "关闭原版攻击指示器" : "Hide vanilla attack indicator";
            case "fovLabel": return de ? "FOV (ersetzt Vanilla)" : zh ? "视野（替换原版）" : "FOV (overrides vanilla)";
            case "mod.absorption": return de ? "Absorption" : zh ? "伤害吸收" : "Absorption";
            case "desc.absorption": return de ? "Absorptions-Herzen als Zahl" : zh ? "伤害吸收值" : "Absorption amount";
            case "mod.lagonInfo": return "Lagon Info";
            case "desc.lagonInfo": return de ? "Lagon-Mods-Version" : zh ? "Lagon 模组版本" : "Lagon Mods version";
            case "mod.sprintStatus": return de ? "Sprint-Status" : zh ? "疾跑状态" : "Sprint Status";
            case "desc.sprintStatus": return de ? "Toggle-/Always-Sprint-Status" : zh ? "切换/始终疾跑状态" : "Toggle / Always Sprint status";
            case "mod.offhand": return de ? "Nebenhand" : zh ? "副手" : "Offhand";
            case "desc.offhand": return de ? "Item in der Nebenhand" : zh ? "副手物品" : "Item in offhand";
            case "mod.cooldown": return de ? "Angriffs-Cooldown" : zh ? "攻击冷却" : "Attack Cooldown";
            case "desc.cooldown": return de ? "Angriffsstärke in Prozent" : zh ? "攻击强度百分比" : "Attack strength percentage";
            case "mod.fov": return de ? "FOV-Changer" : zh ? "视野调节" : "FOV Changer";
            case "desc.fov": return de ? "Ersetzt die Vanilla-FOV (30–120°) – kein doppeltes Hochskalieren" : zh ? "替换原版视野（30–120°）– 不会重复放大" : "Replaces vanilla FOV (30–120°) – no double scaling";
            case "mod.noFog": return "No Fog";
            case "desc.noFog": return de ? "Nebel komplett aus" : zh ? "关闭雾气" : "Disable fog";
            case "mod.noGlint": return "No Glint";
            case "desc.noGlint": return de ? "Verzauberungs-Glanz aus" : zh ? "关闭附魔光效" : "Disable enchantment glint";
            case "mod.autoWalk": return "Auto Walk";
            case "desc.autoWalk": return de ? "Automatisch vorwärts laufen (F7)" : zh ? "自动向前走 (F7)" : "Walk forward automatically (F7)";
            case "mod.hideHotbar": return de ? "Hotbar ausblenden" : zh ? "隐藏快捷栏" : "Hide Hotbar";
            case "desc.hideHotbar": return de ? "Vanilla-Hotbar ausblenden" : zh ? "隐藏原版快捷栏" : "Hide the vanilla hotbar";
            case "showNumbers": return de ? "Haltbarkeit als Zahl (24/32)" : zh ? "数字耐久 (24/32)" : "Durability as number (24/32)";
            case "showProtection": return de ? "Schutz in % anzeigen" : zh ? "显示防护百分比" : "Show protection in %";
            case "mod.itemCounter": return "Item Counter";
            case "desc.itemCounter": return de ? "Beliebige Items zählen (Hand-Item im Menü hinzufügen)" : zh ? "统计任意物品（在菜单中添加手持物品）" : "Count any items (add held item in menu)";
            case "addHeldItem": return de ? "Hand-Item hinzufügen" : zh ? "添加手持物品" : "Add held item";
            case "removeItem": return de ? "Entfernen" : zh ? "移除" : "Remove";
            case "mod.hearts": return de ? "Herzen & Hunger" : zh ? "生命与饥饿" : "Hearts & Hunger";
            case "desc.hearts": return de ? "Zahlen links neben Herzen & rechts neben Hunger" : zh ? "左侧生命数字，右侧饥饿数字" : "Numbers left of hearts & right of hunger";
            case "heartsMaxLabel": return de ? "Volle Herzen" : zh ? "最大生命" : "Full hearts";
            case "hearts10": return "10"; case "hearts20": return "20";
            case "heartsShowHunger": return de ? "Hunger anzeigen" : zh ? "显示饥饿值" : "Show hunger";
            case "hungerMaxLabel": return de ? "Voller Hunger" : zh ? "最大饥饿" : "Full hunger";
            case "hunger10": return "10"; case "hunger20": return "20";
            case "strengthLabel": return de ? "Stärke (100 % = aus)" : zh ? "强度（100% = 关闭）" : "Strength (100% = off)";
            case "searchPlaceholder": return de ? "Mods durchsuchen…" : zh ? "搜索模组…" : "Search mods…";
            case "noResults": return de ? "Keine Mods gefunden" : zh ? "未找到模组" : "No mods found";
            case "back": return de ? "Zurück" : zh ? "返回" : "Back";
            case "keybind": return "Keybind";
            case "settings": return de ? "Einstellungen" : zh ? "设置" : "Settings";
            case "profiles": return "Profiles";
            case "profileNew": return de ? "Neu" : zh ? "新建" : "New";
            case "profileRename": return de ? "Umbenennen" : zh ? "重命名" : "Rename";
            case "profileDelete": return de ? "Löschen" : zh ? "删除" : "Delete";
            case "profileEditHint": return de ? "Enter = speichern · Esc = abbrechen" : zh ? "Enter 保存 · Esc 取消" : "Enter = save · Esc = cancel";
            case "profileInvalid": return de ? "Name bereits vergeben / ungültig" : zh ? "名称无效或已存在" : "Name already used / invalid";
            case "hudQuick": return de ? "HUD & Hintergrund" : zh ? "HUD 与背景" : "HUD & Background";
            case "bgEnabledLabel": return de ? "Hintergrund anzeigen" : zh ? "显示背景" : "Show background";
            case "hudSizeGlobal": return de ? "HUD-Größe (global)" : zh ? "HUD 大小（全局）" : "HUD size (global)";
            case "sidebarTip": return de ? "Mod antippen → Einstellungen erscheinen links." : zh ? "点击模组 → 设置显示在左侧。" : "Click a mod → its settings appear on the left.";
            case "mode": return de ? "Modus" : zh ? "模式" : "Mode";
            case "modeToggle": return "Toggle";
            case "modeHold": return de ? "Halten" : zh ? "按住" : "Hold";
            case "autoThirdPerson": return de ? "Automatisch 3rd Person" : zh ? "自动第三人称" : "Auto third person";
            case "chEnemyShape": return de ? "Gegner-Form" : zh ? "敌人形状" : "Enemy shape";
            case "chFriendlyShape": return de ? "Freund-Form" : zh ? "友好形状" : "Friendly shape";
            case "chBlockShape": return de ? "Block-Form" : zh ? "方块形状" : "Block shape";
            case "keyNone": return de ? "Keine" : zh ? "无" : "None";
            case "thickness": return de ? "Dicke" : zh ? "粗细" : "Thickness";
            case "hbPlayer": return de ? "Spieler" : zh ? "玩家" : "Players";
            case "hbEnemy": return de ? "Gegner" : zh ? "敌人" : "Enemies";
            case "hbFriendly": return de ? "Freundlich" : zh ? "友好" : "Friendly";
            case "hbProjectile": return de ? "Projektile" : zh ? "投射物" : "Projectiles";
            case "hbItem": return de ? "Items / Sonstiges" : zh ? "物品/其他" : "Items / Other";
            case "chEnemy": return de ? "Gegner-Farbe" : zh ? "敌人颜色" : "Enemy color";
            case "chFriendly": return de ? "Freund-Farbe" : zh ? "友好颜色" : "Friendly color";
            case "chBlock": return de ? "Block-Farbe" : zh ? "方块颜色" : "Block color";
            default: return key;
        }
    }
}
