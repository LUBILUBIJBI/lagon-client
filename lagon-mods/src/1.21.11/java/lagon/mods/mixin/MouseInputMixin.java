package lagon.mods.mixin;

import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.input.MouseButtonInfo;
import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Maustasten im Spiel (Links = 1, Mitte = 2, Rechts = 3, Seitentasten = 4/5):
 *  - alle Maustasten (inkl. MB4/MB5) für Keystrokes merken
 *  - Links-/Rechtsklicks für CPS zählen (nur ohne offenes Menü)
 *  - Free Look: Mausbewegung dreht die Kamera statt den Spieler
 * Ziel: net.minecraft.client.MouseHandler
 */
@Mixin(targets = "net.minecraft.client.MouseHandler")
public abstract class MouseInputMixin {
    @Shadow
    @Final
    private Minecraft minecraft;

    @Shadow
    private double accumulatedDX;

    @Shadow
    private double accumulatedDY;

    @Inject(method = "onButton(JLnet/minecraft/client/input/MouseButtonInfo;I)V", at = @At("HEAD"))
    private void lagon$onButton(long window, MouseButtonInfo info, int action, CallbackInfo ci) {
        Minecraft mc = Minecraft.getInstance();
        boolean playing = mc != null && LagonCompat.screen(mc) == null;
        LagonModsClient.onMouseButton(LagonCompat.toInternalMouseButton(info.button()), action != 0, playing);
    }

    @Inject(method = "turnPlayer(D)V", at = @At("HEAD"), cancellable = true)
    private void lagon$freeLook(double d, CallbackInfo ci) {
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
