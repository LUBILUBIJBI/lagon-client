package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.OptionInstance;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Redirect;

/** Fullbright fuer Minecraft 1.21.11: uebersteuert den Gamma-Wert beim Lichtmap-Update. */
@Mixin(targets = "net.minecraft.client.renderer.LightTexture")
public class LightmapMixin {
    @Redirect(method = "updateLightTexture",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/OptionInstance;get()Ljava/lang/Object;"))
    private Object lagon$fullbrightGamma(OptionInstance<?> instance) {
        if (LagonModsClient.fullbright) {
            return Double.valueOf(Math.max(1.0, (double) LagonModsClient.fullbrightLevel));
        }
        if (LagonModsClient.noDarknessEnabled) {
            return Double.valueOf(4.0);
        }
        return instance.get();
    }
}
