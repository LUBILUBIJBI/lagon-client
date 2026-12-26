package lagon.mods;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ParticleStatus;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.Item;

/** Versionsspezifische Kleinigkeiten (26.x). */
public final class LagonCompat {
    private LagonCompat() {}

    public static Screen screen(Minecraft mc) {
        return mc == null || mc.gui == null ? null : mc.gui.screen();
    }

    public static void setScreen(Minecraft mc, Screen screen) {
        if (mc != null && mc.gui != null) mc.gui.setScreen(screen);
    }

    public static long overworldClockTime(ClientLevel level) {
        return level.getOverworldClockTime();
    }

    public static boolean forwardHeld(LocalPlayer player) {
        return player != null && player.input != null && player.input.keyPresses != null
            && player.input.keyPresses.forward() && !player.input.keyPresses.shift();
    }

    public static int toInternalKey(int k) { return k; }

    public static int fromInternalKey(int k) { return k; }

    public static int toInternalMouseButton(int button) { return button; }

    public static String[] mixinTargets() {
        return new String[] {
            "net.minecraft.client.Camera",
            "net.minecraft.client.KeyboardHandler",
            "net.minecraft.client.MouseHandler",
            "net.minecraft.client.renderer.LightmapRenderStateExtractor",
            "net.minecraft.client.gui.Hud",
            "net.minecraft.client.player.LocalPlayer",
            "net.minecraft.client.multiplayer.ClientPacketListener",
            "net.minecraft.client.renderer.GameRenderer",
            "net.minecraft.client.player.KeyboardInput",
            "net.minecraft.client.Minecraft",
            "net.minecraft.client.player.AbstractClientPlayer",
            "net.minecraft.client.gui.screens.PauseScreen",
            "net.minecraft.client.renderer.debug.EntityHitboxDebugRenderer",
            "net.minecraft.client.renderer.fog.FogRenderer"
        };
    }

    public static String keyName(int key) {
        try {
            String name = InputConstants.Type.KEYBOARD.getOrCreate(key).getDisplayName().getString();
            if (name != null && !name.isEmpty()) return name.toUpperCase(java.util.Locale.ROOT);
        } catch (Throwable ignored) {
            // unbekannte Taste -> Fallback
        }
        return "KEY " + key;
    }

    public static String biomeName(ClientLevel level, BlockPos pos) {
        return level.getBiome(pos).getRegisteredName();
    }

    public static String effectName(MobEffectInstance eff) {
        return eff.getEffect().value().getDisplayName().getString();
    }

    public static Item itemById(String idStr) {
        try {
            return BuiltInRegistries.ITEM.getValue(Identifier.parse(idStr));
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static String itemId(Item item) {
        return BuiltInRegistries.ITEM.getKey(item).toString();
    }

    public static int selectedSlot(Inventory inv) {
        return inv.getSelectedSlot();
    }

    public static Object getParticles(Options o) {
        return o.particles().get();
    }

    public static void setParticles(Options o, Object value) {
        o.particles().set((ParticleStatus) value);
    }

    public static void setMinimalParticles(Options o) {
        o.particles().set(ParticleStatus.MINIMAL);
    }

    public static Object debugEntries(Minecraft mc) {
        return mc.debugEntries;
    }
}
