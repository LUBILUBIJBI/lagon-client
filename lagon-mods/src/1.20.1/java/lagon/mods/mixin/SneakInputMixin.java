package lagon.mods.mixin;

import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.Input;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Toggle Sneak & Auto Walk fuer Minecraft 1.20.1 (KeyboardInput#tick(ZF)). */
@Mixin(targets = "net.minecraft.client.player.KeyboardInput")
public class SneakInputMixin {
    @Inject(method = "tick(ZF)V", at = @At("RETURN"))
    private void lagon$inputOverrides(boolean sneakKey, float partialTick, CallbackInfo ci) {
        boolean sneak = LagonModsClient.toggleSneakEnabled && LagonModsClient.sneakToggled;
        boolean walk = LagonModsClient.autoWalkEnabled;
        if (!sneak && !walk) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || LagonCompat.screen(mc) != null || mc.player == null) return;
        try {
            Input in = (Input) (Object) this;
            if (sneak) in.shiftKeyDown = true;
            if (walk) {
                in.up = true;
                in.forwardImpulse = 1.0f;
            }
        } catch (Throwable ignored) {
            // Eingabe-API in dieser Version anders
        }
    }
}
