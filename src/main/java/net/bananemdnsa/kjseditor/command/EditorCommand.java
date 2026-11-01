package net.bananemdnsa.kjseditor.command;

import com.mojang.brigadier.context.CommandContext;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.bananemdnsa.kjseditor.web.EditorWebServer;
import net.minecraft.ChatFormatting;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.neoforged.neoforge.event.RegisterCommandsEvent;

import java.io.IOException;

/** {@code /kjseditor}: starts the local web server and hands the caller a link with the token. */
public final class EditorCommand {
    private EditorCommand() {
    }

    public static void register(RegisterCommandsEvent event) {
        event.getDispatcher().register(Commands.literal("kjseditor")
                .requires(source -> source.hasPermission(Commands.LEVEL_GAMEMASTERS))
                .executes(EditorCommand::open));
    }

    private static int open(CommandContext<CommandSourceStack> context) {
        CommandSourceStack source = context.getSource();

        // The server binds to its own loopback address. On a dedicated server that is a machine
        // the player cannot reach, so the link would lead nowhere until the packet tunnel exists.
        if (source.getServer().isDedicatedServer()) {
            source.sendFailure(Component.translatable("kjseditor.command.dedicated"));
            return 0;
        }

        String url;
        try {
            url = EditorWebServer.start(source.getServer()).url();
        } catch (IOException e) {
            KjsEditor.LOGGER.error("Could not start the editor web server", e);
            source.sendFailure(Component.translatable("kjseditor.command.failed", e.getMessage()));
            return 0;
        }

        Component link = Component.translatable("kjseditor.command.open.link").withStyle(style -> style
                .withColor(ChatFormatting.AQUA)
                .withUnderlined(true)
                .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, url))
                .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                        Component.translatable("kjseditor.command.open.hover"))));
        // Not broadcast: the link carries the token.
        source.sendSuccess(() -> Component.translatable("kjseditor.command.open", link), false);
        return 1;
    }
}
