package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.Camera;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.fog.FogData;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * No Fog: schiebt Nebel-Start/Ende extrem weit nach hinten, wenn das Modul aktiv ist.
 * Ziel: net.minecraft.client.renderer.fog.FogRenderer#setupFog(...)
 */
@Mixin(targets = "net.minecraft.client.renderer.fog.FogRenderer")
public class FogRendererMixin {
    @Inject(method = "setupFog", at = @At("RETURN"))
    private void lagon$noFog(Camera camera, int mode, DeltaTracker delta, float partialTick, ClientLevel level, boolean thickFog, CallbackInfoReturnable<FogData> cir) {
        if (!LagonModsClient.noFogEnabled) return;
        FogData data = cir.getReturnValue();
        if (data == null) return;
        data.environmentalStart = 1.0E9f;
        data.environmentalEnd = 1.0E9f;
        data.renderDistanceStart = 1.0E9f;
        data.renderDistanceEnd = 1.0E9f;
        data.skyEnd = 1.0E9f;
        data.cloudEnd = 1.0E9f;
    }
}
