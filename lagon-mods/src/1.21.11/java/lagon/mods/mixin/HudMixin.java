package lagon.mods.mixin;

import lagon.mods.LagonGraphics;
import lagon.mods.LagonHud;
import lagon.mods.LagonModsClient;
import net.minecraft.client.AttackIndicatorStatus;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.OptionInstance;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** HUD-Overlay fuer Minecraft 1.21.11 (Gui#render mit GuiGraphics + DeltaTracker). */
@Mixin(targets = "net.minecraft.client.gui.Gui")
public abstract class HudMixin {
    @Inject(method = "render", at = @At("RETURN"))
    private void lagon$renderHud(GuiGraphics g, DeltaTracker delta, CallbackInfo ci) {
        LagonHud.renderAll(new LagonGraphics(g));
    }

    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true)
    private void lagon$customCrosshair(GuiGraphics g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.crosshairEnabled && LagonHud.canReplaceCrosshair(Minecraft.getInstance())) {
            LagonHud.renderCrosshair(new LagonGraphics(g), true);
            ci.cancel();
        }
    }

    @Inject(method = "renderCrosshair", at = @At("RETURN"))
    private void lagon$customAttackIndicator(GuiGraphics g, DeltaTracker delta, CallbackInfo ci) {
        if (!LagonModsClient.crosshairEnabled && LagonModsClient.attackIndicatorEnabled) {
            LagonHud.renderCrosshair(new LagonGraphics(g), false);
        }
    }

    @Redirect(method = "renderCrosshair",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/OptionInstance;get()Ljava/lang/Object;"))
    private Object lagon$hideVanillaCrosshairIndicator(OptionInstance<?> instance) {
        if (LagonModsClient.attackIndicatorEnabled || LagonModsClient.noAttackIndicatorEnabled) return AttackIndicatorStatus.OFF;
        return instance.get();
    }

    @ModifyVariable(method = "renderTextureOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$overlayTextureStrength(float alpha) {
        if (LagonModsClient.noFireEnabled || LagonModsClient.noPowderEnabled || LagonModsClient.noPumpkinEnabled) {
            return alpha * LagonModsClient.visualFactor();
        }
        return alpha;
    }

    @ModifyVariable(method = "renderSpyglassOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$spyglassStrength(float alpha) {
        return LagonModsClient.noSpyglassEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }

    @Inject(method = "renderEffects", at = @At("HEAD"), cancellable = true)
    private void lagon$noEffectIcons(GuiGraphics g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.noEffectIconsEnabled) ci.cancel();
    }

    @Inject(method = "renderItemHotbar", at = @At("HEAD"), cancellable = true)
    private void lagon$hideHotbar(GuiGraphics g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.hideHotbarEnabled) ci.cancel();
    }

    @Inject(method = "renderVignette", at = @At("HEAD"), cancellable = true)
    private void lagon$noVignette(GuiGraphics g, Entity entity, CallbackInfo ci) {
        if (LagonModsClient.noVignetteEnabled) ci.cancel();
    }

    @ModifyVariable(method = "renderPortalOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$portalStrength(float alpha) {
        return LagonModsClient.noPortalEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }

    @ModifyVariable(method = "renderConfusionOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$nauseaStrength(float alpha) {
        return LagonModsClient.noNauseaEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }
}
