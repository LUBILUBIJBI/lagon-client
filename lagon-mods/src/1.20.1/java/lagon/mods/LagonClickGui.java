package lagon.mods;

import net.minecraft.client.gui.GuiGraphics;

/** Screen-Huelle fuer Minecraft 1.20.1 (GuiGraphics + klassische Tastatur-/Maus-Signaturen). */
public class LagonClickGui extends LagonClickGuiCore {
    public LagonClickGui() {
        super();
    }

    @Override
    public void render(GuiGraphics g, int mouseX, int mouseY, float partialTick) {
        LagonGraphics lg = new LagonGraphics(g);
        fillBackdrop(lg);
        drawClickGui(lg, mouseX, mouseY);
    }

    @Override
    public boolean mouseClicked(double mx, double my, int button) {
        return handleMouseClicked(mx, my, LagonCompat.toInternalMouseButton(button)) || super.mouseClicked(mx, my, button);
    }

    @Override
    public boolean mouseDragged(double mx, double my, int button, double dragX, double dragY) {
        return handleMouseDragged(mx, my, LagonCompat.toInternalMouseButton(button)) || super.mouseDragged(mx, my, button, dragX, dragY);
    }

    @Override
    public boolean mouseReleased(double mx, double my, int button) {
        return handleMouseReleased(LagonCompat.toInternalMouseButton(button)) || super.mouseReleased(mx, my, button);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double scrollY) {
        return handleMouseScrolled(mx, my, scrollY) || super.mouseScrolled(mx, my, scrollY);
    }

    @Override
    public boolean keyPressed(int key, int scanCode, int modifiers) {
        return handleKeyPressed(LagonCompat.toInternalKey(key)) || super.keyPressed(key, scanCode, modifiers);
    }
}
