package net.bananemdnsa.kjslab.dump;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Writes TypeScript declarations for one kind of script (startup, server or client), so the
 * editor can complete names and mark mistakes. Built from the dump alone: plain Java, testable
 * without a game. Rhino is more forgiving than TypeScript, so wherever the two disagree the
 * declarations lean towards accepting what Rhino accepts.
 */
public final class Typings {
    /** Rhino turns plain JS values into these types itself (see the type wrappers). */
    private static final String HOLDER = "net.minecraft.core.Holder";
    private static final String WRAP_ALIAS ="type $Wrap<T> = T | string | number | object;";
    /** Strings that name something; the editor reads these names to suggest the right ids. */
    private static final String ID_ALIASES = "type $ItemId = string;\ntype $BlockId = string;\ntype $FluidId = string;\n"
            + "type $EntityId = string;\ntype $Id = string;";
    private static final String RECIPES_EVENT = "dev.latvian.mods.kubejs.recipe.RecipesKubeEvent";
    /** Event groups KubeJS registers only in the game client. */
    private static final List<String> CLIENT_ONLY_GROUPS = List.of("ClientEvents", "KeyBindEvents");
    private static final String RECIPE_FUNCTION = "dev.latvian.mods.kubejs.recipe.RecipeTypeFunction";
    private static final String KUBE_RECIPE = "dev.latvian.mods.kubejs.recipe.KubeRecipe";
    /**
     * Every Java package lives under this root. Without it, inside {@code dev.latvian.mods.kubejs.net}
     * the name {@code net.minecraft} would resolve to {@code dev.latvian.mods.kubejs.net.minecraft}.
     */
    static final String ROOT = "$J";

    /** Names JavaScript reserves; a Java name like these is changed where TypeScript wants an identifier. */
    private static final Set<String> RESERVED = Set.of("break", "case", "catch", "class", "const", "continue",
            "debugger", "default", "delete", "do", "else", "enum", "export", "extends", "false", "finally", "for",
            "function", "if", "import", "in", "instanceof", "new", "null", "return", "super", "switch", "this",
            "throw", "true", "try", "typeof", "var", "void", "while", "with", "yield", "let", "static", "implements",
            "interface", "package", "private", "protected", "public", "await", "arguments", "eval", "any", "type",
            "namespace", "declare", "module");

    private static final Map<String, String> BUILT_IN = Map.ofEntries(
            Map.entry("void", "void"), Map.entry("boolean", "boolean"), Map.entry("java.lang.Boolean", "boolean"),
            Map.entry("char", "string"), Map.entry("java.lang.Character", "string"),
            Map.entry("java.lang.String", "string"), Map.entry("java.lang.CharSequence", "string"),
            Map.entry("java.lang.Object", "any"), Map.entry("java.lang.Void", "void"));
    private static final Set<String> NUMBERS = Set.of("byte", "short", "int", "long", "float", "double",
            "java.lang.Byte", "java.lang.Short", "java.lang.Integer", "java.lang.Long", "java.lang.Float",
            "java.lang.Double", "java.lang.Number");
    private static final Set<String> LISTS = Set.of("java.util.List", "java.util.ArrayList", "java.util.Collection",
            "java.util.Set", "java.util.HashSet", "java.util.LinkedHashSet", "java.lang.Iterable", "java.util.Queue",
            "java.util.Deque", "java.util.SequencedCollection", "java.util.SequencedSet", "java.util.SortedSet");
    private static final Set<String> MAPS = Set.of("java.util.Map", "java.util.HashMap", "java.util.LinkedHashMap",
            "java.util.SortedMap", "java.util.TreeMap", "java.util.SequencedMap");
    /** Java's standard function shapes: scripts pass a JS function for them. Value = parameter count. */
    private static final Map<String, Integer> FUNCTIONS = Map.ofEntries(
            Map.entry("java.lang.Runnable", 0), Map.entry("java.util.function.Supplier", 0),
            Map.entry("java.util.function.Consumer", 1), Map.entry("java.util.function.Function", 1),
            Map.entry("java.util.function.Predicate", 1), Map.entry("java.util.function.UnaryOperator", 1),
            Map.entry("java.util.function.BiConsumer", 2), Map.entry("java.util.function.BiFunction", 2),
            Map.entry("java.util.function.BiPredicate", 2), Map.entry("java.util.function.BinaryOperator", 2));

