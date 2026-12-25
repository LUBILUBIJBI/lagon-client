package lagon.testmod;

import net.fabricmc.api.ClientModInitializer;

/**
 * Winzige Fabric-Testmod, mit der Launcher-Integrationen (Mod-Liste, Aktivieren/Deaktivieren,
 * Lagon-Mods-Verzeichnis) ohne echte Mod-Abhängigkeiten getestet werden können.
 */
public class LagonTestMod implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        System.out.println("[LagonTestMod] geladen");
    }
}
