package net.bananemdnsa.kjseditor.dump;

import net.minecraft.core.Holder;
import net.minecraft.core.HolderSet;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.locale.Language;
import net.minecraft.resources.ResourceKey;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.tags.TagKey;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.crafting.RecipeHolder;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.material.Fluid;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * The ids scripts refer to: every registry with its entries and tags, and all recipe ids. Read on
 * the server thread, since tags and recipes are replaced on reload.
 */
public final class RegistryDump {
    private RegistryDump() {
    }

    public record RegistryInfo(String name, int entries, int tags) {
    }

    public record Index(List<RegistryInfo> registries) {
    }

    /**
     * @param name a display name, where the game has one in the server's language
     * @param icon the item that shows this entry, e.g. a fluid's bucket; null if there is none
     */
    public record Entry(String id, String name, String icon) {
    }

    public record Tag(String id, List<String> values) {
    }

    public record Contents(String name, List<Entry> entries, List<Tag> tags) {
    }

    public record RecipeId(String id, String type) {
    }

    public record RecipeIds(List<RecipeId> recipes) {
    }

    public static Index index(MinecraftServer server) throws Exception {
        return server.submit(() -> {
            List<RegistryInfo> list = new ArrayList<>();
            server.registryAccess().registries().forEach(entry -> {
                Registry<?> registry = entry.value();
                list.add(new RegistryInfo(entry.key().location().toString(), registry.size(), (int) registry.getTagNames().count()));
            });
            list.sort(Comparator.comparing(RegistryInfo::name));
            return new Index(list);
        }).get(30, TimeUnit.SECONDS);
    }

    /** Null if there is no such registry. */
    public static Contents contents(MinecraftServer server, String name) throws Exception {
        ResourceLocation location = ResourceLocation.tryParse(name);
        if (location == null) {
            return null;
        }
        return server.submit(() -> {
            ResourceKey<Registry<Object>> key = ResourceKey.createRegistryKey(location);
            Registry<Object> registry = server.registryAccess().registry(key).orElse(null);
            return registry == null ? null : contents(registry);
        }).get(30, TimeUnit.SECONDS);
    }

    private static <T> Contents contents(Registry<T> registry) {
        List<Entry> entries = new ArrayList<>();
        for (var entry : registry.entrySet()) {
            T value = entry.getValue();
            entries.add(new Entry(entry.getKey().location().toString(), name(value), icon(value)));
        }
        entries.sort(Comparator.comparing(Entry::id));

        List<Tag> tags = new ArrayList<>();
        registry.getTags().forEach(pair -> {
            TagKey<T> tag = pair.getFirst();
            HolderSet.Named<T> members = pair.getSecond();
            List<String> values = new ArrayList<>();
            for (Holder<T> holder : members) {
                holder.unwrapKey().ifPresent(id -> values.add(id.location().toString()));
            }
            values.sort(null);
            tags.add(new Tag(tag.location().toString(), values));
        });
        tags.sort(Comparator.comparing(Tag::id));
        return new Contents(registry.key().location().toString(), entries, tags);
    }

    public static RecipeIds recipeIds(MinecraftServer server) throws Exception {
        return server.submit(() -> {
            List<RecipeId> list = new ArrayList<>();
            for (RecipeHolder<?> holder : server.getRecipeManager().getRecipes()) {
                ResourceLocation type = server.registryAccess().registryOrThrow(Registries.RECIPE_TYPE)
                        .getKey(holder.value().getType());
                list.add(new RecipeId(holder.id().toString(), type == null ? null : type.toString()));
            }
            list.sort(Comparator.comparing(RecipeId::id));
            return new RecipeIds(list);
        }).get(30, TimeUnit.SECONDS);
    }

    /** Only where the game names things: items, blocks, entities. Null if no translation is known. */
    private static String name(Object value) {
        String key = value instanceof Item item ? item.getDescriptionId()
                : value instanceof Block block ? block.getDescriptionId()
                : value instanceof EntityType<?> type ? type.getDescriptionId()
                : null;
        if (key == null) {
            return null;
        }
        String name = Language.getInstance().getOrDefault(key);
        return name.equals(key) ? null : name;
    }

    private static String icon(Object value) {
        Item item = null;
        if (value instanceof Item it) {
            item = it;
        } else if (value instanceof Block block) {
            item = block.asItem();
        } else if (value instanceof Fluid fluid) {
            item = fluid.getBucket();
        } else if (value instanceof EntityType<?> type) {
            item = SpawnEggItem.byId(type);
        }
        if (item == null || item == Items.AIR) {
            return null;
        }
        return BuiltInRegistries.ITEM.getKey(item).toString();
    }
}
