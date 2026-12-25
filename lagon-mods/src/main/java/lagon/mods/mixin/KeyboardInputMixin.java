package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Zoom-Taste (halten) und Fullbright-Taste (umschalten).
 * Ziel: net.minecraft.client.KeyboardHandler#keyPress (Fabric-Mapping).
 * action: 0 = Release, 1 = Press, 2 = Repeat (GLFW-Konstanten als Zahlen).
 */
@Mixin(targets = "net.minecraft.client.KeyboardHandler")
public class KeyboardInputMixin {
    @Inject(method = "keyPress(JIIII)V", at = @At("HEAD"))
    private void lagon$keys(long window, int key, int scancode, int action, int modifiers, CallbackInfo ci) {
        if (key == LagonModsClient.zoomKey) {
            LagonModsClient.zoomKeyDown = action != 0;
        }
        if (key == LagonModsClient.fullbrightKey && LagonModsClient.fullbrightEnabled && action == 1) {
            LagonModsClient.fullbright = !LagonModsClient.fullbright;
        }
    }
}
