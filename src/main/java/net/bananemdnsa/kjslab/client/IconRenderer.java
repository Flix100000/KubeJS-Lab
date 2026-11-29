package net.bananemdnsa.kjslab.client;

import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.platform.Lighting;
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.VertexSorting;
import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.web.EditorHttpServer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.neoforged.neoforge.client.ClientHooks;
import org.joml.Matrix4f;
import org.joml.Matrix4fStack;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Renders item icons the way the inventory shows them, 3D blocks included, into an off-screen
 * buffer and keeps each as PNG. Falls back to the flat texture if rendering gives nothing.
 */
final class IconRenderer implements EditorHttpServer.IconSource {
    /** Pixels per side: four times the 16 of a GUI slot, so icons stay sharp at larger sizes. */
    private static final int SIZE = 64;
    private static final byte[] NONE = new byte[0];

    private final Map<String, CompletableFuture<byte[]>> cache = new ConcurrentHashMap<>();
    private TextureTarget target;

    @Override
    public CompletableFuture<byte[]> item(String namespace, String path) {
        ResourceLocation id = ResourceLocation.tryBuild(namespace, path);
        if (id == null) {
            return CompletableFuture.completedFuture(null);
        }
        return cache.computeIfAbsent(id.toString(), key -> {
            CompletableFuture<byte[]> png = new CompletableFuture<>();
            // Rendering belongs on the render thread; this runs at the start of the next frame.
            Minecraft.getInstance().execute(() -> {
                try {
                    byte[] rendered = render(id);
                    png.complete(rendered != null ? rendered : texture(id));
                } catch (Throwable e) {
                    KjsLab.LOGGER.debug("Could not render the icon of {}", id, e);
                    png.complete(texture(id));
                }
            });
            return png;
        }).thenApply(png -> png == null || png.length == 0 ? null : png);
    }

    @Override
    public CompletableFuture<byte[]> texture(String namespace, String path) {
        ResourceLocation file = ResourceLocation.tryBuild(namespace, "textures/" + path + ".png");
        if (file == null) {
            return CompletableFuture.completedFuture(null);
        }
        // Read on the game thread, where a resource reload cannot swap the packs underneath.
        return CompletableFuture.supplyAsync(() -> {
            Optional<Resource> resource = Minecraft.getInstance().getResourceManager().getResource(file);
            if (resource.isEmpty()) {
                return null;
            }
            try (InputStream in = resource.get().open()) {
                return in.readAllBytes();
            } catch (IOException e) {
                return null;
            }
        }, Minecraft.getInstance());
    }

    /** Render thread. Null if the item is unknown or draws nothing. */
    private byte[] render(ResourceLocation id) throws IOException {
        Optional<Item> item = BuiltInRegistries.ITEM.getOptional(id);
        if (item.isEmpty() || item.get() == Items.AIR) {
            return NONE;
        }
        Minecraft minecraft = Minecraft.getInstance();
        if (target == null) {
            target = new TextureTarget(SIZE, SIZE, true, Minecraft.ON_OSX);
        }
        Matrix4f projection = new Matrix4f(RenderSystem.getProjectionMatrix());
        VertexSorting sorting = RenderSystem.getVertexSorting();
        Matrix4fStack modelView = RenderSystem.getModelViewStack();
        try {
            target.setClearColor(0, 0, 0, 0);
            target.clear(Minecraft.ON_OSX);
            target.bindWrite(true);
            // The same set-up the game uses for its GUI, scaled so one 16-pixel slot fills the buffer.
            float far = ClientHooks.getGuiFarPlane();
            RenderSystem.setProjectionMatrix(new Matrix4f().setOrtho(0, 16, 16, 0, 1000, far), VertexSorting.ORTHOGRAPHIC_Z);
            modelView.pushMatrix();
            modelView.translation(0, 0, 10000 - far);
            RenderSystem.applyModelViewMatrix();
            Lighting.setupFor3DItems();

            GuiGraphics graphics = new GuiGraphics(minecraft, minecraft.renderBuffers().bufferSource());
            graphics.renderItem(new ItemStack(item.get()), 0, 0);
            graphics.flush();

            try (NativeImage image = new NativeImage(SIZE, SIZE, false)) {
                RenderSystem.bindTexture(target.getColorTextureId());
                image.downloadTexture(0, false);
                image.flipY();
                return isEmpty(image) ? null : image.asByteArray();
            }
        } finally {
            modelView.popMatrix();
            RenderSystem.applyModelViewMatrix();
            RenderSystem.setProjectionMatrix(projection, sorting);
            minecraft.getMainRenderTarget().bindWrite(true);
        }
    }

    private static boolean isEmpty(NativeImage image) {
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                if ((image.getPixelRGBA(x, y) >>> 24) != 0) {
                    return false;
                }
            }
        }
        return true;
    }

    /** The flat item (or block) texture from the loaded resource packs, or nothing. */
    private static byte[] texture(ResourceLocation id) {
        for (String folder : new String[] {"item", "block"}) {
            ResourceLocation file = ResourceLocation.fromNamespaceAndPath(id.getNamespace(),
                    "textures/" + folder + "/" + id.getPath() + ".png");
            Optional<Resource> resource = Minecraft.getInstance().getResourceManager().getResource(file);
            if (resource.isPresent()) {
                try (InputStream in = resource.get().open()) {
                    return in.readAllBytes();
                } catch (IOException e) {
                    return NONE;
                }
            }
        }
        return NONE;
    }
}
