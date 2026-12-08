package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonElement;
import dev.latvian.mods.kubejs.KubeJSPlugin;
import dev.latvian.mods.kubejs.recipe.RecipeKey;
import dev.latvian.mods.kubejs.recipe.component.RecipeComponent;
import dev.latvian.mods.kubejs.recipe.schema.RecipeConstructor;
import dev.latvian.mods.kubejs.recipe.schema.RecipeNamespace;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchema;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchemaType;
import dev.latvian.mods.kubejs.recipe.schema.RegisterRecipeSchemasEvent;
import dev.latvian.mods.kubejs.script.ScriptManager;
import dev.latvian.mods.kubejs.script.ScriptType;
import dev.latvian.mods.kubejs.typings.desc.DescriptionContext;
import dev.latvian.mods.kubejs.util.KubeJSPlugins;
import dev.latvian.mods.rhino.util.wrap.TypeWrapper;
import dev.latvian.mods.rhino.util.wrap.TypeWrappers;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraft.server.MinecraftServer;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Recipe types with their schemas, and the Java types scripts may write as plain values (an item
 * id string for an ItemStack, and so on). Both come from the live server: schemas change with
 * every reload, since addons and scripts can register their own.
 */
public final class RecipeDump {
    private RecipeDump() {
    }

    /**
     * One value of a recipe, e.g. the {@code result} of a smelting recipe.
     *
     * @param names     every name it can be given by; the first is the main one
     * @param component KubeJS' component, e.g. "item_stack"; describes what the value is
     * @param definition the component as KubeJS writes it in schema JSON, for nested components
     * @param type      what scripts may pass, as Rhino's type description
     * @param role      input, output or other
     * @param optional  may be left out
     * @param defaultValue what it becomes when left out, where KubeJS can tell without a recipe
     * @param functions builder methods that set it on a created recipe, e.g. {@code .experience(0.5)}
     */
    public record Key(List<String> names, String component, JsonElement definition, String type, String role,
                      boolean optional, String defaultValue, boolean excluded, List<String> functions) {
    }

    /**
     * @param constructors the argument orders scripts may call it with, as key names, e.g.
     *                     {@code event.recipes.minecraft.smelting(result, ingredient)}
     * @param functions    builder methods on the created recipe, e.g. {@code .xp(1)}
     */
    /**
     * @param addon the mod whose code makes this type scriptable (its recipe class or components),
     *              when that is an addon rather than KubeJS itself, e.g. KubeJS Delight for
     *              {@code farmersdelight:cooking}; null otherwise
     */
    public record RecipeType(String id, String parent, boolean hidden, List<Key> keys, List<List<String>> constructors,
                             List<String> functions, String addon) {
        public RecipeType(String id, String parent, boolean hidden, List<Key> keys, List<List<String>> constructors,
                          List<String> functions) {
            this(id, parent, hidden, keys, constructors, functions, null);
        }
    }

    public record Namespace(String name, List<RecipeType> types) {
    }

    public record Recipes(List<Namespace> namespaces) {
    }

    /**
     * A Java type scripts may also write as a plain JS value (a string, a number, a map ...).
     *
     * @param string      what a string means for it, see {@link ValueKinds}; null if unknown
     * @param description how an addon describes the accepted forms, where one does
     */
    public record Wrapper(String type, String string, String description) {
    }

    public record Wrappers(List<Wrapper> wrappers) {
    }

    public static Recipes recipes(MinecraftServer server) throws Exception {
        return server.submit(RecipeDump::recipesNow).get(30, TimeUnit.SECONDS);
    }

    private static Recipes recipesNow() {
        Map<String, String> owners = schemaOwners();
        List<Namespace> namespaces = new ArrayList<>();
        for (RecipeNamespace namespace : List.copyOf(RecipeNamespace.getAll().values())) {
            List<RecipeType> types = new ArrayList<>();
            for (RecipeSchemaType type : namespace.values()) {
                RecipeType found = type(type);
                String owner = owners.get(found.id());
                types.add(owner == null || found.addon() != null ? found : new RecipeType(found.id(), found.parent(), found.hidden(),
                        found.keys(), found.constructors(), found.functions(), owner));
            }
            types.sort(Comparator.comparing(RecipeType::id));
            namespaces.add(new Namespace(namespace.name, types));
        }
        namespaces.sort(Comparator.comparing(Namespace::name));
        return new Recipes(namespaces);
    }

    /**
     * Which addon registers which recipe type: every addon plugin registers its schemas once more,
     * into empty namespaces of its own, and what lands there is its. Schemas built only from
     * KubeJS' own components cannot be told apart otherwise.
     */
    private static Map<String, String> schemaOwners() {
        Map<String, String> owners = new LinkedHashMap<>();
        for (KubeJSPlugin plugin : KubeJSPlugins.getAll()) {
            String mod = ModOrigin.of(plugin.getClass());
            if (mod == null || ModOrigin.BASE.contains(mod)) {
                continue;
            }
            Map<String, RecipeNamespace> own = new HashMap<>();
            try {
                plugin.registerRecipeSchemas(new RegisterRecipeSchemasEvent(own, new HashMap<>()));
            } catch (Throwable e) {
                // Some plugins build on types of others that the empty namespaces lack; what was
                // registered before that still counts.
                KjsLab.LOGGER.debug("Could not replay the recipe schemas of {}", mod, e);
            }
            for (RecipeNamespace namespace : own.values()) {
                for (String path : namespace.keySet()) {
                    owners.putIfAbsent(namespace.name + ":" + path, mod);
                }
            }
        }
        return owners;
    }

