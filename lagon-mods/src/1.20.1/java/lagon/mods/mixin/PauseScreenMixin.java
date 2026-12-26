package lagon.mods.mixin;

import java.lang.reflect.Method;
import java.util.Locale;

import lagon.mods.LagonClickGui;
import lagon.mods.LagonCompat;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.Button;
import net.minecraft.client.gui.components.events.GuiEventListener;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Esc-Pause-Menue: fuegt oben rechts einen "Lagon Options"-Button hinzu, der das Lagon-Menue oeffnet.
 * Ziel: net.minecraft.client.gui.screens.PauseScreen#init()
 */
@Mixin(targets = "net.minecraft.client.gui.screens.PauseScreen")
public class PauseScreenMixin {
    @Inject(method = "init", at = @At("TAIL"))
    private void lagon$addOptionsButton(CallbackInfo ci) {
        try {
            Minecraft mc = Minecraft.getInstance();
            if (mc == null || mc.getWindow() == null) return;
            String code = mc.options != null && mc.options.languageCode != null
                ? mc.options.languageCode.toLowerCase(Locale.ROOT) : "en_us";
            String label = code.startsWith("zh") ? "Lagon 选项" : "Lagon Options";
            Button btn = Button.builder(Component.literal(label), b -> {
                Minecraft m = Minecraft.getInstance();
                LagonCompat.setScreen(m, new LagonClickGui());
            }).bounds(Math.max(8, mc.getWindow().getGuiScaledWidth() - 136), 10, 124, 20).build();
            Method add = Screen.class.getDeclaredMethod("addRenderableWidget", GuiEventListener.class);
            add.setAccessible(true);
            add.invoke(this, btn);
        } catch (Throwable err) {
            System.err.println("[LagonMods] PauseScreen-Button fehlgeschlagen: " + err);
        }
    }
}
