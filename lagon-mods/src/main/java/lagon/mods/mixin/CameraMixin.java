package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/**
 * Zoom: verkleinert das Sichtfeld, solange die Zoom-Taste gehalten wird.
 * Ziel: net.minecraft.client.Camera (Fabric-Mapping). Die Zielmethode wird per
 * String benannt, damit die Mod ohne Minecraft-Klassen kompiliert werden kann.
 * Sponge-Mixin 0.8 (Fabric) kennt ModifyReturnValue noch nicht – daher RETURN-Inject über alle float-Rückgaben
 * der passenden Namen (Überladungen mit float-Rückgabe).
 */
@Mixin(targets = "net.minecraft.client.Camera")
public class CameraMixin {
    @Inject(method = {"calculateFov(F)F", "getFieldOfView(F)F"}, at = @At("RETURN"), cancellable = true)
    private void lagon$zoomFov(float partialTick, CallbackInfoReturnable<Float> cir) {
        float fov = cir.getReturnValueF();
        cir.setReturnValue(fov * LagonModsClient.zoomFovMultiplier());
    }
}