    private static RecipeType type(RecipeSchemaType type) {
        RecipeSchema schema = type.schema;
        List<Key> keys = new ArrayList<>();
        for (RecipeKey<?> key : schema.keys) {
            keys.add(key(type, key));
        }
        List<List<String>> constructors = new ArrayList<>();
        try {
            for (RecipeConstructor constructor : schema.constructors().values()) {
                List<String> names = new ArrayList<>();
                for (RecipeKey<?> key : constructor.keys()) {
                    names.add(key.name);
                }
                constructors.add(names);
            }
        } catch (RuntimeException e) {
            // A schema whose keys KubeJS cannot order; scripts can still build it from JSON.
        }
        constructors.sort(Comparator.comparingInt(List::size));
        // KubeJS 6 has no builder methods of its own per schema: each key is set by its names.
        return new RecipeType(type.id.toString(), type.parent == null ? null : type.parent.id.toString(),
                false, keys, constructors, List.of(), addonOf(schema));
    }

    /** The addon behind a schema: the mod of its recipe class, else of one of its components. */
    private static String addonOf(RecipeSchema schema) {
        List<Class<?>> classes = new ArrayList<>();
        classes.add(schema.recipeType);
        for (RecipeKey<?> key : schema.keys) {
            classes.add(key.component.getClass());
        }
        return ModOrigin.addonOf(classes);
    }

    private static <T> Key key(RecipeSchemaType type, RecipeKey<T> key) {
        RecipeComponent<T> component = key.component;
        String defaultValue = null;
        if (key.optional != null && !key.optional.isDefault()) {
            try {
                T value = key.optional.getDefaultValue(type);
                defaultValue = value == null ? null : String.valueOf(value);
            } catch (RuntimeException e) {
                // Defaults that need a recipe to work out stay unknown.
            }
        }
        String description = null;
        try {
            description = component.constructorDescription(DescriptionContext.DISPLAY).build();
        } catch (RuntimeException | LinkageError e) {
            // Some addon components cannot describe themselves; the name still says what they are.
        }
        List<String> names = new ArrayList<>();
        names.add(key.preferred != null ? key.preferred : key.name);
        for (String name : key.names) {
            if (!names.contains(name)) {
                names.add(name);
            }
        }
        // KubeJS 6 writes components only as text; there is no JSON definition to give.
        return new Key(List.copyOf(names), component.toString(), null, description,
                component.role().name().toLowerCase(Locale.ROOT), key.optional(), defaultValue, key.excluded,
                key.noBuilders ? List.of() : List.copyOf(names));
    }

    public static Wrappers wrappers() {
        // Server scripts see the most wrappers.
        TypeWrappers typeWrappers = typeWrappers(ScriptType.SERVER);
        if (typeWrappers == null) {
            typeWrappers = typeWrappers(ScriptType.STARTUP);
        }
        Map<String, Wrapper> wrappers = new LinkedHashMap<>();
        for (TypeWrapper<?> wrapper : wrapperList(typeWrappers)) {
            Class<?> target = wrapper.target;
            wrappers.put(target.getName(), new Wrapper(target.getName(), ValueKinds.of(target.getName()), null));
        }
        List<Wrapper> list = new ArrayList<>(wrappers.values());
        list.sort(Comparator.comparing(Wrapper::type));
        return new Wrappers(list);
    }

    private static TypeWrappers typeWrappers(ScriptType type) {
        try {
            ScriptManager manager = type.manager.get();
            return manager == null || manager.context == null ? null : manager.context.getTypeWrappers();
        } catch (RuntimeException | LinkageError e) {
            return null;
        }
    }

    /** Rhino 6 keeps its wrappers private; read them all the same, or give none. */
    private static List<TypeWrapper<?>> wrapperList(TypeWrappers typeWrappers) {
        if (typeWrappers == null) {
            return List.of();
        }
        try {
            Field field = TypeWrappers.class.getDeclaredField("wrappers");
            field.setAccessible(true);
            Map<?, ?> map = (Map<?, ?>) field.get(typeWrappers);
            List<TypeWrapper<?>> out = new ArrayList<>();
            for (Object value : List.copyOf(map.values())) {
                if (value instanceof TypeWrapper<?> wrapper) {
                    out.add(wrapper);
                }
            }
            return out;
        } catch (ReflectiveOperationException | RuntimeException e) {
            KjsLab.LOGGER.warn("Could not read the script type wrappers", e);
            return List.of();
        }
    }
}
