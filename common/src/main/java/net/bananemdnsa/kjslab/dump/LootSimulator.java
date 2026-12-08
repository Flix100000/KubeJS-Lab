package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.enchantment.Enchantment;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.storage.loot.LootParams;
import net.minecraft.world.level.storage.loot.LootTable;
import net.minecraft.world.level.storage.loot.parameters.LootContextParam;
import net.minecraft.world.level.storage.loot.parameters.LootContextParamSet;
import net.minecraft.world.level.storage.loot.parameters.LootContextParams;
import net.minecraft.world.phys.Vec3;
import net.neoforged.neoforge.common.util.FakePlayer;
import net.neoforged.neoforge.common.util.FakePlayerFactory;

/**
 * Rolls a loot table many times and counts what drops, so a script author sees the drop rates
 * without breaking blocks or killing mobs. The table is the one the game has loaded, or one sent
 * as JSON (the loot form's unsaved state). The context a table type needs (block, tool, killed
 * entity, killer) is filled in as a player would cause it.
 */
public final class LootSimulator {
    public static final int MAX_ROLLS = 10_000;
    /**
     * How long the rolling may hold the server thread. A table that takes longer is rolled fewer
     * times; the result says how many rolls were done.
     */
    static final long BUDGET_NANOS = 3_000_000_000L;

    /** Thrown inside a roll that runs past the time budget. */
    private static final class OutOfTime extends RuntimeException {
        OutOfTime() {
            super(null, null, false, false);
        }
    }

    private LootSimulator() {
    }

    /**
     * @param id           a loot table the game has loaded, used when {@code json} is empty
     * @param json         a loot table as data pack JSON
     * @param tool         the item in the breaking or killing hand, e.g. a pickaxe
     * @param enchantments on that tool, by id, e.g. {@code minecraft:fortune: 3}
     * @param block        the broken block for block tables; derived from {@code blocks/<name>} if empty
     * @param entity       the killed entity for entity tables; derived from {@code entities/<name>} if empty
     * @param byPlayer     whether a player did it (for "killed by player" drops and looting)
     */
    public record Request(String id, String json, int rolls, String tool, Map<String, Integer> enchantments,
                          String block, String entity, Boolean byPlayer, Float luck) {
    }

    /**
     * @param average items per roll
     * @param chance  share of rolls with at least one
     * @param min     fewest in one roll (0 if some rolls had none)
     */
    public record Drop(String id, long total, double average, double chance, int min, int max) {
    }

    /** What was rolled with, then the results, most likely first. {@code nothing} = share of empty rolls. */
    public record Result(int rolls, String block, String entity, String tool, boolean byPlayer, List<Drop> drops,
                         double nothing) {
    }

    /** A request the simulator cannot run, with a message for the player. */
    public static final class Invalid extends RuntimeException {
        public Invalid(String message) {
            super(message);
        }
    }

    public static Result simulate(MinecraftServer server, Request request) throws Exception {
        try {
            // Loot is rolled on the server thread, where the level and the registries live.
            return server.submit(() -> run(server, request)).get(60, TimeUnit.SECONDS);
        } catch (ExecutionException e) {
            if (e.getCause() instanceof Invalid invalid) {
                throw invalid;
            }
            throw e;
        }
    }

