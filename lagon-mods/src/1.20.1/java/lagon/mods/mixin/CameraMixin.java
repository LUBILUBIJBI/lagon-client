package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.BlockGetter;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Free Look fuer Minecraft 1.20.1: dreht die Kamera unabhaengig vom Spieler. */
@Mixin(targets = "net.minecraft.client.Camera")
public abstract class CameraMixin {
    @Shadow
    protected abstract void setRotation(float yRot, float xRot);

    @Shadow
    public abstract float getYRot();

    @Shadow
    public abstract float getXRot();

    @Inject(method = "setup", at = @At("RETURN"))
    private void lagon$freeLook(BlockGetter level, Entity entity, boolean detached, boolean thirdPersonReverse, float partialTick, CallbackInfo ci) {
        if (!LagonModsClient.freeLookKeyDown) return;
        float yaw = this.getYRot() + LagonModsClient.freeLookYaw;
        float pitch = Math.max(-90f, Math.min(90f, this.getXRot() + LagonModsClient.freeLookPitch));
        this.setRotation(yaw, pitch);
    }
}
