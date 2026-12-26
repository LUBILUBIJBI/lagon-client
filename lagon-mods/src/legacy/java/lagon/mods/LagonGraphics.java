package lagon.mods;

import java.lang.reflect.Method;

import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.item.ItemStack;

/** Zeichen-Huelle fuer Minecraft 1.20.1 / 1.21.11 (GuiGraphics-API). */
public final class LagonGraphics {
    private final GuiGraphics g;
    private static volatile boolean methodsResolved = false;
    private static Method mPush;
    private static Method mPop;
    private static Method mTranslate3;
    private static Method mTranslate2;
    private static Method mScale3;
    private static Method mScale2;

    private static synchronized void resolveMethods(Object pose) {
        if (methodsResolved) return;
        try {
            mPush = pose.getClass().getMethod("pushPose");
            mPop = pose.getClass().getMethod("popPose");
            mTranslate3 = pose.getClass().getMethod("translate", double.class, double.class, double.class);
            mScale3 = pose.getClass().getMethod("scale", float.class, float.class, float.class);
        } catch (Throwable ignored) {
            try {
                mPush = pose.getClass().getMethod("pushMatrix");
                mPop = pose.getClass().getMethod("popMatrix");
                mTranslate2 = pose.getClass().getMethod("translate", float.class, float.class);
                mScale2 = pose.getClass().getMethod("scale", float.class, float.class);
            } catch (Throwable ignored2) { /* egal */ }
        }
        methodsResolved = true;
    }

    public LagonGraphics(GuiGraphics g) {
        this.g = g;
        if (!methodsResolved) resolveMethods(g.pose());
    }

    public GuiGraphics raw() {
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
        g.drawString(font, text, x, y, color, false);
    }

    public void text(Font font, String text, int x, int y, int color, boolean shadow) {
        g.drawString(font, text, x, y, color, shadow);
    }

    public void item(ItemStack stack, int x, int y) {
        g.renderItem(stack, x, y);
    }

    public void enableScissor(int x1, int y1, int x2, int y2) {
        g.enableScissor(x1, y1, x2, y2);
    }

    public void disableScissor() {
        g.disableScissor();
    }

    private Object pose() {
        return g.pose();
    }

    public void pushMatrix() {
        if (mPush != null) { try { mPush.invoke(pose()); } catch (Throwable ignored) { /* egal */ } }
    }

    public void popMatrix() {
        if (mPop != null) { try { mPop.invoke(pose()); } catch (Throwable ignored) { /* egal */ } }
    }

    public void translate(float x, float y) {
        try {
            if (mTranslate3 != null) mTranslate3.invoke(pose(), (double) x, (double) y, 0.0);
            else if (mTranslate2 != null) mTranslate2.invoke(pose(), x, y);
        } catch (Throwable ignored) { /* egal */ }
    }

    public void scale(float x, float y) {
        try {
            if (mScale3 != null) mScale3.invoke(pose(), x, y, 1.0f);
            else if (mScale2 != null) mScale2.invoke(pose(), x, y);
        } catch (Throwable ignored) { /* egal */ }
    }

    public int mouseFrom(String method) {
        return 0;
    }
}
