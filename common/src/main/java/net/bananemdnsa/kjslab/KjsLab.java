package net.bananemdnsa.kjslab;

import com.mojang.logging.LogUtils;
import dev.architectury.event.EventResult;
import dev.architectury.event.events.common.CommandPerformEvent;
import dev.architectury.event.events.common.CommandRegistrationEvent;
import dev.architectury.event.events.common.LifecycleEvent;
import dev.architectury.event.events.common.PlayerEvent;
import dev.architectury.platform.Platform;
import net.bananemdnsa.kjslab.client.ClientEditor;
import net.bananemdnsa.kjslab.client.DevWorld;
import net.bananemdnsa.kjslab.client.InspectKey;
import net.bananemdnsa.kjslab.command.EditorCommand;
import net.bananemdnsa.kjslab.net.EditorNetwork;
import net.bananemdnsa.kjslab.net.ServerTunnel;
import net.bananemdnsa.kjslab.platform.LoaderHooks;
import net.bananemdnsa.kjslab.web.DirectWeb;
import net.bananemdnsa.kjslab.web.EditorApi;
import net.minecraft.server.MinecraftServer;
import org.slf4j.Logger;

/**
 * Common entry point. {@link #init()} is called by the Forge and the Fabric mod class at mod start,
 * {@link #initClient()} in addition in a game client.
 */
public final class KjsLab {
    public static final String MOD_ID = "kjslab";
    public static final Logger LOGGER = LogUtils.getLogger();

    private static volatile MinecraftServer server;

    private KjsLab() {
    }

    /** The running server (integrated or dedicated), or null. */
    public static MinecraftServer server() {
        return server;
    }

    public static void init() {
        EditorConfig.load(Platform.getConfigFolder());
        EditorPermissions.register();
        EditorNetwork.register();
        CommandRegistrationEvent.EVENT.register((dispatcher, context, selection) -> EditorCommand.register(dispatcher));
        LifecycleEvent.SERVER_STARTING.register(started -> {
            server = started;
            ServerTunnel.start(started);
        });
        LifecycleEvent.SERVER_STARTED.register(DirectWeb::start);
        LifecycleEvent.SERVER_STOPPING.register(stopping -> {
            DirectWeb.stop();
            ServerTunnel.stop();
        });
        LifecycleEvent.SERVER_STOPPED.register(stopped -> server = null);
        // A /reload typed in the game or the console starts: its script problems are the current ones
        // from here on. (The editor's own reload keeps its start time itself.)
        CommandPerformEvent.EVENT.register(event -> {
            String command = event.getResults().getReader().getString().trim();
            if (command.startsWith("/")) {
                command = command.substring(1);
            }
            EditorApi api = ServerTunnel.api();
            if (api != null && (command.equals("reload") || command.startsWith("reload "))) {
                api.reloadStarting();
            }
            return EventResult.pass();
        });
        LoaderHooks.onDataReloaded(() -> {
            EditorApi api = ServerTunnel.api();
            if (api != null) {
                api.dataReloaded();
            }
        });
        // The commands sent while logging in were decided before a permission mod knew the player
        // (see EditorPermissions#has): send them again now, so /kjslab shows for whoever may use it.
        PlayerEvent.PLAYER_JOIN.register(player -> player.server.getCommands().sendCommands(player));
        PlayerEvent.PLAYER_QUIT.register(player -> ServerTunnel.forget(player.getUUID()));
        LOGGER.info("KubeJS Lab {} on {}", Platform.getMod(MOD_ID).getVersion(), LoaderHooks.loaderVersion());
    }

    /** Game client only, after {@link #init()}. */
    public static void initClient() {
        ClientEditor.init();
        DevWorld.init();
        InspectKey.init();
    }
}
