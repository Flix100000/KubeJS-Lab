package net.bananemdnsa.kjslab.web;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class JarTexturesTest {
    private static byte[] png(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        image.setRGB(0, 0, 0xFFFF0000);
        image.setRGB(0, height - 1, 0xFF00FF00);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        return out.toByteArray();
    }

    @Test
    void animatedTexturesShowTheirFirstFrame() throws IOException {
        BufferedImage frame = ImageIO.read(new ByteArrayInputStream(JarTextures.firstFrame(png(16, 64))));
        assertEquals(16, frame.getWidth());
        assertEquals(16, frame.getHeight());
        assertEquals(0xFFFF0000, frame.getRGB(0, 0));
    }

    @Test
    void stillTexturesStayAsTheyAre() throws IOException {
        byte[] still = png(16, 16);
        assertArrayEquals(still, JarTextures.firstFrame(still));
    }

    private static String icon(String item, Map<String, String> models) {
        return JarTextures.iconTexture(item, id -> models.containsKey(id) ? (JsonObject) JsonParser.parseString(models.get(id)) : null);
    }

    @Test
    void aFlatItemShowsItsSprite() {
        assertEquals("ae2:item/silicon", icon("ae2:item/silicon",
                Map.of("ae2:item/silicon", "{\"parent\":\"minecraft:item/generated\",\"textures\":{\"layer0\":\"ae2:item/silicon\"}}")));
    }

    @Test
    void aBlockItemShowsItsBlocksSide() {
        assertEquals("ae2:block/chiseled_quartz_block_side", icon("ae2:item/chiseled_quartz_slab", Map.of(
                "ae2:item/chiseled_quartz_slab", "{\"parent\":\"ae2:block/chiseled_quartz_slab\"}",
                "ae2:block/chiseled_quartz_slab", "{\"parent\":\"minecraft:block/slab\",\"textures\":{\"bottom\":\"ae2:block/b\",\"side\":\"ae2:block/chiseled_quartz_block_side\",\"top\":\"ae2:block/t\"}}")));
    }

    @Test
    void referencesAndParentTexturesAreFollowed() {
        assertEquals("mod:block/front", icon("mod:item/machine", Map.of(
                "mod:item/machine", "{\"parent\":\"mod:block/machine\"}",
                "mod:block/machine", "{\"parent\":\"mod:block/base\",\"textures\":{\"face\":\"mod:block/front\"}}",
                "mod:block/base", "{\"textures\":{\"particle\":\"#face\"}}")));
        // A child's texture wins over the parent's, and a bare id is a vanilla one.
        assertEquals("minecraft:block/stone", icon("mod:item/a", Map.of(
                "mod:item/a", "{\"parent\":\"mod:block/a\",\"textures\":{\"all\":\"block/stone\"}}",
                "mod:block/a", "{\"textures\":{\"all\":\"mod:block/other\"}}")));
    }

    @Test
    void withoutAModelThereIsNoAnswer() {
        assertNull(icon("mod:item/none", Map.of()));
        assertNull(icon("mod:item/loop", Map.of("mod:item/loop", "{\"textures\":{\"all\":\"#all\"}}")));
    }
}
