package net.bananemdnsa.kjseditor;

import com.mojang.logging.LogUtils;
import net.bananemdnsa.kjseditor.command.EditorCommand;
import net.bananemdnsa.kjseditor.web.EditorWebServer;
import net.neoforged.fml.common.Mod;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.server.ServerStoppingEvent;
import org.slf4j.Logger;

@Mod(KjsEditor.MOD_ID)
public class KjsEditor {
    public static final String MOD_ID = "kjseditor";
    public static final Logger LOGGER = LogUtils.getLogger();

    public KjsEditor() {
        NeoForge.EVENT_BUS.addListener(EditorCommand::register);
        NeoForge.EVENT_BUS.addListener(EditorPermissions::register);
        // The token is only valid for one server session, so the web server goes with it.
        NeoForge.EVENT_BUS.addListener((ServerStoppingEvent event) -> EditorWebServer.stop());
    }
}
