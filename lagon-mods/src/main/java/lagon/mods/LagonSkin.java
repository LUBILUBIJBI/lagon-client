package lagon.mods;

import java.io.InputStream;
import java.net.Proxy;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;

import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.client.renderer.texture.SkinTextureDownloader;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerModelType;
import net.minecraft.world.entity.player.PlayerSkin;

/**
 * Laedt den im Launcher gewaehlten Skin/Cape (character/skin.png + cape.png) im Spiel
 * als eigene Textur und legt ihn ueber den lokalen Spieler (funktioniert auch offline).
 */
public final class LagonSkin {
    private static boolean downloaderReady = false;
    private static SkinTextureDownloader downloader;
    private static ClientAsset.Texture customBody;
    private static ClientAsset.Texture customCape;
    private static PlayerModelType customModel = PlayerModelType.WIDE;
    private static boolean loading = false;
    private static long lastCheck = 0L;
    private static long loadedSkinMtime = 0L;
    private static long loadedCapeMtime = 0L;
    private static String loadedModel = "";

    private LagonSkin() {
    }

    private static Path characterDir() {
        String dir = System.getProperty("lagon.character.dir");
        if (dir != null && !dir.isEmpty()) return Paths.get(dir);
        try {
            return FabricLoader.getInstance().getGameDir().resolve("character");
        } catch (Throwable ignored) {
            return Paths.get("character");
        }
    }

    private static String hashFile(Path file) {
        try (InputStream in = Files.newInputStream(file)) {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            StringBuilder sb = new StringBuilder();
            for (byte b : md.digest()) sb.append(String.format("%02x", b));
            return sb.toString().substring(0, 16);
        } catch (Throwable ignored) {
            return Long.toHexString(System.currentTimeMillis());
        }
    }

    private static PlayerModelType readModel(Path dir) {
        try {
            Path json = dir.resolve("character.json");
            if (Files.isRegularFile(json)) {
                String text = new String(Files.readAllBytes(json), StandardCharsets.UTF_8);
                if (text.contains("\"model\"") && text.contains("slim")) return PlayerModelType.SLIM;
            }
        } catch (Throwable ignored) {
            // Standardmodell
        }
        return PlayerModelType.WIDE;
    }

    /**
     * Wird bei jedem getSkin()-Aufruf des lokalen Spielers aufgerufen.
     * Gibt den Skin mit ueberlagertem Launcher-Skin/Cape zurueck oder original, wenn nichts geladen ist.
     */
    public static PlayerSkin apply(Minecraft mc, PlayerSkin original) {
        if (mc == null || mc.player == null || original == null) return original;
        Path dir = characterDir();
        Path skinFile = dir.resolve("skin.png");
        Path capeFile = dir.resolve("cape.png");
        boolean hasSkin = Files.isRegularFile(skinFile);
        boolean hasCape = Files.isRegularFile(capeFile);
        if (!hasSkin && !hasCape) return original;

        long skinMtime = hasSkin ? safeMtime(skinFile) : 0L;
        long capeMtime = hasCape ? safeMtime(capeFile) : 0L;

        if (!downloaderReady) {
            lastCheck = System.currentTimeMillis();
            try {
                downloader = new SkinTextureDownloader(Proxy.NO_PROXY, mc.getTextureManager(), mc::execute);
                downloaderReady = true;
            } catch (Throwable err) {
                System.err.println("[LagonMods] SkinLoader konnte nicht gestartet werden: " + err);
                return original;
            }
        }

        boolean changed = (skinMtime != loadedSkinMtime) || (capeMtime != loadedCapeMtime);
        if (changed && !loading) {
            PlayerModelType model = readModel(dir);
            loading = true;
            loadedSkinMtime = skinMtime;
            loadedCapeMtime = capeMtime;
            loadedModel = model.name();
            customModel = model;
            final boolean loadSkin = hasSkin;
            final boolean loadCape = hasCape;
            try {
                if (loadSkin) {
                    Identifier id = Identifier.fromNamespaceAndPath("lagon", "skins/local_" + hashFile(skinFile));
                    downloader.downloadAndRegisterSkin(id, skinFile, "lagon://local/skin", true)
                        .thenAccept(tex -> { if (tex != null) customBody = tex; })
                        .exceptionally(err -> { System.err.println("[LagonMods] Skin konnte nicht geladen werden: " + err); return null; })
                        .whenComplete((v, e) -> { loading = false; });
                } else {
                    customBody = null;
                }
                if (loadCape) {
                    Identifier id = Identifier.fromNamespaceAndPath("lagon", "capes/local_" + hashFile(capeFile));
                    downloader.downloadAndRegisterSkin(id, capeFile, "lagon://local/cape", false)
                        .thenAccept(tex -> { if (tex != null) customCape = tex; })
                        .exceptionally(err -> { System.err.println("[LagonMods] Cape konnte nicht geladen werden: " + err); return null; });
                } else {
                    customCape = null;
                }
            } catch (Throwable err) {
                loading = false;
                System.err.println("[LagonMods] SkinLoader-Fehler: " + err);
            }
            if (!loadSkin) loading = false;
        }

        if (customBody == null && customCape == null) return original;
        try {
            ClientAsset.Texture body = customBody != null ? customBody : original.body();
            ClientAsset.Texture cape = customCape != null ? customCape : original.cape();
            ClientAsset.Texture elytra = customCape != null ? null : original.elytra();
            PlayerModelType model = customBody != null ? customModel : original.model();
            return PlayerSkin.insecure(body, cape, elytra, model);
        } catch (Throwable ignored) {
            return original;
        }
    }

    private static long safeMtime(Path file) {
        try { return Files.getLastModifiedTime(file).toMillis(); } catch (Throwable ignored) { return 0L; }
    }
}
