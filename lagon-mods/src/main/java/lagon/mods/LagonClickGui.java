package lagon.mods;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.input.KeyEvent;
import net.minecraft.client.input.MouseButtonEvent;

/** Screen-Huelle fuer Minecraft 26.4.1 / 26.3 (extrahiertes Rendering). */
public class LagonClickGui extends LagonClickGuiCore {
    public LagonClickGui() {
        super();
    }

    // 26.4.1: extractBackground(GuiGraphicsExtractor); 26.3: extractBackground(GuiGraphicsExtractor, int, int, float)
    public void extractBackground(GuiGraphicsExtractor g) {
        fillBackdrop(new LagonGraphics(g));
    }

    public void extractBackground(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTick) {
        fillBackdrop(new LagonGraphics(g));
    }

    // 26.4.1: extractRenderState(GuiGraphicsExtractor)
    public void extractRenderState(GuiGraphicsExtractor g) {
        LagonGraphics lg = new LagonGraphics(g);
        drawClickGui(lg, lg.mouseFrom("mouseX"), lg.mouseFrom("mouseY"));
    }

    // 26.3: extractRenderState(GuiGraphicsExtractor, int mouseX, int mouseY, float partialTick)
    public void extractRenderState(GuiGraphicsExtractor g, int mouseX, int mouseY, float partialTick) {
        drawClickGui(new LagonGraphics(g), mouseX, mouseY);
    }

    @Override
    public boolean mouseClicked(MouseButtonEvent event, boolean doubleClick) {
        return handleMouseClicked(event.x(), event.y(), event.button()) || super.mouseClicked(event, doubleClick);
    }

    @Override
    public boolean mouseDragged(MouseButtonEvent event, double dragX, double dragY) {
        return handleMouseDragged(event.x(), event.y(), event.button()) || super.mouseDragged(event, dragX, dragY);
    }

    @Override
    public boolean mouseReleased(MouseButtonEvent event) {
        return handleMouseReleased(event.button()) || super.mouseReleased(event);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double scrollX, double scrollY) {
        return handleMouseScrolled(mx, my, scrollY) || super.mouseScrolled(mx, my, scrollX, scrollY);
    }

    @Override
    public boolean keyPressed(KeyEvent event) {
        return handleKeyPressed(event.key()) || super.keyPressed(event);
    }
}
