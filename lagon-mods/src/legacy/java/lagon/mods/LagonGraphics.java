package lagon.mods;

import java.lang.reflect.Method;

import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.world.item.ItemStack;

/** Zeichen-Huelle fuer Minecraft 1.20.1 / 1.21.11 (GuiGraphics-API). */
public final class LagonGraphics {
    private final GuiGraphics g;
    private final Method mPush;
    private final Method mPop;
    private final Method mTranslate3;
    private final Method mTranslate2;
    private final Method mScale3;
    private final Method mScale2;

    public LagonGraphics(GuiGraphics g) {
        this.g = g;
        Object pose = g.pose();
        Method push = null, pop = null, t3 = null, t2 = null, s3 = null, s2 = null;
        try {
            push = pose.getClass().getMethod("pushPose");
            pop = pose.getClass().getMethod("popPose");
            t3 = pose.getClass().getMethod("translate", double.class, double.class, double.class);
            s3 = pose.getClass().getMethod("scale", float.class, float.class, float.class);
        } catch (Throwable ignored) {
            try {
                push = pose.getClass().getMethod("pushMatrix");
                pop = pose.getClass().getMethod("popMatrix");
                t2 = pose.getClass().getMethod("translate", float.class, float.class);
                s2 = pose.getClass().getMethod("scale", float.class, float.class);
            } catch (Throwable ignored2) { /* egal */ }
        }
        mPush = push; mPop = pop; mTranslate3 = t3; mTranslate2 = t2; mScale3 = s3; mScale2 = s2;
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
