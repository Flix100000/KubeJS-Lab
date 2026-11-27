package net.bananemdnsa.kjseditor.net;

import java.io.ByteArrayOutputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Puts the pieces of messages back together. Pieces of one message arrive in order (one
 * connection), but pieces of different messages may interleave. Limits keep a broken or hostile
 * sender from filling memory: anything past them is refused.
 */
public final class ChunkAssembler {
    private final int maxBytes;
    private final int maxPending;
    private final Map<Integer, Pending> pending = new LinkedHashMap<>();

    private static final class Pending {
        final int total;
        final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int next;

        Pending(int total) {
            this.total = total;
        }
    }

    /**
     * @param maxBytes   largest message accepted
     * @param maxPending how many unfinished messages may be open at once
     */
    public ChunkAssembler(int maxBytes, int maxPending) {
        this.maxBytes = maxBytes;
        this.maxPending = maxPending;
    }

    /**
     * @return the whole message once its last piece arrived, otherwise null
     * @throws IllegalArgumentException if the piece breaks the rules; the message is dropped then
     */
    public synchronized byte[] accept(int id, int index, int total, byte[] data) {
        int maxChunks = maxBytes / TunnelCodec.CHUNK_SIZE + 1;
        if (total < 1 || total > maxChunks || data.length > TunnelCodec.CHUNK_SIZE) {
            pending.remove(id);
            throw new IllegalArgumentException("Bad piece size or count for message " + id);
        }
        Pending message = pending.get(id);
        if (message == null) {
            if (index != 0) {
                throw new IllegalArgumentException("Message " + id + " does not start with its first piece");
            }
            if (pending.size() >= maxPending) {
                throw new IllegalArgumentException("Too many unfinished messages");
            }
            message = new Pending(total);
            pending.put(id, message);
        }
        if (index != message.next || total != message.total || message.bytes.size() + data.length > maxBytes) {
            pending.remove(id);
            throw new IllegalArgumentException("Piece " + index + " of message " + id + " is out of order or too big");
        }
        message.bytes.writeBytes(data);
        message.next++;
        if (message.next < message.total) {
            return null;
        }
        pending.remove(id);
        return message.bytes.toByteArray();
    }

    public synchronized void clear() {
        pending.clear();
    }
}
