package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class LootRollLimitTest {
    private static void check(String json) {
        String problem = LootRollLimit.check(JsonParser.parseString(json));
        if (problem != null) {
            throw new IllegalArgumentException(problem);
        }
    }

    @Test
    void ordinaryTablesPass() {
        assertDoesNotThrow(() -> check("""
                {"type": "minecraft:chest", "pools": [
                  {"rolls": {"type": "minecraft:uniform", "min": 2, "max": 8}, "bonus_rolls": 0,
                   "entries": [{"type": "minecraft:item", "name": "minecraft:diamond",
                     "functions": [{"function": "minecraft:set_count", "count": 64}]}]}]}
                """));
    }

    @Test
    void poolsAskingForMillionsOfRollsAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> check("""
                {"pools": [{"rolls": 5000000, "entries": []}]}
                """));
        // Hidden in a number provider, in bonus rolls, or in a table nested in an entry.
        assertThrows(IllegalArgumentException.class, () -> check("""
                {"pools": [{"rolls": {"type": "minecraft:uniform", "min": 1, "max": 1e9}, "entries": []}]}
                """));
        assertThrows(IllegalArgumentException.class, () -> check("""
                {"pools": [{"rolls": 1, "bonus_rolls": 99999, "entries": []}]}
                """));
        assertThrows(IllegalArgumentException.class, () -> check("""
                {"pools": [{"rolls": 1, "entries": [{"type": "minecraft:loot_table",
                  "value": {"pools": [{"rolls": 2000, "entries": []}]}}]}]}
                """));
    }
}
