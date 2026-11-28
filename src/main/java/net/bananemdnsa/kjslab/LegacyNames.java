package net.bananemdnsa.kjslab;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import net.neoforged.fml.loading.FMLPaths;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * The mod was called {@code kjseditor} before it became {@code kjslab}. What the old name left on
 * disk moves to the new one on the first start, so history, trash, audit log and settings stay.
 */
final class LegacyNames {
    private static final String OLD = "kjseditor";
    private static final Logger LOGGER = LoggerFactory.getLogger(LegacyNames.class);

    private LegacyNames() {
    }

    static void migrate() {
        move(FMLPaths.GAMEDIR.get().resolve(OLD), FMLPaths.GAMEDIR.get().resolve(KjsLab.MOD_ID));
        Path config = FMLPaths.CONFIGDIR.get();
        move(config.resolve(OLD + "-common.toml"), config.resolve(KjsLab.MOD_ID + "-common.toml"));
    }

    /** Moves {@code from} to {@code to} unless there is nothing to move or the new one already exists. */
    static boolean move(Path from, Path to) {
        if (!Files.exists(from) || Files.exists(to)) {
            return false;
        }
        try {
            Files.move(from, to);
            LOGGER.info("KubeJS Lab moved {} to {} (the mod id is now {})", from, to, KjsLab.MOD_ID);
            return true;
        } catch (IOException e) {
            LOGGER.warn("KubeJS Lab could not move {} to {}; the old files stay there", from, to, e);
            return false;
        }
    }
}
