package lagon.mods.mixin;

import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.ClientInput;
import net.minecraft.world.entity.player.Input;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Toggle Sneak & Auto Walk: ersetzt nach der Vanilla-Eingabe die Shift-/Vorwaerts-Flags.
 * Ziel: net.minecraft.client.player.KeyboardInput#tick()
 */
@Mixin(targets = "net.minecraft.client.player.KeyboardInput")
public class SneakInputMixin {
    @Inject(method = "tick", at = @At("RETURN"))
    private void lagon$inputOverrides(CallbackInfo ci) {
        boolean sneak = LagonModsClient.toggleSneakEnabled && LagonModsClient.sneakToggled;
        boolean walk = LagonModsClient.autoWalkEnabled;
        if (!sneak && !walk) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || LagonCompat.screen(mc) != null) return;
        if (mc.player == null) return;
        try {
            ClientInput self = (ClientInput) (Object) this;
            Input in = self.keyPresses;
            if (in == null) return;
            boolean shift = sneak || in.shift();
            boolean forward = walk || in.forward();
            if (shift == in.shift() && forward == in.forward()) return;
            self.keyPresses = new Input(forward, in.backward(), in.left(), in.right(), in.jump(), shift, in.sprint());
        } catch (Throwable ignored) {
            // Eingabe-Record in dieser Version nicht kompatibel
        }
    }
}
