package net.bananemdnsa.kjslab.net;

import net.bananemdnsa.kjslab.web.ApiRequest;
import net.bananemdnsa.kjslab.web.ApiResponse;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TunnelTest {
    private static byte[] reassemble(ChunkAssembler assembler, int id, byte[] message) {
        List<byte[]> chunks = TunnelCodec.split(message);
        byte[] result = null;
        for (int i = 0; i < chunks.size(); i++) {
            result = assembler.accept(id, i, chunks.size(), chunks.get(i));
            if (i < chunks.size() - 1) {
                assertNull(result);
            }
        }
        return result;
    }

    @Test
    void requestsSurviveTheRoundTrip() throws IOException {
        byte[] body = "ServerEvents.recipes(e => {})".getBytes(StandardCharsets.UTF_8);
        ApiRequest request = new ApiRequest("PUT", "/api/file", "path=server_scripts%2Fa.js&expected=abc", body);
        ApiRequest back = TunnelCodec.decodeRequest(TunnelCodec.encode(request));
        assertEquals("PUT", back.method());
        assertEquals("/api/file", back.path());
        assertEquals("server_scripts/a.js", back.query("path"));
        assertEquals("abc", back.optionalQuery("expected"));
        assertArrayEquals(body, back.body());
    }

    @Test
    void forwardedHeadersSurviveTheRoundTrip() throws IOException {
        ApiRequest request = new ApiRequest("GET", "/api/dump/events", "", new byte[0], Map.of("if-none-match", "\"abc\""));
        assertEquals("\"abc\"", TunnelCodec.decodeRequest(TunnelCodec.encode(request)).header("If-None-Match"));
    }

    @Test
    void responsesSurviveTheRoundTrip() throws IOException {
        ApiResponse response = new ApiResponse(200, "text/plain; charset=utf-8", Map.of("X-File-Hash", "ff00"),
                "hello".getBytes(StandardCharsets.UTF_8));
        ApiResponse back = TunnelCodec.decodeResponse(TunnelCodec.encode(response));
        assertEquals(200, back.status());
        assertEquals("text/plain; charset=utf-8", back.contentType());
        assertEquals(Map.of("X-File-Hash", "ff00"), back.headers());
        assertEquals("hello", new String(back.body(), StandardCharsets.UTF_8));
        assertNull(TunnelCodec.decodeResponse(TunnelCodec.encode(ApiResponse.empty(204))).contentType());
    }

    @Test
    void bigMessagesAreSplitAndJoinedAgain() {
        byte[] big = new byte[2 * 1024 * 1024 + 123];
        new Random(42).nextBytes(big);
        List<byte[]> chunks = TunnelCodec.split(big);
        assertEquals(big.length / TunnelCodec.CHUNK_SIZE + 1, chunks.size());
        assertArrayEquals(big, reassemble(new ChunkAssembler(3 * 1024 * 1024, 4), 7, big));
        assertArrayEquals(new byte[0], reassemble(new ChunkAssembler(100, 4), 1, new byte[0]));
    }

    @Test
    void interleavedMessagesStaySeparate() {
        ChunkAssembler assembler = new ChunkAssembler(1_000_000, 4);
        byte[] a = new byte[TunnelCodec.CHUNK_SIZE + 5];
        byte[] b = new byte[TunnelCodec.CHUNK_SIZE + 9];
        a[0] = 1;
        b[0] = 2;
        List<byte[]> ca = TunnelCodec.split(a);
        List<byte[]> cb = TunnelCodec.split(b);
        assertNull(assembler.accept(1, 0, 2, ca.get(0)));
        assertNull(assembler.accept(2, 0, 2, cb.get(0)));
        assertArrayEquals(b, assembler.accept(2, 1, 2, cb.get(1)));
        assertArrayEquals(a, assembler.accept(1, 1, 2, ca.get(1)));
    }

    @Test
    void refusesWhatBreaksTheLimits() {
        ChunkAssembler assembler = new ChunkAssembler(TunnelCodec.CHUNK_SIZE * 2, 1);
        byte[] piece = new byte[10];
        assertThrows(IllegalArgumentException.class, () -> assembler.accept(1, 1, 2, piece)); // no start
        assertThrows(IllegalArgumentException.class, () -> assembler.accept(1, 0, 99, piece)); // too many pieces
        assertThrows(IllegalArgumentException.class,
                () -> assembler.accept(1, 0, 1, new byte[TunnelCodec.CHUNK_SIZE + 1])); // piece too big
        assertNull(assembler.accept(1, 0, 2, piece));
        assertThrows(IllegalArgumentException.class, () -> assembler.accept(2, 0, 2, piece)); // too many open
        assertThrows(IllegalArgumentException.class, () -> assembler.accept(1, 0, 2, piece)); // out of order
        // The broken message was dropped, so a new one fits again.
        assertNull(assembler.accept(3, 0, 2, piece));
    }

    @Test
    void halfSentMessagesCannotHoldMoreThanTheTotal() {
        int max = TunnelCodec.CHUNK_SIZE * 4;
        ChunkAssembler assembler = new ChunkAssembler(max, 16, max);
        byte[] piece = new byte[TunnelCodec.CHUNK_SIZE];
        // Four messages each start with one full piece: that is all the room there is.
        for (int id = 1; id <= 4; id++) {
            assertNull(assembler.accept(id, 0, 4, piece));
        }
        assertThrows(IllegalArgumentException.class, () -> assembler.accept(5, 0, 4, piece));
        // Finishing or dropping messages frees their room again.
        assembler.clear();
        assertNull(assembler.accept(6, 0, 2, piece));
        assertArrayEquals(new byte[TunnelCodec.CHUNK_SIZE * 2], assembler.accept(6, 1, 2, piece));
        assertNull(assembler.accept(7, 0, 4, piece));
    }

    @Test
    void garbageIsNotARequest() {
        assertThrows(IOException.class, () -> TunnelCodec.decodeRequest(new byte[] {0, 5, 'a'}));
    }
}
