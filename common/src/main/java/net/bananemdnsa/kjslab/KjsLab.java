package net.bananemdnsa.kjslab;

import com.mojang.logging.LogUtils;
import dev.architectury.platform.Platform;
import org.slf4j.Logger;

/**
 * Common entry point, called by the Forge and the Fabric mod class.
 *
 * <p>1.20.1 port: what the NeoForge version wires up here (config, network, commands,
 * permissions, server lifecycle, client editor, keys) comes back in milestones 1.3 and 1.4 of
 * ROADMAP-1.20.1.md, through Architectury and a small platform interface.
 */
public final class KjsLab {
    public static final String MOD_ID = "kjslab";
    public static final Logger LOGGER = LogUtils.getLogger();

    private KjsLab() {
    }

    public static void init() {
        LOGGER.info("KubeJS Lab {} on {} {}", Platform.getMod(MOD_ID).getVersion(),
                Platform.isForge() ? "Forge" : "Fabric", Platform.getMinecraftVersion());
    }
}
