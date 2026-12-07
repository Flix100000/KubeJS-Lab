package net.bananemdnsa.kjslab.web;

import com.google.gson.Gson;
import com.google.gson.JsonParseException;
import net.bananemdnsa.kjslab.EditorConfig;
import net.bananemdnsa.kjslab.EditorPermissions;
import net.bananemdnsa.kjslab.KjsLab;
import net.bananemdnsa.kjslab.dump.AdvancementTree;
import net.bananemdnsa.kjslab.dump.BuilderDump;
import net.bananemdnsa.kjslab.dump.ClassDump;
import net.bananemdnsa.kjslab.dump.ClassReflector;
import net.bananemdnsa.kjslab.dump.DumpCache;
import net.bananemdnsa.kjslab.dump.GameDump;
import net.bananemdnsa.kjslab.dump.LootSimulator;
import net.bananemdnsa.kjslab.dump.LootSources;
import net.bananemdnsa.kjslab.dump.RecipeDump;
import net.bananemdnsa.kjslab.dump.RegistryDump;
import net.bananemdnsa.kjslab.dump.Typings;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.packs.repository.PackRepository;
import net.neoforged.fml.loading.FMLPaths;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/**
 * The editor's API, on the server. Requests come from a player's game through the packet tunnel,
 * so the connection already says who asks; every call may only do what that player's permissions
 * allow at that moment.
 */
public final class EditorApi {
    private static final org.slf4j.Logger LOGGER = org.slf4j.LoggerFactory.getLogger(EditorApi.class);
    private static final Gson GSON = new Gson();
    /** Carries a file's hash on reads and writes, so the next save can be checked against it. */
    public static final String HASH_HEADER = "X-File-Hash";
    private static final int MAX_HASH_PATHS = 500;
    /** How long a reload may take before the browser is told to look again later. */
    public static final long RELOAD_TIMEOUT_SECONDS = 120;
    /** How long a request waits for the server thread to look up permissions. */
    private static final long PERMISSION_TIMEOUT_SECONDS = 10;

    private static final class HashRequest {
        List<String> paths;
    }

    /** The player behind a request and what they may do right now. A null player is the console. */
    private record Caller(UUID player, String name, EditorPermissions.Access access) {
    }

    private record CommandRequest(String command) {
    }

    private static final class PresenceRequest {
        String path;
    }

    /** Class names a script uses, to be checked against KubeJS' class filter. */
    private static final class ClassFilterRequest {
        String type;
        List<String> names;
    }

    private final MinecraftServer server;
    private final AuditLog audit;
    private final KubeJsFiles files;
    private final Path kubejs;
    private final GameFiles gameFiles;
    private final Presence presence = new Presence(Clock.systemUTC());
    /** Each player's editor settings, so they are the same in every browser. */
    private final PlayerPrefs prefs;
    /** Built once per server run: what KubeJS and the mods offer does not change meanwhile. */
    private final DumpCache dumps = new DumpCache();
    private volatile ClassDump classDump;
    /** When a caller without any permission was last written to the audit log. */
    private final java.util.Map<UUID, Long> lastNoAccessLog = new java.util.concurrent.ConcurrentHashMap<>();
    /** When the last reload (from the editor or /reload) started; its server problems are the current ones. */
    private volatile long lastReload;
    /** When a /reload typed in the game or console started, until it is done. */
    private volatile long reloadStarted;
    /** Counts finished reloads, so an open editor can tell its problems list is old (sent with /api/me). */
    private final java.util.concurrent.atomic.AtomicLong reloads = new java.util.concurrent.atomic.AtomicLong();

    /** A /reload typed in the game or console begins (the editor does not start it). */
    public void reloadStarting() {
        reloadStarted = System.currentTimeMillis();
    }

    /** After any data reload: what it replaced is built again on next use. */
    public void dataReloaded() {
        dumps.forgetReloaded();
        lootIndex = null;
        if (reloadStarted > 0) {
            lastReload = Math.max(lastReload, reloadStarted);
            reloadStarted = 0;
        }
        reloads.incrementAndGet();
    }

