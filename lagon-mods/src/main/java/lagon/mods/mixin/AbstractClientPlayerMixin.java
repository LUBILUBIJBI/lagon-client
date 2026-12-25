package lagon.mods.mixin;

import lagon.mods.LagonSkin;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Skin-/Cape-Loader: ueberlagert den Skin des lokalen Spielers mit dem im Launcher
 * gewaehlten Skin/Cape (character/skin.png + cape.png) – funktioniert auch offline.
 * Ziel: net.minecraft.client.player.AbstractClientPlayer#getSkin()
 */
@Mixin(targets = "net.minecraft.client.player.AbstractClientPlayer")
public class AbstractClientPlayerMixin {
    @Inject(method = "getSkin", at = @At("RETURN"), cancellable = true)
    private void lagon$customSkin(CallbackInfoReturnable<PlayerSkin> cir) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || (Object) this != mc.player) return;
        PlayerSkin replaced = LagonSkin.apply(mc, cir.getReturnValue());
        if (replaced != null) cir.setReturnValue(replaced);
    }
}
