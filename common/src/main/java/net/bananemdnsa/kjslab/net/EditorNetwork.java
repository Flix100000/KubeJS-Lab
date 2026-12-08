package net.bananemdnsa.kjslab.net;

import dev.architectury.networking.NetworkManager;
import dev.architectury.platform.Platform;
import dev.architectury.utils.Env;
import io.netty.buffer.Unpooled;
import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.client.ClientEditor;
import net.bananemdnsa.kjslab.client.ClientTunnel;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerPlayer;

/**
 * The packets between a player's game and the server. The browser talks to a small web server in
 * the player's game, which passes each API call to the server in pieces ({@link RequestChunk}) and
 * gets the answer back the same way ({@link ResponseChunk}). That way the editor works on
 * dedicated servers without opening a port, and in singleplayer through the very same path.
 */
public final class EditorNetwork {
    /** Bumped when the packets change, so mismatched versions refuse to talk instead of misreading. */
    private static final String VERSION = "3";

    private EditorNetwork() {
    }

    /**
     * Server to player: start the local web server and show the link. A {@code route} (like
     * {@code #/inspect/minecraft%3Astone}) opens the browser on that page right away; empty only
     * shows the link in chat.
     */
    public static final ResourceLocation OPEN_EDITOR = location("open_editor");
    /** Player to server: one piece of an encoded API request. */
    public static final ResourceLocation REQUEST = location("request");
    /** Server to player: one piece of an encoded API response. */
    public static final ResourceLocation RESPONSE = location("response");

    /** One piece of an encoded request or response. */
    public record Chunk(int id, int index, int total, byte[] data) {
        public FriendlyByteBuf encode() {
            FriendlyByteBuf buf = new FriendlyByteBuf(Unpooled.buffer());
            buf.writeUtf(VERSION);
            writeChunk(buf, id, index, total, data);
            return buf;
        }

        /** Null when the other side runs a different packet version. */
        static Chunk decode(FriendlyByteBuf buf) {
            if (!VERSION.equals(buf.readUtf(16))) {
                return null;
            }
            return new Chunk(buf.readVarInt(), buf.readVarInt(), buf.readVarInt(), readData(buf));
        }
    }

    private static ResourceLocation location(String path) {
        return new ResourceLocation(KjsLab.MOD_ID, path);
    }

    /** Whether this player's game has KubeJS Lab and can show the editor. */
    public static boolean canOpen(ServerPlayer player) {
        // Architectury 9 on Forge has the client report its C2S ids instead of the ones it can
        // receive, so a game with this mod shows up as knowing REQUEST. Fabric reports correctly.
        return NetworkManager.canPlayerReceive(player, OPEN_EDITOR) || NetworkManager.canPlayerReceive(player, REQUEST);
    }

    public static void openEditor(ServerPlayer player, String route) {
        FriendlyByteBuf buf = new FriendlyByteBuf(Unpooled.buffer());
        buf.writeUtf(VERSION);
        buf.writeUtf(route);
        NetworkManager.sendToPlayer(player, OPEN_EDITOR, buf);
    }

    private static void writeChunk(FriendlyByteBuf buf, int id, int index, int total, byte[] data) {
        buf.writeVarInt(id);
        buf.writeVarInt(index);
        buf.writeVarInt(total);
        buf.writeByteArray(data);
    }

    private static byte[] readData(FriendlyByteBuf buf) {
        return buf.readByteArray(TunnelCodec.CHUNK_SIZE);
    }

    /**
     * Optional both ways: players without the mod can still join a server that has it, and the other
     * way round. Pieces are handled on the network thread; the real work runs elsewhere anyway.
     */
    public static void register() {
        NetworkManager.registerReceiver(NetworkManager.Side.C2S, REQUEST, (buf, context) -> {
            Chunk chunk = Chunk.decode(buf);
            if (chunk != null && context.getPlayer() instanceof ServerPlayer player) {
                ServerTunnel.receive(chunk, player);
            }
        });
        if (Platform.getEnvironment() == Env.CLIENT) {
            registerClient();
        }
    }

    // Its own method with lambdas, so a dedicated server never loads the client classes.
    private static void registerClient() {
        NetworkManager.registerReceiver(NetworkManager.Side.S2C, OPEN_EDITOR, (buf, context) -> {
            if (VERSION.equals(buf.readUtf(16))) {
                String route = buf.readUtf();
                context.queue(() -> ClientEditor.open(route));
            }
        });
        NetworkManager.registerReceiver(NetworkManager.Side.S2C, RESPONSE, (buf, context) -> {
            Chunk chunk = Chunk.decode(buf);
            if (chunk != null) {
                ClientTunnel.receive(chunk);
            }
        });
    }
}
