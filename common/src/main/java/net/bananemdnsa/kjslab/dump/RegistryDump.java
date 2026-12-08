package net.bananemdnsa.kjslab.dump;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import net.minecraft.advancements.Advancement;
import net.minecraft.world.level.storage.loot.LootDataType;
import net.minecraft.world.level.storage.loot.LootTable;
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
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.crafting.Ingredient;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.Property;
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
     * @param icon   the item that shows this entry, e.g. a fluid's bucket; null if there is none
     * @param states a block's state properties, for {@code minecraft:oak_log[axis=y]}; null elsewhere
     */
    public record Entry(String id, String name, String icon, List<StateProperty> states) {
    }

    /** A block state property with every value it takes and the one the block is placed with. */
    public record StateProperty(String name, List<String> values, String defaultValue) {
    }

    public record Tag(String id, List<String> values) {
    }

    public record Contents(String name, List<Entry> entries, List<Tag> tags) {
    }

    /**
     * @param output the item it makes, where the recipe has a fixed one
     * @param count  how many of it
     * @param inputs     one item per ingredient (the first that matches), to show what it is made of;
     *                   null where an ingredient matches nothing
     * @param serializer the recipe's own type as KubeJS filters name it, e.g. {@code minecraft:crafting_shaped}
     * @param uses       every item any ingredient accepts, for "used in"
     * @param width      grid width of a shaped recipe, 0 otherwise
     */
    public record RecipeId(String id, String type, String output, int count, List<String> inputs,
                           String serializer, List<String> uses, int width) {
    }

    public record RecipeIds(List<RecipeId> recipes) {
    }

    /**
     * Ids of data that datapacks load but that are no registry scripts see as one: loot tables
     * (for loot modifications), predicates, item modifiers and advancements.
     */
    public record DataIds(List<String> lootTables, List<String> predicates, List<String> itemModifiers,
                          List<String> advancements) {
    }

    /**
     * A loot table as the game has it loaded, written as the JSON a data pack would hold, so a
     * script author can start from it. Null if there is no such table.
     */
    public static String lootTable(MinecraftServer server, ResourceLocation id) throws Exception {
        return server.submit(() -> {
            if (!server.getLootData().getKeys(LootDataType.TABLE).contains(id)) {
                return null;
            }
            LootTable table = server.getLootData().getLootTable(id);
            JsonElement json = LootDataType.TABLE.parser().toJsonTree(table);
            return new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(json);
        }).get(30, TimeUnit.SECONDS);
    }

    /**
     * A recipe as the game has it loaded (from a data pack, a mod or a script), written as the
     * JSON a data pack would hold, so it can be copied or overridden. Null if there is no such recipe.
     */
    public static String recipe(MinecraftServer server, ResourceLocation id) throws Exception {
        return server.submit(() -> {
            Recipe<?> recipe = server.getRecipeManager().byKey(id).orElse(null);
            if (recipe == null) {
                return null;
            }
            JsonElement json = recipeJson(server, id);
            if (json == null) {
                // 1.20.1 recipes cannot be written back as JSON; one a mod or script made in code
                // has no file to read. Its type at least says what it is.
                com.google.gson.JsonObject type = new com.google.gson.JsonObject();
                ResourceLocation serializer = BuiltInRegistries.RECIPE_SERIALIZER.getKey(recipe.getSerializer());
                type.addProperty("type", serializer == null ? "" : serializer.toString());
                json = type;
            }
            return new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(json);
        }).get(30, TimeUnit.SECONDS);
    }

    public static DataIds dataIds(MinecraftServer server) throws Exception {
        return server.submit(() -> {
            var loot = server.getLootData();
            List<String> advancements = new ArrayList<>();
            for (Advancement advancement : server.getAdvancements().getAllAdvancements()) {
                advancements.add(advancement.getId().toString());
            }
            advancements.sort(null);
            return new DataIds(sorted(loot.getKeys(LootDataType.TABLE)),
                    sorted(loot.getKeys(LootDataType.PREDICATE)), sorted(loot.getKeys(LootDataType.MODIFIER)),
                    advancements);
        }).get(30, TimeUnit.SECONDS);
    }

    private static List<String> sorted(java.util.Collection<ResourceLocation> ids) {
        return ids.stream().map(ResourceLocation::toString).sorted().toList();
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
            entries.add(new Entry(entry.getKey().location().toString(), name(value), icon(value), states(value)));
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
            for (Recipe<?> recipe : server.getRecipeManager().getRecipes()) {
                ResourceLocation type = server.registryAccess().registryOrThrow(Registries.RECIPE_TYPE).getKey(recipe.getType());
                String output = null;
                int count = 0;
                List<String> inputs = new ArrayList<>();
                java.util.TreeSet<String> uses = new java.util.TreeSet<>();
                ResourceLocation serializer = BuiltInRegistries.RECIPE_SERIALIZER.getKey(recipe.getSerializer());
                int width = recipe instanceof net.minecraft.world.item.crafting.ShapedRecipe shaped ? shaped.getWidth() : 0;
                try {
                    ItemStack result = recipe.getResultItem(server.registryAccess());
                    if (!result.isEmpty()) {
                        output = BuiltInRegistries.ITEM.getKey(result.getItem()).toString();
                        count = result.getCount();
                    }
                    for (Ingredient ingredient : recipe.getIngredients()) {
                        ItemStack[] items = ingredient.getItems();
                        inputs.add(items.length == 0 ? null : BuiltInRegistries.ITEM.getKey(items[0].getItem()).toString());
                        for (ItemStack item : items) {
                            uses.add(BuiltInRegistries.ITEM.getKey(item.getItem()).toString());
                        }
                    }
                } catch (RuntimeException e) {
                    // Special recipes (map cloning, dyeing ...) have no fixed result or ingredients.
                }
                if (inputs.isEmpty()) {
                    // Machine recipes of many mods (Mekanism ...) leave getIngredients() empty: read their JSON.
                    jsonInputs(server, recipe, inputs, uses);
                }
                list.add(new RecipeId(recipe.getId().toString(), type == null ? null : type.toString(), output, count, inputs,
                        serializer == null ? null : serializer.toString(), List.copyOf(uses), width));
            }
            list.sort(Comparator.comparing(RecipeId::id));
            return new RecipeIds(list);
        }).get(30, TimeUnit.SECONDS);
    }

    /**
     * The items a recipe takes, read from its JSON form: every {@code item}, {@code id} or
     * {@code tag} that names an item (or item tag) outside the result. Chemicals, fluids and
     * the like are no items and stay out.
     */
    private static void jsonInputs(MinecraftServer server, Recipe<?> recipe, List<String> inputs, java.util.Set<String> uses) {
        JsonElement json;
        try {
            json = recipeJson(server, recipe.getId());
        } catch (RuntimeException e) {
            return;
        }
        if (json != null) {
            collectInputs(json, inputs, uses);
        }
    }

    /**
     * The JSON a recipe was loaded from, read again from the data packs ({@code data/<ns>/recipes/}).
     * 1.20.1 has no way to write a loaded recipe as JSON. Null for recipes that came from no file
     * (made in code by a mod or a script).
     */
    static JsonElement recipeJson(MinecraftServer server, ResourceLocation id) {
        ResourceLocation file = new ResourceLocation(id.getNamespace(), "recipes/" + id.getPath() + ".json");
        var resource = server.getResourceManager().getResource(file);
        if (resource.isEmpty()) {
            return null;
        }
        try (java.io.Reader reader = resource.get().openAsReader()) {
            return com.google.gson.JsonParser.parseReader(reader);
        } catch (java.io.IOException | RuntimeException e) {
            return null;
        }
    }

    static void collectInputs(JsonElement json, List<String> inputs, java.util.Set<String> uses) {
        if (json.isJsonArray()) {
            json.getAsJsonArray().forEach(element -> collectInputs(element, inputs, uses));
            return;
        }
        if (!json.isJsonObject()) {
            return;
        }
        com.google.gson.JsonObject object = json.getAsJsonObject();
        String item = itemId(object.get("item"));
        if (item == null) {
            item = itemId(object.get("id"));
        }
        if (item != null) {
            inputs.add(item);
            uses.add(item);
            return;
        }
        if (object.get("tag") instanceof com.google.gson.JsonPrimitive tag && tag.isString()) {
            ResourceLocation id = ResourceLocation.tryParse(tag.getAsString());
            if (id != null) {
                List<String> members = new ArrayList<>();
                BuiltInRegistries.ITEM.getTag(TagKey.create(Registries.ITEM, id))
                        .ifPresent(set -> set.forEach(holder -> holder.unwrapKey().ifPresent(key -> members.add(key.location().toString()))));
                if (!members.isEmpty()) {
                    inputs.add(members.get(0));
                    uses.addAll(members);
                }
            }
            return;
        }
        for (var entry : object.entrySet()) {
            String key = entry.getKey().toLowerCase(java.util.Locale.ROOT);
            if (!key.startsWith("result") && !key.startsWith("output") && !key.equals("type")) {
                collectInputs(entry.getValue(), inputs, uses);
            }
        }
    }

    /** The id if the value is a string naming an item that exists, else null. */
    private static String itemId(JsonElement value) {
        if (!(value instanceof com.google.gson.JsonPrimitive primitive) || !primitive.isString()) {
            return null;
        }
        ResourceLocation id = ResourceLocation.tryParse(primitive.getAsString());
        return id != null && !id.getPath().equals("air") && BuiltInRegistries.ITEM.containsKey(id) ? id.toString() : null;
    }

    private static List<StateProperty> states(Object value) {
        if (!(value instanceof Block block)) {
            return null;
        }
        BlockState state = block.defaultBlockState();
        List<StateProperty> list = new ArrayList<>();
        for (Property<?> property : block.getStateDefinition().getProperties()) {
            list.add(stateProperty(property, state));
        }
        return list.isEmpty() ? null : list;
    }

    private static <T extends Comparable<T>> StateProperty stateProperty(Property<T> property, BlockState state) {
        List<String> values = property.getPossibleValues().stream().map(property::getName).toList();
        return new StateProperty(property.getName(), values, property.getName(state.getValue(property)));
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
