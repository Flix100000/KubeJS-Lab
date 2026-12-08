package net.bananemdnsa.kjslab.client;

import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.platform.Lighting;
import com.mojang.blaze3d.platform.NativeImage;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexSorting;
import com.mojang.math.Axis;
import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.web.EditorHttpServer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.LightTexture;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.entity.EntityRenderDispatcher;
import net.minecraft.client.renderer.texture.OverlayTexture;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.packs.resources.Resource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.LiquidBlock;
import net.minecraft.world.level.block.RenderShape;
import net.minecraft.world.level.block.state.BlockState;
import org.joml.Matrix4f;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/**
 * Renders pictures for the editor into an off-screen buffer and keeps each as PNG: items the way
 * the inventory shows them (3D blocks included), blocks without an item as their block model, and
 * entities as a 3D model. Falls back to the flat texture where rendering gives nothing.
 */
final class IconRenderer implements EditorHttpServer.IconSource {
    /** Pixels per side: four times the 16 of a GUI slot, so icons stay sharp at larger sizes. */
    private static final int SIZE = 64;
    /** Entities have more detail than an item; they get a bigger picture. */
    private static final int ENTITY_SIZE = 128;
    /**
     * Entities are drawn small into a canvas twice that size, then cut to what was really drawn:
     * many models reach far past their hitbox (the ender dragon), so the hitbox alone frames badly.
     */
    private static final int ENTITY_CANVAS = ENTITY_SIZE * 2;
    private static final byte[] NONE = new byte[0];
    /** Far plane of the game's own GUI projection in 1.20.1 (it draws at z 10000 - far). */
    private static final float GUI_FAR_PLANE = 21000;

    private final Map<String, CompletableFuture<byte[]>> cache = new ConcurrentHashMap<>();
    private final Map<Integer, TextureTarget> targets = new ConcurrentHashMap<>();

    @Override
    public CompletableFuture<byte[]> item(String namespace, String path) {
        return cached("item", namespace, path, id -> {
            Optional<Item> item = BuiltInRegistries.ITEM.getOptional(id);
            if (item.isEmpty() || item.get() == Items.AIR) {
                return null;
            }
            byte[] rendered = renderItem(new ItemStack(item.get()));
            return rendered != null ? rendered : texture(id);
        });
    }

    @Override
    public CompletableFuture<byte[]> block(String namespace, String path) {
        return cached("block", namespace, path, id -> {
            Optional<Block> found = BuiltInRegistries.BLOCK.getOptional(id);
            if (found.isEmpty() || found.get() == Blocks.AIR) {
                return null;
            }
            Block block = found.get();
            // Water and lava draw nothing as a block model; their bucket says what they are.
            if (block instanceof LiquidBlock liquid) {
                return renderItem(new ItemStack(liquid.defaultBlockState().getFluidState().getType().getBucket()));
            }
            // Most blocks have an item that looks right (wall torch → torch, potatoes → potato).
            Item item = block.asItem();
            if (item != Items.AIR) {
                byte[] rendered = renderItem(new ItemStack(item));
                if (rendered != null) {
                    return rendered;
                }
            }
            // Fire, portals, crops without an item of their own: the block model itself.
            BlockState state = block.defaultBlockState();
            if (state.getRenderShape() == RenderShape.MODEL) {
                byte[] rendered = renderBlock(state);
                if (rendered != null) {
                    return rendered;
                }
            }
            return texture(id);
        });
    }

