package net.bananemdnsa.kjslab.dump;

import dev.latvian.mods.kubejs.typings.Info;
import dev.latvian.mods.rhino.Context;
import dev.latvian.mods.rhino.util.HideFromJS;
import dev.latvian.mods.rhino.util.RemapForJS;
import dev.latvian.mods.rhino.util.RemapPrefixForJS;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClassReflectorTest {
    public enum Color { RED, GREEN }

    public static class Stone {
        public static final int MAX = 64;
        public String id;
        private int hidden;

        public Stone(String id) {
            this.id = id;
        }

        public int getCount() {
            return 1;
        }

        public boolean isShiny() {
            return false;
        }

        public void setCount(int count) {
        }

        public Optional<Gem> gem() {
            return Optional.empty();
        }

        public void paint(Color color, String... notes) {
        }

        @HideFromJS
        public void internal() {
        }

        @RemapForJS("smash")
        public void breakIntoPieces() {
        }

        @Info("""
                Smashes the stone.
                  Harder means smaller pieces.""")
        public void smash(int force) {
        }

        public String describe(Context cx, int detail) {
            return "";
        }

        private void secret() {
        }
    }

    public static class Gem {
        public List<Map<String, Stone>> neighbours() {
            return List.of();
        }
    }

    @RemapPrefixForJS("kjs$")
    public interface StoneKJS {
        default String kjs$getLabel() {
            return "";
        }
    }

    public abstract static class Base {
        public Base() {
        }

        public abstract void run();
    }

    private static ClassReflector.MethodEntry method(ClassReflector.ClassEntry entry, String name) {
        return entry.methods().stream().filter(m -> m.name().equals(name)).findFirst().orElseThrow();
    }

    @Test
    void describesPublicMembersAsScriptsSeeThem() {
        ClassReflector.ClassEntry stone = ClassReflector.describe(Stone.class, "testmod");
        assertEquals("ClassReflectorTest$Stone", stone.simpleName());
        assertEquals("net.bananemdnsa.kjslab.dump", stone.packageName());
        assertEquals("class", stone.kind());
        assertEquals("testmod", stone.mod());
        assertNull(stone.error());

        List<String> names = stone.methods().stream().map(ClassReflector.MethodEntry::name).toList();
        assertFalse(names.contains("internal"), "hidden");
        assertFalse(names.contains("secret"), "private");
        assertFalse(names.contains("breakIntoPieces"), "renamed");
        assertEquals(2, names.stream().filter("smash"::equals).count(), "renamed one joins the overload");

        assertEquals("count", method(stone, "getCount").property());
        assertEquals("shiny", method(stone, "isShiny").property());
        assertEquals("count", method(stone, "setCount").property());
        assertNull(method(stone, "gem").property());
        assertEquals("java.util.Optional<net.bananemdnsa.kjslab.dump.ClassReflectorTest$Gem>", method(stone, "gem").returns());

        ClassReflector.MethodEntry describe = method(stone, "describe");
        assertEquals(1, describe.params().size(), "Rhino passes the Context itself");
        assertEquals("int", describe.params().get(0).type());

        ClassReflector.MethodEntry smash = stone.methods().stream().filter(m -> m.name().equals("smash") && m.params().size() == 1).findFirst().orElseThrow();
        assertEquals("Smashes the stone. Harder means smaller pieces.", smash.info(), "KubeJS docs on one line");
        assertNull(method(stone, "gem").info());

        ClassReflector.MethodEntry paint = method(stone, "paint");
        assertTrue(paint.varargs());
        assertEquals("java.lang.String[]", paint.params().get(1).type());

        assertEquals(1, stone.constructors().size());
        assertEquals("java.lang.String", stone.constructors().get(0).params().get(0).type());

        assertEquals(List.of("MAX", "id"), stone.fields().stream().map(ClassReflector.FieldEntry::name).toList());
        assertTrue(stone.fields().get(0).isStatic() && stone.fields().get(0).isFinal());
    }

    @Test
    void stripsTheMixinPrefixAndSkipsAbstractConstructors() {
        ClassReflector.ClassEntry face = ClassReflector.describe(StoneKJS.class, null);
        assertEquals("interface", face.kind());
        assertEquals("getLabel", face.methods().get(0).name());
        assertEquals("label", face.methods().get(0).property());

        assertTrue(ClassReflector.describe(Base.class, null).constructors().isEmpty());
        assertEquals(List.of("RED", "GREEN"), ClassReflector.describe(Color.class, null).enumConstants());
    }

    @Test
    void walksEverythingReachableButStopsAtLibraries() {
        ClassReflector.Walk walk = ClassReflector.walk(List.of(Stone.class), 100,
                type -> ClassReflector.describe(type, null));
        assertTrue(walk.classes().containsKey(Stone.class.getName()));
        assertTrue(walk.classes().containsKey(Color.class.getName()), "parameter type");
        assertTrue(walk.classes().containsKey(Gem.class.getName()), "inside Optional<...>");
        assertFalse(walk.classes().containsKey(String.class.getName()), "JDK stays a leaf");
        assertFalse(walk.classes().containsKey(Optional.class.getName()));
        assertFalse(walk.truncated());

        ClassReflector.Walk small = ClassReflector.walk(List.of(Stone.class), 1, type -> ClassReflector.describe(type, null));
        assertEquals(1, small.classes().size());
        assertTrue(small.truncated());
    }
}
