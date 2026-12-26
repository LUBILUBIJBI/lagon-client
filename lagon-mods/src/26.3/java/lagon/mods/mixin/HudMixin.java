package lagon.mods.mixin;

import lagon.mods.LagonGraphics;
import lagon.mods.LagonHud;
import lagon.mods.LagonModsClient;
import net.minecraft.client.AttackIndicatorStatus;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.Minecraft;
import net.minecraft.client.OptionInstance;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyVariable;
import org.spongepowered.asm.mixin.injection.Redirect;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * HUD-Overlay fuer Minecraft 26.3 (Hud-Methoden haben hier einen DeltaTracker-Parameter).
 * Ziel: net.minecraft.client.gui.Hud
 */
@Mixin(targets = "net.minecraft.client.gui.Hud")
public abstract class HudMixin {
    @Shadow
    public abstract boolean isHidden();

    @Inject(method = "extractRenderState", at = @At("RETURN"))
    private void lagon$renderHud(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (!this.isHidden()) {
            LagonHud.renderAll(new LagonGraphics(g));
        }
    }

    @Inject(method = "extractCrosshair", at = @At("HEAD"), cancellable = true)
    private void lagon$customCrosshair(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.crosshairEnabled && LagonHud.canReplaceCrosshair(Minecraft.getInstance())) {
            LagonHud.renderCrosshair(new LagonGraphics(g), true);
            ci.cancel();
        }
    }

    @Inject(method = "extractCrosshair", at = @At("RETURN"))
    private void lagon$customAttackIndicator(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (!LagonModsClient.crosshairEnabled && LagonModsClient.attackIndicatorEnabled) {
            LagonHud.renderCrosshair(new LagonGraphics(g), false);
        }
    }

    /** Vanilla-Crosshair-Attack-Indicator ausblenden, wenn der eigene aktiv ist. */
    @Redirect(method = "extractCrosshair",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/OptionInstance;get()Ljava/lang/Object;"))
    private Object lagon$hideVanillaCrosshairIndicator(OptionInstance<?> instance) {
        if (LagonModsClient.attackIndicatorEnabled || LagonModsClient.noAttackIndicatorEnabled) return AttackIndicatorStatus.OFF;
        return instance.get();
    }

    /** Vanilla-Hotbar-Attack-Indicator ausblenden, wenn der eigene aktiv ist. */
    @Redirect(method = "extractItemHotbar",
        at = @At(value = "INVOKE", target = "Lnet/minecraft/client/OptionInstance;get()Ljava/lang/Object;"))
    private Object lagon$hideVanillaHotbarIndicator(OptionInstance<?> instance) {
        if (LagonModsClient.attackIndicatorEnabled || LagonModsClient.noAttackIndicatorEnabled) return AttackIndicatorStatus.OFF;
        return instance.get();
    }

    @ModifyVariable(method = "extractTextureOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$overlayTextureStrength(float alpha) {
        if (LagonModsClient.noFireEnabled || LagonModsClient.noPowderEnabled || LagonModsClient.noPumpkinEnabled) {
            return alpha * LagonModsClient.visualFactor();
        }
        return alpha;
    }

    @ModifyVariable(method = "extractSpyglassOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$spyglassStrength(float alpha) {
        return LagonModsClient.noSpyglassEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }

    @Inject(method = "extractEffects", at = @At("HEAD"), cancellable = true)
    private void lagon$noEffectIcons(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.noEffectIconsEnabled) ci.cancel();
    }

    @Inject(method = "extractItemHotbar", at = @At("HEAD"), cancellable = true)
    private void lagon$hideHotbar(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.hideHotbarEnabled) ci.cancel();
    }

    @Inject(method = "extractVignette", at = @At("HEAD"), cancellable = true)
    private void lagon$noVignette(GuiGraphicsExtractor g, Entity entity, CallbackInfo ci) {
        if (LagonModsClient.noVignetteEnabled) ci.cancel();
    }

    @ModifyVariable(method = "extractPortalOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$portalStrength(float alpha) {
        return LagonModsClient.noPortalEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }

    @ModifyVariable(method = "extractConfusionOverlay", at = @At("HEAD"), argsOnly = true)
    private float lagon$nauseaStrength(float alpha) {
        return LagonModsClient.noNauseaEnabled ? alpha * LagonModsClient.visualFactor() : alpha;
    }
}
