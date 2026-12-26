package lagon.mods;

import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;

/** Screen-Huelle fuer Minecraft 1.21.11 (GuiGraphics + neue Input-Events). */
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
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        return handleMouseClicked(event.x(), event.y(), LagonCompat.toInternalMouseButton(event.button())) || super.mouseClicked(event, doubleClick);
    }

    @Override
    public boolean mouseDragged(MouseButtonEvent event, double dragX, double dragY) {
        return handleMouseDragged(event.x(), event.y(), LagonCompat.toInternalMouseButton(event.button())) || super.mouseDragged(event, dragX, dragY);
    }

    @Override
    public boolean mouseReleased(MouseButtonEvent event) {
        return handleMouseReleased(LagonCompat.toInternalMouseButton(event.button())) || super.mouseReleased(event);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double scrollX, double scrollY) {
        return handleMouseScrolled(mx, my, scrollY) || super.mouseScrolled(mx, my, scrollX, scrollY);
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        return handleKeyPressed(LagonCompat.toInternalKey(event.key())) || super.keyPressed(event);
    }
}