    @Override
    public CompletableFuture<byte[]> entity(String namespace, String path) {
        return cached("entity", namespace, path, id -> {
            Optional<EntityType<?>> type = BuiltInRegistries.ENTITY_TYPE.getOptional(id);
            Minecraft minecraft = Minecraft.getInstance();
            // An entity needs a world to exist in; in the main menu there is none (the egg stands in).
            if (type.isEmpty() || minecraft.level == null) {
                return null;
            }
            Entity entity = type.get().create(minecraft.level);
            if (entity == null) {
                return null;
            }
            try {
                return renderEntity(entity);
            } finally {
                entity.discard();
            }
        });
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

    /** One picture per kind and id, made once on the render thread. */
    private CompletableFuture<byte[]> cached(String kind, String namespace, String path, java.util.function.Function<ResourceLocation, byte[]> make) {
        ResourceLocation id = ResourceLocation.tryBuild(namespace, path);
        if (id == null) {
            return CompletableFuture.completedFuture(null);
        }
        return cache.computeIfAbsent(kind + ":" + id, key -> {
            CompletableFuture<byte[]> png = new CompletableFuture<>();
            // Rendering belongs on the render thread; this runs at the start of the next frame.
            Minecraft.getInstance().execute(() -> {
                try {
                    byte[] made = make.apply(id);
                    png.complete(made == null ? NONE : made);
                } catch (Throwable e) {
                    KjsLab.LOGGER.debug("Could not draw the {} picture of {}", kind, id, e);
                    png.complete(kind.equals("entity") ? NONE : texture(id));
                }
            });
            return png;
        }).thenApply(png -> png == null || png.length == 0 ? null : png);
    }

    private byte[] renderItem(ItemStack stack) {
        return draw(SIZE, false, graphics -> graphics.renderItem(stack, 0, 0));
    }

    /** A block model in the same angle and size the inventory gives block items. */
    private byte[] renderBlock(BlockState state) {
        return draw(SIZE, false, graphics -> {
            PoseStack pose = graphics.pose();
            pose.pushPose();
            pose.translate(8, 8, 150);
            pose.scale(10, -10, 10);
            pose.mulPose(Axis.XP.rotationDegrees(30));
            pose.mulPose(Axis.YP.rotationDegrees(225));
            pose.translate(-0.5, -0.5, -0.5);
            Lighting.setupFor3DItems();
            MultiBufferSource.BufferSource buffers = Minecraft.getInstance().renderBuffers().bufferSource();
            Minecraft.getInstance().getBlockRenderer().renderSingleBlock(state, pose, buffers, LightTexture.FULL_BRIGHT, OverlayTexture.NO_OVERLAY);
            buffers.endBatch();
            pose.popPose();
        });
    }

    /** An entity seen from the front-left, a little from above, filling the picture. */
    private byte[] renderEntity(Entity entity) {
        return draw(ENTITY_CANVAS, true, graphics -> {
            float height = Math.max(entity.getBbHeight(), 0.3f);
            float width = Math.max(entity.getBbWidth(), 0.3f);
            // Fit the hitbox into a third of the canvas: room for models larger than it; cut later.
            float scale = 5.5f / Math.max(height, width * 1.2f);
            entity.setYRot(0);
            entity.setXRot(0);
            if (entity instanceof LivingEntity living) {
                living.yBodyRot = 0;
                living.yHeadRot = 0;
                living.yBodyRotO = 0;
                living.yHeadRotO = 0;
            }
            PoseStack pose = graphics.pose();
            pose.pushPose();
            pose.translate(8, 8, 150);
            pose.scale(scale, scale, -scale);
            pose.mulPose(Axis.ZP.rotationDegrees(180));
            pose.mulPose(Axis.XP.rotationDegrees(-12));
            pose.mulPose(Axis.YP.rotationDegrees(210));
            pose.translate(0, -height / 2, 0);
            Lighting.setupForEntityInInventory();
            EntityRenderDispatcher dispatcher = Minecraft.getInstance().getEntityRenderDispatcher();
            dispatcher.setRenderShadow(false);
            MultiBufferSource.BufferSource buffers = Minecraft.getInstance().renderBuffers().bufferSource();
            try {
                RenderSystem.runAsFancy(() -> dispatcher.render(entity, 0, 0, 0, 0, 1, pose, buffers, LightTexture.FULL_BRIGHT));
                buffers.endBatch();
            } finally {
                dispatcher.setRenderShadow(true);
                pose.popPose();
                Lighting.setupFor3DItems();
            }
        });
    }

    /**
     * Render thread. Draws into an off-screen buffer of {@code size} pixels whose coordinates are
     * one 16-unit GUI slot, and returns it as PNG; null if nothing was drawn.
     */
    private byte[] draw(int size, boolean crop, Consumer<GuiGraphics> paint) {
        Minecraft minecraft = Minecraft.getInstance();
        TextureTarget target = targets.computeIfAbsent(size, s -> new TextureTarget(s, s, true, Minecraft.ON_OSX));
        Matrix4f projection = new Matrix4f(RenderSystem.getProjectionMatrix());
        VertexSorting sorting = RenderSystem.getVertexSorting();
        PoseStack modelView = RenderSystem.getModelViewStack();
        try {
            target.setClearColor(0, 0, 0, 0);
            target.clear(Minecraft.ON_OSX);
            target.bindWrite(true);
            // The same set-up the game uses for its GUI, scaled so one 16-pixel slot fills the buffer.
            float far = GUI_FAR_PLANE;
            RenderSystem.setProjectionMatrix(new Matrix4f().setOrtho(0, 16, 16, 0, 1000, far), VertexSorting.ORTHOGRAPHIC_Z);
            modelView.pushPose();
            modelView.setIdentity();
            modelView.translate(0, 0, 10000 - far);
            RenderSystem.applyModelViewMatrix();
            Lighting.setupFor3DItems();

            GuiGraphics graphics = new GuiGraphics(minecraft, minecraft.renderBuffers().bufferSource());
            paint.accept(graphics);
            graphics.flush();

            try (NativeImage image = new NativeImage(size, size, false)) {
                RenderSystem.bindTexture(target.getColorTextureId());
                image.downloadTexture(0, false);
                image.flipY();
                if (isEmpty(image)) {
                    return null;
                }
                if (!crop) {
                    return image.asByteArray();
                }
                try (NativeImage framed = frame(image, ENTITY_SIZE)) {
                    return framed.asByteArray();
                }
            } catch (IOException e) {
                return null;
            }
        } finally {
            modelView.popPose();
            RenderSystem.applyModelViewMatrix();
            RenderSystem.setProjectionMatrix(projection, sorting);
            minecraft.getMainRenderTarget().bindWrite(true);
        }
    }

    /**
     * The drawn part of {@code image} as a square picture of {@code out} pixels: cut to the
     * opaque pixels with a little air, centred, never stretched.
     */
    private static NativeImage frame(NativeImage image, int out) {
        int minX = image.getWidth(), minY = image.getHeight(), maxX = -1, maxY = -1;
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                if ((image.getPixelRGBA(x, y) >>> 24) > 8) {
                    minX = Math.min(minX, x);
                    maxX = Math.max(maxX, x);
                    minY = Math.min(minY, y);
                    maxY = Math.max(maxY, y);
                }
            }
        }
        int side = Math.max(maxX - minX, maxY - minY) + 1;
        side = Math.min(image.getWidth(), Math.max(16, Math.round(side * 1.08f)));
        int centreX = (minX + maxX) / 2;
        int centreY = (minY + maxY) / 2;
        int x = Math.max(0, Math.min(image.getWidth() - side, centreX - side / 2));
        int y = Math.max(0, Math.min(image.getHeight() - side, centreY - side / 2));
        NativeImage framed = new NativeImage(out, out, true);
        image.resizeSubRectTo(x, y, side, side, framed);
        return framed;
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
            ResourceLocation file = new ResourceLocation(id.getNamespace(),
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
