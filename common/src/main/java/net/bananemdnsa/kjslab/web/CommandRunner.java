package net.bananemdnsa.kjslab.web;

import net.minecraft.commands.CommandSource;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Runs a command from the editor's console as the player who sent it, with exactly that player's
 * permissions, as if typed in chat; the server console's link runs it as the console. What the
 * command answers is collected and sent back instead of going to the chat.
 */
final class CommandRunner {
    private CommandRunner() {
    }

    /**
     * @param ok    whether the command reported success (its result was above 0)
     * @param lines what the command said, in order
     */
    record Result(boolean ok, List<String> lines) {
    }

    /** Collects messages a command sends to its source. */
    private static final class Output implements CommandSource {
        final List<String> lines = new ArrayList<>();

        @Override
        public synchronized void sendSystemMessage(Component message) {
            lines.add(message.getString());
        }

        @Override
        public boolean acceptsSuccess() {
            return true;
        }

        @Override
        public boolean acceptsFailure() {
            return true;
        }

        @Override
        public boolean shouldInformAdmins() {
            return false;
        }
    }

    /**
     * @param player null for the server console
     * @throws HttpError 409 if the player is not online, so there is no one to run it as
     */
    static Result run(MinecraftServer server, UUID player, String command) throws Exception {
        String line = command.strip();
        if (line.startsWith("/")) {
            line = line.substring(1);
        }
        if (line.isEmpty()) {
            throw new HttpError(400, "Empty command");
        }
        String finalLine = line;
        return server.submit(() -> {
            Output output = new Output();
            CommandSourceStack source;
            if (player == null) {
                source = server.createCommandSourceStack();
            } else {
                ServerPlayer online = server.getPlayerList().getPlayer(player);
                if (online == null) {
                    throw new HttpError(409, "You are not online, so the command has no one to run as.");
                }
                source = online.createCommandSourceStack();
            }
            source = source.withSource(output);
            int[] result = {0};
            source = source.withCallback((context, success, value) -> result[0] = success ? Math.max(1, value) : 0);
            server.getCommands().performPrefixedCommand(source, finalLine);
            return new Result(result[0] > 0, List.copyOf(output.lines));
        }).get(30, TimeUnit.SECONDS);
    }
}
