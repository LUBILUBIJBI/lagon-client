package lagon.mods.mixin;

import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.DeathScreen;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Auto Respawn: bestaetigt den Todesbildschirm automatisch, wenn das Modul aktiv ist.
 * Ziel: net.minecraft.client.Minecraft#tick()
 */
@Mixin(targets = "net.minecraft.client.Minecraft")
public class MinecraftMixin {
    @Inject(method = "tick", at = @At("HEAD"))
    private void lagon$autoRespawn(CallbackInfo ci) {
        if (!LagonModsClient.autoRespawnEnabled) return;
        try {
            Minecraft mc = (Minecraft) (Object) this;
            if (mc.player == null) return;
            if (LagonCompat.screen(mc) instanceof DeathScreen) {
                mc.player.respawn();
                LagonCompat.setScreen(mc, null);
            }
        } catch (Throwable ignored) {
            // Todesbildschirm-API in dieser Version anders
        }
    }
}