    private final Map<String, ClassReflector.ClassEntry> classes = new HashMap<>();
    private final Set<String> wrapped;
    /** Inside a JS function type already: interfaces there stay plain, or self-referencing ones never end. */
    private int lambdaDepth;

    private Typings(Collection<ClassReflector.ClassEntry> classes, Set<String> wrapped) {
        for (ClassReflector.ClassEntry entry : classes) {
            this.classes.put(entry.name(), entry);
        }
        this.wrapped = wrapped;
    }

    /**
     * @param scriptType startup, server or client: decides which events and globals exist
     * @param wrapped    classes Rhino builds from plain values, which parameters then accept too
     */
    public static String generate(String scriptType, Collection<ClassReflector.ClassEntry> classes,
                                  List<ClassDump.Binding> bindings, GameDump.Events events,
                                  RecipeDump.Recipes recipes, Set<String> wrapped) {
        return generate(scriptType, classes, bindings, events, recipes, wrapped, null);
    }

    /**
     * @param builders what registry events create, so {@code event.create('x')} in
     *                 {@code StartupEvents.registry('item', ...)} is typed as an ItemBuilder; may be null
     */
    public static String generate(String scriptType, Collection<ClassReflector.ClassEntry> classes,
                                  List<ClassDump.Binding> bindings, GameDump.Events events,
                                  RecipeDump.Recipes recipes, Set<String> wrapped, BuilderDump.Builders builders) {
        Typings typings = new Typings(classes, wrapped);
        typings.builders = builders;
        return typings.write(scriptType, bindings, events, recipes);
    }

    static final String REGISTRY_EVENT = "dev.latvian.mods.kubejs.registry.RegistryKubeEvent";
    private static final String BUILDER_BASE = "dev.latvian.mods.kubejs.registry.BuilderBase";
    private BuilderDump.Builders builders;

    private String write(String scriptType, List<ClassDump.Binding> bindings, GameDump.Events events,
                         RecipeDump.Recipes recipes) {
        StringBuilder out = new StringBuilder();
        out.append("// Generated by the KubeJS Lab from the running game. Do not edit.\n");
        out.append(WRAP_ALIAS).append('\n');
        out.append(ID_ALIASES).append('\n');

        // Classes grouped by package, one namespace block each.
        Map<String, List<ClassReflector.ClassEntry>> byPackage = new TreeMap<>();
        for (ClassReflector.ClassEntry entry : classes.values()) {
            byPackage.computeIfAbsent(entry.packageName(), name -> new ArrayList<>()).add(entry);
        }
        byPackage.forEach((pkg, list) -> {
            out.append("declare namespace ").append(ROOT).append('.').append(namespace(pkg)).append(" {\n");
            for (ClassReflector.ClassEntry entry : list) {
                writeClass(out, entry);
            }
            out.append("}\n");
        });

        if (recipes != null && classes.containsKey(RECIPES_EVENT)) {
            writeRecipes(out, recipes);
        }
        // Event groups are bindings too; their namespace below carries the typed events instead.
        Set<String> groups = new java.util.HashSet<>();
        for (GameDump.GroupEntry group : events.groups()) {
            if (group.events().stream().anyMatch(event -> event.scriptTypes().contains(scriptType))) {
                groups.add(group.name());
            }
        }
        for (ClassDump.Binding binding : bindings) {
            if (binding.scriptTypes().contains(scriptType) && !groups.contains(binding.name())) {
                writeBinding(out, binding);
            }
        }
        for (GameDump.GroupEntry group : events.groups()) {
            writeGroup(out, group, scriptType);
        }
        // A dedicated server never loads the game client's own event groups, so its dump lacks them;
        // startup and client scripts written for players still use them. Untyped beats "not found".
        if (!"server".equals(scriptType)) {
            for (String name : CLIENT_ONLY_GROUPS) {
                boolean known = events.groups().stream().anyMatch(g -> g.name().equals(name))
                        || bindings.stream().anyMatch(b -> b.name().equals(name));
                if (!known) {
                    out.append("declare const ").append(name).append(": any;\n");
                }
            }
        }
        return out.toString();
    }

