# KubeJS Lab – Roadmap

Name: KubeJS Lab (mod id `kjslab`, until 2026-11-28 `kjseditor`). Concept and all design decisions:
[concept doc](https://claude.ai/artifact/EsW4NR8JCWuoUUgH2tnas8).

Side project: built in small steps over many sessions. Each milestone below is sized for one or
two sessions and ends in something that can be tried in the dev client.

## How we work

1. At the start of a session: read this file, pick the first unchecked milestone (or the one the
   maintainer names).
2. Build it, then test it in the dev client (`./gradlew runClient`, world with cheats, `/kjslab`).
3. Tick the boxes, add a line to the session log at the bottom, note anything left open.
4. Commit only after the maintainer says so. One milestone = one commit (or a few).

Fixed decisions: MC 1.21.1 · NeoForge · KubeJS 7 (`2101.7.x`) · GPL-3.0 · Svelte 5 + Vite +
Monaco (later Blockly) · UI in English and German · wiki = generated vocabulary list only, no
written docs · code ↔ blocks round trip "functionally equal".

Build notes: `./gradlew build` also runs `npm install` + `npm run build` in `web/` and ships the
result under `kjslab_web/` in the jar. Minecraft makes Java prefer IPv6, so anything that binds
a socket must name `127.0.0.1` explicitly.

## Phase 1 · Foundation

- [x] **1.1 Prototype** – `/kjslab` link with per-session token, local web server on
      127.0.0.1, file tree of `kubejs/`, Monaco, save (Ctrl+S), trigger `/reload`, EN/DE.
- [x] **1.2 File operations** – new file, new folder, rename/move, delete. Deleted items go to a
      trash outside `kubejs/` (so KubeJS never loads them). Open editor models follow a rename.
- [x] **1.3 History** – every save keeps the previous version; UI lists versions per file,
      shows a diff (Monaco diff editor) and restores one. Restore from trash.
- [x] **1.4 Conflicts** – file hash on read, checked on write; a stale save shows a diff instead
      of overwriting. Detect files changed on disk by other editors.
- [x] **1.5 Reload feedback** – collect KubeJS script errors/warnings after a reload and show
      them in the UI with file and line; Rhino syntax check before saving.
- [x] **1.6 Permissions** – NeoForge permission nodes (`wiki.view`, `files.read`,
      `files.write.server|startup|client|other`, `reload`), op level fallback; audit log file.
- [x] **1.7 Dedicated servers** – packet tunnel: client-side web server forwards API calls to the
      server over custom payloads (chunked). Singleplayer uses the same path.
- [x] **1.8 Direct web port** – optional: a dedicated server serves the editor itself on a
      configured address, for admins who want it without a game client.

Gate: files on a dedicated server can be read, written and restored safely.

## Phase 2 · Dump and wiki

- [x] **2.1 Dump skeleton** – meta (versions, mods), KubeJS plugins, event groups and events with
      script type; served as JSON, split by area, cached with ETag.
- [x] **2.2 Classes** – reflection over event and binding types, recursively: methods with all
      overloads, parameter/return types, fields; loaded lazily per package.
- [x] **2.3 Recipe schemas and type wrappers** – every recipe type with its keys (component
      type, optional, default); which Java types accept strings (item, ingredient, fluid, id).
- [x] **2.4 Registries and icons** – items, blocks, fluids, entities, tags, recipe ids; item
      icons rendered on the client (fallback: flat textures from jars).
- [x] **2.5 Wiki UI** – vocabulary per addon, global search, entry page with signature and a
      generated call example, type cross links, filter by script type.
Gate: every addon in a large test modpack shows up completely in the wiki.

## Phase 3 · Code editor

- [x] **3.1 Types** – generate `.d.ts` from the dump, feed Monaco's TS service (JS with
      `checkJs`): autocomplete and error markers. Turn off Monaco's default DOM lib (only `es*`
      libs), or browser globals like `confirm`/`alert`/`window` pass as valid although they crash
      KubeJS at runtime.
- [x] **3.2 Pickers** – item/block/fluid/tag/recipe search with icons, inserts at the cursor.
- [x] **3.3 Hover and presets** – hover shows the wiki entry; shipped templates plus examples
      generated from recipe schemas.
- [x] **3.4 Validation** – server-side Rhino parse on save, runtime errors from 1.5 as markers.
- [x] **3.5 Workspace** – tabs, search and replace across files, new-file templates per folder.

Gate: a recipe script can be written without looking anything up in the wiki or the game.

## Phase 4 · Visual editor, layers 0–2

- [x] **4.1 Blockly base** – workspace next to Monaco, language blocks (layer 1), raw code
      block (layer 0).
- [x] **4.2 Blocks → JS** – readable, formatted code generation.
- [x] **4.3 API blocks** – generated from the dump: event blocks, method blocks with overload
      dropdown, typed sockets, context toolbox, pickers from type wrappers.
- [x] **4.4 JS → blocks** – acorn parse, map nodes to blocks, unknown code becomes a code block,
      comments become notes; switch views on the same file.

Gate: example scripts survive code → blocks → code and behave the same.

## Phase 5 · Visual editor, comfort (layer 3)

- [x] **5.1 Recipe forms** – one widget per schema component type, so every recipe type of every
      addon gets a form; nicer layouts for common ones (3×3 grid for `shaped`).
- [x] **5.2 Startup forms** – custom items and blocks.
- [x] **5.3 More forms** – tooltips, tags. (Loot: KubeJS 7 has no loot events of its own; loot tables are JSON data files, so a loot form belongs to the "Loot tables" idea below.)

## Phase 6 · Data files

- [x] **6.1 Loot table form** – a form for the JSON loot tables in `kubejs/data/<mod>/loot_table/`
      (KubeJS 7 has no loot events): pools, rolls, entries with weight/quality/count, common
      conditions; anything else kept as JSON. Start from a table the game has loaded.
- [x] **6.2 Roll simulator** – run a table many times and list the drop rates.

## Phase 7 · Tools

- [x] **7.1 Recipe browser** – every loaded recipe, JEI-like search and type filter, "made by" /
      "used in" per item, clashing recipes, removing selected recipes or a whole filter into a
      server script.
- [x] **7.2 Preview before applying** – every form and the recipe browser show the whole file
      before and after as a diff; back to the form keeps its inputs.
- [x] **7.3 Block state picker** – the picker's block list opens a block's state properties and
      writes `minecraft:oak_log[axis=x]`.
- [x] **7.4 Item and block properties** – a form for `ItemEvents.modification` /
      `BlockEvents.modification`: stack size, durability, rarity, hardness, light, sound … of items
      and blocks the game already has.

