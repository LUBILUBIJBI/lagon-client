package lagon.mods.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import lagon.mods.LagonModsClient;
import net.minecraft.client.renderer.state.level.CameraRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * No Hurt Cam & No View Bobbing: blenden Kamera-Wackler aus.
 * Ziel: net.minecraft.client.renderer.GameRenderer#bobHurt / #bobView
 */
@Mixin(targets = "net.minecraft.client.renderer.GameRenderer")
public class GameRendererMixin {
    @Inject(method = "bobHurt", at = @At("HEAD"), cancellable = true)
    private void lagon$noHurtCam(CameraRenderState state, PoseStack pose, CallbackInfo ci) {
        if (LagonModsClient.noHurtCamEnabled) ci.cancel();
    }

    @Inject(method = "bobView", at = @At("HEAD"), cancellable = true)
    private void lagon$noViewBobbing(CameraRenderState state, PoseStack pose, CallbackInfo ci) {
        if (LagonModsClient.noViewBobbingEnabled) ci.cancel();
    }
}
