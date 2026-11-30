# KubeJS Lab

**KubeJS Lab** is a visual editor for [KubeJS](https://kubejs.com/) that runs in your browser. Type `/kjslab` in
game, click the link, and you can build recipes, items, blocks, loot tables, drops, rules and much more through
forms, pickers and browsers — without knowing JavaScript or the KubeJS API.

Everything you make ends up as ordinary KubeJS scripts and data files in your `kubejs/` folder. Nothing is
locked into the editor: you can open the same files in any other editor, and the scripts keep working without
KubeJS Lab installed.

Every KubeJS addon in your pack is picked up automatically. The editor reads the recipe types, events, methods
and registries from the running game, so an addon's recipe types get their own forms and show up in the wiki
without anyone having to write support for them.

> **Status:** early development. There is no public release yet.

## What you can do

**Without writing code**

- **Recipes** — a form for every recipe type in the pack, including addon types. Browse every loaded recipe with
  a search and type filter, then change, remove, override or duplicate it.
- **Your own items and blocks** — with properties, textures (upload a PNG right in the editor), names and
  tooltips. Also fluids with buckets, tool tiers and creative tabs.
- **Loot** — loot tables with pools, functions and conditions as forms, a roll simulator that shows the drop
  rates, block and entity drops, and NeoForge global loot modifiers.
- **Tags** — browse a registry's tags with icons, add and remove members.
- **Rules** — "when … then …" in plain words: when a player breaks a block, joins, opens a chest, every few
  seconds … then give an item, send a message, run a command and so on.
- **More** — spawn rules, custom commands, recipe viewer (JEI / EMI / REI) hiding, lang entries, key bindings,
  and data files like biome changes, ores, enchantments, advancements, damage types, armour trims, paintings
  and sounds.
- **My pack** — everything the pack changes, as cards with icons, one click away from the form that made it.
- **Preview** — every form shows the whole file it is about to write before anything is saved.

**For when you do want code**

- A full code editor (Monaco, the editor behind VS Code) with completion and types generated from your pack,
  hover help, item / block / fluid / tag pickers with icons, search and replace across files.
- A block editor (Blockly) next to it. Code turns into blocks and back, and code the blocks don't understand
  stays as a code block instead of getting lost.
- Syntax check before saving, and KubeJS' script errors shown with file and line after a reload.

**Safety nets**

- Every save keeps the previous version, with a diff view and one-click restore.
- Deleted files go to a trash outside `kubejs/`, so KubeJS never loads them but you can get them back.
- If a file changed on disk since you opened it, you get a diff instead of an overwrite.

**Wiki**

A wiki generated from the running game: every addon, event, recipe type, method and registry entry, with short
plain-language explanations, real recipes from your pack as examples, and buttons that open the matching form.

## Requirements

| Minecraft | Loader          | Required          | Java |
| --------- | --------------- | ----------------- | ---- |
| 1.21.1    | NeoForge 21.1.x | KubeJS 7 (2101.7) | 21   |

The editor runs in any current browser (Firefox, Chrome, Edge, Safari). It works offline and talks to nobody but
your game.

## Getting started

1. Install KubeJS and KubeJS Lab.
2. Open a world (cheats on, or op level 2 on a server).
3. Type `/kjslab` and click the link in chat.

The link carries a token that only works for your current session. The web server only listens on `127.0.0.1`,
so nobody else on your network can reach it.

### On a dedicated server

`/kjslab` works on a server too: your game client opens the editor locally and passes everything to the server
through the game connection. The files you edit are the server's `kubejs/` folder.

For admins who want to edit without starting the game, the server can also serve the editor itself. Turn on
`directWeb.enabled` in `config/kjslab-common.toml` and run `/kjslab web` in the server console for a link. This is
plain HTTP, so keep the default bind address `127.0.0.1` and reach it through an SSH tunnel, or put an HTTPS
reverse proxy in front.

### Permissions

Without a permission mod everything needs op level 2, the same as `/reload`. With one (for example LuckPerms)
each part can be granted on its own:

| Node                         | Allows                                     |
| ---------------------------- | ------------------------------------------ |
| `kjslab.wiki.view`           | Opening the wiki                           |
| `kjslab.files.read`          | Reading scripts and data files             |
| `kjslab.files.write.server`  | Writing `server_scripts`                   |
| `kjslab.files.write.startup` | Writing `startup_scripts`                  |
| `kjslab.files.write.client`  | Writing `client_scripts`                   |
| `kjslab.files.write.other`   | Writing everything else under `kubejs/`    |
| `kjslab.reload`              | Reloading scripts from the editor          |

Every change made through the editor is written to an audit log under `kjslab/` in the game directory.

## Issues & Bug Reports

Found a bug or have an idea? Please open an issue on the [Issue Tracker](https://github.com/Flix100000/KubeJS-Lab/issues).
For problems with your own KubeJS script rather than the editor, the [KubeJS Discord](https://discord.gg/lat) is
the better place to ask.

Found a way to get around the permissions or reach files outside `kubejs/`? Please report it privately, see
[SECURITY.md](SECURITY.md).

## Contributing

Contributions are very welcome — bug fixes, forms for addon features, translations, docs, testing, anything.
Start with [CONTRIBUTING.md](CONTRIBUTING.md): it covers the development setup for the mod and the web UI and
what a good pull request looks like. For anything beyond a small fix, open a
[Contribution Offer issue](https://github.com/Flix100000/KubeJS-Lab/issues/new?template=contribution_offer.yml)
first so we can coordinate before you put in the work.

## Translations

The editor is available in English and German. More languages are welcome, see
[CONTRIBUTING.md](CONTRIBUTING.md#translations).

## Authors

- Flix100000 (Developer)

## License

KubeJS Lab is free software under the [GNU General Public License v3](LICENSE.txt). You may use it in modpacks,
fork it, change it and share your changes, as long as they stay under the same license.

KubeJS Lab is an independent project and not affiliated with KubeJS or its authors.
