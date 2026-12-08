package net.bananemdnsa.kjslab.fabric;

import net.bananemdnsa.kjslab.KjsLab;
import net.fabricmc.api.ModInitializer;

public final class KjsLabFabric implements ModInitializer {
    @Override
    public void onInitialize() {
        KjsLab.init();
    }
}
