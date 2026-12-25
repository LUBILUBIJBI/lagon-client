package lagon.mods;

import java.util.Locale;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.network.chat.Component;

/**
 * Lagon ClickGUI – im Spiel mit Rechts-Shift (einstellbar) erreichbar.
 * Alle Lagon-Mods (Zoom, Fullbright) werden hier eingestellt und automatisch
 * in config/lagon-mods.properties im Spielordner gespeichert.
 */
public class LagonClickGui extends Screen {
    private static final int GOLD = 0xFFFFC83D;
    private static final int GOLD_SOFT = 0xFFB8862B;
    private static final int RED = 0xFFFF3B30;
    private static final int RED_SOFT = 0xFFFF6B5A;
    private static final int TEXT = 0xFFF5EFE6;
    private static final int MUTED = 0xFFB8A7A0;

    private static final int CAP_NONE = 0;
    private static final int CAP_ZOOM = 1;
    private static final int CAP_FB = 2;
    private static final int CAP_MENU = 3;

    private static final int SLIDER_NONE = 0;
    private static final int SLIDER_ZOOM = 1;
    private static final int SLIDER_FB = 2;

    private int capturing = CAP_NONE;
    private int activeSlider = SLIDER_NONE;
    private String notice = null;
    private long noticeUntil = 0L;

    public LagonClickGui() {
        super(Component.literal("Lagon Mods"));
    }

    /** Das Spiel läuft weiter, das Menü ist ein Overlay wie bei Lunar Client. */
    @Override
    public boolean isPauseScreen() {
        return false;
    }

    @Override
    public void onClose() {
        capturing = CAP_NONE;
        activeSlider = SLIDER_NONE;
        LagonModsClient.zoomKeyDown = false;
        LagonModsClient.saveConfig();
        super.onClose();
    }

    // ------------------------------------------------------------------ Layout

    private static final class Layout {
        int panelX, panelY, panelW, panelH;
        int pad;
        int lineY;
        int cardX, cardY0, cardW, cardH, gap;
        int[] cardY = new int[2];
        int[] ctrlY = new int[2];
        int[] toggleX = new int[2];
        int[] toggleY = new int[2];
        int[] keyX = new int[2];
        int[] keyY = new int[2];
        int[] keyW = new int[2];
        int[] sliderLabelX = new int[2];
        int[] trackX = new int[2];
        int[] trackW = new int[2];
        int menuBoxX, menuBoxY, menuBoxW, menuBoxH;
        int menuLabelX, menuLabelY;
    }

    private Layout layout() {
        Layout l = new Layout();
        l.panelW = Math.max(200, Math.min(560, this.width - 12));
        l.panelH = Math.max(180, Math.min(264, this.height - 12));
        l.panelX = (this.width - l.panelW) / 2;
        l.panelY = (this.height - l.panelH) / 2;
        l.pad = 12;
        l.lineY = l.panelY + 34;
        int cardsTop = l.panelY + 42;
        int footerBoxY = l.panelY + l.panelH - 23;
        int cardsBottom = footerBoxY - 7;
        l.gap = 8;
        l.cardX = l.panelX + l.pad;
        l.cardW = l.panelW - l.pad * 2;
        l.cardY0 = cardsTop;
        l.cardH = Math.max(56, (cardsBottom - cardsTop - l.gap) / 2);

        int labelW = Math.max(
            font.width(tr("zoomStrength") + " 100%"),
            font.width(tr("brightness") + " 15/15")
        );

        for (int i = 0; i < 2; i++) {
            int cy = l.cardY0 + i * (l.cardH + l.gap);
            l.cardY[i] = cy;
            l.ctrlY[i] = cy + l.cardH - 28;
            l.toggleX[i] = l.cardX + l.cardW - 14 - 34;
            l.toggleY[i] = cy + 8;
            l.keyW[i] = Math.min(168, Math.max(118, Math.round(l.cardW * 0.40f)));
            l.keyX[i] = l.cardX + 14;
            l.keyY[i] = l.ctrlY[i];
            l.sliderLabelX[i] = l.keyX[i] + l.keyW[i] + 12;
            l.trackX[i] = l.sliderLabelX[i] + labelW + 8;
            l.trackW[i] = Math.max(16, l.cardX + l.cardW - 14 - l.trackX[i]);
        }

        String menuKeyText = keyName(LagonModsClient.openKey);
        l.menuBoxW = font.width(menuKeyText) + 14;
        l.menuBoxH = 16;
        l.menuBoxX = l.panelX + l.panelW - l.pad - l.menuBoxW;
        l.menuBoxY = footerBoxY;
        String menuLabel = tr("menuKey");
        l.menuLabelX = l.menuBoxX - 6 - font.width(menuLabel);
        l.menuLabelY = l.menuBoxY + 4;
        return l;
    }

