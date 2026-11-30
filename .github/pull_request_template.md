<!--
Thanks for opening a PR! Fill in what's relevant and delete the sections you don't need.
Sections marked (required) should stay.

New here? ../CONTRIBUTING.md explains how to build the mod and the web UI,
and what we look for in a review.
-->

## Related Issue
<!-- Use "Closes #123" to auto-close the issue on merge, or "Refs #123" if it's only related. -->
Closes #

## Summary (required)
<!-- One or two sentences: what does this PR do, at a high level? -->


## What changed
<!-- Bullet list of the actual changes. Mention new/renamed/removed files, components or classes. -->
-
-

## Why
<!-- The motivation. What was broken, missing, or worth improving? -->


## Type of Change (required)
- [ ] Bug fix
- [ ] New feature / new form
- [ ] Support for a KubeJS addon
- [ ] Refactoring / cleanup
- [ ] Performance improvement
- [ ] Translation / localization
- [ ] Look and feel (CSS, layout)
- [ ] Documentation (README, wiki texts, code comments)
- [ ] Build / CI / Gradle / npm
- [ ] Dependency update
- [ ] Test / dev tooling
- [ ] Other (describe in Summary)

## Breaking Changes (required)
<!--
Does this PR change anything users will notice on update?
Examples: scripts written by the editor look different, a config key renamed/removed,
a permission node changed, the packet protocol between client and server changed,
a dropped KubeJS or NeoForge version.
If yes, describe what breaks and how users should migrate. If no, write "None".
-->


## Testing (required)
<!-- How did you actually test this? Be specific. -->

**Environment:**
- KubeJS version: <!-- e.g. 2101.7.2-build.374 -->
- How the editor was opened: <!-- Singleplayer / client on a dedicated server / direct web port -->
- Browser: <!-- e.g. Firefox 140, Chrome 141 -->
- KubeJS addons loaded during test: <!-- e.g. KubeJS Create, or "none" -->

**What I tested:**
-
-

**What I did not test (but probably should):**
-

## Compatibility Check
- [ ] Scripts written by an older version still open in the editor
- [ ] Scripts the editor writes still load in KubeJS without errors (checked after `/reload`)
- [ ] Files outside `kubejs/` are never read or written
- [ ] Permission checks still apply to every new API endpoint
- [ ] No client-only code runs on the dedicated server side

## Checklist (required)
- [ ] `./gradlew build` passes locally (runs the Java tests and builds the web UI)
- [ ] `npm test` in `web/` passes
- [ ] No hardcoded user-facing text: new strings are in `en_us.json` (and `de_de.json` if you speak German)
- [ ] Changes follow the existing code style of the project

## License (required)
- [ ] I agree that my contribution is licensed under the GNU GPL v3, like the rest of KubeJS Lab (see [LICENSE.txt](../LICENSE.txt)).

## Screenshots / Videos
<!-- Required for UI changes. Before/after if you can. -->


## Notes for Reviewers
<!-- Anything tricky, intentional, or out of scope? Things you want a second pair of eyes on? -->
