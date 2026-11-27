package net.bananemdnsa.kjseditor;

import com.mojang.logging.LogUtils;
import net.bananemdnsa.kjseditor.client.ClientEditor;
import net.bananemdnsa.kjseditor.command.EditorCommand;
import net.bananemdnsa.kjseditor.net.EditorNetwork;
import net.bananemdnsa.kjseditor.net.ServerTunnel;
import net.bananemdnsa.kjseditor.web.DirectWeb;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.fml.ModContainer;
import net.neoforged.fml.common.Mod;
import net.neoforged.fml.config.ModConfig;
import net.neoforged.fml.loading.FMLEnvironment;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.event.server.ServerStartingEvent;
import net.neoforged.neoforge.event.server.ServerStoppingEvent;
import org.slf4j.Logger;

@Mod(KjsEditor.MOD_ID)
public class KjsEditor {
    public static final String MOD_ID = "kjseditor";
    public static final Logger LOGGER = LogUtils.getLogger();

    public KjsEditor(IEventBus modBus, ModContainer container) {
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
        NeoForge.EVENT_BUS.addListener((PlayerEvent.PlayerLoggedOutEvent event) ->
                ServerTunnel.forget(event.getEntity().getUUID()));
        if (FMLEnvironment.dist.isClient()) {
            ClientEditor.init();
        }
    }
}
