package net.bananemdnsa.kjslab.dump;

import net.minecraft.advancements.Advancement;
import net.minecraft.advancements.DisplayInfo;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.MinecraftServer;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Every advancement the game has loaded with its parent, icon, title and frame: what a tree of
 * them needs. Advancements without a display (recipe unlocks and the like) are listed too, with
 * no icon or title, so the page can leave them out or keep their children in place.
 */
public final class AdvancementTree {
    private AdvancementTree() {
    }

    public record Node(String id, String parent, String icon, String title, String frame) {
    }

    public static List<Node> all(MinecraftServer server) throws Exception {
        return server.submit(() -> {
            List<Node> out = new ArrayList<>();
            for (Advancement advancement : server.getAdvancements().getAllAdvancements()) {
                DisplayInfo display = advancement.getDisplay();
                out.add(new Node(
                        advancement.getId().toString(),
                        advancement.getParent() == null ? null : advancement.getParent().getId().toString(),
                        display == null ? null : BuiltInRegistries.ITEM.getKey(display.getIcon().getItem()).toString(),
                        display == null ? null : display.getTitle().getString(),
                        display == null ? null : display.getFrame().getName()));
            }
            out.sort(Comparator.comparing(Node::id));
            return out;
        }).get(30, TimeUnit.SECONDS);
    }
}
