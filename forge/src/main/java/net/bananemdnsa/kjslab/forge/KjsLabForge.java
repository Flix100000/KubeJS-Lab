package net.bananemdnsa.kjslab.forge;

import dev.architectury.platform.Platform;
import dev.architectury.platform.forge.EventBuses;
import dev.architectury.utils.Env;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.javafmlmod.FMLJavaModLoadingContext;

@Mod(KjsLab.MOD_ID)
public final class KjsLabForge {
    public KjsLabForge() {
        // Architectury registers its events on the mod bus it is given here.
        EventBuses.registerModEventBus(KjsLab.MOD_ID, FMLJavaModLoadingContext.get().getModEventBus());
        KjsLab.init();
        if (Platform.getEnvironment() == Env.CLIENT) {
            KjsLab.initClient();
        }
    }
}