    // ---- Classes ----

    private void writeClass(StringBuilder out, ClassReflector.ClassEntry entry) {
        Set<String> typeParams = Set.copyOf(entry.typeParams());
        String name = identifier(entry.simpleName());
        String generics = entry.typeParams().isEmpty() ? "" : "<" + String.join(", ", entry.typeParams()) + ">";
        out.append("  class ").append(name).append(generics).append(" {\n");

        if (!entry.isAbstract() && !entry.kind().equals("interface")) {
            for (ClassReflector.MethodEntry constructor : entry.constructors()) {
                out.append("    constructor(").append(params(constructor, typeParams)).append(");\n");
            }
        }
        for (String constant : entry.enumConstants()) {
            out.append("    static readonly ").append(property(constant)).append(": ").append(reference(entry.name(), typeParams)).append(";\n");
        }

        Map<String, String> members = new LinkedHashMap<>();
        Set<String> methodNames = new java.util.HashSet<>();
        for (ClassReflector.MethodEntry method : entry.methods()) {
            methodNames.add((method.isStatic() ? "static " : "") + method.name());
        }
        for (ClassReflector.FieldEntry field : entry.fields()) {
            if (entry.name().equals(RECIPES_EVENT) && field.name().equals("recipes")) {
                continue; // Typed per recipe type below.
            }
            if (methodNames.contains((field.isStatic() ? "static " : "") + field.name())) {
                continue; // A method of the same name wins in JS as well.
            }
            String type = field.type().equals(RECIPE_FUNCTION) && classes.containsKey(RECIPE_FUNCTION)
                    // Rhino lets scripts call these directly: event.shaped(...)
                    ? qualified(RECIPE_FUNCTION) + " & ((...args: any[]) => " + recipeReturn() + ")"
                    : type(field.type(), field.isStatic() ? Set.of() : typeParams, false);
            members.put((field.isStatic() ? "static " : "") + field.name(),
                    "    " + (field.isStatic() ? "static " : "") + (field.isFinal() ? "readonly " : "")
                            + property(field.name()) + ": " + type + ";\n");
        }
        StringBuilder methods = new StringBuilder();
        // getFoo() / setFoo(x) also work as .foo in Rhino. With both, reading gives the getter's type
        // and writing takes the setter's (often wider: an id string for a ResourceLocation).
        Map<String, String> beanTypes = new LinkedHashMap<>();
        Map<String, String> setterTypes = new LinkedHashMap<>();
        Set<String> fromGetter = new java.util.HashSet<>();
        for (ClassReflector.MethodEntry method : entry.methods()) {
            if (method.name().equals("constructor")) {
                continue; // TypeScript reads any member of that name as the class constructor.
            }
            // Static members cannot use the class's type parameters in TypeScript (nor in Java).
            Set<String> scope = method.isStatic() ? Set.of() : typeParams;
            // A method returning its own class (builders: .displayName('x').hardness(5)) returns
            // `this`, so a chain keeps the type of the subclass it started with.
            String returns = !method.isStatic() && isSelfOrAncestor(entry, rawName(method.returns()))
                    ? "this"
                    : type(method.returns(), scope, false);
            methods.append("    ").append(method.isStatic() ? "static " : "").append(property(method.name()))
                    .append("(").append(params(method, scope)).append("): ").append(returns).append(";\n");
            String bean = method.property();
            String key = (method.isStatic() ? "static " : "") + bean;
            if (bean == null || members.containsKey(key) || methodNames.contains(key)
                    || (entry.name().equals(RECIPES_EVENT) && bean.equals("recipes"))) {
                continue;
            }
            boolean getter = method.params().isEmpty();
            if (!getter) {
                setterTypes.putIfAbsent(key, type(method.params().get(0).type(), scope, true));
            }
            if (fromGetter.contains(key)) {
                continue;
            }
            beanTypes.put(key, getter ? returns : type(method.params().get(0).type(), scope, true));
            if (getter) {
                fromGetter.add(key);
            }
        }
        members.values().forEach(out::append);
        beanTypes.forEach((key, type) -> {
            boolean isStatic = key.startsWith("static ");
            String bean = isStatic ? key.substring("static ".length()) : key;
            String setter = setterTypes.get(key);
            String prefix = "    " + (isStatic ? "static " : "");
            if (fromGetter.contains(key) && setter != null && !setter.equals(type)) {
                out.append(prefix).append("get ").append(property(bean)).append("(): ").append(type).append(";\n");
                out.append(prefix).append("set ").append(property(bean)).append("(value: ").append(setter).append(");\n");
            } else {
                out.append(prefix).append(property(bean)).append(": ").append(type).append(";\n");
            }
        });
        out.append(methods);
        out.append("  }\n");

        // Supertypes as an interface merged into the class: members are inherited, no conflicts on statics.
        List<String> supers = new ArrayList<>();
        if (entry.superclass() != null) {
            supers.add(entry.superclass());
        }
        supers.addAll(entry.interfaces());
        List<String> known = supers.stream().filter(s -> classes.containsKey(rawName(s)))
                .map(s -> type(s, typeParams, false)).toList();
        if (!known.isEmpty()) {
            out.append("  interface ").append(name).append(generics).append(" extends ")
                    .append(String.join(", ", known)).append(" {}\n");
        }
    }

