package lagon.mods.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.renderpearl.api.textures.GpuTextureView;
import lagon.mods.LagonModsClient;
import net.minecraft.client.renderer.state.level.CameraRenderState;
import net.minecraft.client.renderer.state.level.PlayerRenderState;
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

    @Inject(method = "renderItemInHand", at = @At("HEAD"), cancellable = true)
    private void lagon$hideHand(CameraRenderState state, PlayerRenderState playerState, GpuTextureView texture, CallbackInfo ci) {
        if (LagonModsClient.hideHandEnabled) ci.cancel();
    }
}