## Phase 8 · Help, no raw JSON, comfort

Two audiences: experienced users who want speed, and people who cannot code and need every field
explained. Inspiration: MCStacker (every setting a real field, no "type JSON here"), KubeJS Studio
(scope of its visual tabs and settings), LuckPerms (web editor without an open port).

- [x] **8.1 Field help** – a "?" on every form field with one sentence (EN/DE) on what it does and
      an example; where the dump has docs, use them, else curated lang keys. Each change says when it
      takes effect (restart / `/reload` / F3+T). Optional beginner mode (more help text, fewer
      fields) vs. compact mode for experienced users.
- [x] **8.2 Loot functions and conditions as forms** – replace the JSON fields in entries, pools
      and tables: set_enchantments, enchant_with_levels, set_name, set_lore, set_components,
      bonus/looting functions, explosion decay, match_tool, random_chance(_with_enchanted_bonus),
      entity_properties, killed_by_player, all_of/any_of/inverted; number providers without JSON.
      JSON stays only as fallback for unknown types.
- [x] **8.3 Item stack editor** – on every item slot (recipes, loot, tooltips): enchantments,
      custom name, lore, attribute modifiers, unbreakable, custom data; writes the matching
      `Item.of(…)` / components. Plus a text editor (colours, bold/italic, preview) for names,
      lore and tooltip lines.
- [x] **8.4 Recipe browser actions** – on a loaded recipe: override (same id), duplicate into a
      new recipe, disable; "new recipe" from the browser; bulk remove by regex. Fewer raw-code
      fields for addon recipe components (map more component types to widgets).
- [x] **8.5 Tag browser** – pick a registry and tag, see current members with icons, add/remove
      with an inline diff against the loaded state.
- [x] **8.6 More properties** – attribute modifiers on items; rename and retexture existing items
      and blocks (lang entry + model override under `kubejs/assets`); a list of all objects this
      project created or changed, to reopen them.
- [x] **8.7 Lang tool** – list items, blocks, entities, effects, enchantments without a
      translation and add the missing keys.
- [x] **8.8 Settings** – searchable settings dialog, saved per player (no themes or colour
      schemes, not wanted):
      - UI: language override (follow game / EN / DE), UI and editor font size, help level
        (beginner / compact, see 8.1), confirm dialogs on/off.
      - Editor: tab size, word wrap, minimap, format on save, autosave (off / after delay / on
        focus loss), hover and suggestion delay, which live checks are on.
      - Keybinds for form, picker, save & reload, search, tab switching.
      - Forms: show preview before applying (always / only for big changes), default recipe
        namespace and id pattern, default target files (removed recipes, modifications, tags),
        open new `.js` files in code or blocks.
      - Picker: default tab, show mod names, recent picks count.
      - Server side (admins, in the config file and shown read-only in the dialog): history
        retention, auto-empty the trash after N days, audit log rotation, web port.
- [x] **8.9 Console and checks** – command box (`/reload`, `/kubejs errors`, any command the
      player may run), more checks: event in the wrong script folder, misspelled ids, unknown
      recipe types.
- [ ] **8.10 Web editor without open port** *(deferred 2026-11-28 by the maintainer: needs a public relay service someone runs; back when that is decided)* – in the direction of LuckPerms' web editor, not a
      copy of it: admins on rented servers without a game client and without an open port reach
      the editor through a link the server hands out. The exact way (relay, hosted page, apply
      by command or live) is decided when the milestone starts. Optional, off by default, clearly
      marked if scripts leave the server.

## Phase 9 · More of KubeJS as forms

Everything below exists in KubeJS 7 (`2101.7.2`, checked against its event classes) but can only
be written as code so far. Each milestone: a form (with field help from 8.1), reads existing code
back, preview before applying, block view "Edit as form".

- [x] **9.1 Recipe viewer (JEI/EMI/REI)** – `RecipeViewerEvents`: hide items/fluids
      (`removeEntries`, `removeEntriesCompletely`), add information pages (`addInformation`),
      group entries, remove categories and recipes, add entries.
- [x] **9.2 Creative tabs** – `StartupEvents.modifyCreativeTab`: add / remove / reorder items in
      an existing tab; a new tab (registry `creative_mode_tab`) with icon and contents.
- [x] **9.3 Drops** – `BlockEvents.drops` and `EntityEvents.drops`: add, remove, replace drops
      with chance and count, optional conditions (tool, player kill); complements the loot form
      for people who do not want JSON.
- [x] **9.4 Spawn rules** – `EntityEvents.checkSpawn`: block mobs by dimension, biome, light,
      height; `EntityEvents.spawned` for gear on spawn.
- [x] **9.5 Rules "when … then …"** – a beginner-friendly event builder for the common
      reactions: trigger (player logged in / respawned / chat, block right-clicked / broken /
      placed, item right-clicked / eaten / crafted / picked up, entity death / hurt, explosion),
      conditions (held item, block, dimension, stage, chance, creative/survival), actions (give
      item, message, title, run command, sound, effect, teleport, cancel, add/remove stage,
      spawn entity). Writes plain KubeJS code that the block view can show too.
- [ ] **9.6 Commands** – `ServerEvents.basicCommand` / `commandRegistry`: own command with name,
      permission level, arguments and the actions from 9.5.
- [ ] **9.7 Small server events** – compostable items with chance (`compostableRecipes`),
      replace an ingredient or result in all recipes (`replaceInput` / `replaceOutput`,
      `modifyRecipeIngredient` / `modifyRecipeResult`), player stages (`stageAdded` /
      `stageRemoved`).
- [ ] **9.8 More startup objects** – fluids with bucket, custom tool tiers
      (`toolTierRegistry`), armour, food items, block entity ticking (`blockEntityTick`), random
      ticks; check what the 5.2 builder form already covers and fill the gaps with nicer layouts.
- [ ] **9.9 Data-driven JSON forms** – like the loot form, for files under `kubejs/data`:
      advancements (tree with icon, trigger, rewards), enchantments (1.21 is data-driven), damage
      types, and ore generation (configured feature + placed feature + NeoForge biome modifier as
      one "Add ore" form).
- [ ] **9.10 Client side** – lang entries and names (`ClientEvents` / lang files), item model
      properties, key binds (`KeyBindEvents`), debug info lines.

## Ideas, not planned yet

Picked up along the way; each may become a milestone later. Release is not planned: it comes when
the maintainer decides, after the phases above.

