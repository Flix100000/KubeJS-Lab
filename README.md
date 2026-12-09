# KubeJS Lab

KubeJS Lab is an editor for [KubeJS](https://kubejs.com/) that runs in your browser. You type `/kjslab` in game,
click the link in chat, and build recipes, items, blocks, loot tables and the rest through forms and pickers. You
don't need to know JavaScript or the KubeJS API for that.

What comes out is plain KubeJS: scripts and data files in your `kubejs/` folder. You can open them in any other
editor, and they keep working if you remove KubeJS Lab.

KubeJS addons are picked up on their own. The editor reads recipe types, events, methods and registries from the
running game, so an addon's recipe types get a form and a wiki page even if nobody wrote support for that addon.

> Every save keeps the earlier version and deleted files go to a trash, but a backup of your `kubejs/` folder is
> still a good idea before big changes. Bug reports are welcome in the issues.

## What it can do

### Without writing code

- Recipes: there's a form for every recipe type in the pack, addon types included. The recipe browser lists
  every loaded recipe with search and a type filter, and you can change, remove, override or copy any of them.
- Items and blocks of your own, with properties, names, tooltips and a texture you upload as a PNG. Fluids with
  buckets, tool tiers and creative tabs work the same way.
- Loot tables, with pools, functions and conditions as forms. A roll simulator runs a table many times
  and shows how often each drop comes out. Block and mob drops are there too.
- Tags: pick a registry, see what's in a tag with icons, add or remove entries.
- Rules in plain words, like "when a player breaks this block, give them that item" or "every 30 seconds, run
  this command".
- Spawn rules, hiding things in JEI or REI, lang entries and extra lines on the F3 screen.
- Data files: biome changes, ores, advancements, damage types, armour trims, paintings, sounds and music discs.
- My pack, a page with everything your pack changes as cards. A click opens the form that made it.

Before a form saves anything, it shows you the whole file it is about to write.

### With code, if you want it

The code editor is Monaco (the one inside VS Code), with completion and types generated from your own pack, help
on hover, and pickers for items, blocks, fluids and tags. Next to it is a block editor built on Blockly. Code turns
into blocks and back again, and anything the blocks can't show stays as a code block instead of being thrown away.

Scripts get a syntax check before they are saved. After a reload, KubeJS' errors show up with file and line.

### If something goes wrong

Every save keeps the version before it, so you can compare and restore. Deleted files go to a trash outside
`kubejs/`, where KubeJS won't load them, and you can bring them back from there. If a file was changed on disk
while you had it open, you get a diff instead of losing either version.

### Wiki

The wiki is built from the running game: every addon, event, recipe type, method and registry entry. Most pages
have a short explanation in plain English, recipe pages show real recipes from your pack, and there's a button to
open the matching form.

## Requirements

| Minecraft | Loader                 | Required                                       | Java |
| --------- | ---------------------- | ---------------------------------------------- | ---- |
| 1.20.1    | Forge 47.x             | KubeJS 6 (2001.6), Architectury API 9          | 17   |
| 1.20.1    | Fabric (loader 0.15+)  | KubeJS 6 (2001.6), Architectury API 9, Fabric API | 17   |

This is the 1.20.1 version. For Minecraft 1.21.1 see [Versions](#versions).

Any current browser works. The editor runs offline and only talks to your game.

## Getting started

1. Install KubeJS, Architectury API (and Fabric API on Fabric) and KubeJS Lab.
2. Open a world with cheats on (on a server you need op level 2).
3. Type `/kjslab` and click the link.

The link has a token in it that only works for your current session. The web server listens on `127.0.0.1` only,
so other machines on your network can't reach it.

### Dedicated servers

`/kjslab` works on a server as well. Your game client opens the editor locally and sends everything to the server
over the normal game connection, so you are editing the server's `kubejs/` folder.

If you'd rather edit without starting the game, the server can serve the editor itself. Set
`directWeb.enabled = true` in `config/kjslab-common.toml` and run `/kjslab web` in the server console to get a
link.

> **The direct web port speaks plain HTTP.** Whoever can listen on the network between your browser and the
> server can read the link token and your scripts, and with the token act as you. So:
>
> - Keep `directWeb.bindAddress = "127.0.0.1"` (the default) and reach the port through an SSH tunnel, for
>   example `ssh -L 8765:127.0.0.1:8765 you@your-server`, then open the link on your own machine.
> - Or put an HTTPS reverse proxy (nginx, Caddy, …) in front of it and set `directWeb.publicUrl` to its
>   address, e.g. `https://editor.example.com`. The links then point there, and only that host name is accepted.
> - Don't set the bind address to `0.0.0.0` without one of the two.
>
> Requests that arrive too slowly are cut off (30 seconds for a request, 3 minutes for an answer), so a slow
> client can't hold the server's connections.

### Permissions

Without a permission mod, everything needs op level 2, same as `/reload`. With one (LuckPerms, for example, which
hooks into Forge's permission API or fabric-permissions-api) you can hand out each part separately:

| Node                         | Allows                                  |
| ---------------------------- | --------------------------------------- |
| `kjslab.wiki.view`           | Opening the wiki                        |
| `kjslab.files.read`          | Reading scripts and data files          |
| `kjslab.files.write.server`  | Writing `server_scripts`                |
| `kjslab.files.write.startup` | Writing `startup_scripts`               |
| `kjslab.files.write.client`  | Writing `client_scripts`                |
| `kjslab.files.write.other`   | Writing everything else under `kubejs/` |
| `kjslab.reload`              | Reloading scripts from the editor       |
| `kjslab.files.read.game`     | Reading the game's configs and logs     |

Each change made through the editor is written to an audit log in the `kjslab/` folder of the game directory.

## Versions

Each Minecraft version has its own branch and its own release. They are built separately, so a fix may reach one
version before the other.

| Minecraft | Loaders        | KubeJS | Branch   | File                          |
| --------- | -------------- | ------ | -------- | ----------------------------- |
| 1.21.1    | NeoForge       | 7      | `1.21.1` | `kjslab-<version>-1.21.1.jar` |
| 1.20.1    | Forge, Fabric  | 6      | `1.20.1` | `kjslab-forge-<version>-1.20.1.jar`, `kjslab-fabric-<version>-1.20.1.jar` |

Some features depend on what the game version can do. On 1.20.1 there are no forms for enchantments, global
loot modifiers or key bindings, because Minecraft 1.20 or KubeJS 6 has no place for them. KubeJS 6 keeps its
settings in `.properties` files, which get a form of their own. Biome changes are written as Forge biome modifiers on Forge and as KubeJS `WorldgenEvents`
scripts on Fabric. On Fabric an ore's biomes go into a small startup script that uses Fabric API, because
KubeJS 6 switched its own `addOre` off on 1.20. The recipe viewer form needs JEI (Forge) or REI.

## Bugs and ideas

Please use the [issue tracker](https://github.com/Flix100000/KubeJS-Lab/issues). If the problem is your own
KubeJS script and not the editor, you'll get faster help on the [KubeJS Discord](https://discord.gg/lat).

If you find a way around the permissions, or a way to reach files outside `kubejs/`, please don't post it
publicly. [SECURITY.md](SECURITY.md) explains how to report it privately.

## Contributing

Help is welcome, whether that's a bug fix, forms for an addon, a translation or just testing.
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up the mod and the web UI for development and what I look
for in a pull request. For anything bigger than a small fix, please open a
[Contribution Offer issue](https://github.com/Flix100000/KubeJS-Lab/issues/new?template=contribution_offer.yml)
first, so we can talk about it before you put the work in.

## Translations

The editor is in English and German so far. Other languages are welcome; see
[CONTRIBUTING.md](CONTRIBUTING.md#translations).

## Author

Flix100000

## License

KubeJS Lab is licensed under the [GNU General Public License v3](LICENSE.txt). You can use it in modpacks, fork
it and change it, as long as what you share stays under the same license.

KubeJS Lab is an independent project and isn't affiliated with KubeJS or its authors.