    private String params(ClassReflector.MethodEntry method, Set<String> typeParams) {
        return params(method, typeParams, true);
    }

    /** @param passed true when the script passes these values, false when it receives them (callbacks) */
    private String params(ClassReflector.MethodEntry method, Set<String> typeParams, boolean passed) {
        List<String> out = new ArrayList<>();
        List<ClassReflector.Param> params = method.params();
        for (int i = 0; i < params.size(); i++) {
            ClassReflector.Param param = params.get(i);
            String name = param.name() == null ? "arg" + i : identifier(param.name());
            boolean last = i == params.size() - 1;
            if (method.varargs() && last && param.type().endsWith("[]")) {
                // Rhino takes either the spread values or a single array.
                String element = type(param.type().substring(0, param.type().length() - 2), typeParams, passed);
                out.add("..." + name + ": (" + element + ")[]");
            } else {
                out.add(name + ": " + type(param.type(), typeParams, passed));
            }
        }
        return String.join(", ", out);
    }

    // ---- Recipes ----

    private String recipeReturn() {
        return classes.containsKey(KUBE_RECIPE) ? qualified(KUBE_RECIPE) : "any";
    }

    /**
     * {@code event.recipes.<namespace>.<type>(...)}: one overload per argument order. Each type
     * gets its own interface, so its builder functions ({@code .xp(1)}) chain.
     */
    private void writeRecipes(StringBuilder out, RecipeDump.Recipes recipes) {
        StringBuilder namespaces = new StringBuilder();
        for (RecipeDump.Namespace ns : recipes.namespaces()) {
            namespaces.append("    ").append(quote(ns.name())).append(": {\n");
            for (RecipeDump.RecipeType type : ns.types()) {
                String result = "$Recipe_" + type.id().replaceAll("[^A-Za-z0-9]", "_");
                out.append("interface ").append(result).append(" extends ").append(recipeReturn().equals("any") ? "Object" : recipeReturn()).append(" {\n");
                Set<String> written = new java.util.HashSet<>();
                // One setter per value, e.g. .experience(0.5), typed like the value itself.
                for (RecipeDump.Key key : type.keys()) {
                    String valueType = key.type() == null ? "any" : type(key.type(), Set.of(), true);
                    for (String function : key.functions() == null ? List.<String>of() : key.functions()) {
                        if (!function.equals("constructor") && written.add(function)) {
                            out.append("  ").append(property(function)).append("(value: ").append(valueType).append("): this;\n");
                        }
                    }
                }
                for (String function : type.functions()) {
                    if (!function.equals("constructor") && written.add(function)) {
                        out.append("  ").append(property(function)).append("(...args: any[]): this;\n");
                    }
                }
                out.append("}\n");
                Map<String, RecipeDump.Key> keys = new HashMap<>();
                for (RecipeDump.Key key : type.keys()) {
                    keys.put(key.names().get(0), key);
                }
                String path = type.id().substring(type.id().indexOf(':') + 1);
                List<List<String>> constructors = type.constructors().isEmpty() ? List.of() : type.constructors();
                if (constructors.isEmpty()) {
                    namespaces.append("      ").append(quote(path)).append("(...args: any[]): ").append(result).append(";\n");
                }
                for (List<String> names : constructors) {
                    List<String> params = new ArrayList<>();
                    for (String keyName : names) {
                        RecipeDump.Key key = keys.get(keyName);
                        String type0 = key == null || key.type() == null ? "any" : type(key.type(), Set.of(), true);
                        params.add(identifier(keyName) + ": " + type0);
                    }
                    namespaces.append("      ").append(quote(path)).append("(").append(String.join(", ", params))
                            .append("): ").append(result).append(";\n");
                }
            }
            namespaces.append("    };\n");
        }
        out.append("declare namespace ").append(ROOT).append('.').append(namespace("dev.latvian.mods.kubejs.recipe")).append(" {\n");
        out.append("  interface RecipesKubeEvent {\n    recipes: {\n").append(namespaces).append("    };\n  }\n}\n");
    }

