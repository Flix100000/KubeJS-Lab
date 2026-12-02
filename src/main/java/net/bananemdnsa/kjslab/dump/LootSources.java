package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.mojang.serialization.JsonOps;
import net.minecraft.core.HolderSet;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.tags.TagKey;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.storage.loot.LootTable;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.TimeUnit;

/**
 * Which loot tables can give an item: every table the game has loaded (Minecraft's, mods', data
 * packs', scripts') written as JSON the way a data pack holds it and searched for item entries,
 * tag entries (expanded to their members) and references to other tables. Chances are not worked
 * out here; the roll simulator does that for one table.
 */
public final class LootSources {
    private LootSources() {
    }

    /** One table that can give the item; {@code via} is "item", or the tag that listed it. */
    public record Source(String table, String via) {
    }

    /** Item id to its sources, in table order. */
    public static Map<String, List<Source>> index(MinecraftServer server) throws Exception {
        return server.submit(() -> {
            var reloadable = server.reloadableRegistries();
            var context = server.registryAccess().createSerializationContext(JsonOps.INSTANCE);
            Map<String, Set<String>> direct = new HashMap<>();
            Map<String, Set<String>> references = new HashMap<>();
            for (ResourceLocation id : new java.util.TreeSet<>(reloadable.getKeys(Registries.LOOT_TABLE))) {
                LootTable table = reloadable.getLootTable(ResourceKey.create(Registries.LOOT_TABLE, id));
                JsonElement json = LootTable.DIRECT_CODEC.encodeStart(context, table).result().orElse(null);
                if (json == null) {
                    continue;
                }
                Set<String> items = new LinkedHashSet<>();
                Set<String> refs = new LinkedHashSet<>();
                walk(server, json, items, refs);
                direct.put(id.toString(), items);
                references.put(id.toString(), refs);
            }
            // A table that rolls another one can give what that one gives.
            Map<String, Set<String>> all = new HashMap<>();
            for (String table : direct.keySet()) {
                all.put(table, resolve(table, direct, references, new HashSet<>()));
            }
            Map<String, List<Source>> index = new TreeMap<>();
            for (Map.Entry<String, Set<String>> entry : all.entrySet()) {
                for (String item : entry.getValue()) {
                    // Items read as "tag|item" were found through a tag.
                    String via = "item";
                    String id = item;
                    int bar = item.indexOf('|');
                    if (bar >= 0) {
                        via = item.substring(0, bar);
                        id = item.substring(bar + 1);
                    }
                    index.computeIfAbsent(id, k -> new ArrayList<>()).add(new Source(entry.getKey(), via));
                }
            }
            return index;
        }).get(60, TimeUnit.SECONDS);
    }

    private static Set<String> resolve(String table, Map<String, Set<String>> direct, Map<String, Set<String>> references,
                                       Set<String> seen) {
        Set<String> out = new LinkedHashSet<>(direct.getOrDefault(table, Set.of()));
        if (!seen.add(table)) {
            return out;
        }
        for (String ref : references.getOrDefault(table, Set.of())) {
            for (String item : resolve(ref, direct, references, seen)) {
                String id = item.contains("|") ? item.substring(item.indexOf('|') + 1) : item;
                out.add(id);
            }
        }
        return out;
    }

    private static void walk(MinecraftServer server, JsonElement element, Set<String> items, Set<String> refs) {
        if (element.isJsonArray()) {
            for (JsonElement child : (JsonArray) element) {
                walk(server, child, items, refs);
            }
        } else if (element.isJsonObject()) {
            JsonObject object = element.getAsJsonObject();
            String type = object.has("type") && object.get("type").isJsonPrimitive() ? object.get("type").getAsString() : "";
            if (type.equals("minecraft:item") && object.has("name")) {
                items.add(object.get("name").getAsString());
            } else if (type.equals("minecraft:tag") && object.has("name")) {
                ResourceLocation tag = ResourceLocation.tryParse(object.get("name").getAsString());
                if (tag != null) {
                    BuiltInRegistries.ITEM.getTag(TagKey.create(Registries.ITEM, tag)).ifPresent((HolderSet.Named<Item> set) ->
                            set.forEach(holder -> holder.unwrapKey().ifPresent(key -> items.add("#" + tag + "|" + key.location()))));
                }
            } else if (type.equals("minecraft:loot_table") && object.has("value") && object.get("value").isJsonPrimitive()) {
                refs.add(object.get("value").getAsString());
            }
            for (Map.Entry<String, JsonElement> entry : object.entrySet()) {
                walk(server, entry.getValue(), items, refs);
            }
        }
    }
}
