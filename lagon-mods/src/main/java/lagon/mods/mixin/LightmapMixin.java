package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.renderer.state.LightmapRenderState;
import org.joml.Vector3f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Fullbright (Minecraft 26.4.1): setzt nach dem Extrahieren des Lichtzustands
 * die Umgebungshelligkeit auf den eingestellten Wert und hebt Dunkelheitseffekte auf.
 * Ziel: net.minecraft.client.renderer.LightmapRenderStateExtractor#extract(LightmapRenderState, float)
 */
@Mixin(targets = "net.minecraft.client.renderer.LightmapRenderStateExtractor")
public class LightmapMixin {
    @Inject(method = "extract(Lnet/minecraft/client/renderer/state/LightmapRenderState;F)V", at = @At("RETURN"))
    private void lagon$fullbright(LightmapRenderState state, float partialTick, CallbackInfo ci) {
        if (LagonModsClient.noDarknessEnabled) {
            state.darknessEffectScale = 0.0f;
        }
        if (LagonModsClient.fullbright) {
            float v = LagonModsClient.fullbrightLevel / 15.0f;
            if (state.ambientColor instanceof Vector3f existing) {
                existing.set(v, v, v);
            } else {
                state.ambientColor = new Vector3f(v, v, v);
            }
            state.darknessEffectScale = 0.0f;
            state.bossOverlayWorldDarkening = 0.0f;
        }
    }
}
