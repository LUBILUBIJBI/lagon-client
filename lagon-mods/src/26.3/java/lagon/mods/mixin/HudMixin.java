package lagon.mods.mixin;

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
            LagonHud.renderAll(g);
        }
    }

    @Inject(method = "extractCrosshair", at = @At("HEAD"), cancellable = true)
    private void lagon$customCrosshair(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (LagonModsClient.crosshairEnabled && LagonHud.canReplaceCrosshair(Minecraft.getInstance())) {
            LagonHud.renderCrosshair(g, true);
            ci.cancel();
        }
    }

    @Inject(method = "extractCrosshair", at = @At("RETURN"))
    private void lagon$customAttackIndicator(GuiGraphicsExtractor g, DeltaTracker delta, CallbackInfo ci) {
        if (!LagonModsClient.crosshairEnabled && LagonModsClient.attackIndicatorEnabled) {
            LagonHud.renderCrosshair(g, false);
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

    @Inject(method = "extractTextureOverlay", at = @At("HEAD"), cancellable = true)
    private void lagon$noOverlayTexture(GuiGraphicsExtractor g, Identifier id, float alpha, CallbackInfo ci) {
        if (id == null) return;
        String path = id.getPath();
        if (LagonModsClient.noFireEnabled && path.contains("fire")) {
            ci.cancel();
            return;
        }
        if (LagonModsClient.noPowderEnabled && path.contains("powder_snow")) {
            ci.cancel();
            return;
        }
        if (LagonModsClient.noPumpkinEnabled && path.contains("pumpkin")) {
            ci.cancel();
        }
    }

    @Inject(method = "extractSpyglassOverlay", at = @At("HEAD"), cancellable = true)
    private void lagon$noSpyglass(GuiGraphicsExtractor g, float alpha, CallbackInfo ci) {
        if (LagonModsClient.noSpyglassEnabled) ci.cancel();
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

    @Inject(method = "extractPortalOverlay", at = @At("HEAD"), cancellable = true)
    private void lagon$noPortal(GuiGraphicsExtractor g, float alpha, CallbackInfo ci) {
        if (LagonModsClient.noPortalEnabled) ci.cancel();
    }

    @Inject(method = "extractConfusionOverlay", at = @At("HEAD"), cancellable = true)
    private void lagon$noNausea(GuiGraphicsExtractor g, float alpha, CallbackInfo ci) {
        if (LagonModsClient.noNauseaEnabled) ci.cancel();
    }
}
