package lagon.mods.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Camera;
import org.joml.Matrix4f;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Kamera-Effekte + FOV (Zoom / FOV-Scale) fuer Minecraft 1.21.11. */
@Mixin(targets = "net.minecraft.client.renderer.GameRenderer")
public class GameRendererMixin {
    @Inject(method = "bobHurt", at = @At("HEAD"), cancellable = true)
    private void lagon$noHurtCam(PoseStack pose, float partialTick, CallbackInfo ci) {
        if (LagonModsClient.noHurtCamEnabled) ci.cancel();
    }

    @Inject(method = "bobView", at = @At("HEAD"), cancellable = true)
    private void lagon$noViewBobbing(PoseStack pose, float partialTick, CallbackInfo ci) {
        if (LagonModsClient.noViewBobbingEnabled) ci.cancel();
    }

    @Inject(method = "renderItemInHand", at = @At("HEAD"), cancellable = true)
    private void lagon$hideHand(float partialTick, boolean sleeping, Matrix4f matrix, CallbackInfo ci) {
        if (LagonModsClient.hideHandEnabled) ci.cancel();
    }

    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void lagon$fov(Camera camera, float partialTick, boolean useFovSetting, CallbackInfoReturnable<Float> cir) {
        float fov = cir.getReturnValueF();
        boolean changed = false;
        if (LagonModsClient.zoomEnabled && LagonModsClient.zoomKeyDown) {
            fov *= LagonModsClient.zoomFovMultiplier();
            changed = true;
        }
        if (LagonModsClient.fovEnabled) {
            double baseFov = 70.0;
            try {
                Minecraft mc = Minecraft.getInstance();
                if (mc != null && mc.options != null) baseFov = ((Number) mc.options.fov().get()).doubleValue();
            } catch (Throwable ignored) { /* Standard */ }
            fov = LagonModsClient.applyFov(fov, baseFov);
            changed = true;
        }
        if (changed) cir.setReturnValue(fov);
    }
}
