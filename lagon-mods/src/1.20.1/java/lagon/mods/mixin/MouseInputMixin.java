package lagon.mods.mixin;

import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Maustasten + Free Look fuer Minecraft 1.20.1 (klassische MouseHandler-Signatur). */
@Mixin(targets = "net.minecraft.client.MouseHandler")
public abstract class MouseInputMixin {
    @Shadow
    @Final
    private Minecraft minecraft;

    @Shadow
    private double accumulatedDX;

    @Shadow
    private double accumulatedDY;

    @Inject(method = "onPress", at = @At("HEAD"))
    private void lagon$onPress(long window, int glfwButton, int action, int modifiers, CallbackInfo ci) {
        Minecraft mc = Minecraft.getInstance();
        boolean playing = mc != null && LagonCompat.screen(mc) == null;
        LagonModsClient.onMouseButton(LagonCompat.toInternalMouseButton(glfwButton), action != 0, playing);
    }

    @Inject(method = "turnPlayer", at = @At("HEAD"), cancellable = true)
    private void lagon$freeLook(CallbackInfo ci) {
        if (!LagonModsClient.freeLookKeyDown) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.options == null) return;
        double sens = ((Number) mc.options.sensitivity().get()).doubleValue();
        double f = sens * 0.6 + 0.2;
        double g = f * f * f * 8.0;
        LagonModsClient.freeLookYaw += (float) (this.accumulatedDX * g * 0.15);
        LagonModsClient.freeLookPitch += (float) (this.accumulatedDY * g * 0.15);
        LagonModsClient.freeLookPitch = Math.max(-90f, Math.min(90f, LagonModsClient.freeLookPitch));
        ci.cancel();
    }
}
