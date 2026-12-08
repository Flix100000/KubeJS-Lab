# Contributing to KubeJS Lab

Thanks for taking the time to help out! Bug fixes, features, support for KubeJS addons, translations,
documentation and testing are all welcome — this guide explains how to get your contribution merged with as
little back and forth as possible.

## What KubeJS Lab is going for

KubeJS Lab is a visual KubeJS editor for people who **can't** write JavaScript. Forms, pickers, browsers and
plain-language help come first; the code editor is one part of it, not the main thing. A KubeJS feature counts as
done when someone who cannot code can use it. Keep that in mind when you propose something — "make this possible
without typing code" beats "add another code shortcut".

## Before you start

For anything beyond a small fix, **open a
[Contribution Offer issue](https://github.com/Flix100000/KubeJS-Lab/issues/new?template=contribution_offer.yml)
first**. It takes two minutes and makes sure nobody works on something that is already in progress, already
rejected, or planned differently.

Small and obvious changes — a typo, a one-line bug, a missing translation key — can go straight to a pull request.

## Ways to contribute

- **Code** — bug fixes, new forms, new features, performance work.
- **KubeJS addon support** — recipe types, events and bindings of addons that the editor doesn't handle well yet.
- **Translations** — see [Translations](#translations).
- **Documentation** — the short explanations shown in the editor's wiki, README improvements, code comments.
- **Testing / QA** — reproducing reported bugs, testing pre-releases, writing detailed bug reports.

## Development setup

You need Git, **JDK 17 and JDK 21** ([Temurin](https://adoptium.net/) works well; Gradle runs on 21, the mod
compiles for Minecraft 1.20.1 on 17), **Node.js 22** with npm, and an IDE.
IntelliJ IDEA is recommended for the Java side; any editor with Svelte support works for `web/`.

```bash
git clone -b 1.20.1 https://github.com/Flix100000/KubeJS-Lab.git
cd KubeJS-Lab
./gradlew build
```

This branch is the Minecraft 1.20.1 version (Forge and Fabric through Architectury, KubeJS 6). Each Minecraft
version has its own branch with its own code; a change meant for several versions goes to each branch on its own.

Use the Gradle wrapper (`./gradlew`, `gradlew.bat` on Windows) instead of a locally installed Gradle so everyone
builds with the same version.

The project has two halves:

| Folder    | Contains                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------- |
| `common/` | The mod for both loaders: the `/kjslab` command, the local web server, the dump of KubeJS' registries and classes, the packet tunnel for dedicated servers, permissions |
| `forge/`  | Forge glue (entry point, permissions through Forge's PermissionAPI, loot table parsing)         |
| `fabric/` | Fabric glue (entry points, fabric-permissions-api)                                              |
| `web/`    | The editor itself: a Svelte 5 + Vite app with Monaco and Blockly, shipped inside both jars under `kjslab_web/` |

| Task                          | What it does                                                               |
| ----------------------------- | -------------------------------------------------------------------------- |
| `./gradlew build`             | Builds the web UI (`npm install` + `npm run build`), runs the JUnit tests, produces the jars in `forge/build/libs/` and `fabric/build/libs/` |
| `./gradlew :forge:runClient`  | Forge development client with KubeJS. Open a world with cheats and run `/kjslab`; `-PdevWorld=<name>` opens or creates that world and runs it for you |
| `./gradlew :fabric:runClient` | The same on Fabric                                                         |
| `./gradlew :forge:runServer`  | Dedicated development server (in `forge/run-server/`; `:fabric:runServer` in `fabric/run-server/`) |
| `npm test` (in `web/`)        | The web UI's unit tests (Vitest)                                           |
| `npm run dev` (in `web/`)     | Vite dev server with hot reload, see below                                 |

### Working on the web UI

Rebuilding the jar for every CSS change is slow. Instead:

1. Set `directWeb.enabled = true` in `forge/run-server/config/kjslab-common.toml` (the port stays at the default `8765`).
2. Start `./gradlew :forge:runServer` and get a link with `/kjslab web` in the server console.
3. Run `npm run dev` in `web/` and open the Vite page with the `#token=…` part of that link appended.

Vite forwards `/api` and `/icons` to `127.0.0.1:8765`, so the hot-reloading dev page talks to the running server.

The editor must work offline and talk to nobody but the game: no CDNs, web fonts or other remote assets. Ship
everything through npm and the build.

`build/`, `run/`, `run-server/`, `web/node_modules/` and `web/dist/` are generated and git-ignored — never commit
them, and never commit IDE run configurations or local settings.

Every push and pull request is built by GitHub Actions. A pull request whose build fails won't be merged, so
make sure `./gradlew build` and `npm test` pass locally before you open one.

## Code style

- **Match the surrounding code.** Naming, formatting and structure should look like the file you are editing.
  Don't reformat unrelated code — it buries your actual change in the diff.
- **Write code, comments and Javadoc in English**, regardless of what language we speak in issues.
- **Never hardcode user-facing text.** Labels, tooltips, buttons, messages and error texts all go through
  translation keys:
  - game side: `src/main/resources/assets/kjslab/lang/en_us.json`
  - web UI: `web/src/lib/i18n.svelte.ts`

  Reuse an existing key where one fits, otherwise add a new one. **The English text is mandatory** — it is the
  source language and the fallback everyone sees.
- **Every colour comes from the design tokens** in `web/src/app.css`. No hex values in components.
- **Stay inside `kubejs/`.** Nothing the API does may read or write files outside it (apart from the editor's
  own history and trash), and every new endpoint checks the matching permission node.
- **Keep sides separate.** Client-only code (`Minecraft.getInstance()`, screens, rendering) must never run on a
  dedicated server.
- **Don't skip the build or hooks** to get something merged — no `--no-verify`, no disabled checks.

## Translations

The UI is written in English, and German is maintained by the maintainer. Other languages are welcome, but the
maintainer can't verify them, so a new language lives on its contributors. Open a Contribution Offer issue before
you start — a translation platform such as Crowdin may be set up later, and it's good to know who is interested.

When you translate:

1. Translate the **values** only. Never translate or rename the keys.
2. Keep placeholders such as `{path}`, `%s` and `%1$s` intact — dropping one breaks the message.
3. Keep the key order of the English file so future diffs stay readable.
4. Leave keys you are unsure about untranslated rather than guessing — English is the fallback.

## Commit messages

- Written in English, in the imperative mood: "Add fluid form", not "added" or "adds".
- One logical change per commit. Cleanups, reformatting and unrelated fixes belong in their own commits.

## Pull requests

- Fill in the pull request template. The Testing and Breaking Changes sections are not optional — a pull request
  that says "tested, works" without saying how gets sent back.
- `./gradlew build` and `npm test` pass locally, and the CI build on the pull request is green.
- One topic per pull request. A bug fix and a new feature in the same pull request are hard to review and even
  harder to revert.
- Add screenshots or a short clip for anything that changes the UI. Before/after if you can.
- State what you did **not** test. Honest gaps are far more useful than optimistic checkboxes.
- Expect review comments — they're about the code, not about you. Push follow-up commits to the same branch;
  the pull request updates automatically.

## License

KubeJS Lab is licensed under the **GNU General Public License v3** (see [LICENSE.txt](LICENSE.txt)). By
submitting a contribution you agree that it is licensed under the same terms.
