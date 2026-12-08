package net.bananemdnsa.kjslab.net;

import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.web.ApiRequest;
import net.bananemdnsa.kjslab.web.ApiResponse;
import net.bananemdnsa.kjslab.web.EditorApi;
import net.bananemdnsa.kjslab.web.EditorHttpServer;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.neoforge.network.PacketDistributor;
import net.neoforged.neoforge.network.handling.IPayloadContext;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * The server end of the tunnel: joins request pieces per player, runs the API off the server thread
 * and sends the answer back in pieces.
 */
public final class ServerTunnel {
    /** A file of 2 MiB plus the request around it. */
    /** Room for the largest asset upload plus the request around it. */
    private static final int MAX_REQUEST_BYTES = net.bananemdnsa.kjslab.web.KubeJsFiles.MAX_ASSET_BYTES + 1024 * 1024;
    private static final int MAX_UNFINISHED_PER_PLAYER = 16;
    private static final int MAX_RUNNING_PER_PLAYER = 8;

    private static final Map<UUID, ChunkAssembler> ASSEMBLERS = new ConcurrentHashMap<>();
    private static final Map<UUID, AtomicInteger> RUNNING = new ConcurrentHashMap<>();
    private static volatile EditorApi api;
    private static volatile ExecutorService executor;

    private ServerTunnel() {
    }

    public static synchronized void start(MinecraftServer server) {
        stop();
        api = new EditorApi(server);
        executor = Executors.newFixedThreadPool(4, runnable -> {
            Thread thread = new Thread(runnable, "KubeJS Lab API");
            thread.setDaemon(true);
            return thread;
        });
    }

    public static synchronized void stop() {
        if (executor != null) {
            executor.shutdownNow();
        }
        executor = null;
        api = null;
        ASSEMBLERS.clear();
        RUNNING.clear();
    }

    /** Null while no server runs. */
    public static EditorApi api() {
        return api;
    }

    public static void forget(UUID player) {
        ASSEMBLERS.remove(player);
        RUNNING.remove(player);
    }

    static void receive(EditorNetwork.RequestChunk chunk, IPayloadContext context) {
        if (!(context.player() instanceof ServerPlayer player)) {
            return;
        }
        UUID uuid = player.getUUID();
        byte[] message;
        try {
            message = ASSEMBLERS.computeIfAbsent(uuid, id -> new ChunkAssembler(MAX_REQUEST_BYTES, MAX_UNFINISHED_PER_PLAYER))
                    .accept(chunk.id(), chunk.index(), chunk.total(), chunk.data());
        } catch (IllegalArgumentException e) {
            KjsLab.LOGGER.warn("Dropped a KubeJS Lab request from {}: {}", player.getGameProfile().getName(), e.getMessage());
            send(player, chunk.id(), ApiResponse.text(400, e.getMessage()));
            return;
        }
        if (message != null) {
            run(player, chunk.id(), message);
        }
    }

    private static void run(ServerPlayer player, int id, byte[] message) {
        EditorApi current = api;
        ExecutorService pool = executor;
        AtomicInteger running = RUNNING.computeIfAbsent(player.getUUID(), uuid -> new AtomicInteger());
        if (current == null || pool == null) {
            send(player, id, ApiResponse.text(503, "The server is shutting down"));
            return;
        }
        if (running.incrementAndGet() > MAX_RUNNING_PER_PLAYER) {
            running.decrementAndGet();
            send(player, id, ApiResponse.text(429, "Too many requests at once"));
            return;
        }
        UUID uuid = player.getUUID();
        String name = player.getGameProfile().getName();
        try {
            pool.execute(() -> {
                try {
                    ApiRequest request = TunnelCodec.decodeRequest(message);
                    send(player, id, current.handle(request, new EditorHttpServer.Identity(uuid, name), true));
                } catch (IOException e) {
                    send(player, id, ApiResponse.text(400, "Malformed request"));
                } catch (RuntimeException | StackOverflowError e) {
                    // Without an answer the player's browser would wait until it times out.
                    KjsLab.LOGGER.error("KubeJS Lab request from {} failed", name, e);
                    send(player, id, ApiResponse.text(500, String.valueOf(e.getMessage())));
                } finally {
                    running.decrementAndGet();
                }
            });
        } catch (RejectedExecutionException e) {
            running.decrementAndGet();
            send(player, id, ApiResponse.text(503, "The server is shutting down"));
        }
    }

    /** Safe from any thread: the connection queues packets onto its own thread. */
    private static void send(ServerPlayer player, int id, ApiResponse response) {
        List<byte[]> chunks = TunnelCodec.split(TunnelCodec.encode(response));
        for (int i = 0; i < chunks.size(); i++) {
            PacketDistributor.sendToPlayer(player, new EditorNetwork.ResponseChunk(id, i, chunks.size(), chunks.get(i)));
        }
    }
}