    private static boolean inside(double mx, double my, int x, int y, int w, int h) {
        return mx >= x && mx < x + w && my >= y && my < y + h;
    }

    // --------------------------------------------------------------- Rendering

    @Override
    public void extractBackground(GuiGraphicsExtractor g) {
        g.fill(0, 0, this.width, this.height, 0x99000000);
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor g) {
        Layout l = layout();
        int mx = g.mouseX();
        int my = g.mouseY();

        // Glow + Rahmen + Panel
        fillRound(g, l.panelX - 5, l.panelY - 5, l.panelW + 10, l.panelH + 10, 14, 0x26FF3B30);
        fillRound(g, l.panelX - 2, l.panelY - 2, l.panelW + 4, l.panelH + 4, 10, 0x66FFC83D);
        fillRound(g, l.panelX, l.panelY, l.panelW, l.panelH, 8, 0xF7150708);
        // dezenter roter Schimmer oben
        g.fillGradient(l.panelX + 2, l.panelY + 2, l.panelX + l.panelW - 2, l.panelY + 70, 0x30FF3B30, 0x00FF3B30);

        // Kopfzeile
        int headerY = l.panelY + 12;
        shadowText(g, "LAGON", l.panelX + l.pad, headerY, GOLD);
        g.text(font, "MODS", l.panelX + l.pad + font.width("LAGON") + 4, headerY, RED);
        String hint = tr("closeHint");
        g.text(font, hint, l.panelX + l.panelW - l.pad - font.width(hint), headerY + 1, MUTED);
        g.fillGradient(l.panelX + l.pad, l.lineY, l.panelX + l.panelW - l.pad, l.lineY + 1, RED, GOLD);

        // Mods
        drawCard(g, l, 0, mx, my);
        drawCard(g, l, 1, mx, my);

        // Fußzeile
        int ftY = l.menuBoxY + 4;
        if (notice != null && System.currentTimeMillis() < noticeUntil) {
            g.text(font, notice, l.panelX + l.pad, ftY, RED_SOFT);
        } else {
            g.text(font, tr("savedHint"), l.panelX + l.pad, ftY, MUTED);
        }
        g.text(font, tr("menuKey"), l.menuLabelX, ftY, MUTED);
        boolean capMenu = capturing == CAP_MENU;
        boolean menuHover = inside(mx, my, l.menuBoxX, l.menuBoxY, l.menuBoxW, l.menuBoxH);
        int menuBorder = capMenu ? GOLD : (menuHover ? GOLD_SOFT : 0xFF55282A);
        fillRound(g, l.menuBoxX - 1, l.menuBoxY - 1, l.menuBoxW + 2, l.menuBoxH + 2, 5, menuBorder);
        fillRound(g, l.menuBoxX, l.menuBoxY, l.menuBoxW, l.menuBoxH, 4, capMenu ? 0xFF3A2410 : 0xFF281315);
        String menuText = capMenu ? tr("pressKey") : keyName(LagonModsClient.openKey);
        g.text(font, menuText, l.menuBoxX + 7, l.menuBoxY + 4, capMenu ? GOLD : TEXT);
    }