    /** Item id to the loot tables that can give it; built on first use, dropped on a reload. */
    private volatile java.util.Map<String, List<LootSources.Source>> lootIndex;

    public EditorApi(MinecraftServer server) {
        this.server = server;
        Path gameDir = FMLPaths.GAMEDIR.get();
        Path own = gameDir.resolve(KjsLab.MOD_ID);
        this.kubejs = gameDir.resolve("kubejs");
        this.gameFiles = new GameFiles(gameDir);
        this.files = new KubeJsFiles(kubejs, own.resolve("trash"), own.resolve("history"), Clock.systemDefaultZone(),
                EditorConfig.intOr(EditorConfig.HISTORY_KEEP_VERSIONS),
                Duration.ofDays(EditorConfig.intOr(EditorConfig.HISTORY_KEEP_DAYS)));
        this.audit = new AuditLog(own.resolve("audit.log"), Clock.systemDefaultZone(),
                EditorConfig.intOr(EditorConfig.AUDIT_MAX_KB) * 1024L);
        this.prefs = new PlayerPrefs(own.resolve("players"));
        int trashDays = EditorConfig.intOr(EditorConfig.TRASH_KEEP_DAYS);
        if (trashDays > 0) {
            try {
                int removed = files.emptyTrashOlderThan(Duration.ofDays(trashDays));
                if (removed > 0) {
                    LOGGER.info("KubeJS Lab removed {} trash entries older than {} days", removed, trashDays);
                }
            } catch (IOException e) {
                LOGGER.warn("Could not empty the KubeJS Lab trash", e);
            }
        }
    }

    /** @param player null for the server console */
    public void logOpen(String name, UUID player, String how) {
        audit.log(name, player, how, "");
    }

    /**
     * Never throws: every failure becomes a response the browser can show.
     *
     * @param mustBeOnline true for requests through a player's connection: once they leave, their
     *                     editor stops. The direct web port works for players who are offline.
     */
    public ApiResponse handle(ApiRequest request, EditorHttpServer.Identity who, boolean mustBeOnline) {
        try {
            return route(request, caller(who, mustBeOnline));
        } catch (HttpError e) {
            return ApiResponse.text(e.status, e.getMessage());
        } catch (JsonParseException e) {
            // A body that is not the JSON the endpoint expects is the caller's mistake, not the server's.
            return ApiResponse.text(400, "Invalid JSON");
        } catch (IOException | RuntimeException e) {
            KjsLab.LOGGER.error("KubeJS Lab request failed: {} {}", request.method(), request.path(), e);
            return ApiResponse.text(500, String.valueOf(e.getMessage()));
        }
    }

