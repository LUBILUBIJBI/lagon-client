package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.network.protocol.game.ClientboundSetTimePacket;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/**
 * TPS-Messung: Der Server schickt pro Tick ein Set-Time-Paket.
 * Ziel: net.minecraft.client.multiplayer.ClientPacketListener#handleSetTime
 */
@Mixin(targets = "net.minecraft.client.multiplayer.ClientPacketListener")
public class ServerTickMixin {
    @Inject(method = "handleSetTime(Lnet/minecraft/network/protocol/game/ClientboundSetTimePacket;)V", at = @At("HEAD"))
    private void lagon$onServerTick(ClientboundSetTimePacket packet, CallbackInfo ci) {
        LagonModsClient.onServerTick();
    }
}
