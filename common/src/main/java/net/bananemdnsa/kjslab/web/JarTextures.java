package net.bananemdnsa.kjslab.web;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.minecraft.resources.ResourceLocation;
import net.neoforged.fml.ModList;
import net.neoforged.fml.loading.FMLPaths;
import net.neoforged.neoforgespi.language.IModFileInfo;
import net.neoforged.neoforgespi.locating.IModFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

/**
 * Icons for a dedicated server's direct web port, where nothing can render: one flat texture
 * straight from the item's mod jar. The item model says which (a block item's model points at its
 * block's textures); without a model the texture named like the item is taken. Vanilla items have
 * none on a server (the server jar ships no textures), so the browser shows a placeholder for those.
 * The pack's own {@code kubejs/assets/} comes first, as in the game.
 */
final class JarTextures implements EditorHttpServer.IconSource {
    private static final byte[] NONE = new byte[0];
    private final Map<String, byte[]> cache = new ConcurrentHashMap<>();

    @Override
    public CompletableFuture<byte[]> item(String namespace, String path) {
        // The pack's own textures change while the editor runs (texture editor): never cached.
        if (Files.isDirectory(packAssets().resolve(namespace))) {
            byte[] png = findItem(namespace, path);
            return CompletableFuture.completedFuture(png);
        }
        byte[] png = cache.computeIfAbsent(namespace + ":" + path, key -> {
            byte[] found = findItem(namespace, path);
            return found == null ? NONE : found;
        });
        return CompletableFuture.completedFuture(png.length == 0 ? null : png);
    }

    private static byte[] findItem(String namespace, String path) {
        byte[] found = null;
        String texture = iconTexture(namespace + ":item/" + path, JarTextures::model);
        if (texture != null) {
            ResourceLocation id = ResourceLocation.tryParse(texture);
            int slash = id == null ? -1 : id.getPath().indexOf('/');
            if (slash > 0) {
                found = read(id.getNamespace(), id.getPath().substring(0, slash), id.getPath().substring(slash + 1));
            }
        }
        if (found == null) {
            found = read(namespace, "item", path);
        }
        if (found == null) {
            found = read(namespace, "block", path);
        }
        return found;
    }

    @Override
    public CompletableFuture<byte[]> texture(String namespace, String path) {
        int slash = path.indexOf('/');
        byte[] png = slash < 0 ? null : read(namespace, path.substring(0, slash), path.substring(slash + 1));
        return CompletableFuture.completedFuture(png);
    }

    /** Texture keys in the order that best stands for the whole item: its sprite, else a block face. */
    private static final List<String> FACES = List.of("layer0", "all", "side", "front", "top", "texture", "cross", "particle");

    /**
     * The texture an item model shows, as {@code namespace:folder/name}, or null. Follows the
     * model's parents ({@code models} loads one by id, null if missing) and {@code #name} references.
     */
    static String iconTexture(String modelId, Function<String, JsonObject> models) {
        Map<String, String> textures = new HashMap<>();
        String id = modelId;
        for (int depth = 0; id != null && depth < 8; depth++) {
            JsonObject model = models.apply(id);
            if (model == null) {
                break;
            }
            if (model.get("textures") instanceof JsonObject own) {
                for (Map.Entry<String, JsonElement> entry : own.entrySet()) {
                    if (entry.getValue().isJsonPrimitive()) {
                        textures.putIfAbsent(entry.getKey(), entry.getValue().getAsString());
                    }
                }
            }
            id = model.has("parent") && model.get("parent").isJsonPrimitive() ? withNamespace(model.get("parent").getAsString()) : null;
        }
        List<String> keys = new ArrayList<>(FACES);
        keys.addAll(textures.keySet());
        for (String key : keys) {
            String value = textures.get(key);
            for (int hop = 0; value != null && value.startsWith("#") && hop < 8; hop++) {
                value = textures.get(value.substring(1));
            }
            if (value != null && !value.startsWith("#")) {
                return withNamespace(value);
            }
        }
        return null;
    }

    private static String withNamespace(String id) {
        return id.contains(":") ? id : "minecraft:" + id;
    }

    private static JsonObject model(String id) {
        ResourceLocation location = ResourceLocation.tryParse(id);
        Path file = location == null ? null : resource(location.getNamespace(), "models", location.getPath() + ".json");
        if (file == null || !Files.isRegularFile(file)) {
            return null;
        }
        try {
            return JsonParser.parseString(Files.readString(file)) instanceof JsonObject json ? json : null;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static Path packAssets() {
        return FMLPaths.GAMEDIR.get().resolve("kubejs").resolve("assets");
    }

    /**
     * A file under {@code assets/<namespace>/<kind>/}: in the pack's {@code kubejs/assets/}, else in
     * the jar of the mod with that id; null if neither has it. The icon route only lets plain
     * names through (no {@code ..}), so the path stays inside.
     */
    private static Path resource(String namespace, String kind, String path) {
        Path pack = packAssets().resolve(namespace).resolve(kind).resolve(path);
        if (Files.isRegularFile(pack)) {
            return pack;
        }
        IModFileInfo info = ModList.get().getModFileById(namespace);
        IModFile file = info == null ? null : info.getFile();
        return file == null ? null : file.findResource(("assets/" + namespace + "/" + kind + "/" + path).split("/"));
    }

    private static byte[] read(String namespace, String folder, String path) {
        Path texture = resource(namespace, "textures", folder + "/" + path + ".png");
        if (texture == null || !Files.isRegularFile(texture)) {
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
