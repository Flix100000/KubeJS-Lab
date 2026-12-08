package net.bananemdnsa.kjslab.dump;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TypingsTest {
    public static class Stack {
        public int count;

        public Stack(String id) {
        }

        public String getId() {
            return "";
        }

        public void setId(String id) {
        }

        public Filter getFilter() {
            return null;
        }

        public void setFilter(Filter filter) {
        }

        public List<Stack> split(int parts) {
            return List.of();
        }

        public Map<String, Stack> byName() {
            return Map.of();
        }

        public void each(Consumer<Stack> action) {
        }

        public void when(Filter filter) {
        }

        public Optional<Stack> maybe() {
            return Optional.empty();
        }

        public static Stack of(String id, int... counts) {
            return new Stack(id);
        }
    }

    public interface Filter {
        boolean test(Stack stack);

        default Filter not() {
            return stack -> !test(stack);
        }
    }

    /** Returns itself: unfolding it into JS function types must stop. */
    public interface Chain {
        Chain next(Chain other);
    }

    public enum Level {
        LOW, HIGH
    }

    /** A builder: returns itself, takes an enum. */
    public static class Tool {
        public Tool level(Level level) {
            return this;
        }
    }

    /** Overrides a builder method but declares the base type, like BlockBuilder.displayName(). */
    public static class Hammer extends Tool {
        @Override
        public Tool level(Level level) {
            return this;
        }

        public Hammer heavy() {
            return this;
        }
    }

    public static class Box<T> {
        public T get() {
            return null;
        }
    }

    private static final String STACK = Stack.class.getName();

    private static String generate(String scriptType, List<ClassDump.Binding> bindings, GameDump.Events events,
                                   Set<String> wrapped) {
        List<ClassReflector.ClassEntry> classes = List.of(
                ClassReflector.describe(Stack.class, null),
                ClassReflector.describe(Filter.class, null),
                ClassReflector.describe(Box.class, null),
                ClassReflector.describe(Chain.class, null),
                ClassReflector.describe(Level.class, null),
                ClassReflector.describe(Tool.class, null),
                ClassReflector.describe(Hammer.class, null));
        return Typings.generate(scriptType, classes, bindings, events, null, wrapped);
    }

    private static String classes() {
        return generate("server", List.of(), new GameDump.Events(List.of()), Set.of(STACK));
    }

    @Test
    void writesClassesInTheirPackageNamespace() {
        String out = classes();
        assertTrue(out.contains("declare namespace $J.net.bananemdnsa.kjslab.dump {"), out);
        assertTrue(out.contains("class TypingsTest$Stack {"), out);
        assertTrue(out.contains("constructor(arg0: string);"), out);
        assertTrue(out.contains("count: number;"), out);
        assertTrue(out.contains("class TypingsTest$Box<T> {"), out);
        assertTrue(out.contains("get(): T;"), out);
    }

    @Test
    void mapsJavaTypesToWhatScriptsUse() {
        String out = classes();
        String stack = "$J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack";
        assertTrue(out.contains("split(arg0: number): (" + stack + ")[];"), out);
        assertTrue(out.contains("byName(): {[key: string]: " + stack + "};"), out);
        // The callback receives real stacks, so no plain values there.
        assertTrue(out.contains("each(arg0: ((arg0: " + stack + ") => void)): void;"), out);
        assertTrue(out.contains("maybe(): any;"), out);
        assertTrue(out.contains("static of(arg0: string, ...arg1: (number)[]): " + stack + ";"), out);
    }

    @Test
    void singleMethodInterfacesAlsoTakeAFunction() {
        String out = classes();
        assertTrue(out.contains("when(arg0: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Filter | ((arg0: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack) => boolean)): void;"),
                out);
    }

    @Test
    void gettersAndSettersBecomeProperties() {
        String out = classes();
        assertTrue(out.contains("    id: string;\n"), out);
        assertEquals(1, out.split("\n    id: ", -1).length - 1, "one property for getter and setter");
    }

    @Test
    void aWiderSetterGetsItsOwnAccessor() {
        String out = classes();
        String filter = "$J.net.bananemdnsa.kjslab.dump.TypingsTest$Filter";
        // Reading gives a filter; writing also takes a plain function (or, for wrapped types, an id string).
        assertTrue(out.contains("    get filter(): " + filter + ";"), out);
        assertTrue(out.contains("    set filter(value: " + filter + " | ((arg0: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack) => boolean));"), out);
    }

    @Test
    void clientOnlyGroupsMissingOnAServerStayUsable() {
        String startup = generate("startup", List.of(), new GameDump.Events(List.of()), Set.of());
        assertTrue(startup.contains("declare const KeyBindEvents: any;"), startup);
        assertTrue(startup.contains("declare const ClientEvents: any;"), startup);
        String server = generate("server", List.of(), new GameDump.Events(List.of()), Set.of());
        assertFalse(server.contains("KeyBindEvents"), server);
    }

    @Test
    void wrappedTypesAcceptPlainValuesAsParameters() {
        String out = classes();
        assertTrue(out.contains("$Wrap<$J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack>"), out);
        assertTrue(out.contains("type $Wrap<T> = T | string | number | object;"), out);
    }

    @Test
    void eventsAndGlobalsFollowTheScriptType() {
        GameDump.Events events = new GameDump.Events(List.of(new GameDump.GroupEntry("ServerEvents", null, List.of(
                new GameDump.EventEntry("recipes", List.of("server"), STACK, null, false, null, false),
                new GameDump.EventEntry("tick", List.of("server"), null, null, false, "java.lang.String", false),
                new GameDump.EventEntry("startupOnly", List.of("startup"), null, null, false, null, false)))));
        List<ClassDump.Binding> bindings = List.of(
                new ClassDump.Binding("Stacks", List.of("server", "startup"), "class", STACK),
                new ClassDump.Binding("ServerEvents", List.of("server"), "object", "x.EventGroupWrapper"),
                new ClassDump.Binding("ClientOnly", List.of("client"), "value", "java.lang.Double"));

        String server = generate("server", bindings, events, Set.of());
        assertTrue(server.contains("declare const Stacks: typeof $J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack;"), server);
        assertFalse(server.contains("declare const ServerEvents"), "the group namespace replaces the binding");
        assertTrue(server.contains("function recipes(handler: (event: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack) => void): void;"), server);
        assertTrue(server.contains("function tick(target: string, handler: (event: any) => void): void;"), server);
        assertEquals("$BlockId", Typings.targetType("net.minecraft.resources.ResourceKey<net.minecraft.world.level.block.Block>"));
        assertEquals("$EntityId", Typings.targetType("net.minecraft.resources.ResourceKey<net.minecraft.world.entity.EntityType<?>>"));
        assertEquals("$Id", Typings.targetType("net.minecraft.resources.ResourceLocation"));
        assertTrue(server.contains("type $BlockId = string;"), server);
        assertTrue(server.contains("function tick(handler: (event: any) => void): void;"), "optional target");
        assertFalse(server.contains("startupOnly"), server);
        assertFalse(server.contains("ClientOnly"), server);

        String startup = generate("startup", bindings, events, Set.of());
        assertTrue(startup.contains("function startupOnly("), startup);
        assertFalse(startup.contains("function recipes("), startup);
    }

    @Test
    void recipesBecomeTypedCalls() {
        RecipeDump.Recipes recipes = new RecipeDump.Recipes(List.of(new RecipeDump.Namespace("minecraft", List.of(
                new RecipeDump.RecipeType("minecraft:smelting", null, false, List.of(
                        new RecipeDump.Key(List.of("result"), "item_stack", null, STACK, "output", false, null, false, List.of("result")),
                        new RecipeDump.Key(List.of("experience"), "float", null, "java.lang.Float", "output", true, "0.0", false, List.of("experience", "xp"))),
                        List.of(List.of("result"), List.of("result", "experience")), List.of("xp"))))));
        List<ClassReflector.ClassEntry> classes = List.of(ClassReflector.describe(Stack.class, null),
                new ClassReflector.ClassEntry("dev.latvian.mods.kubejs.recipe.RecipesKubeEvent", "dev.latvian.mods.kubejs.recipe",
                        "RecipesKubeEvent", "class", false, List.of(), null, List.of(), List.of(), List.of(), List.of(),
                        List.of(), null, null));
        String out = Typings.generate("server", classes, List.of(), new GameDump.Events(List.of()), recipes, Set.of(STACK));
        assertTrue(out.contains("interface $Recipe_minecraft_smelting extends Object {\n"), out);
        assertTrue(out.contains("  experience(value: number): this;\n  xp(value: number): this;\n"), out);
        assertEquals(1, out.split("xp\\(", -1).length - 1, "a key function and a schema function of the same name: once");
        assertTrue(out.contains("\"smelting\"(result: $Wrap<$J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack>): $Recipe_minecraft_smelting;"), out);
        assertTrue(out.contains("\"smelting\"(result: $Wrap<$J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack>, experience: number): $Recipe_minecraft_smelting;"), out);
        assertTrue(out.contains("declare namespace $J.dev.latvian.mods.kubejs.recipe {"), out);
        assertTrue(out.contains("interface RecipesKubeEvent {\n    recipes: {\n    \"minecraft\": {"), out);
    }

    @Test
    void selfReferencingInterfacesDoNotLoopForever() {
        String out = classes();
        String chain = "$J.net.bananemdnsa.kjslab.dump.TypingsTest$Chain";
        assertTrue(out.contains("next(arg0: " + chain + " | ((arg0: " + chain + ") => " + chain + ")): this;"), out);
    }

    @Test
    void methodsReturningTheirOwnClassReturnThis() {
        // Builders: .displayName('x').hardness(5) must keep the subclass's type through the chain.
        String out = classes();
        assertTrue(out.contains("not(): this;"), out);
        // Only the own class counts: Stack.split() returns Stack[] and stays as it is.
        assertTrue(out.contains("split(arg0: number): ($J.net.bananemdnsa.kjslab.dump.TypingsTest$Stack)[];"), out);
    }

    @Test
    void enumParametersAlsoTakeTheConstantNames() {
        // Rhino turns 'high' into Level.HIGH, as KubeJS scripts write it: .rarity('rare').
        String out = classes();
        assertTrue(out.contains("level(arg0: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Level | 'low' | 'high'): this;"), out);
    }

    @Test
    void overridesReturningABaseClassStillReturnThis() {
        // hammer.level('high').heavy() must type-check: level() keeps the Hammer type.
        String out = classes();
        int hammer = out.indexOf("class TypingsTest$Hammer");
        assertTrue(hammer >= 0, out);
        String body = out.substring(hammer, out.indexOf("}\n", hammer));
        assertTrue(body.contains("level(arg0: $J.net.bananemdnsa.kjslab.dump.TypingsTest$Level | 'low' | 'high'): this;"), body);
        assertTrue(body.contains("heavy(): this;"), body);
    }

    @Test
    void reservedNamesAreRenamed() {
        assertEquals("function_", Typings.identifier("function"));
        assertEquals("_1st", Typings.identifier("1st"));
        assertEquals("a_b", Typings.identifier("a-b"));
    }
}
