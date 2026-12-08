package net.bananemdnsa.kjslab.fabric;

import net.bananemdnsa.kjslab.KjsLab;
import net.fabricmc.api.ClientModInitializer;

public final class KjsLabFabricClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        KjsLab.initClient();
    }
}
