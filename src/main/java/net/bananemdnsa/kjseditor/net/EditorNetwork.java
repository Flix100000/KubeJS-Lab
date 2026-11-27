package net.bananemdnsa.kjseditor.net;

import io.netty.buffer.ByteBuf;
import net.bananemdnsa.kjseditor.KjsEditor;
import net.bananemdnsa.kjseditor.client.ClientEditor;
import net.bananemdnsa.kjseditor.client.ClientTunnel;
import net.minecraft.network.FriendlyByteBuf;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.network.protocol.common.custom.CustomPacketPayload;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.neoforge.network.event.RegisterPayloadHandlersEvent;
import net.neoforged.neoforge.network.registration.HandlerThread;
import net.neoforged.neoforge.network.registration.PayloadRegistrar;

/**
 * The packets between a player's game and the server. The browser talks to a small web server in
 * the player's game, which passes each API call to the server in pieces ({@link RequestChunk}) and
 * gets the answer back the same way ({@link ResponseChunk}). That way the editor works on
 * dedicated servers without opening a port, and in singleplayer through the very same path.
 */
public final class EditorNetwork {
    /** Bumped when the packets change, so mismatched versions refuse to talk instead of misreading. */
    private static final String VERSION = "1";

    private EditorNetwork() {
    }

    /** Server to player: start the local web server and show the link. */
    public record OpenEditor() implements CustomPacketPayload {
        public static final Type<OpenEditor> TYPE = new Type<>(location("open_editor"));
        public static final StreamCodec<ByteBuf, OpenEditor> CODEC = StreamCodec.unit(new OpenEditor());

        @Override
        public Type<OpenEditor> type() {
            return TYPE;
        }
    }

    /** Player to server: one piece of an encoded API request. */
    public record RequestChunk(int id, int index, int total, byte[] data) implements CustomPacketPayload {
        public static final Type<RequestChunk> TYPE = new Type<>(location("request"));
        public static final StreamCodec<FriendlyByteBuf, RequestChunk> CODEC = StreamCodec.of(
                (buf, chunk) -> writeChunk(buf, chunk.id, chunk.index, chunk.total, chunk.data),
                buf -> new RequestChunk(buf.readVarInt(), buf.readVarInt(), buf.readVarInt(), readData(buf)));

        @Override
        public Type<RequestChunk> type() {
            return TYPE;
        }
    }

    /** Server to player: one piece of an encoded API response. */
    public record ResponseChunk(int id, int index, int total, byte[] data) implements CustomPacketPayload {
        public static final Type<ResponseChunk> TYPE = new Type<>(location("response"));
        public static final StreamCodec<FriendlyByteBuf, ResponseChunk> CODEC = StreamCodec.of(
                (buf, chunk) -> writeChunk(buf, chunk.id, chunk.index, chunk.total, chunk.data),
                buf -> new ResponseChunk(buf.readVarInt(), buf.readVarInt(), buf.readVarInt(), readData(buf)));

        @Override
        public Type<ResponseChunk> type() {
            return TYPE;
        }
    }

    private static ResourceLocation location(String path) {
        return ResourceLocation.fromNamespaceAndPath(KjsEditor.MOD_ID, path);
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

    public static void register(RegisterPayloadHandlersEvent event) {
        // Optional: players without the mod can still join a server that has it, and the other way
        // round. Pieces are handled on the network thread; the real work runs elsewhere anyway.
        PayloadRegistrar registrar = event.registrar(VERSION).optional().executesOn(HandlerThread.NETWORK);
        // Lambdas rather than method references, so a dedicated server never loads the client classes.
        registrar.playToClient(OpenEditor.TYPE, OpenEditor.CODEC,
                (payload, context) -> context.enqueueWork(() -> ClientEditor.open()));
        registrar.playToClient(ResponseChunk.TYPE, ResponseChunk.CODEC,
                (payload, context) -> ClientTunnel.receive(payload));
        registrar.playToServer(RequestChunk.TYPE, RequestChunk.CODEC, ServerTunnel::receive);
    }
}
