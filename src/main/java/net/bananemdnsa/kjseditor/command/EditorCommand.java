package net.bananemdnsa.kjseditor.command;

import com.mojang.brigadier.context.CommandContext;
import net.bananemdnsa.kjseditor.EditorPermissions;
import net.bananemdnsa.kjseditor.net.EditorNetwork;
import net.bananemdnsa.kjseditor.net.ServerTunnel;
import net.bananemdnsa.kjseditor.web.DirectWeb;
import net.bananemdnsa.kjseditor.web.EditorApi;
import net.bananemdnsa.kjseditor.web.EditorHttpServer;
import net.minecraft.ChatFormatting;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.network.chat.ClickEvent;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.HoverEvent;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.event.RegisterCommandsEvent;
import net.neoforged.neoforge.network.PacketDistributor;

/**
 * {@code /kjseditor}: tells the calling player's game to start its local web server and show a
 * link. Works the same in singleplayer and on a dedicated server, since the editor reaches the
 * server through the player's connection.
 * <p>
 * {@code /kjseditor web}: a link to the dedicated server's own web port, if an admin turned it on.
 * Also works from the server console, which gets full access.
 */
public final class EditorCommand {
    private EditorCommand() {
    }

    public static void register(RegisterCommandsEvent event) {
        event.getDispatcher().register(Commands.literal("kjseditor")
                .requires(EditorCommand::mayUse)
                .executes(EditorCommand::open)
                .then(Commands.literal("web").executes(EditorCommand::openWeb)));
    }

    /** Players with any editor permission, and the console (which only has the web link). */
    private static boolean mayUse(CommandSourceStack source) {
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            return source.hasPermission(Commands.LEVEL_OWNERS);
        }
        return EditorPermissions.of(player).any();
    }

    private static int open(CommandContext<CommandSourceStack> context) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        if (player == null) {
            source.sendFailure(Component.translatable("kjseditor.command.playerOnly"));
            return 0;
        }
        // The web server runs in the player's game, so the mod must be installed there too.
        if (!player.connection.hasChannel(EditorNetwork.OpenEditor.TYPE)) {
            source.sendFailure(Component.translatable("kjseditor.command.clientMissing"));
            return 0;
        }
        EditorApi api = ServerTunnel.api();
        if (api != null) {
            api.logOpen(player.getGameProfile().getName(), player.getUUID(), "open");
        }
        PacketDistributor.sendToPlayer(player, new EditorNetwork.OpenEditor());
        return 1;
    }

    private static int openWeb(CommandContext<CommandSourceStack> context) {
        CommandSourceStack source = context.getSource();
        ServerPlayer player = source.getPlayer();
        EditorHttpServer.Identity who = player == null
                ? EditorHttpServer.Identity.CONSOLE
                : new EditorHttpServer.Identity(player.getUUID(), player.getGameProfile().getName());
        String url = DirectWeb.link(who);
        if (url == null) {
            source.sendFailure(Component.translatable("kjseditor.web.off"));
            return 0;
        }
        EditorApi api = ServerTunnel.api();
        if (api != null) {
            api.logOpen(who.name(), who.player(), "open web");
        }
        Component link = Component.literal(url).withStyle(style -> style
                .withColor(ChatFormatting.AQUA)
                .withUnderlined(true)
                .withClickEvent(new ClickEvent(ClickEvent.Action.OPEN_URL, url))
                .withHoverEvent(new HoverEvent(HoverEvent.Action.SHOW_TEXT,
                        Component.translatable("kjseditor.command.open.hover"))));
        // Only to whoever asked, never broadcast to other admins: the link carries the token.
        source.sendSuccess(() -> Component.translatable("kjseditor.web.link", link), false);
        return 1;
    }
}