    // ---- Globals ----

    private void writeBinding(StringBuilder out, ClassDump.Binding binding) {
        String type;
        if (binding.type() != null && classes.containsKey(binding.type())) {
            type = binding.kind().equals("class") ? "typeof " + qualified(binding.type()) : reference(binding.type(), Set.of());
        } else {
            type = "any";
        }
        out.append("declare const ").append(identifier(binding.name())).append(": ").append(type).append(";\n");
    }

    private void writeGroup(StringBuilder out, GameDump.GroupEntry group, String scriptType) {
        List<GameDump.EventEntry> events = group.events().stream()
                .filter(event -> event.scriptTypes().contains(scriptType)).toList();
        if (events.isEmpty()) {
            return;
        }
        out.append("declare namespace ").append(identifier(group.name())).append(" {\n");
        for (GameDump.EventEntry event : events) {
            String eventType = event.eventClass() != null && classes.containsKey(event.eventClass())
                    ? reference(event.eventClass(), Set.of()) : "any";
            String handler = "handler: (event: " + eventType + ") => void";
            String name = identifier(event.name());
            if (event.target() != null && REGISTRY_EVENT.equals(event.eventClass()) && builders != null
                    && classes.containsKey(REGISTRY_EVENT)) {
                writeRegistryOverloads(out, name);
            }
            if (event.target() != null) {
                out.append("  function ").append(name).append("(target: ").append(targetType(event.target()))
                        .append(", ").append(handler).append("): void;\n");
            }
            if (event.target() == null || !event.targetRequired()) {
                out.append("  function ").append(name).append("(").append(handler).append("): void;\n");
            }
        }
        out.append("}\n");
    }

    /**
     * One overload per registry KubeJS has builders for: {@code create} returns the builder of the
     * default type, or of the type named in its second argument, instead of a bare BuilderBase.
     */
    private void writeRegistryOverloads(StringBuilder out, String name) {
        String fallback = classes.containsKey(BUILDER_BASE) ? reference(BUILDER_BASE, Set.of()) : "any";
        for (BuilderDump.RegistryEntry registry : builders.registries()) {
            StringBuilder creates = new StringBuilder();
            for (BuilderDump.TypeEntry type : registry.types()) {
                if (!classes.containsKey(type.builderClass())) {
                    continue;
                }
                String builder = reference(type.builderClass(), Set.of());
                if (type.type().equals(registry.defaultType())) {
                    creates.append("create(id: string): ").append(builder).append("; ");
                }
                creates.append("create(id: string, type: ").append(literals(type.type())).append("): ")
                        .append(builder).append("; ");
            }
            if (creates.isEmpty()) {
                continue;
            }
            creates.append("create(id: string, type?: string): ").append(fallback).append("; ");
            String event = "Omit<" + reference(REGISTRY_EVENT, Set.of()) + ", 'create'> & { " + creates + "}";
            out.append("  function ").append(name).append("(target: ").append(literals(registry.registry()))
                    .append(", handler: (event: ").append(event).append(") => void): void;\n");
        }
    }

