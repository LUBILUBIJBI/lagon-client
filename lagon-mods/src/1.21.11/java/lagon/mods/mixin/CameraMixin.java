package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Free Look fuer Minecraft 1.21.11: dreht die Kamera unabhaengig vom Spieler. */
@Mixin(targets = "net.minecraft.client.Camera")
public abstract class CameraMixin {
    @Shadow
    protected abstract void setRotation(float yRot, float xRot);

    @Shadow
    public abstract float yRot();

    @Shadow
    public abstract float xRot();

    @Inject(method = "setup", at = @At("RETURN"))
    private void lagon$freeLook(Level level, Entity entity, boolean detached, boolean thirdPersonReverse, float partialTick, CallbackInfo ci) {
        if (!LagonModsClient.freeLookKeyDown) return;
        float yaw = this.yRot() + LagonModsClient.freeLookYaw;
        float pitch = Math.max(-90f, Math.min(90f, this.xRot() + LagonModsClient.freeLookPitch));
        this.setRotation(yaw, pitch);
    }
}
