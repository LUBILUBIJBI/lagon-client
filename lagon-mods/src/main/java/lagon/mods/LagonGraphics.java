package lagon.mods;

import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.item.ItemStack;

/** Duenne Zeichen-Huelle: vereinheitlicht die GUI-API zwischen 26.x und aelteren Versionen. */
public final class LagonGraphics {
    private final GuiGraphicsExtractor g;

    public LagonGraphics(GuiGraphicsExtractor g) {
        this.g = g;
    }

    public GuiGraphicsExtractor raw() {
        return g;
    }

    public int guiWidth() {
        return g.guiWidth();
    }

    public int guiHeight() {
        return g.guiHeight();
    }

    public void fill(int x1, int y1, int x2, int y2, int color) {
        g.fill(x1, y1, x2, y2, color);
    }

    public void fillGradient(int x1, int y1, int x2, int y2, int colorTop, int colorBottom) {
        g.fillGradient(x1, y1, x2, y2, colorTop, colorBottom);
    }

    public void text(Font font, String text, int x, int y, int color) {
        g.text(font, text, x, y, color);
    }

    public void text(Font font, String text, int x, int y, int color, boolean shadow) {
        g.text(font, text, x, y, color, shadow);
    }

    public void item(ItemStack stack, int x, int y) {
        g.item(stack, x, y);
    }

    public void enableScissor(int x1, int y1, int x2, int y2) {
        g.enableScissor(x1, y1, x2, y2);
    }

    public void disableScissor() {
        g.disableScissor();
    }

    public void pushMatrix() {
        g.pose().pushMatrix();
    }

    public void popMatrix() {
        g.pose().popMatrix();
    }

    public void translate(float x, float y) {
        g.pose().translate(x, y);
    }

    public void scale(float x, float y) {
        g.pose().scale(x, y);
    }

    public int mouseFrom(String method) {
        try {
            Object v = g.getClass().getMethod(method).invoke(g);
            return v instanceof Number ? ((Number) v).intValue() : 0;
        } catch (Throwable ignored) {
            return 0;
        }
    }
}
