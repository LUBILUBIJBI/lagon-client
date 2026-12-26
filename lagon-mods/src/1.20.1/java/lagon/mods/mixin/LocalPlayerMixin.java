package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.player.LocalPlayer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Toggle Sprint / Always Sprint: vor der Vanilla-Sprintprüfung in aiStep
 * den Sprintzustand setzen, wenn der Mod aktiv ist.
 * Ziel: net.minecraft.client.player.LocalPlayer#aiStep()
 */
@Mixin(targets = "net.minecraft.client.player.LocalPlayer")
public class LocalPlayerMixin {
    @Inject(method = "aiStep", at = @At("HEAD"))
    private void lagon$applySprint(CallbackInfo ci) {
        LagonModsClient.applySprint((LocalPlayer) (Object) this);
    }
}
