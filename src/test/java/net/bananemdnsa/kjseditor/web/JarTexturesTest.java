package net.bananemdnsa.kjseditor.web;

import org.junit.jupiter.api.Test;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;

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
}