    private ApiResponse route(ApiRequest request, Caller caller) throws IOException {
        switch (request.method() + " " + request.path()) {
            case "GET /api/settings/server" -> {
                requireWikiOrRead(caller);
                return json(Map.of(
                        "historyKeepVersions", EditorConfig.intOr(EditorConfig.HISTORY_KEEP_VERSIONS),
                        "historyKeepDays", EditorConfig.intOr(EditorConfig.HISTORY_KEEP_DAYS),
                        "trashKeepDays", EditorConfig.intOr(EditorConfig.TRASH_KEEP_DAYS),
                        "auditMaxKb", EditorConfig.intOr(EditorConfig.AUDIT_MAX_KB),
                        "webPort", EditorConfig.intOr(EditorConfig.DIRECT_PORT)));
            }
            // The caller's own settings: no permission needed, each player only reaches their own.
            case "GET /api/prefs" -> {
                return new ApiResponse(200, "application/json; charset=utf-8", Map.of("Cache-Control", "no-store"),
                        prefs.read(caller.player()).getBytes(StandardCharsets.UTF_8));
            }
            case "PUT /api/prefs" -> {
                try {
                    prefs.write(caller.player(), request.bodyText());
                } catch (IllegalArgumentException e) {
                    throw new HttpError(400, e.getMessage());
                }
                return ApiResponse.empty(204);
            }
            case "GET /api/me" -> {
                EditorPermissions.Access access = caller.access();
                return json(Map.of("name", caller.name(), "wiki", access.wiki(), "read", access.read(),
                        "write", access.write().stream().map(area -> area.id).toList(), "reload", access.reload(),
                        "game", access.game(), "reloads", reloads.get()));
            }
            // The game's own configs and logs, read only. Its own permission: logs and mod configs can
            // hold more than a script author should see.
            case "GET /api/gamefiles" -> {
                requireGame(caller);
                return json(Map.of("files", gameFiles.list()));
            }
            case "GET /api/gamefile" -> {
                requireGame(caller);
                String path = request.query("path");
                GameFiles.Content content = gameFiles.read(path);
                log(caller, "read game file", path);
                return new ApiResponse(200, "text/plain; charset=utf-8",
                        Map.of("Cache-Control", "no-store", "X-Truncated", String.valueOf(content.cut())),
                        content.text().getBytes(StandardCharsets.UTF_8));
            }
            // Who did what through the editor, newest last. Same permission as the game files.
            case "GET /api/audit" -> {
                requireGame(caller);
                int limit = 300;
                String asked = request.optionalQuery("limit");
                if (asked != null) {
                    try {
                        limit = Math.max(1, Math.min(2000, Integer.parseInt(asked)));
                    } catch (NumberFormatException e) {
                        throw new HttpError(400, "limit must be a number");
                    }
                }
                return json(Map.of("entries", audit.recent(limit)));
            }
            // Which file the caller has open, answered with the files others have open.
            case "POST /api/presence" -> {
                requireWikiOrRead(caller);
                // Which files others have open is only for those who can read the files themselves.
                if (caller.player() == null || !caller.access().read()) {
                    return json(Map.of("others", Map.of()));
                }
                PresenceRequest report;
                try {
                    report = GSON.fromJson(request.bodyText(), PresenceRequest.class);
                } catch (JsonParseException e) {
                    throw new HttpError(400, "Invalid JSON");
                }
                String path = report == null ? null : report.path;
                if (path != null && path.length() > 512) {
                    throw new HttpError(400, "Path too long");
                }
                return json(Map.of("others", presence.report(caller.player(), caller.name(), path)));
            }
            case "GET /api/files" -> {
                requireRead(caller);
                return json(Map.of("files", files.list()));
            }
            case "GET /api/file" -> {
                requireRead(caller);
                KubeJsFiles.FileContent content = files.readWithHash(request.query("path"));
                return new ApiResponse(200, "text/plain; charset=utf-8", Map.of(HASH_HEADER, content.hash()),
                        content.text().getBytes(StandardCharsets.UTF_8));
            }
            case "PUT /api/file" -> {
                String file = request.query("path");
                requireWrite(caller, file);
                String hash = files.write(file, body(request), request.optionalQuery("expected"));
                log(caller, "write", file);
                return new ApiResponse(204, null, Map.of(HASH_HEADER, hash), new byte[0]);
            }
            case "GET /api/asset" -> {
                requireRead(caller);
                String path = request.query("path");
                byte[] asset = files.readAsset(path);
                String type = path.toLowerCase(java.util.Locale.ROOT).endsWith(".ogg") ? "audio/ogg" : "image/png";
                return new ApiResponse(200, type, Map.of("Cache-Control", "no-store"), asset);
            }
            case "PUT /api/asset" -> {
                String file = request.query("path");
                requireWrite(caller, file);
                if (request.body().length > KubeJsFiles.MAX_ASSET_BYTES) {
                    throw new HttpError(413, "File too large");
                }
                String hash = files.writeAsset(file, request.body());
                log(caller, "write", file);
                return new ApiResponse(204, null, Map.of(HASH_HEADER, hash), new byte[0]);
            }
            case "POST /api/hashes" -> {
                requireRead(caller);
                HashRequest hashes;
                try {
                    hashes = GSON.fromJson(request.bodyText(), HashRequest.class);
                } catch (JsonParseException e) {
                    throw new HttpError(400, "Invalid JSON");
                }
                if (hashes == null || hashes.paths == null || hashes.paths.size() > MAX_HASH_PATHS) {
                    throw new HttpError(400, "Expected up to " + MAX_HASH_PATHS + " paths");
                }
                return json(Map.of("hashes", files.hashes(hashes.paths)));
            }
            case "POST /api/file" -> {
                String file = request.query("path");
                requireWrite(caller, file);
                // An optional body is the first content, e.g. a template for the folder.
                files.createFile(file, body(request));
                log(caller, "create", file);
                return ApiResponse.empty(201);
            }
            case "POST /api/search" -> {
                requireRead(caller);
                SearchRequest search = searchRequest(request);
                return json(files.search(search.pattern(), MAX_SEARCH_MATCHES));
            }
            case "POST /api/replace" -> {
                SearchRequest search = searchRequest(request);
                if (search.paths == null || search.paths.isEmpty() || search.replacement == null) {
                    throw new HttpError(400, "Expected paths and a replacement");
                }
                // All or nothing: a replace that silently skips files would leave a mixed state.
                for (String path : search.paths) {
                    requireWrite(caller, path);
                }
                List<KubeJsFiles.Replaced> replaced = files.replace(search.pattern(), search.javaReplacement(), search.paths);
                int total = replaced.stream().mapToInt(KubeJsFiles.Replaced::count).sum();
                log(caller, "replace", total + "x \"" + search.query + "\" in " + replaced.size() + " files");
                return json(Map.of("files", replaced));
            }
            case "POST /api/folder" -> {
                String folder = request.query("path");
                requireWrite(caller, folder);
                files.createFolder(folder);
                log(caller, "create", folder + "/");
                return ApiResponse.empty(201);
            }
            case "POST /api/move" -> {
                String from = request.query("from");
                String to = request.query("to");
                requireWrite(caller, from);
                requireWrite(caller, to);
                files.move(from, to);
                log(caller, "move", from + " -> " + to);
                return ApiResponse.empty(204);
            }
            case "DELETE /api/entry" -> {
                String entry = request.query("path");
                requireWrite(caller, entry);
                files.delete(entry);
                log(caller, "delete", entry);
                return ApiResponse.empty(204);
            }
            case "GET /api/history" -> {
                requireRead(caller);
                return json(Map.of("versions", files.versions(request.query("path"))));
            }
            case "GET /api/history/version" -> {
                requireRead(caller);
                return ApiResponse.text(200, files.readVersion(request.query("path"), request.query("id")));
            }
            case "GET /api/trash" -> {
                requireRead(caller);
                return json(Map.of("entries", files.listTrash()));
            }
            case "POST /api/trash/restore" -> {
                String id = request.query("id");
                String to = request.optionalQuery("to");
                requireWrite(caller, to == null || to.isBlank() ? files.trashEntry(id).path() : to);
                String restored = files.restoreFromTrash(id, to);
                log(caller, "restore", restored);
                return json(Map.of("path", restored));
            }
            case "POST /api/check" -> {
                requireRead(caller);
                String script = request.query("path");
                String source = new String(body(request), StandardCharsets.UTF_8);
                return json(Map.of("problems", script.endsWith(".js") ? ScriptCheck.check(source, script) : List.of()));
            }
            // Which of these Java classes KubeJS' class filter would refuse to a script of this type.
            case "POST /api/class-filter" -> {
                requireRead(caller);
                ClassFilterRequest filter = GSON.fromJson(request.bodyText(), ClassFilterRequest.class);
                if (filter == null || filter.type == null || filter.names == null) {
                    throw new HttpError(400, "Expected {\"type\": \"server\", \"names\": [...]}");
                }
                dev.latvian.mods.kubejs.script.ScriptType type = null;
                for (dev.latvian.mods.kubejs.script.ScriptType candidate : dev.latvian.mods.kubejs.script.ScriptType.VALUES) {
                    if (candidate.name.equals(filter.type)) {
                        type = candidate;
                    }
                }
                if (type == null) {
                    throw new HttpError(400, "Unknown script type: " + filter.type);
                }
                dev.latvian.mods.kubejs.plugin.ClassFilter classFilter = type.classFilter.get();
                List<String> denied = new java.util.ArrayList<>();
                for (String name : filter.names.stream().limit(200).toList()) {
                    if (name != null && !classFilter.isAllowed(name)) {
                        denied.add(name);
                    }
                }
                return json(Map.of("denied", denied));
            }
            case "GET /api/problems" -> {
                requireRead(caller);
                return json(problems());
            }
            case "GET /api/dump/meta" -> {
                requireWikiOrRead(caller);
                return dumps.respond("meta", GameDump::meta, request.header("If-None-Match"));
            }
            case "GET /api/dump/events" -> {
                requireWikiOrRead(caller);
                return dumps.respond("events", GameDump::events, request.header("If-None-Match"));
            }
            case "GET /api/dump/classes" -> {
                requireWikiOrRead(caller);
                ClassDump.Index index = classes().index();
                return dumps.respond("classes", () -> index, request.header("If-None-Match"));
            }
            case "GET /api/dump/classes/package" -> {
                requireWikiOrRead(caller);
                String name = request.query("name");
                List<ClassReflector.ClassEntry> classes = classes().classesIn(name);
                if (classes == null) {
                    throw new HttpError(404, "No such package in the dump: " + name);
                }
                return dumps.respond("package:" + name, () -> Map.of("name", name, "classes", classes),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/recipes" -> {
                requireWikiOrRead(caller);
                return dumps.respond("recipes", () -> onServer(() -> RecipeDump.recipes(server)),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/wrappers" -> {
                requireWikiOrRead(caller);
                return dumps.respond("wrappers", RecipeDump::wrappers, request.header("If-None-Match"));
            }
            case "GET /api/dump/builders" -> {
                requireWikiOrRead(caller);
                return dumps.respond("builders", BuilderDump::builders, request.header("If-None-Match"));
            }
            case "GET /api/dump/registries" -> {
                requireWikiOrRead(caller);
                return dumps.respond("registries", () -> onServer(() -> RegistryDump.index(server)),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/registry" -> {
                requireWikiOrRead(caller);
                String name = request.query("name");
                ResourceLocation id = ResourceLocation.tryParse(name);
                if (id == null) {
                    throw new HttpError(400, "Not a registry id: " + name);
                }
                // Built inside the cache, so it is only read from the server once per reload.
                return dumps.respond("registry:" + id, () -> {
                    RegistryDump.Contents contents = onServer(() -> RegistryDump.contents(server, id.toString()));
                    if (contents == null) {
                        throw new HttpError(404, "No such registry: " + id);
                    }
                    return contents;
                }, request.header("If-None-Match"));
            }
            case "GET /api/dump/loot-sources" -> {
                requireWikiOrRead(caller);
                String item = request.query("item");
                return dumps.respond("loot-sources:" + item, () -> {
                    var index = lootIndex;
                    if (index == null) {
                        try {
                            index = LootSources.index(server);
                        } catch (Exception e) {
                            throw new IllegalStateException("Reading the loot tables failed: " + e.getMessage(), e);
                        }
                        lootIndex = index;
                    }
                    return Map.of("sources", index.getOrDefault(item, List.of()));
                }, request.header("If-None-Match"));
            }
            case "GET /api/dump/advancements" -> {
                requireWikiOrRead(caller);
                return dumps.respond("advancements", () -> Map.of("advancements", onServer(() -> AdvancementTree.all(server))),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/data-ids" -> {
                requireWikiOrRead(caller);
                return dumps.respond("data-ids", () -> onServer(() -> RegistryDump.dataIds(server)),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/loot" -> {
                requireWikiOrRead(caller);
                ResourceLocation id = ResourceLocation.tryParse(request.query("id"));
                if (id == null) {
                    throw new HttpError(400, "Not a loot table id: " + request.query("id"));
                }
                return dumps.respondText("loot:" + id, () -> {
                    String json = onServer(() -> RegistryDump.lootTable(server, id));
                    if (json == null) {
                        throw new HttpError(404, "No such loot table: " + id);
                    }
                    return json;
                }, request.header("If-None-Match"));
            }
            case "GET /api/dump/recipe" -> {
                requireWikiOrRead(caller);
                ResourceLocation id = ResourceLocation.tryParse(request.query("id"));
                if (id == null) {
                    throw new HttpError(400, "Not a recipe id: " + request.query("id"));
                }
                return dumps.respondText("recipe:" + id, () -> {
                    String json = onServer(() -> RegistryDump.recipe(server, id));
                    if (json == null) {
                        throw new HttpError(404, "No such recipe: " + id);
                    }
                    return json;
                }, request.header("If-None-Match"));
            }
            case "POST /api/loot/simulate" -> {
                requireWikiOrRead(caller);
                LootSimulator.Request simulate;
                try {
                    simulate = GSON.fromJson(request.bodyText(), LootSimulator.Request.class);
                } catch (RuntimeException e) {
                    throw new HttpError(400, "Expected a simulation request as JSON");
                }
                if (simulate == null) {
                    throw new HttpError(400, "Expected a simulation request as JSON");
                }
                try {
                    return json(onServer(() -> LootSimulator.simulate(server, simulate)));
                } catch (LootSimulator.Invalid e) {
                    throw new HttpError(400, e.getMessage());
                }
            }
            case "GET /api/dump/recipe-ids" -> {
                requireWikiOrRead(caller);
                return dumps.respond("recipe-ids", () -> onServer(() -> RegistryDump.recipeIds(server)),
                        request.header("If-None-Match"));
            }
            case "GET /api/dump/typings" -> {
                requireWikiOrRead(caller);
                String type = request.query("type");
                if (!List.of("startup", "server", "client").contains(type)) {
                    throw new HttpError(400, "type must be startup, server or client");
                }
                ClassDump classes = classes();
                return dumps.respondText("typings:" + type, () -> Typings.generate(type, classes.allClasses(),
                        classes.index().bindings(), GameDump.events(),
                        // event.recipes only exists in server scripts.
                        type.equals("server") ? onServer(() -> RecipeDump.recipes(server)) : null,
                        RecipeDump.wrappers().wrappers().stream().map(RecipeDump.Wrapper::type)
                                .collect(java.util.stream.Collectors.toSet()),
                        // Registry events only exist in startup scripts.
                        type.equals("startup") ? BuilderDump.builders() : null), request.header("If-None-Match"));
            }
            case "POST /api/command" -> {
                // Runs as the caller with their own permissions, so it needs no permission of its own;
                // only who can use the editor at all may send one.
                requireWikiOrRead(caller);
                CommandRequest body = GSON.fromJson(request.bodyText(), CommandRequest.class);
                if (body == null || body.command() == null) {
                    throw new HttpError(400, "Expected {\"command\": \"...\"}");
                }
                log(caller, "command", body.command());
                try {
                    return json(CommandRunner.run(server, caller.player(), body.command()));
                } catch (java.util.concurrent.ExecutionException e) {
                    if (e.getCause() instanceof HttpError error) {
                        throw error;
                    }
                    throw new HttpError(500, "The command failed: " + e.getCause());
                } catch (HttpError e) {
                    throw e;
                } catch (Exception e) {
                    throw new HttpError(500, "The command did not finish: " + e.getMessage());
                }
            }
            case "POST /api/reload" -> {
                if (!caller.access().reload()) {
                    deny(caller, EditorPermissions.RELOAD.getNodeName(), "reload");
                }
                // "server-scripts": only run the server scripts again, like /kubejs reload server-scripts.
                // Quicker, but recipes, tags and other data are not read again.
                boolean scriptsOnly = "server-scripts".equals(request.optionalQuery("scope"));
                log(caller, scriptsOnly ? "reload scripts" : "reload", "");
                long started = System.currentTimeMillis();
                if (scriptsOnly) {
                    reloadServerScripts();
                    lastReload = started;
                    reloads.incrementAndGet();
                    return json(problems());
                }
                reloadAndWait();
                lastReload = started;
                // The reload event clears these too; done here as well so the answer never races it.
                dataReloaded();
                return json(problems());
            }
            default -> throw new HttpError(404, "Unknown endpoint: " + request.method() + " " + request.path());
        }
    }

    private interface ServerWork<T> {
        T run() throws Exception;
    }

    /** For dump parts that wait on the server thread; a failure ends the request with a 500. */
    private static <T> T onServer(ServerWork<T> work) {
        try {
            return work.run();
        } catch (RuntimeException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Reading from the server failed: " + e.getMessage(), e);
        }
    }

    /** Walking all reachable classes takes a moment, so it happens once, on first use. */
    private ClassDump classes() throws IOException {
        ClassDump dump = classDump;
        if (dump == null) {
            synchronized (this) {
                dump = classDump;
                if (dump == null) {
                    try {
                        dump = ClassDump.build(server);
                    } catch (Exception e) {
                        throw new IOException("Class dump failed: " + e.getMessage(), e);
                    }
                    classDump = dump;
                }
            }
        }
        return dump;
    }

    private static final int MAX_SEARCH_MATCHES = 2000;

    /** What the search view sends: the text, how to read it, and for a replace what with and where. */
    private static final class SearchRequest {
        String query;
        boolean regex;
        boolean caseSensitive;
        boolean wholeWord;
        String replacement;
        List<String> paths;

        Pattern pattern() {
            if (query == null || query.isEmpty()) {
                throw new HttpError(400, "Nothing to search for");
            }
            String source = regex ? query : Pattern.quote(query);
            if (wholeWord) {
                source = "\\b(?:" + source + ")\\b";
            }
            try {
                return Pattern.compile(source, caseSensitive ? 0 : Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
            } catch (PatternSyntaxException e) {
                throw new HttpError(400, "Invalid regular expression: " + e.getDescription());
            }
        }

        /** Plain text stays plain; a regex replacement keeps $1 for groups, as in JavaScript. */
        String javaReplacement() {
            return regex ? replacement : Matcher.quoteReplacement(replacement);
        }
    }

    private static SearchRequest searchRequest(ApiRequest request) {
        try {
            SearchRequest search = GSON.fromJson(request.bodyText(), SearchRequest.class);
            if (search == null) {
                throw new HttpError(400, "Expected a search");
            }
            return search;
        } catch (JsonParseException e) {
            throw new HttpError(400, "Invalid JSON");
        }
    }

    private static byte[] body(ApiRequest request) {
        if (request.body().length > KubeJsFiles.MAX_FILE_BYTES) {
            throw new HttpError(413, "File too large");
        }
        return request.body();
    }

    private static ApiResponse json(Object value) {
        return new ApiResponse(200, "application/json; charset=utf-8", Map.of(),
                GSON.toJson(value).getBytes(StandardCharsets.UTF_8));
    }

    /** Asks the server what this player may do now. */
    private Caller caller(EditorHttpServer.Identity who, boolean mustBeOnline) throws IOException {
        UUID uuid = who.player();
        String name = who.name();
        if (uuid == null) {
            return new Caller(null, name, EditorPermissions.ALL);
        }
        EditorPermissions.Access access;
        try {
            // Permissions and the player list belong to the server thread.
            access = server.submit(() -> {
                ServerPlayer player = server.getPlayerList().getPlayer(uuid);
                if (player != null) {
                    return EditorPermissions.of(player);
                }
                return mustBeOnline ? null : EditorPermissions.ofOffline(uuid);
            }).get(PERMISSION_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new HttpError(503, "The server is busy. Try again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException("Permission check failed: " + e.getCause().getMessage(), e.getCause());
        }
        if (access == null) {
            throw new HttpError(401, "You are no longer on the server");
        }
        Caller caller = new Caller(uuid, name, access);
        if (!access.any()) {
            // Someone without any permission can send requests as fast as they like; one line a
            // minute is enough, or they could push the real entries out of the rotating log.
            long now = System.currentTimeMillis();
            Long last = lastNoAccessLog.get(uuid);
            if (last == null || now - last > 60_000) {
                lastNoAccessLog.put(uuid, now);
                log(caller, "denied", EditorPermissions.FILES_READ.getNodeName() + " any access");
            }
            throw new HttpError(403, "Missing permission " + EditorPermissions.FILES_READ.getNodeName());
        }
        return caller;
    }

    /** The dump feeds both the wiki and the editor's help, so either permission opens it. */
    private void requireWikiOrRead(Caller caller) {
        if (!caller.access().wiki() && !caller.access().read()) {
            deny(caller, EditorPermissions.WIKI_VIEW.getNodeName(), "dump");
        }
    }

    private void requireGame(Caller caller) {
        if (!caller.access().game()) {
            deny(caller, EditorPermissions.FILES_READ_GAME.getNodeName(), "game files");
        }
    }

    private void requireRead(Caller caller) {
        if (!caller.access().read()) {
            deny(caller, EditorPermissions.FILES_READ.getNodeName(), "read");
        }
    }

    /** Writing needs the permission of the folder the path really ends up in. */
    private void requireWrite(Caller caller, String relative) throws IOException {
        Area area = files.area(relative);
        if (!caller.access().write().contains(area)) {
            deny(caller, EditorPermissions.writeNodeName(area), relative);
        }
    }

    private void deny(Caller caller, String node, String what) {
        log(caller, "denied", node + " " + what);
        throw new HttpError(403, "Missing permission " + node);
    }

    private void log(Caller caller, String action, String detail) {
        audit.log(caller.name(), caller.player(), action, detail);
    }

    private Map<String, Object> problems() {
        return Map.of("problems", ScriptProblems.collect(kubejs, lastReload), "reloadedAt", lastReload);
    }

    /**
     * Does what {@code /reload} does (pick up new data packs, reload all data and server scripts)
     * and waits until it is done, so the reply can carry the problems KubeJS found.
     */
    /** Runs the server scripts again on the server thread and waits for them. */
    private void reloadServerScripts() throws IOException {
        CompletableFuture<Void> done = CompletableFuture.runAsync(
                () -> ((dev.latvian.mods.kubejs.core.ReloadableServerResourcesKJS) server.getServerResources().managers())
                        .kjs$getServerScriptManager().reload(), server);
        try {
            done.get(RELOAD_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new HttpError(504, "The scripts are taking long to load. Look at the problems again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException("Reloading the scripts failed: " + e.getCause().getMessage(), e.getCause());
        }
    }

    private void reloadAndWait() throws IOException {
        CompletableFuture<Void> done = CompletableFuture.supplyAsync(() -> {
            PackRepository packs = server.getPackRepository();
            packs.reload();
            List<String> selected = new ArrayList<>(packs.getSelectedIds());
            Collection<String> disabled = server.getWorldData().getDataConfiguration().dataPacks().getDisabled();
            for (String id : packs.getAvailableIds()) {
                if (!disabled.contains(id) && !selected.contains(id)) {
                    selected.add(id);
                }
            }
            return server.reloadResources(selected);
        }, server).thenCompose(reload -> reload);
        try {
            done.get(RELOAD_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (TimeoutException e) {
            throw new HttpError(504, "The reload is taking long. Look at the problems again in a moment.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException(e);
        } catch (ExecutionException e) {
            throw new IOException("Reload failed: " + e.getCause().getMessage(), e.getCause());
        }
    }
}