    private void drawCard(GuiGraphicsExtractor g, Layout l, int i, int mx, int my) {
        boolean zoom = i == 0;
        boolean enabled = zoom ? LagonModsClient.zoomEnabled : LagonModsClient.fullbright;
        int x = l.cardX, y = l.cardY[i], w = l.cardW, h = l.cardH;
        boolean hover = inside(mx, my, x, y, w, h);

        fillRound(g, x - 1, y - 1, w + 2, h + 2, 7, hover ? 0xAAFFC83D : 0xFF3B1D1F);
        fillRound(g, x, y, w, h, 6, 0xFF1D0E0F);
        fillRound(g, x + 1, y + 8, 2, Math.max(4, h - 16), 1, enabled ? (zoom ? GOLD : RED) : 0xFF4A3334);

        String name = tr(zoom ? "zoom" : "fullbright");
        shadowText(g, name, x + 14, y + 8, enabled ? TEXT : MUTED);
        g.text(font, tr(zoom ? "zoomDesc" : "fullbrightDesc"), x + 14, y + 20, MUTED);

        // Schalter
        int tx = l.toggleX[i], ty = l.toggleY[i];
        String onOff = tr(enabled ? "on" : "off");
        g.text(font, onOff, tx - 6 - font.width(onOff), ty + 3, enabled ? GOLD : MUTED);
        fillRound(g, tx, ty, 34, 14, 7, enabled ? GOLD : 0xFF3A2A2B);
        int knobX = enabled ? tx + 34 - 12 : tx + 2;
        fillRound(g, knobX, ty + 2, 10, 10, 5, enabled ? 0xFF1A0B0B : 0xFFD6C4BC);

        // Tastenbelegung
        int kx = l.keyX[i], ky = l.keyY[i], kw = l.keyW[i];
        boolean cap = (zoom && capturing == CAP_ZOOM) || (!zoom && capturing == CAP_FB);
        boolean keyHover = inside(mx, my, kx, ky, kw, 16);
        fillRound(g, kx - 1, ky - 1, kw + 2, 18, 5, cap ? GOLD : (keyHover ? GOLD_SOFT : 0xFF55282A));
        fillRound(g, kx, ky, kw, 16, 4, cap ? 0xFF3A2410 : 0xFF281315);
        String keyText = cap ? tr("pressKey") : tr("key") + ": " + keyName(zoom ? LagonModsClient.zoomKey : LagonModsClient.fullbrightKey);
        g.text(font, keyText, kx + 8, ky + 4, cap ? GOLD : TEXT);

        // Schieberegler
        String label = zoom
            ? tr("zoomStrength") + " " + Math.round(LagonModsClient.zoomStrength * 100f) + "%"
            : tr("brightness") + " " + LagonModsClient.fullbrightLevel + "/15";
        g.text(font, label, l.sliderLabelX[i], l.ctrlY[i] + 4, TEXT);

        double t = zoom
            ? (LagonModsClient.zoomStrength - 0.10f) / 0.80f
            : LagonModsClient.fullbrightLevel / 15.0;
        t = Math.max(0.0, Math.min(1.0, t));
        int trackY = l.ctrlY[i] + 6;
        int trackX = l.trackX[i], trackW = l.trackW[i];
        fillRound(g, trackX, trackY, trackW, 4, 2, 0xFF3B2325);
        int filled = Math.max(4, (int)Math.round(trackW * t));
        fillRound(g, trackX, trackY, Math.min(trackW, filled), 4, 2, zoom ? GOLD : RED_SOFT);
        boolean active = (zoom && activeSlider == SLIDER_ZOOM) || (!zoom && activeSlider == SLIDER_FB);
        int knob = trackX + (int)Math.round((trackW - 4) * t);
        fillRound(g, knob, l.ctrlY[i] + 1, 7, 14, 3, active ? 0xFFFFF4DA : 0xFFE6D5C8);
    }

    private void fillRound(GuiGraphicsExtractor g, int x, int y, int w, int h, int radius, int color) {
        if (w <= 0 || h <= 0) return;
        int r = Math.max(0, Math.min(radius, Math.min(w / 2, h / 2)));
        if (r == 0) {
            g.fill(x, y, x + w, y + h, color);
            return;
        }
        for (int row = 0; row < r; row++) {
            double dy = r - row - 0.5;
            int inset = (int)Math.round(r - Math.sqrt(Math.max(0.0, r * r - dy * dy)));
            g.fill(x + inset, y + row, x + w - inset, y + row + 1, color);
            g.fill(x + inset, y + h - row - 1, x + w - inset, y + h - row, color);
        }
        g.fill(x, y + r, x + w, y + h - r, color);
    }

    private void shadowText(GuiGraphicsExtractor g, String text, int x, int y, int color) {
        g.text(font, text, x + 1, y + 1, 0x99000000);
        g.text(font, text, x, y, color);
    }

    // ------------------------------------------------------------------- Input

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        if (!event.isLeftMouse()) return super.mouseClicked(event, doubleClick);
        if (capturing != CAP_NONE) return true;
        Layout l = layout();
        double mx = event.x();
        double my = event.y();

