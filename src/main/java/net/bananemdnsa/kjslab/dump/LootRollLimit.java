package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonElement;

import java.util.Map;

/**
 * Keeps the loot simulator from rolling a table sent as JSON that asks for absurd roll counts. A
 * pool with millions of rolls would hold the server thread inside a single roll, where the
 * simulator's time budget cannot stop it. Plain Gson, so it can be tested without a game.
 */
final class LootRollLimit {
    /** Real tables stay far below this. */
    static final int MAX_POOL_ROLLS = 1_000;

    private LootRollLimit() {
    }

    /** Null if the table is fine, else why it is refused. Looks at every depth (nested tables too). */
    static String check(JsonElement json) {
        if (json.isJsonArray()) {
            for (JsonElement element : json.getAsJsonArray()) {
                String problem = check(element);
                if (problem != null) {
                    return problem;
                }
            }
        } else if (json.isJsonObject()) {
            for (Map.Entry<String, JsonElement> entry : json.getAsJsonObject().entrySet()) {
                if ((entry.getKey().equals("rolls") || entry.getKey().equals("bonus_rolls"))
                        && largestNumber(entry.getValue()) > MAX_POOL_ROLLS) {
                    return "A pool asks for more than " + MAX_POOL_ROLLS + " rolls, which the simulator does not run.";
                }
                String problem = check(entry.getValue());
                if (problem != null) {
                    return problem;
                }
            }
        }
        return null;
    }

    /** The largest number anywhere in a value (a number provider can nest), 0 if none. */
    private static double largestNumber(JsonElement json) {
        if (json.isJsonPrimitive() && json.getAsJsonPrimitive().isNumber()) {
            return Math.abs(json.getAsDouble());
        }
        double largest = 0;
        if (json.isJsonArray()) {
            for (JsonElement element : json.getAsJsonArray()) {
                largest = Math.max(largest, largestNumber(element));
            }
        } else if (json.isJsonObject()) {
            for (JsonElement element : json.getAsJsonObject().asMap().values()) {
                largest = Math.max(largest, largestNumber(element));
            }
        }
        return largest;
    }
}