    private static Result run(MinecraftServer server, Request request) {
        ServerLevel level = server.overworld();
        LootTable table = table(server, request);
        int rolls = Math.max(1, Math.min(MAX_ROLLS, request.rolls()));
        LootContextParamSet set = table.getParamSet();
        LootParams.Builder params = new LootParams.Builder(level);

        set(params, set, LootContextParams.ORIGIN, Vec3.atCenterOf(level.getSharedSpawnPos()));
        ItemStack tool = tool(server, request);
        set(params, set, LootContextParams.TOOL, tool);

        String blockId = null;
        if (set.isAllowed(LootContextParams.BLOCK_STATE)) {
            Block block = block(request);
            blockId = BuiltInRegistries.BLOCK.getKey(block).toString();
            set(params, set, LootContextParams.BLOCK_STATE, block.defaultBlockState());
        }

        boolean byPlayer = request.byPlayer() == null || request.byPlayer();
        FakePlayer player = null;
        if (byPlayer && (set.isAllowed(LootContextParams.LAST_DAMAGE_PLAYER) || set.isAllowed(LootContextParams.ATTACKING_ENTITY))) {
            // Looting and "killed by player" read the killer and the weapon in its hand.
            player = FakePlayerFactory.getMinecraft(level);
            player.setItemSlot(EquipmentSlot.MAINHAND, tool.copy());
            set(params, set, LootContextParams.LAST_DAMAGE_PLAYER, player);
            set(params, set, LootContextParams.ATTACKING_ENTITY, player);
            set(params, set, LootContextParams.DIRECT_ATTACKING_ENTITY, player);
        }

        String entityId = null;
        if (set.getRequired().contains(LootContextParams.THIS_ENTITY) || notEmpty(request.entity()) && set.isAllowed(LootContextParams.THIS_ENTITY)) {
            Entity entity = entity(level, request);
            entityId = BuiltInRegistries.ENTITY_TYPE.getKey(entity.getType()).toString();
            set(params, set, LootContextParams.THIS_ENTITY, entity);
            set(params, set, LootContextParams.DAMAGE_SOURCE,
                    player != null ? level.damageSources().playerAttack(player) : level.damageSources().generic());
        }
        if (request.luck() != null) {
            params.withLuck(request.luck());
        }

        List<String> missing = new ArrayList<>();
        for (LootContextParam<?> param : set.getRequired()) {
            if (params.getOptionalParameter(param) == null) {
                missing.add(param.getName().toString());
            }
        }
        if (!missing.isEmpty()) {
            throw new Invalid("This kind of loot table needs " + String.join(", ", missing) + ", which the simulator cannot provide.");
        }
        LootParams built = params.create(set);

        Map<Item, long[]> stats = new LinkedHashMap<>(); // total, rolls with any, min (in rolls with any), max
        Map<Item, Integer> roll = new HashMap<>();
        int empty = 0;
        long deadline = System.nanoTime() + BUDGET_NANOS;
        int done = 0;
        for (int i = 0; i < rolls; i++) {
            if (System.nanoTime() > deadline) {
                break;
            }
            roll.clear();
            try {
                table.getRandomItemsRaw(built, stack -> {
                    if (System.nanoTime() > deadline) {
                        throw new OutOfTime();
                    }
                    if (!stack.isEmpty()) {
                        roll.merge(stack.getItem(), stack.getCount(), Integer::sum);
                    }
                });
            } catch (OutOfTime e) {
                break; // This roll is cut short, so it is left out.
            }
            done++;
            if (roll.isEmpty()) {
                empty++;
            }
            roll.forEach((item, count) -> {
                long[] s = stats.computeIfAbsent(item, k -> new long[] {0, 0, Long.MAX_VALUE, 0});
                s[0] += count;
                s[1]++;
                s[2] = Math.min(s[2], count);
                s[3] = Math.max(s[3], count);
            });
        }
        List<Drop> drops = new ArrayList<>();
        for (Map.Entry<Item, long[]> entry : stats.entrySet()) {
            long[] s = entry.getValue();
            drops.add(new Drop(BuiltInRegistries.ITEM.getKey(entry.getKey()).toString(), s[0], (double) s[0] / done,
                    (double) s[1] / done, s[1] < done ? 0 : (int) s[2], (int) s[3]));
        }
        drops.sort(Comparator.comparingDouble(Drop::chance).reversed().thenComparing(Drop::id));
        return new Result(done, blockId, entityId, BuiltInRegistries.ITEM.getKey(tool.getItem()).toString(), player != null,
                drops, done == 0 ? 0 : (double) empty / done);
    }

    private static <T> void set(LootParams.Builder params, LootContextParamSet set, LootContextParam<T> param, T value) {
        if (set.isAllowed(param)) {
            params.withParameter(param, value);
        }
    }

