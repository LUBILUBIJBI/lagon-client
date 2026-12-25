package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Zoom: verkleinert das Sichtfeld, solange die Zoom-Taste gehalten wird.
 * Ziel: net.minecraft.client.Camera#calculateFov(float) (Minecraft 26.4.1).
 */
@Mixin(targets = "net.minecraft.client.Camera")
public class CameraMixin {
    @Inject(method = "calculateFov(F)F", at = @At("RETURN"), cancellable = true)
    private void lagon$zoomFov(float partialTick, CallbackInfoReturnable<Float> cir) {
        if (!LagonModsClient.zoomEnabled || !LagonModsClient.zoomKeyDown) return;
        cir.setReturnValue(cir.getReturnValueF() * LagonModsClient.zoomFovMultiplier());
    }
}
