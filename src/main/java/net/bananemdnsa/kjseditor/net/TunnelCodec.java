package net.bananemdnsa.kjseditor.net;

import net.bananemdnsa.kjseditor.web.ApiRequest;
import net.bananemdnsa.kjseditor.web.ApiResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Turns API requests and responses into bytes and back, and cuts those bytes into pieces small
 * enough for one network packet each. Plain Java, so it can be tested without a game.
 */
public final class TunnelCodec {
    /**
     * Bytes per packet. Packets from the player to the server may carry at most 32 KiB, so this
     * leaves room for the packet's own fields.
     */
    public static final int CHUNK_SIZE = 30_000;
    private static final int MAX_HEADERS = 32;

    private TunnelCodec() {
    }

    public static byte[] encode(ApiRequest request) {
        return write(out -> {
            out.writeUTF(request.method());
            out.writeUTF(request.path());
            out.writeUTF(request.rawQuery() == null ? "" : request.rawQuery());
            out.writeInt(request.body().length);
            out.write(request.body());
            writeHeaders(out, request.headers());
        });
    }

    /** @throws IOException for anything that is not a well-formed request */
    public static ApiRequest decodeRequest(byte[] bytes) throws IOException {
        DataInputStream in = new DataInputStream(new ByteArrayInputStream(bytes));
        String method = in.readUTF();
        String path = in.readUTF();
        String query = in.readUTF();
        byte[] body = readBytes(in, bytes.length);
        return new ApiRequest(method, path, query, body, readHeaders(in));
    }

    public static byte[] encode(ApiResponse response) {
        return write(out -> {
            out.writeInt(response.status());
            out.writeUTF(response.contentType() == null ? "" : response.contentType());
            writeHeaders(out, response.headers());
            out.writeInt(response.body().length);
            out.write(response.body());
        });
    }

    public static ApiResponse decodeResponse(byte[] bytes) throws IOException {
        DataInputStream in = new DataInputStream(new ByteArrayInputStream(bytes));
        int status = in.readInt();
        String contentType = in.readUTF();
        Map<String, String> headers = readHeaders(in);
        byte[] body = readBytes(in, bytes.length);
        return new ApiResponse(status, contentType.isEmpty() ? null : contentType, headers, body);
    }

    /** At least one piece, even for no bytes at all, so every message arrives. */
    public static List<byte[]> split(byte[] bytes) {
        List<byte[]> chunks = new ArrayList<>();
        for (int start = 0; start < bytes.length || chunks.isEmpty(); start += CHUNK_SIZE) {
            chunks.add(Arrays.copyOfRange(bytes, start, Math.min(bytes.length, start + CHUNK_SIZE)));
        }
        return chunks;
    }

    private static void writeHeaders(DataOutputStream out, Map<String, String> headers) throws IOException {
        out.writeInt(headers.size());
        for (Map.Entry<String, String> header : headers.entrySet()) {
            out.writeUTF(header.getKey());
            out.writeUTF(header.getValue());
        }
    }

    private static Map<String, String> readHeaders(DataInputStream in) throws IOException {
        int count = in.readInt();
        if (count < 0 || count > MAX_HEADERS) {
            throw new IOException("Bad header count: " + count);
        }
        Map<String, String> headers = new LinkedHashMap<>();
        for (int i = 0; i < count; i++) {
            headers.put(in.readUTF(), in.readUTF());
        }
        return headers;
    }

    private static byte[] readBytes(DataInputStream in, int limit) throws IOException {
        int length = in.readInt();
        if (length < 0 || length > limit) {
            throw new IOException("Bad body length: " + length);
        }
        byte[] body = in.readNBytes(length);
        if (body.length != length) {
            throw new IOException("Body cut short");
        }
        return body;
    }

    private interface Writer {
        void write(DataOutputStream out) throws IOException;
    }

    private static byte[] write(Writer writer) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (DataOutputStream out = new DataOutputStream(bytes)) {
            writer.write(out);
        } catch (IOException e) {
            throw new UncheckedIOException(e); // Never thrown by an in-memory stream.
        }
        return bytes.toByteArray();
    }
}
