package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Fullbright: liefert für die Lichttextur volle Helligkeit, während der Mod an ist.
 * Ziel: net.minecraft.client.renderer.LightTexture (Fabric-Mapping).
 */
@Mixin(targets = "net.minecraft.client.renderer.LightTexture")
public class LightmapMixin {
    @Inject(method = {"light(FF)F", "getBrightness(FF)F"}, at = @At("HEAD"), cancellable = true)
    private void lagon$fullbright(float block, float sky, CallbackInfoReturnable<Float> cir) {
        if (LagonModsClient.fullbrightEnabled && LagonModsClient.fullbright) {
            int level = LagonModsClient.fullbrightLevel;
            cir.setReturnValue(level >= 15 ? 1.0f : Math.min(1.0f, 0.55f + level * 0.03f));
        }
    }
}
