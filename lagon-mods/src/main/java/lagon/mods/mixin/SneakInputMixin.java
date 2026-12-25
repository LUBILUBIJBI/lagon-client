package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.ClientInput;
import net.minecraft.world.entity.player.Input;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Toggle Sneak: ersetzt nach der Vanilla-Eingabe das Shift-Flag, wenn das Modul aktiv ist.
 * Ziel: net.minecraft.client.player.KeyboardInput#tick()
 */
@Mixin(targets = "net.minecraft.client.player.KeyboardInput")
public class SneakInputMixin {
    @Inject(method = "tick", at = @At("RETURN"))
    private void lagon$toggleSneak(CallbackInfo ci) {
        if (!LagonModsClient.toggleSneakEnabled || !LagonModsClient.sneakToggled) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.gui == null || mc.gui.screen() != null) return;
        if (mc.player == null) return;
        try {
            ClientInput self = (ClientInput) (Object) this;
            Input in = self.keyPresses;
            if (in == null || in.shift()) return;
            self.keyPresses = new Input(in.forward(), in.backward(), in.left(), in.right(), in.jump(), true, in.sprint());
        } catch (Throwable ignored) {
            // Eingabe-Record in dieser Version nicht kompatibel
        }
    }
}
