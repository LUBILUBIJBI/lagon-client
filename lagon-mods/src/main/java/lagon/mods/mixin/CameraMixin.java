package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Zoom (FOV verkleinern) und Free Look (Kamera-Blickwinkel unabhängig vom Spieler).
 * Ziel: net.minecraft.client.Camera (Minecraft 26.4.1).
 */
@Mixin(targets = "net.minecraft.client.Camera")
public abstract class CameraMixin {
    @Shadow
    protected abstract void setRotation(float yRot, float xRot);

    @Shadow
    public abstract float yRot();

    @Shadow
    public abstract float xRot();

    @Inject(method = "calculateFov(F)F", at = @At("RETURN"), cancellable = true)
    private void lagon$zoomFov(float partialTick, CallbackInfoReturnable<Float> cir) {
        float fov = cir.getReturnValueF();
        boolean changed = false;
        if (LagonModsClient.zoomEnabled && LagonModsClient.zoomKeyDown) {
            fov *= LagonModsClient.zoomFovMultiplier();
            changed = true;
        }
        if (LagonModsClient.fovEnabled) {
            fov *= Math.max(0.5f, Math.min(1.5f, LagonModsClient.fovScale));
            changed = true;
        }
        if (changed) cir.setReturnValue(fov);
    }

    @Inject(method = "alignWithEntity(F)V", at = @At("RETURN"))
    private void lagon$freeLook(float partialTick, CallbackInfo ci) {
        if (!LagonModsClient.freeLookKeyDown) return;
        float yaw = this.yRot() + LagonModsClient.freeLookYaw;
        float pitch = Math.max(-90f, Math.min(90f, this.xRot() + LagonModsClient.freeLookPitch));
        this.setRotation(yaw, pitch);
    }
}