    private static LootTable table(MinecraftServer server, Request request) {
        if (notEmpty(request.json())) {
            com.google.gson.JsonElement json;
            try {
                json = JsonParser.parseString(request.json());
            } catch (RuntimeException e) {
                throw new Invalid("The table cannot be read: " + e.getMessage());
            }
            String tooMany = LootRollLimit.check(json);
            if (tooMany != null) {
                throw new Invalid(tooMany);
            }
            return LootTable.DIRECT_CODEC
                    .parse(server.registryAccess().createSerializationContext(JsonOps.INSTANCE), json)
                    .getOrThrow(message -> new Invalid("The table cannot be read: " + message));
        }
        ResourceLocation id = notEmpty(request.id()) ? ResourceLocation.tryParse(request.id()) : null;
        if (id == null || !server.reloadableRegistries().getKeys(Registries.LOOT_TABLE).contains(id)) {
            throw new Invalid("No such loot table: " + request.id());
        }
        return server.reloadableRegistries().getLootTable(ResourceKey.create(Registries.LOOT_TABLE, id));
    }

    private static ItemStack tool(MinecraftServer server, Request request) {
        if (!notEmpty(request.tool())) {
            return ItemStack.EMPTY;
        }
        ResourceLocation id = ResourceLocation.tryParse(request.tool());
        Item item = id == null ? null : BuiltInRegistries.ITEM.getOptional(id).orElse(null);
        if (item == null || item == Items.AIR) {
            throw new Invalid("No such item for the tool: " + request.tool());
        }
        ItemStack stack = new ItemStack(item);
        if (request.enchantments() != null) {
            var enchantments = server.registryAccess().lookupOrThrow(Registries.ENCHANTMENT);
            request.enchantments().forEach((name, enchantmentLevel) -> {
                ResourceLocation key = ResourceLocation.tryParse(name);
                Holder<Enchantment> holder = key == null ? null
                        : enchantments.get(ResourceKey.create(Registries.ENCHANTMENT, key)).orElse(null);
                if (holder == null) {
                    throw new Invalid("No such enchantment: " + name);
                }
                if (enchantmentLevel != null && enchantmentLevel > 0) {
                    stack.enchant(holder, enchantmentLevel);
                }
            });
        }
        return stack;
    }

    /** The block a block table drops for: asked for, or named like the table (`blocks/iron_ore`). */
    private static Block block(Request request) {
        String name = notEmpty(request.block()) ? request.block() : fromTable(request.id(), "blocks/");
        ResourceLocation id = name == null ? null : ResourceLocation.tryParse(name);
        return id == null ? Blocks.STONE : BuiltInRegistries.BLOCK.getOptional(id).orElse(Blocks.STONE);
    }

    private static Entity entity(ServerLevel level, Request request) {
        String name = notEmpty(request.entity()) ? request.entity() : fromTable(request.id(), "entities/");
        ResourceLocation id = name == null ? null : ResourceLocation.tryParse(name);
        EntityType<?> type = id == null ? null : BuiltInRegistries.ENTITY_TYPE.getOptional(id).orElse(null);
        Entity entity = type == null ? null : type.create(level);
        if (entity == null) {
            throw new Invalid("Choose the entity this table is for" + (name == null ? "." : ": " + name + " cannot be made."));
        }
        entity.setPos(Vec3.atCenterOf(level.getSharedSpawnPos()));
        return entity;
    }

    /** `minecraft:blocks/iron_ore` with `blocks/` → `minecraft:iron_ore`. */
    private static String fromTable(String tableId, String folder) {
        if (!notEmpty(tableId)) {
            return null;
        }
        ResourceLocation id = ResourceLocation.tryParse(tableId);
        if (id == null || !id.getPath().startsWith(folder)) {
            return null;
        }
        return id.getNamespace() + ":" + id.getPath().substring(folder.length());
    }

    private static boolean notEmpty(String text) {
        return text != null && !text.isBlank();
    }
}