- **UX findings from the 8.1 click-through** (not done yet):
  - Recipe type list: aliases (`minecraft:shaped`, `minecraft:crafting_shaped`, `kubejs:shaped`)
    confuse beginners; show the common types first and fold the aliases.
  - A new event written around a form result lands right below the cursor line, also between
    two top-level statements; better at the end of the file or after the current statement.
  - Loot: "Würfe" means both a pool's rolls and the simulator's number of runs.
  - Header: with all tabs and buttons it wraps on narrow windows ("Scripts neu laden" on two lines); group the file actions or move them into a menu.

- **Inspired by:** KubeJS Studio (an in-game GUI/IDE for KubeJS, client only, MC 26.1). This
  project differs by running in the browser, on dedicated servers with permissions and an audit
  log, with the generated wiki and the block editor.

Release notes for later: the name is **KubeJS Lab** (chosen 2026-11-27; free on Modrinth then).
"KubeJS Studio" is taken. Free on Modrinth as of 2026-11-27 (CurseForge
not checked): KubeJS Lens, KubeJS Workshop, KubeJS Atelier, KubeJS Codex, KubeJS Desk, KubeLens,
Kubeworks, ScriptBench. The mod id is `kjslab` since 2026-11-28 (was `kjseditor`).

## Session log

| Date | Milestone | Result |
| --- | --- | --- |
| 2026-11-01 | 1.1 | Prototype done and tested in game. Fixed: server bound to `::1` instead of `127.0.0.1`. |
| 2026-11-01 | Roadmap, 1.2 | Roadmap written. 1.2 built with `KubeJsFilesTest` (6 tests green); in-game test postponed. |
| 2026-11-27 | 1.2 | In-game test passed (context menu, dialogs, rename of an open file, delete to trash). |
| 2026-11-27 | 1.3 | History in `kjseditor/history/` (keep ≥ 20 versions per file plus the last 30 days, follows renames), diff + restore panel, trash dialog with restore. 13 unit tests green, in-game test passed. Open: trash is never emptied automatically; items trashed before 1.3 have no recorded path and are not listed. |
| 2026-11-27 | 1.4 | SHA-256 per file, saves checked against it (412 on mismatch); open files compared with disk every 5 s and on focus; clean files reload silently, dirty ones get a conflict view (keep mine / load disk). Diff view shared with history. 16 unit tests green, in-game test passed. |
| 2026-11-27 | 1.5 | Live Rhino syntax check (`ScriptCheck`) with markers and a "save anyway" prompt; reload now waits for `reloadResources` and returns KubeJS' own errors/warnings (`ConsoleJS`, all three script types); problems panel jumps to file and line. 19 unit tests green, in-game test passed. Open: client scripts still need F3+T, startup scripts a restart. |
| 2026-11-27 | 1.6 | Per-player tokens (new link replaces old, offline = invalid); permission nodes checked live on the server thread per request, op level 2 fallback; added `files.write.other` for kubejs/ outside the script folders (`data/` → server, `assets/` → client); area decided on the real path; audit log `kjseditor/audit.log`; UI greys out what is not allowed. 24 unit tests green, in-game test passed. Open: `wiki.view` registered but unused until 2.5; audit log never rotates. |
| 2026-11-27 | 1.7 | Web server moved into the player's game; API calls travel as 30 KB request/response chunks (`EditorNetwork`, `ServerTunnel`, `ClientTunnel`), server logic in `EditorApi`. Limits per player: 3 MiB per request, 16 unfinished, 8 running. Payloads optional, `/kjseditor` tells players without the mod. Tested in singleplayer and on a local dedicated server (`runServer`, Dev in `run-server/ops.json`). 30 unit tests green. Split off: direct web port as 1.8. |
| 2026-11-27 | 1.8 | Opt-in direct web port (`config/kjseditor-common.toml`, default off, 127.0.0.1:8765, `publicUrl` for proxies); `/kjseditor web` from game or console (console = full access); offline players keep their rights via `getOfflinePermission` / ops list. One `EditorHttpServer` for both modes, now tested without the game. 35 unit tests green, tested on the local dedicated server. Open: plain HTTP only (proxy for TLS); tokens live until server stop. |
| 2026-11-27 | 2.1 | `/api/dump/meta` (versions, mods, KubeJS plugins) and `/api/dump/events` (groups, events, script types, event class, result, target, owning mod via the class's module); built once per server run, ETag + `no-cache`, 304 through the tunnel (forwards `If-None-Match`, protocol v2). Needs `wiki.view` or `files.read`. Checked live: 11 groups, 106 events, all with mod and class, 304 works. 40 unit tests green. Open: target types are raw Java types, make them readable in 2.5. |
| 2026-11-27 | 2.2 | `ClassReflector` (plain reflection as scripts see it: public only, `@HideFromJS`, `@RemapForJS`, `kjs$` prefix, bean properties, Rhino's leading `Context` dropped) + `ClassDump` (roots: event classes and the real top-level bindings, read on the server thread). `/api/dump/classes` index and `/api/dump/classes/package?name=` per package, ETag-cached. Live on the dedicated test server: 67 bindings, 2517 classes in 269 packages, ~5 MB in total, largest package 223 KB; 9 client-only classes come without members on a dedicated server. Test server now has RCON on 127.0.0.1 (run-server only) so checks need no game. 43 unit tests green. |
| 2026-11-27 | 2.3 | `/api/dump/recipes`: every namespace and recipe type with keys (names/alts, component name + JSON definition, Rhino type, role, optional, default where knowable), constructors (argument orders) and builder functions; read on the server thread, dropped from the cache on reload. `/api/dump/wrappers`: the 77 types with a Rhino type wrapper and what a string means for them (`ValueKinds`: item, ingredient, fluid, block, entity, id, tag, text, color, duration). Finding: wrapper validators accept everything and KubeJS registers almost no type descriptions, so the string meaning is a curated list. Live: 32 recipe types in 4 namespaces, 24 KB. 45 unit tests green. |
| 2026-11-27 | 2.4 | `/api/dump/registries` (all 117 registries with counts), `/api/dump/registry?name=` (entries with display name where the game has one and an icon item: block item, bucket, spawn egg; tags with members), `/api/dump/recipe-ids` (1290 with type); registries and recipe ids dropped from the cache on reload. `/icons/item/<ns>/<path>.png` without token (host-checked): the client renders each item once off-screen at 64 px like the inventory (3D blocks, glass, shield all correct, 5-30 ms), flat texture as fallback; the direct web port serves flat textures from mod jars (first frame of animations). 48 unit tests green. Open: display names come in the server's language (English on a dedicated server). |
| 2026-11-27 | 2.5 | Wiki tab next to the editor (editor stays loaded), hash routes `#/wiki/<kind>/<id>`. Sidebar: search (script vocabulary ranked before Java classes), startup/server/client filter, sections addons, events, global names, recipes, registries, packages. Pages: overview with addon table, addon, event group, event (generated example with sample target, event object members), global name (static members for classes), recipe namespace and type (examples per argument order with sample values, value table, builder functions), class (linked types, overloads, properties), package, registry (icons, copy id/tag on click). Examples coloured by Monaco. Checked in the browser against the dedicated test server. Fixed on the way: Svelte drops trailing spaces inside spans, so separators are expressions. |
| 2026-11-27 | 3.1 | Server generates TypeScript declarations per script type (`Typings`, `/api/dump/typings?type=`, ETag, server set rebuilt on reload): all classes under a `$J` root namespace (else `net.*` resolves inside `dev.latvian.mods.kubejs.net`), bean properties, Java collections/functions mapped, single-method interfaces also take a JS function, wrapped types take plain values (`$Wrap<T>`), globals, event groups as namespaces with typed callbacks and targets, `event.recipes.<ns>.<type>(...)` per argument order with per-value setters (`getValidFunctionNames`). Monaco: `checkJs`, ES2020 lib only (no DOM), syntax left to Rhino, typings switch with the file's folder. Checked with tsc and in the browser: `confirm`/unknown names red, completion for events and recipe types. Also: renamed to KubeJS Lab; web server and tunnel now answer 500 (and log) on Errors instead of dropping the request. 57 unit tests green. Open: top-level names in two open files may clash for the checker. |
| 2026-11-27 | 3.2 | Id picker (Ctrl+Alt+I, editor context menu, header button): items, blocks, fluids, entities, tags of item/block/fluid/entity registries, recipe ids; search by id or name, icons, keyboard navigation; inserts quoted, or bare when the cursor is already in a string, tags with `#`. Plus id completion inside any JS string (items, fluids, item tags, with display names; icon in the details). Ctrl+Shift+I avoided: it opens the browser dev tools. Checked in the browser against the test server. |
| 2026-11-27 | 3.2+ | Pickers extended: suggestions and the picker follow what the spot expects (TS signature help on the parameter, `$BlockId`/`$ItemId`/`$FluidId`/`$EntityId` aliases for event targets, wrapped types like `FluidStack`/`Ingredient`, object keys like `id:`/`output:`); all registries ("More" with a registry list) and tags of every registry; loot tables and advancements (`/api/dump/data-ids`); `@mod` as a value for ingredients and filters. Picker search reads `@mod`, `#tag` and words like JEI, plus a mod filter; recipe rows show result, count and ingredient icons (recipe ids now carry output and inputs, idea from History Stages). Quick suggestions on inside strings. Checked in the browser against the test server. |
| 2026-11-27 | 3.3 | Hover adds the wiki entry under Monaco's type info: events (script folders, example, target, event object), groups, `event.recipes.<ns>.<type>` (call forms, values), global names, ids and tags in strings (icon, name, registry; tag size and members); "Open in the wiki" switches the page via a link opener. Templates as snippet completions: hand-written ones (recipes event, remove by output/id/mod, replaceInput/Output, shaped/shapeless/smelting, tags, register item/block, tooltip) shown only if the running game has the event and member they use, plus one per recipe type and argument order with sample values as tab stops. Checked in the browser against the test server. |
| 2026-11-27 | 3.4 | Rhino check on save and KubeJS markers existed since 1.5; added: findings of a file saved since the last reload are shown as outdated (faded in the panel, info markers) until the next reload; Rhino's live syntax findings of open files appear in the problems panel as "syntax"; Save & reload (Ctrl+Shift+S, button for server_scripts/data with the reload permission) closes the loop. Rhino's extra summary line ("Compilation produced 1 syntax error") is left out. Checked in the browser against the test server. 58 unit tests green. |
| 2026-11-27 | 3.5 | Tabs above the editor (middle-click closes, dot for unsaved, asks before closing a dirty file, same names get their folder). Search panel next to the file tree: across all editable files, case / whole word / regex, results grouped by file, click opens the line; replace all on the server (`/api/search`, `/api/replace`, `files.write` per file, history version + audit line per replace), skips unsaved and read-only files, reloads open clean files. New file offers templates per script folder (only if the event exists). 61 unit tests green, checked live on the dedicated server. |
| 2026-11-27 | 4.1, 4.2 | Blockly 13 (loaded only when used) as a block view beside Monaco: "Blocks" button per `.js` file, code stays the source of truth and is read-only beside the blocks. Layer 1 = Blockly's logic, loops, math, text, lists, variables, functions; layer 0 = raw code block (multiline) and code value. Opening a file splits it with acorn into one code block per top-level statement (comments and blank lines kept, round trip unchanged, file not marked dirty). Generated code: `let` instead of `var`, `x += 1` instead of a type check, one blank line after declarations. Blockly prompts use the app dialog, toolbox and block texts in EN/DE and relabel on switch, block layout kept per file while its code is unchanged, Ctrl+S in the blocks. Checked live on the dedicated server. Open: real JS → blocks is 4.4; a layout is lost on page reload until then. |
| 2026-11-27 | 4.3 | Blocks from the dump (`blocks/api.ts`), only for the file's script type: "Events" with one subcategory per group (target as id or text socket, an empty optional target is left out, body with `event`); "Event methods" lists the methods of the event classes on the canvas (inherited ones too, getters as values, `getPlayer()` reads as `event.player`), for recipe events also every recipe type as `event.recipes.<mod>.<type>(…)` with one overload per schema constructor; "Globals" lists each binding's methods (`console`, `Item`, …). Overload dropdown keeps plugged blocks where they still fit; number/text/boolean sockets are checked, id sockets get an id block with item icon and a magnifier that opens the picker on the right tab. Receivers are shadow blocks so dragging moves the whole call. Blocks carry their signatures in their state. Checked live on the dedicated server. Open: callbacks (lambdas) and object literals (e.g. shaped keys) still need a code block. |
| 2026-11-28 | 4.4 | Code → blocks (`blocks/fromCode.ts`): acorn reads the script, each statement becomes the block that writes it (events with target and any parameter name, event methods, `event.recipes.<mod>.<type>`, globals, `event.player`-style getters, Blockly's own `let a, b;` variables with set/`+=`, if/else if/else, while, break/continue, `===`/`<`…, `&&`/`||`/`!`, arithmetic, `%`, ternary, numbers, text, ids, lists); the rest stays a code block (or code value) with its original text, dedented. Safety net: every mapped statement is generated back and must parse to the same syntax tree, else it stays code. Comments in front of (or behind) a statement become its note; trailing comments stay as a code block; blank lines kept for every block. Generated comparisons now use `===`. Blocks only write the file when their code really changes, so opening a file never marks it unsaved. Round trip checked with five sample scripts in the browser (all same syntax tree, Blockly's own output identical to the character), plus open → edit → save → reload → same blocks, and KubeJS reload with 0 problems. `npm run dev` now proxies `/api` and `/icons` to 127.0.0.1:8765. Open: `text + x`, `==`, `const`, functions, callbacks and object literals stay code. |
| 2026-11-28 | Phase 4 fixes | From the maintainer's test: "Insert id" in the block view now fills the id/text block last clicked (Blockly deselects it while a field is edited; that deselect is ignored, target taken when the picker opens), else adds a new id block; Ctrl+Alt+I works in the blocks. Ctrl+wheel/pinch zooms at the mouse (about 10% per notch, 30–200%), wheel scrolls, Shift+wheel sideways. Own pass found and fixed: Blockly loaded its media from static.blockly.com (now shipped in the jar under `blockly-media/`, server knows gif/cur/mp3); event-method blocks used `event` even where the script names the parameter `e`; getters read `.getPlayer` but wrote `.player` (label now `.player`); canvas moved when the view was hidden (wiki). Known: item icons 404 for blocks without an own item texture on a dedicated server (picker shows none). |
| 2026-11-28 | 5.1 | Recipe form (`web/src/lib/recipes/`): one widget per schema component, chosen from the component definition (item stack = id + count, ingredient/fluid = id with picker and icon, boolean, number with min/max, ticks, text, enum dropdown from the dump's enum constants, list with add/remove, key map, anything else raw code). Types with `pattern` + `key` get a crafting grid (1×1 to 9×9, letters and trimmed rows written automatically). Reads existing calls (`event.recipes.<mod>.<type>(…)` and shortcuts like `event.shaped`, `Item.of`, `2x id`, chained `.xp()`/`.id()`; unknown chains kept as written) and writes the longest constructor whose keys are all set, the rest as chained functions; warns about missing and unwritable keys; live preview. Code view: "Recipe" button, Ctrl+Alt+R and context menu, edits the call under the cursor in place or inserts a new one indented like the code above. Block view: "Edit as form" on recipe blocks and on code blocks holding a recipe. Checked live: shaped grid edit, smelting with xp/id, new stonecutting, block-view edit; KubeJS reload "Added 2 recipes, 0 failed". Open: a form only covers what the schema says (addon recipes with custom components get raw code fields). |
| 2026-11-28 | 5.2 | Startup form for `StartupEvents.registry(…)` (`web/src/lib/builders/`). New dump part `/api/dump/builders` (`BuilderDump`, from KubeJS' `BuilderTypeRegistryHandler`): per registry the default type and every builder type with its class (item: 12 types + default, block: 15 + default, fluid); the builder classes are now roots of the class dump. Fields come from the builder's chainable methods: simple parameters (numbers, ticks, booleans, text/Component, ids, tag lists, enums as dropdowns) become inputs, methods without parameters checkboxes (three states where a boolean overload exists), the `…SoundType()` methods one "sound" dropdown; common fields first, the rest under "More" with a filter. Reads `event.create(id[, type])` chains (unknown calls such as `.color(…)` kept as written), switching type keeps values. The header button is now "Form" (recipes in server scripts, objects in startup scripts, Ctrl+Alt+R); outside a registry event it inserts the whole event. Block view: "Edit as form" on code blocks, registry taken from the event block's target. Typings: methods returning their own class or a superclass return `this` (builder chains keep their type), enum parameters accept the lower-case constant names, and `StartupEvents.registry('item', …)` gets an overload whose `create` returns the right builder per type — `event.create('x').displayName(…).maxStackSize(…)` no longer shows false errors. 64 unit tests green; checked live (item and block edit, type change, new item with wrapper, block view). |
| 2026-11-28 | 5.3 | Tag and tooltip forms (`web/src/lib/forms/`). Tags (`ServerEvents.tags`): add / remove / removeAll / removeAllTagsFrom, tag with tag picker, entries (ids, `#tags`, `@mods`) with the picker list of the event's registry; reads one value, a list or several arguments. Tooltips (`ItemEvents.modifyTooltips`, server and client): filter, lines with optional `Text.<colour>`, conditions shift/ctrl/alt/advanced/creative from `TooltipRequirements`. The "Form" button now picks the form from the event around the cursor; outside any known event a server script asks (recipe, tag, tooltip) and the result gets its event written around it (recipes too now). Block view: "Edit as form" also on tag/tooltip method blocks; the result is read back inside the same event. Loot dropped from this milestone: KubeJS 7 has no loot events (survey of the dump), noted under Ideas. Checked live: tag edit and new wrapped tag, tooltip edit with colours and Shift, block-view tag edit; KubeJS reload 0 errors, "added 4 objects, removed 11 objects" in the item tags. |
| 2026-11-28 | Push, 6.1 | Repo renamed to KubeJS-Lab: origin updated, 29 commits pushed. Loot table form (`web/src/lib/loot/`) for `data/<mod>/loot_table/**.json`: the "Form" button edits the file's JSON in place, so every key without a field is kept. Table type and random sequence; pools with rolls and bonus rolls (fixed, from–to, binomial or JSON), chance and survives-explosion shortcuts; entries item/tag/other table/empty/dynamic and nested alternatives/group/sequence, with weight, quality, count (`set_count`, written first so fortune still applies), chance, survives explosion; other functions and conditions as JSON. "Start from the game's version" / "Copy another table…" load a table the game has loaded via new `GET /api/dump/loot?id=` (Minecraft's own codec, forgotten on reload). New files in loot folders get .json and block/chest templates. Checked live: copied iron ore into a diamond ore override, swapped the drop to 1–2 diamonds, `/reload` without errors, the game's loaded table matches. |
| 2026-11-28 | Mod id | Mod id `kjseditor` → `kjslab`: package `net.bananemdnsa.kjslab`, main class `KjsLab`, `assets/kjslab`, `kjslab_web/` in the jar, command `/kjslab` (and `/kjslab web`), permission nodes `kjslab.*` (servers with a permission plugin must rename their nodes), config `kjslab-common.toml`, game folder `kjslab/`, network channels and browser storage keys. No migration of old `kjseditor/` data (not needed, nothing released yet). Old worlds log a one-time "kjseditor MISSING" note (the mod registers no content). |
| 2026-11-28 | 6.2 | Roll simulator: `POST /api/loot/simulate` (`LootSimulator`) rolls a loaded table or the form's unsaved JSON up to 10,000 times on the server thread and returns per item: average per roll, chance of at least one, min–max, plus the share of empty rolls. Context filled per table type from its param set: origin at spawn, tool with enchantments (`ItemStack.enchant`), block state (from `blocks/<name>` or chosen), killed entity (from `entities/<name>` or chosen) with damage source, a fake player holding the tool as killer (looting, "killed by player"), luck; required params it cannot fill give a clear 400. Panel "Drops simulieren" in the loot form: rolls, tool (pickaxe/sword/fishing rod by type), Silk Touch, Fortune, Looting, luck, by player, block/entity; numbers formatted per UI language. Checked against vanilla: iron ore 1 / Fortune III 2.2 (1–4) / Silk Touch ore, zombie flesh ~1 (0–2) and Looting III ~2.5 (0–5), rare drops ~1% only when a player kills, dungeon chest, inline JSON, unsaved form edits. |
| 2026-11-28 | 7.1 | Recipe browser: header tab "Rezepte" (`#/recipes`, `RecipeBrowser.svelte`). The recipe-ids dump now also carries the serializer (`minecraft:crafting_shaped`, what KubeJS filters call type), every item an ingredient accepts (`uses`) and the grid width of shaped recipes. Search like JEI (words incl. item names, `@mod`, `#tag` of the result), type filter with counts, shaped recipes as their grid; click an item = made by, right-click = used in. Clashes: same recipe type and same inputs (first item per ingredient, layout for shaped), the stonecutter left out because the player picks there. Remove selected (`event.remove({ id })`) or the whole filter (`{ output / input / type / mod }`) into a server script chosen in a dialog (default `server_scripts/removed_recipes.js`), appended as a new `ServerEvents.recipes` block and opened unsaved in the editor. After a reload the page forgets recipes, tags and data ids, so the browser and pickers show the new state. Checked live: 1,290 vanilla recipes, 0 clashes, iron ingot used in 35, removing anvil + bucket ("removed 2 recipes") and all smoking recipes (1,288 → 1,279). |
| 2026-11-28 | 7.2 | Preview before applying (`ChangePreview.svelte`): recipe, item/block, tag/tooltip and loot forms and the recipe browser's removals show the whole file before → after in a Monaco diff (unchanged parts folded, long lines wrapped, number of changed places). The forms got an optional `confirm(code)`; "Zurück" keeps the form open with its inputs, "Übernehmen" applies into the editor (still unsaved). The app builds the new text with `textWith`, the same placement `placeCode` then uses, so preview and result match. Removals are previewed before the file is created or opened: going back creates nothing. Checked live: recipe id change (back keeps `test:iron_fast`, apply writes it), wrapped diff, removal preview without file, loot pool added. Block view's "edit as form" has no preview (the code beside the blocks shows the change). |
| 2026-11-28 | 7.3 | Block state picker: the block registry dump now carries each block's state properties (name, values, placed-as value; 688 of 1,060 vanilla blocks have some). In the picker's Blocks tab such rows get a `[n]` button, and → at the end of the search opens it too: one row per property, values as toggle buttons (dashed = placed as), more than six values (power, rotation, age …) as a dropdown, live text. Only set properties are written, so `minecraft:oak_log` stays plain until a value is clicked; Enter or Insert writes it, Esc goes back to the list. Item icons of a state string show the block. Checked live: `minecraft:oak_log[axis=x]` by mouse, `redstone_wire` by keyboard with north/power and east, Esc back and reopen starts fresh. |
| 2026-11-28 | 7.4 | Form for changing existing items and blocks (`web/src/lib/forms/modify.ts`, `ModifyForm.svelte`). Fields come from the dump: the class the `modify` callback receives (read from the event's `modify(predicate, Consumer<X>)`, here `ItemModifications` / `BlockModifications` with their component, attribute and behaviour interfaces). One-argument setters are written as properties (`item.maxStackSize = 64`), setters without or with several arguments as calls (`item.setFireResistant()`, `item.setFood(4, 0.3)`), item behaviours as their call (`item.glow(true)`); enums as dropdowns, sound types from the game's `SoundType` constants (lower case, as KubeJS reads them). Targets: one or more ids, `#tags`, `@mods` (blocks also states) with the picker. Reads `event.modify(…)` with one id or a list; setters and calls in any order (kept on write-back), other lines kept as written. In startup scripts the Form button opens it inside a modification event; outside any event it now asks: new object, change items, change blocks (the event is written around it). Block view: code blocks in these events open it too. Checked live: ender pearl edit (max stack 64, fire resistant, glow, burn time 200, rarity epic) and a new obsidian change (hardness 10, light 7, glass sound) through the preview, saved, server restarted: KubeJS 0 errors, a server script read back stack 64 / EPIC / fire resistant and obsidian state hardness 10, light 7, glass sound. Not clicked through: the block view's "edit as form" on a modify block. |
| 2026-11-28 | Roadmap | Phase 8 planned from a comparison with MCStacker, KubeJS Studio and LuckPerms: field help for beginners, loot functions/conditions and item stacks as forms instead of JSON, recipe browser actions, tag browser, more properties, lang tool, settings/console, optional LuckPerms-style web editor. Done loot idea removed from Ideas. |
| 2026-11-28 | Roadmap | 8.8 settings widened (UI, editor, keybinds, forms, picker, server side), console and checks split off as 8.9, web editor now 8.10. Phase 9 added: forms for the KubeJS 7 events that are still code-only (recipe viewer, creative tabs, drops, spawn rules, "when … then …" rules, commands, small server events, startup objects, data-driven JSON incl. ore generation, client side). |
| 2026-11-28 | 8.1 | Field help in every form (`help.svelte.ts`, `lib/help/`): a ? beside each label, the text under the field; header switch "Erklärungen: an/aus" (beginner = all open, compact = behind the ?, kept in localStorage); repeated rows (2nd+ loot pool or entry) start closed. ~260 texts EN/DE: recipe types and keys (by name, else by value kind), builder registries/types and every builder/modify property the vanilla dump has, tag/tooltip/loot/simulator fields. Fallback: KubeJS' own `@Info` docs (English, marked as such), now in the class dump (`MethodEntry.info`, read by annotation name so tests run without KubeJS) and shown in the wiki under each method. Every form ends with when the change shows: /reload, game restart, or F3+T for client tooltips. Found while clicking through and fixed: sword/armour had no tier/material field (now dropdowns, checked in game: diamond helmet material, sword durability 1561); typings flagged `.material('diamond')` red although KubeJS takes ids for `Holder` parameters; Enter in the form chooser re-pressed the header button (dialog now takes the focus); recipe type search also finds descriptions ("Ofen"); input/output badges only on item fields (KubeJS marks `cookingtime` as input); wrong help text claiming the loot table decides tool requirements. Checked live on the dedicated server: smelting recipe added with 0 errors, startup objects load with 0 errors. 64 unit tests green. |
| 2026-11-28 | 8.1+ | Readable field names (UX finding from 8.1): recipe, new-object and change-existing forms show "Stapelgröße" / "Stack size" with the code name (`maxStackSize`) small below (`FieldName.svelte`, `label.prop.*`, `label.recipe.key.*`, ~170 names EN/DE); fields with several values name each one under its input (food: hunger points / saturation, box, range …); the "more properties" filter also searches the readable names ("rutsch" finds `slipperiness`); recipe warnings name the readable keys; the input/output badge only where a key has no readable name; the ? got a visible border. Checked in the browser in German and English. |
| 2026-11-28 | 8.2 | Loot functions and conditions as cards instead of JSON (`loot/modifiers.ts`, `ModifierList/Card/Field.svelte`): 19 function and 17 condition types with fields read from Minecraft 1.21.1's codecs (set count, Fortune/Looting bonus, explosion loss, limit, enchant randomly / like a table / exact, name and lore with colour, damage, smelt, change item, potion, model number, copy name, player head, components; random chance, chance with Looting, killed by player, survives explosion, tool used incl. enchantment level, chance per enchantment level, weather, time, block state, biome/dimension, not / any of / all of nested, damage source, data pack references, NeoForge's "tool can …"). Fields are paths into the JSON, so unknown keys stay; unknown types stay JSON. Functions get their own "only if …" conditions. Picker opens on the right registry (enchantments, biomes, potions, dimensions). Shortcut fields (count, chance, survives explosion) keep their place and are not offered twice. Checked: vanilla oak leaves (nested not/any of/match tool with Silk Touch, table bonus, explosion decay) opens and writes back byte-identical; a new pool with name (gold), lore and a time condition simulates on the server and `loot spawn` drops "Glücksapfel" after /reload. |
| 2026-11-28 | 8.3 | Item data editor (`recipes/ItemStackEditor.svelte`, `components.ts`): a ⚙ on every item field of the recipe form opens enchantments (any level), custom name and item name (colour, italic, bold), lore lines, unbreakable, enchantment shine, rarity, damage, model number and attribute modifiers (attribute picker, amount, operation, slot), with a tooltip preview in game colours. Written as KubeJS 7 reads it, the /give component syntax after the id (`'minecraft:netherite_sword[enchantments={levels:{…}},custom_name=…]'`); read back from that and from `Item.of(id, count, '[…]')`. Own small SNBT reader/writer; components the form does not know (custom data, removals …) are kept as written. The tooltip form got the same live preview. Loot items get their data through the 8.2 functions (set name, lore, enchantments). Checked: SNBT round trip stable on a mixed list; a smithing recipe with all fields loads with 0 errors and opens back into the same fields. |
| 2026-11-28 | 8.4 | Recipe browser actions: ✎ change a loaded recipe (writes `event.remove({ id })` plus the changed recipe under the same id), ⧉ copy it into a new one (`<id>_copy`), "New recipe"; each asks for the server script (default `server_scripts/recipes.js`, created if missing) and opens the recipe form at its end with the recipe filled in. New `GET /api/dump/recipe?id=` gives a loaded recipe as data pack JSON (Minecraft's codec, forgotten on reload); `fromJson.ts` maps it onto the recipe type's keys (`{ item }`/`{ tag }`/lists of them as `'[a, b]'`, which KubeJS reads as "any of"); what the form cannot show becomes `event.custom(json)`. Search takes `/regex/` for recipe ids and offers `event.remove({ id: /…/ })` for the whole match. More KubeJS component types get fields instead of code (optional_*, filtered item stacks, tags with #, blocks/states, loot tables, bounded numbers, seconds/minutes/hours, characters, ids). Checked live: torch override to 8 torches ("removed 1, added 1", game's recipe now count 8), regex `/^minecraft:.*_from_smelting$/` finds 4. |
| 2026-11-28 | 8.5 | Tag browser: header tab "Tags" (`#/tags`, `lib/tags/TagBrowser.svelte`). Registry dropdown (every registry with tags, with counts), tag search, members with icons and names as the game has them loaded; × takes one out (struck through, ↺ undoes), the id field with picker adds (green), new tags by id. Pending changes as code below; "write into a script" appends `ServerEvents.tags('<registry>', …)` with `event.add/remove` to a server script (default `server_scripts/tags.js`) after the preview. Checked live: planks − acacia + stick → "added 1 objects, removed 1 objects", the reloaded dump shows the new members. |
| 2026-11-28 | 8.6 | "Change existing items" gets item data: the 8.3 dialog writes `item.set('[attribute_modifiers=…,lore=…]')` into the modify callback and reads it back (checked on the server: a stick with +5 attack damage in the main hand after restart). New header tab "Objects" (`lib/objects/`): everything the pack created (`event.create` in registry events), changed (`event.modify`), renamed (lang files) or re-skinned (item models), found in its own files, each with "Open" (jumps to the line) and "Rename"; a panel renames any item or block in English and German (`assets/<ns>/lang/{en_us,de_de}.json`, block items by their block key) and gives it another item's look (`assets/<ns>/models/item/<id>.json` with that item as parent). Small files are written straight to disk after the change preview; open files with unsaved edits are left alone. The F3+T note now says "client side". Checked: stick renamed to Magic Rod / Zauberstab with a blaze rod look, files as expected. Not checked in a game client (F3+T on a client is needed to see names and looks). |
| 2026-11-28 | 8.7 | Lang tool as "Translations" view of the Objects tab (`objects/LangTool.svelte`): objects the scripts create (with their `displayName` as English hint) plus item/block/entity/effect entries the game shows as a raw key, English and German side by side from the pack's lang files; saving writes `assets/<ns>/lang/{en_us,de_de}.json` after the preview. Clicked through: a test script with `ruby` (displayName Ruby) and `sapphire` lists exactly those two; saving wrote `sapphire` to en_us and both to de_de. Fixed on the way: registries without names in the dump (mob effects) were all flagged as missing; now only entries the game shows as a raw key count. |
| 2026-11-28 | 8.8 | Settings dialog (⚙ in the header, `SettingsDialog.svelte`, `settings.svelte.ts`, kept per browser in localStorage, searchable over labels and explanations, changed values marked, reset to defaults): language (like the browser / EN / DE), explanations on/off, UI text size, change preview always/never; code size, indent 2/4, word wrap, minimap, format on save, autosave (off / shortly after typing / when leaving the editor, with delay), hover and suggestion delay, type checks and syntax checks on/off, new scripts in blocks; shortcuts for form, insert id, save & reload (editor actions registered again on change) and search in all files (page-wide), recorded by pressing them; namespace for recipe ids (`<ns>:<result>` when none is given), default scripts for new recipes, removals and tag changes, the picker's start tab. Server side read-only via `GET /api/settings/server`; new `[files]` section in `kjslab-common.toml`: history versions/days (were fixed), trash emptied at server start after N days (0 = never), audit.log moves to audit.log.1 past N KiB. 68 unit tests green (new: configured history limits, trash emptying, audit rotation). Checked in the browser: Ctrl+Alt+F recorded and opens the form while Ctrl+Alt+R no longer does, code size 18 applied (fixed: the effect read the settings only after the editor check), autosave after 1 s wrote the file, `mypack:gold_ingot` as automatic id. Left out on purpose: switching off confirm dialogs (they guard deletes); picker mod names / recent count (the picker has no recents yet). |
| 2026-11-28 | 8.9 | Console: header button "Konsole" opens a panel under the editor (`ConsolePanel.svelte`) with a command line (history with ↑/↓, kept for the browser session) and quick buttons (/reload, /kubejs errors, /kubejs hand). `POST /api/command` (`CommandRunner`) runs the command as the player using the editor, with exactly their permissions as if typed in chat (offline → 409), the console's link as the console; output is collected instead of going to chat, success comes from the command's result, every command goes to the audit log. Checks against the loaded game (`checks.ts`, yellow warnings, setting "check events, ids and recipe types"): an event in a script folder where it never fires (KubeJS even crashes a server start for `ServerEvents.recipes` in startup scripts, seen while testing), an id of a loaded mod the game does not have with the closest real item/block/fluid/entity ("minecraft:diamnod → minecraft:diamond?"), unknown tags, recipe types no mod registers; ids after `.id(`, `create(` and the like and kubejs: ids are left alone. Checked: endpoint (time query answered, unknown command shows Minecraft's own error, /kubejs errors as console says a player is needed), the three warnings on a test script with no false ones, console panel full width (fixed: it first sat in the file column). |
| 2026-11-28 | 9.1 | Recipe viewer form (`forms/viewer.ts`, `ViewerForm.svelte`) for `RecipeViewerEvents` (server and client scripts): hide entries, hide entries with their recipes, show extra entries, information pages (lines), group entries (filter, group id, title), remove categories, hide recipes by id; items or fluids as the event target, ids with picker (#tags, @mods, recipe ids). Opens from the Form button inside these events (reads the call back) or from the chooser (server and now also client scripts, which used to go straight to tooltips). Checked: hiding the stick written and saved with 0 errors, read back into the form; all seven actions round-trip write → read. Not checked with JEI/EMI/REI installed (the test server has none, so the events never fire). |
| 2026-11-28 | 9.2 | Creative tab form (`forms/creative.ts`, `CreativeForm.svelte`) for startup scripts: add items at the end, before or after another item, take items out (also of the search tab), change icon or name of any tab (list from the `creative_mode_tab` registry, mod tabs included), and a new tab (`StartupEvents.registry('creative_mode_tab')` with name, icon and contents as suppliers). Opens inside `modifyCreativeTab` (reads the call at the cursor back) or from the startup chooser. Checked: an emerald block after diamond ore and a new "Edelsteine" tab written through the form; the server starts with them, 0 startup errors. Not looked at in a game client (tabs only show there). |
| 2026-11-28 | 8.10 | Deferred by the maintainer: a web editor without an open port needs a public relay service someone runs. |
| 2026-11-28 | 9.3 | Drops form (`forms/drops.ts`, `DropsForm.svelte`) for `BlockEvents.drops` and `EntityEvents.drops` in server scripts: block or mob (empty = all), only with a tool (id or #tag, via `Ingredient.of(…).test(event.tool)`), only when a player did it, drops to take out (`removeItem` / `drops.removeIf(…)`), drops to add with count and chance (`addItem` behind `Math.random()` / `addDrop(stack, chance)`), block experience. Edits the whole event; lines it does not know stay. Opens inside a drops event or from the chooser. Checked on the server: diamond ore broken with `/setblock … destroy` dropped 2 emeralds and no diamond, a killed zombie 3 bones and no rotten flesh; the form read the event back and changed only it. |
| 2026-11-28 | 9.4 | Spawn form (`forms/spawn.ts`, `SpawnForm.svelte`), server scripts: stop a mob from spawning (`EntityEvents.checkSpawn` + `event.cancel()`) where all set conditions hold — dimensions, biomes (registry pickers), height and light ranges, ways of spawning (natural, spawner, egg, command …); or give it gear on spawn (`EntityEvents.spawned`: six slots, health, share of spawns), marked in `persistentData` so a mob loaded again is not re-equipped. Edits the whole event, other lines kept. Checked on the server: a summoned husk got the diamond helmet, iron sword and 40 health (attribute and current health). Not checked: the spawn stop itself, since natural spawning needs a player nearby; the script loads with 0 errors. |
| 2026-11-28 | 9.5 | Rule builder (`forms/rules.ts`, `RuleForm.svelte`), server scripts: when (13 triggers: join, respawn, advancement, block right/left-clicked, broken, placed, item used, food eaten, crafted, picked up, mob killed / hurt by a player, each with an optional block/item/mob/advancement), only if (held item or #tag, dimension, has / lacks stage, chance, creative / survival), then (give, chat, action bar, title, sound, effect, teleport, summon, any command, add / remove stage, stop it where the event allows). Plain code: `const player = …`, `if (…) return` lines, and a `run(…)` helper that runs commands as the player at their position; read back line by line, unknown lines kept. Tested in a real dev client (new `./gradlew runClient -PquickPlay="New World"`, and the dev client now logs its editor link, dev only): granting an advancement gave 2 diamonds, Speed II, a pig, the chat lines and a stage; picking up a stick with the stage teleported to y 120 and removed the stage, the next pickup did nothing. Found on the way: in KubeJS 7 `ItemEvents.pickedUp` sees an already empty item, so its id filter never matches; "picked up" uses `ItemEvents.canPickUp`. |