    /** {@code minecraft:item} → {@code 'item' | 'minecraft:item'}: scripts may leave out the namespace. */
    private static String literals(String id) {
        String path = id.substring(id.indexOf(':') + 1);
        boolean shortens = id.startsWith("minecraft:") || id.startsWith("kubejs:");
        return shortens ? "'" + path + "' | '" + id + "'" : "'" + id + "'";
    }

    /** {@code ResourceKey<...Block>} → {@code $BlockId}; anything else that is an id → {@code $Id}. */
    static String targetType(String target) {
        String raw = target.replace(" ", "");
        if (raw.matches("net\\.minecraft\\.resources\\.ResourceKey<net\\.minecraft\\.world\\.level\\.block\\.Block>")) {
            return "$BlockId";
        }
        if (raw.matches("net\\.minecraft\\.resources\\.ResourceKey<net\\.minecraft\\.world\\.item\\.Item>")) {
            return "$ItemId";
        }
        if (raw.startsWith("net.minecraft.resources.ResourceKey<net.minecraft.world.entity.EntityType")) {
            return "$EntityId";
        }
        if (raw.matches("net\\.minecraft\\.resources\\.ResourceKey<net\\.minecraft\\.world\\.level\\.material\\.Fluid>")) {
            return "$FluidId";
        }
        if (raw.startsWith("net.minecraft.resources.ResourceKey") || raw.startsWith("net.minecraft.resources.ResourceLocation")) {
            return "$Id";
        }
        return "string";
    }

    // ---- Types ----

    /**
     * Turns a Java type as reflection writes it into TypeScript.
     *
     * @param parameter true where scripts pass a value: wrapped types also take plain values, and
     *                  single-method interfaces take a JS function
     */
    String type(String java, Set<String> typeParams, boolean parameter) {
        try {
            JavaType parsed = new Parser(java).parse();
            return convert(parsed, typeParams, parameter);
        } catch (RuntimeException e) {
            return "any"; // Something reflection wrote that this parser does not know: stay permissive.
        }
    }

    private String convert(JavaType type, Set<String> typeParams, boolean parameter) {
        if (type.union != null) {
            return String.join(" | ", type.union.stream().map(t -> convert(t, typeParams, parameter)).toList());
        }
        String base = convertBase(type, typeParams, parameter);
        return base + "[]".repeat(type.arrays);
    }

    private String convertBase(JavaType type, Set<String> typeParams, boolean parameter) {
        String name = type.name;
        if (name.equals("?")) {
            return type.args.isEmpty() ? "any" : convert(type.args.get(0), typeParams, parameter);
        }
        if (BUILT_IN.containsKey(name)) {
            return BUILT_IN.get(name);
        }
        if (NUMBERS.contains(name)) {
            return "number";
        }
        List<String> args = type.args.stream().map(arg -> convert(arg, typeParams, parameter)).toList();
        if (LISTS.contains(name)) {
            return "(" + (args.isEmpty() ? "any" : args.get(0)) + ")[]";
        }
        if (MAPS.contains(name)) {
            return "{[key: string]: " + (args.size() < 2 ? "any" : args.get(1)) + "}";
        }
        if (FUNCTIONS.containsKey(name)) {
            // The script's function receives the arguments (real objects) and returns the result
            // (which Rhino may wrap): the opposite direction of a normal parameter.
            List<String> received = type.args.stream().map(arg -> convert(arg, typeParams, false)).toList();
            List<String> returned = type.args.stream().map(arg -> convert(arg, typeParams, parameter)).toList();
            return function(name, received, returned);
        }
        if (!name.contains(".")) {
            return typeParams.contains(name) ? name : "any";
        }
        ClassReflector.ClassEntry entry = classes.get(name);
        if (entry == null) {
            return "any";
        }
        String reference = qualified(name) + typeArguments(entry, args);
        if (!parameter) {
            return reference;
        }
        List<String> forms = new ArrayList<>();
        forms.add(reference);
        String lambda = lambda(entry, typeParams);
        if (lambda != null) {
            forms.add(lambda);
        }
        // Rhino turns a constant's name into the enum value: .rarity('rare').
        if (entry.kind().equals("enum")) {
            for (String constant : entry.enumConstants()) {
                forms.add("'" + constant.toLowerCase(java.util.Locale.ROOT) + "'");
            }
        }
        // KubeJS looks holders up by their registry id: .material('diamond') (checked in game).
        if (name.equals(HOLDER)) {
            forms.add("$Id");
        }
        String joined = String.join(" | ", forms);
        return wrapped.contains(name) ? "$Wrap<" + joined + ">" : joined;
    }

