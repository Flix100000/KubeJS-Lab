package net.bananemdnsa.kjseditor.command;

import com.mojang.brigadier.context.CommandContext;
import net.bananemdnsa.kjseditor.EditorPermissions;
import net.bananemdnsa.kjseditor.net.EditorNetwork;
import net.bananemdnsa.kjseditor.net.ServerTunnel;
import net.bananemdnsa.kjseditor.web.EditorApi;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.event.RegisterCommandsEvent;
import net.neoforged.neoforge.network.PacketDistributor;

/**
 * {@code /kjseditor}: tells the calling player's game to start its local web server and show a
 * link. Open to every player with at least one editor permission. Works the same in singleplayer
 * and on a dedicated server, since the editor reaches the server through the player's connection.
 */
public final class EditorCommand {
    private EditorCommand() {
    }

    public static void register(RegisterCommandsEvent event) {
        event.getDispatcher().register(Commands.literal("kjseditor")
                .requires(source -> source.getPlayer() != null && EditorPermissions.of(source.getPlayer()).any())
                .executes(EditorCommand::open));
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
            api.logOpen(player);
        }
        PacketDistributor.sendToPlayer(player, new EditorNetwork.OpenEditor());
        return 1;
    }
}
