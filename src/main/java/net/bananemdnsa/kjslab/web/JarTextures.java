package net.bananemdnsa.kjslab.web;

import net.neoforged.fml.ModList;
import net.neoforged.neoforgespi.locating.IModFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Icons for a dedicated server's direct web port, where nothing can render: the item's flat
 * texture straight from its mod's jar. Vanilla items have none on a server (the server jar ships
 * no textures), so the browser shows a placeholder for those.
 */
final class JarTextures implements EditorHttpServer.IconSource {
    private static final byte[] NONE = new byte[0];
    private final Map<String, byte[]> cache = new ConcurrentHashMap<>();

    @Override
    public CompletableFuture<byte[]> item(String namespace, String path) {
        byte[] png = cache.computeIfAbsent(namespace + ":" + path, key -> {
            byte[] found = read(namespace, "item", path);
            if (found == null) {
                found = read(namespace, "block", path);
            }
            return found == null ? NONE : found;
        });
        return CompletableFuture.completedFuture(png.length == 0 ? null : png);
    }

    @Override
    public CompletableFuture<byte[]> texture(String namespace, String path) {
        int slash = path.indexOf('/');
        byte[] png = slash < 0 ? null : read(namespace, path.substring(0, slash), path.substring(slash + 1));
        return CompletableFuture.completedFuture(png);
    }

    private static byte[] read(String namespace, String folder, String path) {
        IModFile file = ModList.get().getModFileById(namespace) == null ? null
                : ModList.get().getModFileById(namespace).getFile();
        if (file == null) {
            return null;
        }
        Path texture = file.findResource("assets", namespace, "textures", folder, path + ".png");
        if (!Files.isRegularFile(texture)) {
            return null;
        }
        try {
            return firstFrame(Files.readAllBytes(texture));
        } catch (IOException e) {
            return null;
        }
    }

    /** Animated textures are frames stacked top to bottom; the icon is the first one. */
    static byte[] firstFrame(byte[] png) throws IOException {
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
        if (image == null || image.getHeight() <= image.getWidth()) {
            return png;
        }
        BufferedImage frame = image.getSubimage(0, 0, image.getWidth(), image.getWidth());
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(frame, "png", out);
        return out.toByteArray();
    }
}