    /**
     * @param in  the type arguments as the function receives them
     * @param out the same as the function may return them
     */
    private static String function(String name, List<String> in, List<String> out) {
        String a = in.size() > 0 ? in.get(0) : "any";
        String b = in.size() > 1 ? in.get(1) : "any";
        String ra = out.size() > 0 ? out.get(0) : "any";
        String rb = out.size() > 1 ? out.get(1) : "any";
        String rc = out.size() > 2 ? out.get(2) : "any";
        return switch (name) {
            case "java.lang.Runnable" -> "(() => void)";
            case "java.util.function.Supplier" -> "(() => " + ra + ")";
            case "java.util.function.Consumer" -> "((arg0: " + a + ") => void)";
            case "java.util.function.Function" -> "((arg0: " + a + ") => " + rb + ")";
            case "java.util.function.Predicate" -> "((arg0: " + a + ") => boolean)";
            case "java.util.function.UnaryOperator" -> "((arg0: " + a + ") => " + ra + ")";
            case "java.util.function.BiConsumer" -> "((arg0: " + a + ", arg1: " + b + ") => void)";
            case "java.util.function.BiFunction" -> "((arg0: " + a + ", arg1: " + b + ") => " + rc + ")";
            case "java.util.function.BiPredicate" -> "((arg0: " + a + ", arg1: " + b + ") => boolean)";
            case "java.util.function.BinaryOperator" -> "((arg0: " + a + ", arg1: " + a + ") => " + ra + ")";
            default -> "any";
        };
    }

    /** For an interface with exactly one abstract method: the JS function scripts may pass instead. */
    private String lambda(ClassReflector.ClassEntry entry, Set<String> typeParams) {
        if (!entry.kind().equals("interface") || lambdaDepth > 0) {
            return null;
        }
        List<ClassReflector.MethodEntry> abstracts = entry.methods().stream()
                .filter(m -> m.isAbstract() && !m.isStatic()).toList();
        if (abstracts.size() != 1) {
            return null;
        }
        ClassReflector.MethodEntry method = abstracts.get(0);
        // The interface's own type parameters mean nothing here; they become any.
        Set<String> scope = typeParams;
        lambdaDepth++;
        try {
            return "((" + params(method, scope, false) + ") => " + type(method.returns(), scope, true) + ")";
        } finally {
            lambdaDepth--;
        }
    }

    private static String typeArguments(ClassReflector.ClassEntry entry, List<String> args) {
        int wanted = entry.typeParams().size();
        if (wanted == 0) {
            return "";
        }
        List<String> fitted = new ArrayList<>();
        for (int i = 0; i < wanted; i++) {
            fitted.add(i < args.size() ? args.get(i) : "any");
        }
        return "<" + String.join(", ", fitted) + ">";
    }

    private String reference(String className, Set<String> typeParams) {
        ClassReflector.ClassEntry entry = classes.get(className);
        return qualified(className) + (entry == null ? "" : typeArguments(entry, List.of()));
    }

    /**
     * Whether a class is {@code entry} itself or something it extends: BlockBuilder overrides
     * displayName() but declares it as returning BuilderBase, and the chain still continues on
     * the block builder.
     */
    private boolean isSelfOrAncestor(ClassReflector.ClassEntry entry, String className) {
        java.util.ArrayDeque<String> queue = new java.util.ArrayDeque<>(List.of(entry.name()));
        Set<String> seen = new java.util.HashSet<>();
        while (!queue.isEmpty()) {
            String name = rawName(queue.poll());
            if (name.equals(className)) {
                return true;
            }
            ClassReflector.ClassEntry current = classes.get(name);
            if (current == null || !seen.add(name)) {
                continue;
            }
            if (current.superclass() != null) {
                queue.add(current.superclass());
            }
            queue.addAll(current.interfaces());
        }
        return false;
    }

