package net.bananemdnsa.kjslab.client;

import dev.architectury.event.events.client.ClientTickEvent;
import dev.architectury.platform.Platform;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.GameRules;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;

/**
 * Dev client only, for automated tests: with {@code -Dkjslab.devWorld=<name>} (gradle
 * {@code runClient -PdevWorld=<name>}) the game opens that world from the title screen, creating
 * it in creative with cheats if it is missing, and then runs {@code /kjslab}, whose link
 * {@link ClientEditor} writes to the log. Nothing happens in a normal game.
 */
public final class DevWorld {
    private static final int TICKS_BEFORE_COMMAND = 60;

    private static String name;
    private static int stage;
    private static int ticks;

    private DevWorld() {
    }

    public static void init() {
        name = System.getProperty("kjslab.devWorld");
        if (name == null || name.isBlank() || !Platform.isDevelopmentEnvironment()) {
            return;
        }
        KjsLab.LOGGER.info("Dev world: will open {} from the title screen", name);
        ClientTickEvent.CLIENT_POST.register(DevWorld::tick);
    }

    private static void tick(Minecraft minecraft) {
        if (stage == 0 && minecraft.screen instanceof TitleScreen) {
            stage = 1;
            KjsLab.LOGGER.info("Dev world: opening {}", name);
            if (minecraft.getLevelSource().levelExists(name)) {
                minecraft.createWorldOpenFlows().loadLevel(minecraft.screen, name);
            } else {
                LevelSettings settings = new LevelSettings(name, GameType.CREATIVE, false, Difficulty.PEACEFUL, true,
                        new GameRules(), WorldDataConfiguration.DEFAULT);
                minecraft.createWorldOpenFlows().createFreshLevel(name, settings, new WorldOptions(0, true, false),
                        WorldPresets::createNormalWorldDimensions);
            }
        } else if (stage == 1 && minecraft.player != null && minecraft.level != null && ++ticks >= TICKS_BEFORE_COMMAND) {
            stage = 2;
            minecraft.player.connection.sendCommand(KjsLab.MOD_ID);
        }
    }
}
