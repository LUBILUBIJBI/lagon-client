package lagon.mods.mixin;

import lagon.mods.LagonModsClient;
import net.minecraft.client.Minecraft;
import net.minecraft.gizmos.GizmoStyle;
import net.minecraft.gizmos.Gizmos;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Eigene Hitboxen mit Farbe pro Kategorie + einstellbarer Dicke (1.21.11). */
@Mixin(targets = "net.minecraft.client.renderer.debug.EntityHitboxDebugRenderer")
public class HitboxMixin {
    @Inject(method = "emitGizmos", at = @At("HEAD"), cancellable = true)
    private void lagon$customHitboxes(double camX, double camY, double camZ, net.minecraft.util.debug.DebugValueAccess access,
                                      net.minecraft.client.renderer.culling.Frustum frustum, float partialTick, CallbackInfo ci) {
        if (!LagonModsClient.hitboxesEnabled) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc == null || mc.level == null) return;
        ci.cancel();
        for (Entity entity : mc.level.entitiesForRendering()) {
            if (entity == null || entity.isInvisible()) continue;
            if (entity == mc.player) continue;
            if (mc.player != null && entity.distanceToSqr(mc.player) > 128.0 * 128.0) continue;
            Vec3 pos = entity.getPosition(partialTick);
            AABB box = entity.getBoundingBox().move(pos.subtract(entity.position()));
            if (frustum != null && !frustum.isVisible(box)) continue;
            Gizmos.cuboid(box, GizmoStyle.stroke(LagonModsClient.hitboxColorArgb(entity), LagonModsClient.hitboxThicknessFor(entity)));
        }
    }
}
