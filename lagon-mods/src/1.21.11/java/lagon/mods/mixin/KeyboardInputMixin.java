package lagon.mods.mixin;

import lagon.mods.LagonClickGui;
import lagon.mods.LagonCompat;
import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.client.input.KeyEvent;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * Tasten im Spiel (Minecraft 26.4.1):
 *  - alle gedrückten Tasten für Keystrokes (komplette Tastatur) merken
 *  - Zoom-Taste halten (nur ohne offenes Menü)
 *  - Fullbright-Taste schaltet um
 *  - Toggle-Sprint-Taste (nur im Toggle-Modus)
 *  - Menü-Taste (Standard Rechts-Shift) öffnet das Lagon-Menü
 * Ziel: net.minecraft.client.KeyboardHandler#keyPress(long, int action, KeyEvent)
 */
@Mixin(targets = "net.minecraft.client.KeyboardHandler")
public class KeyboardInputMixin {
    @Inject(method = "keyPress(JILnet/minecraft/client/input/KeyEvent;)V", at = @At("HEAD"), cancellable = true)
    private void lagon$keys(long window, int action, KeyEvent event, CallbackInfo ci) {
        Minecraft mc = Minecraft.getInstance();
        if (mc == null) return;
        int key = LagonCompat.toInternalKey(event.key());
        boolean wasDown = LagonModsClient.isKeyDown(key);
        LagonModsClient.onKeyState(key, action != 0);
        boolean noScreen = LagonCompat.screen(mc) == null;

        if (key == LagonModsClient.zoomKey) {
            if (action == 0) {
                LagonModsClient.zoomKeyDown = false;
            } else if (noScreen && LagonModsClient.zoomEnabled) {
                LagonModsClient.zoomKeyDown = true;
            }
        }
        if (key == LagonModsClient.freeLookKey) {
            if (LagonModsClient.freeLookMode == 0) {
                // Toggle: Taste schaltet Free Look ein/aus
                if (action == 1 && !wasDown && noScreen && LagonModsClient.freeLookEnabled) {
                    LagonModsClient.setFreeLookActive(mc, !LagonModsClient.freeLookKeyDown);
                }
            } else {
                // Halten
                if (action == 0) {
                    LagonModsClient.setFreeLookActive(mc, false);
                } else if (noScreen && LagonModsClient.freeLookEnabled) {
                    LagonModsClient.setFreeLookActive(mc, true);
                }
            }
        }

        if (action == 1 && !wasDown && noScreen) {
            if (key == LagonModsClient.fullbrightKey) {
                LagonModsClient.toggleFullbright();
            } else if (key == LagonModsClient.openKey) {
                LagonModsClient.zoomKeyDown = false;
                LagonCompat.setScreen(mc, new LagonClickGui());
                ci.cancel();
            } else if (LagonModsClient.sprintEnabled && LagonModsClient.sprintMode == 0
                && key == LagonModsClient.sprintKey) {
                LagonModsClient.handleSprintKey();
            } else if (LagonModsClient.toggleSneakEnabled && key == LagonModsClient.toggleSneakKey) {
                LagonModsClient.sneakToggled = !LagonModsClient.sneakToggled;
            } else if (key == LagonModsClient.stopwatchKey) {
                LagonModsClient.toggleStopwatch();
            } else if (key == LagonModsClient.stopwatchResetKey) {
                LagonModsClient.resetStopwatch();
            } else if (key == LagonModsClient.autoWalkKey) {
                LagonModsClient.autoWalkEnabled = !LagonModsClient.autoWalkEnabled;
                LagonModsClient.saveConfig();
            }
            LagonModsClient.handleModuleKeys(key);
        }
    }
}
