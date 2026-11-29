package net.bananemdnsa.kjslab.dump;

import com.google.gson.JsonElement;
import com.mojang.serialization.JsonOps;
import dev.latvian.mods.kubejs.core.ReloadableServerResourcesKJS;
import dev.latvian.mods.kubejs.recipe.RecipeKey;
import dev.latvian.mods.kubejs.recipe.component.RecipeComponent;
import dev.latvian.mods.kubejs.recipe.schema.RecipeConstructor;
import dev.latvian.mods.kubejs.recipe.schema.RecipeNamespace;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchema;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchemaRegistry;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchemaStorage;
import dev.latvian.mods.kubejs.recipe.schema.RecipeSchemaType;
import dev.latvian.mods.kubejs.plugin.KubeJSPlugin;
import dev.latvian.mods.kubejs.plugin.KubeJSPlugins;
import dev.latvian.mods.kubejs.script.ScriptType;
import dev.latvian.mods.kubejs.script.TypeDescriptionRegistry;
import dev.latvian.mods.kubejs.server.ServerScriptManager;
import dev.latvian.mods.rhino.ContextFactory;
import dev.latvian.mods.rhino.type.TypeInfo;
import dev.latvian.mods.rhino.util.wrap.TypeWrapper;
import net.bananemdnsa.kjslab.KjsLab;
import net.minecraft.server.MinecraftServer;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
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
        // The schema storage is replaced on every reload, which runs on the server thread.
        return server.submit(() -> recipesNow(server)).get(30, TimeUnit.SECONDS);
    }

    private static Recipes recipesNow(MinecraftServer server) {
        ServerScriptManager manager = ((ReloadableServerResourcesKJS) server.getServerResources().managers())
                .kjs$getServerScriptManager();
        RecipeSchemaStorage storage = manager.recipeSchemaStorage;
        Map<String, String> owners = schemaOwners(manager);
        List<Namespace> namespaces = new ArrayList<>();
        for (RecipeNamespace namespace : storage.namespaces.values()) {
            List<RecipeType> types = new ArrayList<>();
            for (RecipeSchemaType type : namespace.values()) {
                RecipeType found = type(storage, type);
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
     * into an empty storage of its own, and what lands there is its. Schemas built only from
     * KubeJS' own components cannot be told apart otherwise.
     */
    private static Map<String, String> schemaOwners(ServerScriptManager manager) {
        Map<String, String> owners = new LinkedHashMap<>();
        for (KubeJSPlugin plugin : KubeJSPlugins.getAll()) {
            String mod = ModOrigin.of(plugin.getClass());
            if (mod == null || ModOrigin.BASE.contains(mod)) {
                continue;
            }
            RecipeSchemaStorage own = new RecipeSchemaStorage(manager);
            try {
                plugin.registerRecipeSchemas(new RecipeSchemaRegistry(own));
            } catch (Throwable e) {
                // Some plugins build on types of others that the empty storage lacks; what was
                // registered before that still counts.
                KjsLab.LOGGER.debug("Could not replay the recipe schemas of {}", mod, e);
            }
            for (RecipeNamespace namespace : own.namespaces.values()) {
                for (String path : namespace.keySet()) {
                    owners.putIfAbsent(namespace.name + ":" + path, mod);
                }
            }
        }
        return owners;
    }

    private static RecipeType type(RecipeSchemaStorage storage, RecipeSchemaType type) {
        RecipeSchema schema = type.schema;
        List<Key> keys = new ArrayList<>();
        for (RecipeKey<?> key : schema.keys) {
            keys.add(key(storage, type, key));
        }
        List<List<String>> constructors = new ArrayList<>();
        for (RecipeConstructor constructor : schema.constructors().values()) {
            constructors.add(constructor.keys.stream().map(key -> key.name).toList());
        }
        constructors.sort(Comparator.comparingInt(List::size));
        List<String> functions = new ArrayList<>(schema.functions.keySet());
        functions.sort(null);
        return new RecipeType(type.id.toString(), type.parent == null ? null : type.parent.id.toString(),
                schema.isHidden(), keys, constructors, functions, addonOf(schema));
    }

    /** The addon behind a schema: the mod of its recipe class, else of one of its components. */
    private static String addonOf(RecipeSchema schema) {
        List<Class<?>> classes = new ArrayList<>();
        try {
            if (schema.recipeFactory != null && schema.recipeFactory.recipeType() != null) {
                classes.add(schema.recipeFactory.recipeType().asClass());
            }
        } catch (RuntimeException e) {
            // No recipe class to tell by; the components still may.
        }
        for (RecipeKey<?> key : schema.keys) {
            classes.add(key.component.getClass());
        }
        return ModOrigin.addonOf(classes);
    }

    private static <T> Key key(RecipeSchemaStorage storage, RecipeSchemaType type, RecipeKey<T> key) {
        RecipeComponent<T> component = key.component;
        JsonElement definition = null;
        try {
            definition = storage.recipeComponentCodec.encodeStart(JsonOps.INSTANCE, component).result().orElse(null);
        } catch (RuntimeException e) {
            // Some addon components cannot be written as JSON; the name still says what they are.
        }
        String defaultValue = null;
        if (key.optional != null && !key.optional.isDefault()) {
            try {
                T value = key.optional.getDefaultValue(type);
                defaultValue = value == null ? null : String.valueOf(value);
            } catch (RuntimeException e) {
                // Defaults that need a recipe to work out stay unknown.
            }
        }
        return new Key(List.copyOf(key.names), component.toString(), definition,
                key.typeInfo == null ? null : key.typeInfo.toString(), key.role.getSerializedName(),
                key.optional(), defaultValue, key.excluded, functionNames(key));
    }

    private static List<String> functionNames(RecipeKey<?> key) {
        try {
            return List.copyOf(key.getValidFunctionNames());
        } catch (RuntimeException e) {
            return List.of();
        }
    }

    public static Wrappers wrappers() {
        // Server scripts see the most wrappers.
        ContextFactory factory = factory(ScriptType.SERVER);
        if (factory == null) {
            factory = factory(ScriptType.STARTUP);
        }
        // Plugins describe the accepted forms for type generators; the same hook serves here.
        Map<Class<?>, TypeInfo> descriptions = new LinkedHashMap<>();
        TypeDescriptionRegistry recorder = new TypeDescriptionRegistry() {
            @Override
            public ScriptType scriptType() {
                return ScriptType.SERVER;
            }

            @Override
            public void register(Class<?> target, TypeInfo description) {
                descriptions.put(target, description);
            }
        };
        for (KubeJSPlugin plugin : KubeJSPlugins.getAll()) {
            try {
                plugin.registerTypeDescriptions(recorder);
            } catch (RuntimeException | LinkageError e) {
                // One addon's broken descriptions should not hide everybody else's.
            }
        }
        Map<String, Wrapper> wrappers = new LinkedHashMap<>();
        if (factory != null) {
            for (TypeWrapper<?> wrapper : List.copyOf(factory.getTypeWrappers().wrappers.values())) {
                Class<?> target = wrapper.target();
                TypeInfo description = descriptions.get(target);
                wrappers.put(target.getName(), new Wrapper(target.getName(), ValueKinds.of(target.getName()),
                        description == null ? null : description.toString()));
            }
        }
        descriptions.forEach((target, description) ->
                wrappers.putIfAbsent(target.getName(), new Wrapper(target.getName(), ValueKinds.of(target.getName()),
                        description.toString())));
        List<Wrapper> list = new ArrayList<>(wrappers.values());
        list.sort(Comparator.comparing(Wrapper::type));
        return new Wrappers(list);
    }

    private static ContextFactory factory(ScriptType type) {
        WeakReference<ContextFactory> reference = type.console.contextFactory;
        return reference == null ? null : reference.get();
    }
}
