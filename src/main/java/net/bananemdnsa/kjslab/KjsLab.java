package net.bananemdnsa.kjslab;

import net.minecraft.server.level.ServerPlayer;
import net.neoforged.bus.api.EventPriority;
import com.mojang.logging.LogUtils;
import net.bananemdnsa.kjslab.client.ClientEditor;
import net.bananemdnsa.kjslab.client.InspectKey;
import net.bananemdnsa.kjslab.command.EditorCommand;
import net.bananemdnsa.kjslab.net.EditorNetwork;
import net.bananemdnsa.kjslab.net.ServerTunnel;
import net.bananemdnsa.kjslab.web.DirectWeb;
import net.bananemdnsa.kjslab.web.EditorApi;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.fml.config.ModConfig;
import net.neoforged.fml.loading.FMLEnvironment;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.CommandEvent;
import net.neoforged.neoforge.event.OnDatapackSyncEvent;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.event.server.ServerStartingEvent;
import net.neoforged.neoforge.event.server.ServerStoppingEvent;
import org.slf4j.Logger;

@Mod(KjsLab.MOD_ID)
public class KjsLab {
    public static final String MOD_ID = "kjslab";
    public static final Logger LOGGER = LogUtils.getLogger();

    public KjsLab(IEventBus modBus, ModContainer container) {
        container.registerConfig(ModConfig.Type.COMMON, EditorConfig.SPEC);
        modBus.addListener(EditorNetwork::register);
        NeoForge.EVENT_BUS.addListener(EditorCommand::register);
        NeoForge.EVENT_BUS.addListener(EditorPermissions::register);
        NeoForge.EVENT_BUS.addListener((ServerStartingEvent event) -> ServerTunnel.start(event.getServer()));
        NeoForge.EVENT_BUS.addListener((ServerStartedEvent event) -> DirectWeb.start(event.getServer()));
        NeoForge.EVENT_BUS.addListener((ServerStoppingEvent event) -> {
            DirectWeb.stop();
            ServerTunnel.stop();
        });
        // A /reload typed in the game or the console starts: its script problems are the current ones
        // from here on. (The editor's own reload keeps its start time itself.)
        NeoForge.EVENT_BUS.addListener((CommandEvent event) -> {
            String command = event.getParseResults().getReader().getString().trim();
            if (command.startsWith("/")) {
                command = command.substring(1);
            }
            EditorApi api = ServerTunnel.api();
            if (api != null && (command.equals("reload") || command.startsWith("reload "))) {
                api.reloadStarting();
            }
        });
        // Without a player it is a whole data reload (/reload, also from the editor), not a join.
        NeoForge.EVENT_BUS.addListener((OnDatapackSyncEvent event) -> {
            EditorApi api = ServerTunnel.api();
            if (event.getPlayer() == null && api != null) {
                api.dataReloaded();
            }
        });
        // The commands sent while logging in were decided before a permission mod knew the player
        // (see EditorPermissions#has): send them again now, so /kjslab shows for whoever may use it.
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, (PlayerEvent.PlayerLoggedInEvent event) -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                player.server.getCommands().sendCommands(player);
            }
        });
        NeoForge.EVENT_BUS.addListener((PlayerEvent.PlayerLoggedOutEvent event) ->
                ServerTunnel.forget(event.getEntity().getUUID()));
        if (FMLEnvironment.dist.isClient()) {
            ClientEditor.init();
            InspectKey.init(modBus);
        }
    }
}