        if (!inside(mx, my, l.panelX, l.panelY, l.panelW, l.panelH)) {
            onClose();
            return true;
        }
        if (inside(mx, my, l.menuBoxX - 12, l.menuBoxY - 3, l.menuBoxW + 14, l.menuBoxH + 6)) {
            capturing = CAP_MENU;
            activeSlider = SLIDER_NONE;
            return true;
        }
        for (int i = 0; i < 2; i++) {
            if (inside(mx, my, l.toggleX[i] - 56, l.toggleY[i] - 5, 96, 24)) {
                if (i == 0) {
                    LagonModsClient.zoomEnabled = !LagonModsClient.zoomEnabled;
                    if (!LagonModsClient.zoomEnabled) LagonModsClient.zoomKeyDown = false;
                } else {
                    LagonModsClient.fullbright = !LagonModsClient.fullbright;
                }
                LagonModsClient.saveConfig();
                return true;
            }
            if (inside(mx, my, l.keyX[i] - 1, l.keyY[i] - 1, l.keyW[i] + 2, 18)) {
                capturing = i == 0 ? CAP_ZOOM : CAP_FB;
                activeSlider = SLIDER_NONE;
                return true;
            }
            if (inside(mx, my, l.trackX[i] - 5, l.ctrlY[i] - 2, l.trackW[i] + 10, 20)) {
                activeSlider = i == 0 ? SLIDER_ZOOM : SLIDER_FB;
                applySlider(mx, l);
                return true;
            }
        }
        return true;
    }

    @Override
    public boolean mouseDragged(MouseButtonEvent event, double dragX, double dragY) {
        if (activeSlider != SLIDER_NONE) {
            applySlider(event.x(), layout());
            return true;
        }
        return super.mouseDragged(event, dragX, dragY);
    }

    @Override
    public boolean mouseReleased(MouseButtonEvent event) {
        if (activeSlider != SLIDER_NONE && event.isLeftMouse()) {
            activeSlider = SLIDER_NONE;
            LagonModsClient.saveConfig();
            return true;
        }
        return super.mouseReleased(event);
    }

    private void applySlider(double mouseX, Layout l) {
        int i = activeSlider == SLIDER_ZOOM ? 0 : 1;
        double t = (mouseX - l.trackX[i]) / (double)Math.max(1, l.trackW[i]);
        t = Math.max(0.0, Math.min(1.0, t));
        if (activeSlider == SLIDER_ZOOM) {
            LagonModsClient.setZoomStrength(0.10f + 0.80f * (float)t);
        } else {
            LagonModsClient.setFullbrightLevel((int)Math.round(15.0 * t));
        }
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        int key = event.key();
        if (capturing != CAP_NONE) {
            if (key == LagonModsClient.KEY_ESCAPE) {
                capturing = CAP_NONE;
                return true;
            }
            boolean conflict = false;
            if (capturing == CAP_ZOOM) {
                conflict = key == LagonModsClient.fullbrightKey || key == LagonModsClient.openKey;
            } else if (capturing == CAP_FB) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.openKey;
            } else if (capturing == CAP_MENU) {
                conflict = key == LagonModsClient.zoomKey || key == LagonModsClient.fullbrightKey;
            }
            if (conflict) {
                capturing = CAP_NONE;
                notice = tr("noticeTaken");
                noticeUntil = System.currentTimeMillis() + 2200L;
                return true;
            }
            if (capturing == CAP_ZOOM) LagonModsClient.zoomKey = key;
            else if (capturing == CAP_FB) LagonModsClient.fullbrightKey = key;
            else if (capturing == CAP_MENU) LagonModsClient.openKey = key;
            capturing = CAP_NONE;
            LagonModsClient.saveConfig();
            return true;
        }
        if (key == LagonModsClient.KEY_ESCAPE || key == LagonModsClient.openKey) {
            onClose();
            return true;
        }
        return super.keyPressed(event);
    }

    // ------------------------------------------------------------------ Texte

    private static String keyName(int key) {
        try {
            String name = InputConstants.Type.KEYBOARD.getOrCreate(key).getDisplayName().getString();
            if (name != null && !name.isEmpty()) return name.toUpperCase(Locale.ROOT);
        } catch (Throwable ignored) {
            // unbekannte Taste -> Fallback unten
        }
        return "KEY " + key;
    }

    private String tr(String key) {
        String code = "en_us";
        try {
            Minecraft mc = this.minecraft;
            if (mc != null && mc.options != null && mc.options.languageCode != null) {
                code = mc.options.languageCode.toLowerCase(Locale.ROOT);
            }
        } catch (Throwable ignored) {
            // Standardsprache
        }
        boolean de = code.startsWith("de");
        boolean zh = code.startsWith("zh");
        switch (key) {
            case "closeHint":
                return de ? "Rechts-Shift / Esc zum Schließen" : zh ? "右 Shift / Esc 关闭" : "Right Shift / Esc to close";
            case "zoom":
                return zh ? "缩放" : "Zoom";
            case "zoomDesc":
                return de ? "Halten zoomt heran" : zh ? "按住以缩放视野" : "Hold to zoom in";
            case "fullbright":
                return zh ? "夜视" : "Fullbright";
            case "fullbrightDesc":
                return de ? "Macht die Welt hell" : zh ? "照亮世界" : "Lights up the world";
            case "key":
                return de ? "Taste" : zh ? "按键" : "Key";
            case "pressKey":
                return de ? "Drücke Taste…" : zh ? "请按键…" : "Press a key…";
            case "on":
                return de ? "AN" : zh ? "开" : "ON";
            case "off":
                return de ? "AUS" : zh ? "关" : "OFF";
            case "zoomStrength":
                return de ? "Stärke" : zh ? "强度" : "Strength";
            case "brightness":
                return de ? "Helligkeit" : zh ? "亮度" : "Brightness";
            case "savedHint":
                return de ? "Wird automatisch gespeichert" : zh ? "自动保存" : "Saved automatically";
            case "menuKey":
                return de ? "Menü-Taste" : zh ? "菜单按键" : "Menu key";
            case "noticeTaken":
                return de ? "Taste ist schon belegt" : zh ? "按键已被占用" : "Key already in use";
            default:
                return key;
        }
    }
}
