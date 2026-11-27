package net.bananemdnsa.kjseditor.client;

import net.bananemdnsa.kjseditor.KjsEditor;
import net.bananemdnsa.kjseditor.net.ChunkAssembler;
import net.bananemdnsa.kjseditor.net.EditorNetwork;
import net.bananemdnsa.kjseditor.net.TunnelCodec;
import net.bananemdnsa.kjseditor.web.ApiRequest;
import net.bananemdnsa.kjseditor.web.ApiResponse;
import net.bananemdnsa.kjseditor.web.HttpError;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientPacketListener;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** The player's end of the tunnel: sends API calls to the server and matches up the answers. */
public final class ClientTunnel {
    /** Answers carry whole files and file lists; the server is trusted, the cap only guards memory. */
    private static final int MAX_RESPONSE_BYTES = 16 * 1024 * 1024;

    private static final AtomicInteger NEXT_ID = new AtomicInteger();
    private static final Map<Integer, CompletableFuture<ApiResponse>> PENDING = new ConcurrentHashMap<>();
    private static final ChunkAssembler ASSEMBLER = new ChunkAssembler(MAX_RESPONSE_BYTES, 64);

    private ClientTunnel() {
    }

    /** Any thread. Completes with the server's answer, or fails if there is no server to ask. */
    public static CompletableFuture<ApiResponse> send(ApiRequest request) {
        ClientPacketListener connection = Minecraft.getInstance().getConnection();
        if (connection == null || !connection.hasChannel(EditorNetwork.RequestChunk.TYPE)) {
            return CompletableFuture.failedFuture(new HttpError(503, "Not connected to a server with the KubeJS Editor"));
        }
        int id = NEXT_ID.incrementAndGet();
        CompletableFuture<ApiResponse> answer = new CompletableFuture<>();
        PENDING.put(id, answer);
        answer.whenComplete((response, error) -> PENDING.remove(id));
        List<byte[]> chunks = TunnelCodec.split(TunnelCodec.encode(request));
        for (int i = 0; i < chunks.size(); i++) {
            // The connection queues packets onto its own thread, so this is safe from the web thread.
            connection.send(new EditorNetwork.RequestChunk(id, i, chunks.size(), chunks.get(i)));
        }
        return answer;
    }

    /** Network thread. */
    public static void receive(EditorNetwork.ResponseChunk chunk) {
        byte[] message;
        try {
            message = ASSEMBLER.accept(chunk.id(), chunk.index(), chunk.total(), chunk.data());
        } catch (IllegalArgumentException e) {
            fail(chunk.id(), new IOException("Broken answer from the server: " + e.getMessage()));
            return;
        }
        if (message == null) {
            return;
        }
        CompletableFuture<ApiResponse> answer = PENDING.get(chunk.id());
        if (answer == null) {
            return; // Its browser request already gave up.
        }
        try {
            answer.complete(TunnelCodec.decodeResponse(message));
        } catch (IOException e) {
            answer.completeExceptionally(e);
        }
    }

    /** On leaving a server: whatever is still waiting will never get an answer. */
    public static void reset() {
        ASSEMBLER.clear();
        for (Integer id : List.copyOf(PENDING.keySet())) {
            fail(id, new HttpError(503, "Disconnected from the server"));
        }
    }

    private static void fail(int id, Exception error) {
        CompletableFuture<ApiResponse> answer = PENDING.get(id);
        if (answer != null) {
            answer.completeExceptionally(error);
        } else {
            KjsEditor.LOGGER.debug("KubeJS Editor answer {} failed after its request gave up", id, error);
        }
    }
}