    private static String rawName(String type) {
        int generic = type.indexOf('<');
        return generic < 0 ? type : type.substring(0, generic);
    }

    /** {@code a.b.Outer$Inner} → {@code a.b.Outer$Inner}, with reserved package parts renamed. */
    private static String qualified(String className) {
        int dot = className.lastIndexOf('.');
        return ROOT + "." + (dot < 0 ? identifier(className)
                : namespace(className.substring(0, dot)) + "." + identifier(className.substring(dot + 1)));
    }

    private static String namespace(String pkg) {
        return String.join(".", java.util.Arrays.stream(pkg.split("\\.")).map(Typings::identifier).toList());
    }

    static String identifier(String name) {
        String cleaned = name.replaceAll("[^A-Za-z0-9_$]", "_");
        if (cleaned.isEmpty() || Character.isDigit(cleaned.charAt(0))) {
            cleaned = "_" + cleaned;
        }
        return RESERVED.contains(cleaned) ? cleaned + "_" : cleaned;
    }

    /** Member names may be reserved words; anything else unusual is quoted. */
    private static String property(String name) {
        // "constructor" unquoted would declare a constructor, not a method of that name.
        return name.matches("[A-Za-z_$][A-Za-z0-9_$]*") && !name.equals("constructor") ? name : quote(name);
    }

    private static String quote(String text) {
        return "\"" + text.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    // ---- A small parser for Java type names ----

    private static final class JavaType {
        String name;
        List<JavaType> args = new ArrayList<>();
        int arrays;
        List<JavaType> union;
    }

    private static final class Parser {
        private final String text;
        private int at;

        Parser(String text) {
            this.text = text;
        }

        JavaType parse() {
            JavaType type = union();
            skip();
            if (at != text.length()) {
                throw new IllegalArgumentException("Unexpected text in " + text);
            }
            return type;
        }

        private JavaType union() {
            JavaType first = single();
            skip();
            if (at < text.length() && text.charAt(at) == '|') {
                JavaType union = new JavaType();
                union.union = new ArrayList<>(List.of(first));
                while (at < text.length() && text.charAt(at) == '|') {
                    at++;
                    union.union.add(single());
                    skip();
                }
                return union;
            }
            return first;
        }

        private JavaType single() {
            skip();
            JavaType type = new JavaType();
            if (at < text.length() && text.charAt(at) == '?') {
                at++;
                type.name = "?";
                skip();
                if (text.startsWith("extends", at) || text.startsWith("super", at)) {
                    boolean extendsBound = text.startsWith("extends", at);
                    at += extendsBound ? 7 : 5;
                    JavaType bound = single();
                    // "? super X" accepts X, so X is the useful type either way.
                    type.args.add(bound);
                }
                return type;
            }
            int start = at;
            while (at < text.length() && (Character.isJavaIdentifierPart(text.charAt(at)) || text.charAt(at) == '.')) {
                at++;
            }
            if (start == at) {
                throw new IllegalArgumentException("Expected a type in " + text);
            }
            type.name = text.substring(start, at);
            skip();
            if (at < text.length() && text.charAt(at) == '<') {
                at++;
                type.args.add(union());
                skip();
                while (at < text.length() && text.charAt(at) == ',') {
                    at++;
                    type.args.add(union());
                    skip();
                }
                expect('>');
            }
            skip();
            while (text.startsWith("[]", at)) {
                type.arrays++;
                at += 2;
                skip();
            }
            return type;
        }

        private void expect(char c) {
            if (at >= text.length() || text.charAt(at) != c) {
                throw new IllegalArgumentException("Expected " + c + " in " + text);
            }
            at++;
        }

        private void skip() {
            while (at < text.length() && text.charAt(at) == ' ') {
                at++;
            }
        }
    }
}
