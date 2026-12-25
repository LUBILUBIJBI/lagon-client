package lagon.mods.mixin;

import lagon.mods.LagonClickGui;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.input.KeyEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Tasten im Spiel (Minecraft 26.4.1):
 *  - Zoom-Taste halten (nur ohne offenes Menü)
 *  - Fullbright-Taste schaltet um
 *  - Menü-Taste (Standard Rechts-Shift) öffnet das Lagon-Menü
 * Ziel: net.minecraft.client.KeyboardHandler#keyPress(long, int action, KeyEvent)
 */
@Mixin(targets = "net.minecraft.client.KeyboardHandler")
public class KeyboardInputMixin {
    @Inject(method = "keyPress(JILnet/minecraft/client/input/KeyEvent;)V", at = @At("HEAD"), cancellable = true)
    private void lagon$keys(long window, int action, KeyEvent event, CallbackInfo ci) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.gui == null) return;
        int key = event.key();
        boolean noScreen = mc.gui.screen() == null;

        if (key == LagonModsClient.zoomKey) {
            if (action == 0) {
                LagonModsClient.zoomKeyDown = false;
            } else if (noScreen && LagonModsClient.zoomEnabled) {
                LagonModsClient.zoomKeyDown = true;
            }
        }

        if (action == 1 && !event.repeat() && noScreen) {
            if (key == LagonModsClient.fullbrightKey) {
                LagonModsClient.toggleFullbright();
            } else if (key == LagonModsClient.openKey) {
                LagonModsClient.zoomKeyDown = false;
                mc.gui.setScreen(new LagonClickGui());
                ci.cancel();
            }
        }
    }
}
