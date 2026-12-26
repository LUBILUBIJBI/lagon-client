package lagon.mods;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.ParticleStatus;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.effect.MobEffectInstance;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.item.Item;

/** Versionsspezifische Kleinigkeiten (1.20.1). */
public final class LagonCompat {
    private LagonCompat() {}

    public static Screen screen(Minecraft mc) {
        return mc == null ? null : mc.screen;
    }

    public static void setScreen(Minecraft mc, Screen screen) {
        if (mc != null) mc.setScreen(screen);
    }

    public static long overworldClockTime(ClientLevel level) {
        return level.getDayTime();
    }

    public static boolean forwardHeld(LocalPlayer player) {
        return player != null && player.input != null && player.input.forwardImpulse > 0 && !player.input.shiftKeyDown;
    }

    public static int toInternalKey(int k) {
        if (k >= 65 && k <= 90) return k - 61;
        if (k == 48) return 39;
        if (k >= 49 && k <= 57) return k - 19;
        if (k >= 290 && k <= 301) return k - 232;
        switch (k) {
            case 256: return 41;
            case 257: return 40;
            case 258: return 43;
            case 259: return 42;
            case 260: return 73;
            case 261: return 76;
            case 262: return 79;
            case 263: return 80;
            case 264: return 81;
            case 265: return 82;
            case 266: return 75;
            case 267: return 78;
            case 268: return 74;
            case 269: return 77;
            case 32: return 44;
            case 340: return 225;
            case 341: return 224;
            case 342: return 226;
            case 344: return 229;
            case 345: return 228;
            case 346: return 230;
            case 45: return 45;
            case 61: return 46;
            case 91: return 227;
            case 92: return 231;
            case 93: return 101;
            case 39: return 52;
            case 44: return 54;
            case 46: return 55;
            case 47: return 56;
            case 59: return 51;
            case 96: return 53;
            default: return k;
        }
    }

    public static int fromInternalKey(int k) {
        return glfwFromInternal(k);
    }

    private static int glfwFromInternal(int k) {
        if (k >= 4 && k <= 29) return k + 61;
        if (k == 39) return 48;
        if (k >= 30 && k <= 38) return k + 19;
        if (k >= 58 && k <= 69) return k + 232;
        switch (k) {
            case 41: return 256;
            case 40: return 257;
            case 43: return 258;
            case 42: return 259;
            case 73: return 260;
            case 76: return 261;
            case 79: return 262;
            case 80: return 263;
            case 81: return 264;
            case 82: return 265;
            case 75: return 266;
            case 78: return 267;
            case 74: return 268;
            case 77: return 269;
            case 44: return 32;
            case 225: return 340;
            case 224: return 341;
            case 226: return 342;
            case 229: return 344;
            case 228: return 345;
            case 230: return 346;
            case 227: return 91;
            case 231: return 92;
            case 101: return 93;
            default: return k;
        }
    }

    public static int toInternalMouseButton(int button) {
        if (button == 0) return 1;
        if (button == 1) return 3;
        return button;
    }

    public static String[] mixinTargets() {
        return new String[0];
    }

    public static String keyName(int internalKey) {
        try {
            int glfw = glfwFromInternal(internalKey);
            String name = InputConstants.Type.KEYSYM.getOrCreate(glfw).getDisplayName().getString();
            if (name != null && !name.isEmpty()) return name.toUpperCase(java.util.Locale.ROOT);
        } catch (Throwable ignored) {
            // unbekannte Taste -> Fallback
        }
        return "KEY " + internalKey;
    }

    public static String biomeName(ClientLevel level, BlockPos pos) {
        try {
            return level.getBiome(pos).unwrapKey().map((k) -> k.location().toString()).orElse("?");
        } catch (Throwable ignored) {
            return "?";
        }
    }

    public static String effectName(MobEffectInstance eff) {
        return eff.getEffect().getDisplayName().getString();
    }

    public static Item itemById(String idStr) {
        try {
            return BuiltInRegistries.ITEM.get(new ResourceLocation(idStr));
        } catch (Throwable ignored) {
            return null;
        }
    }

    public static String itemId(Item item) {
        return BuiltInRegistries.ITEM.getKey(item).toString();
    }

    public static int selectedSlot(Inventory inv) {
        return inv.selected;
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
        return null;
    }
}
