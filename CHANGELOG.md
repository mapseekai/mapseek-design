# Changelog

English | [简体中文](CHANGELOG.zh-CN.md)

This file tracks all releases of `@mapseekai/mapseek-design`. English is the default release changelog language, paired with [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md).

Live demo: https://mapseekai.github.io/mapseek-design/

Install any version from the public npm registry:

```sh
bun add @mapseekai/mapseek-design@<version>
```

Release tarballs (`mapseekai-mapseek-design-<version>.tgz`) and `SHA256SUMS` are also attached to each GitHub release for offline verification.

## Unreleased

## [0.12.1] (2027-01-01)

- Add host demo controls for all seven integration groups and alternative scenarios.

## [0.12.0] (2027-01-01)

- Breaking change. Workbench integrations use optional grouped slots with shared resource authentication and service overrides. See the [migration guide](docs/host-integration.md#migration-from-0110).

## [0.11.0] (2027-01-01)

- Set `host.placeSearch` to hide place search settings and route all searches and retries exclusively through the host.

## [0.10.0] (2027-01-01)

- Choose OpenStreetMap, Amap, Baidu, Google Places or a custom GeoJSON service for place search. Submit with Enter or the search button.

## [0.9.1] (2027-01-01)

- Reduced first-open latency for advanced styling and visual filters while retaining on-demand loading and retry.
- Shared action and context menus across virtualized layer rows to reduce mount work when toggling large groups. See the [interaction benchmarks](https://github.com/mapseekai/mapseek-design/blob/v0.9.1/benchmarks/interactions.md).
- Preserved the current layer’s accessible selection state when expanding a group remounts a draggable row.

## [0.9.0] (2027-01-01)

- Reduced memory use for long editing sessions on large maps with sparse layer changes and periodic snapshots. Undo depth is unchanged. Opening a different map ID starts a new local history.
- Reused search terms and folder indices across paint edits. Layer menus build their folder choices when opened.
- Deferred advanced styling and visual filter editors until first use and consolidated shared demo scripts. See the [performance measurements](https://github.com/mapseekai/mapseek-design/blob/v0.9.0/benchmarks/editor.md).

## [0.8.0] (2026-12-31)

- Removed the style information and global variables section from Settings. Existing owner, metadata and global state values are preserved when editing a map. The style library and `global-state` expressions remain available.
- Removed obsolete zoom controls, the variable editor, a duplicate inspection button, unused configuration files and outdated translations. Legacy modal parameters are ignored in shared URLs.
- Hosts that import internal files directly should remove references to `GlobalStatePanel`, `VariableValueEditor`, `FieldMinZoom` and `FieldMaxZoom`. The `MapState` and `ModalTypes` types moved from `components/AppToolbar` to `lib/store/editor-ui-store`.

## [0.7.0] (2026-12-31)

- With `host.cartography`, AI cartography uses only host models and supports `isDefault` and manual refresh. The host owns settings and the panel no longer calls `openSettings`. Standalone profiles are unchanged.

## [0.6.0] (2026-12-31)

- Hosts can synchronize the workbench theme and language and offer project resources in the Add source, icon and font dialogs alongside custom input.
- Added a [reproducible large-map benchmark](https://github.com/mapseekai/mapseek-design/blob/v0.6.0/benchmarks/README.md) covering first load, full validation, batch operations and single-layer edits.
- Accelerated full validation of large styles and removed a redundant copy when opening a host document. Large visibility and scalar paint edits now update MapLibre in place, and pure reorders move only the necessary layers.
- Moved style search above the full-width type filter and removed the library download button. Hosts with a save slot can save one style directly from its card or the whole library from the panel header.
- Reduced repeated work when scrolling long layer lists, previewing and validating individual layer edits, counting source and style usage, and checking note targets.
- Reused source lookups and kept the note list cached while typing. Switching languages still updates note actions.
- Added reusable point, line, area and text styles with layer filtering, basic and advanced controls, and visual stroke choices for lines and polygon borders.
- The style library now uses the same Mapseek UI fields, sliders, line cap and join controls, and collapsible sections as the layer editor. Custom dashes support pasting a sequence and editing dash and gap pairs.
- Project selection, custom import, saving and JSON files share one library format. Existing libraries and previously styled circles keep their appearance on load.
- Style creation and editing use four equal-width type tabs. Removed the manual import button and zoom width switch. Host importers appear alongside project pickers under From project.

## [0.5.1] (2026-12-30)

### Publishing and distribution

- Publish `@mapseekai/mapseek-design` as a public package on `https://registry.npmjs.org` with `publishConfig.access: "public"`, `provenance: true`, `prepublishOnly` checks, and complete package metadata (`homepage`, `bugs`, `repository`).
- Add [.github/workflows/publish.yml](.github/workflows/publish.yml) to validate version tags, run `lint`, `typecheck`, `test`, and `build`, publish with npm Trusted Publishing (OIDC) or `NPM_TOKEN` (`latest` for stable releases, `next` for prereleases), and attach `.tgz` + `SHA256SUMS` to GitHub Releases.
- Update [README.md](README.md), [README.zh-CN.md](README.zh-CN.md), [docs/host-integration.md](docs/host-integration.md), and [docs/host-integration.zh-CN.md](docs/host-integration.zh-CN.md) with npm installation, release steps, and local cross-repo development (`bun link` and temporary tarballs).

### Workbench UI

- Widen field labels in the Add Source dialog (`ModalSources`) so source configuration labels stay aligned without wrapping prematurely.

### Release

- Install with `bun add @mapseekai/mapseek-design@0.5.1` (or `npm install @mapseekai/mapseek-design@0.5.1`).
- Hosts require Node.js `>=22.13.0`, React and React DOM `^19.3.1`, and MapLibre GL `6.23.0`.

## [0.5.0] (2026-12-30)

### Workbench integration

- Open a saved style and an optional local draft together. Recovery preserves the saved checkpoint, undo and the unsaved-changes warning.
- Add host actions below the native source, font and icon lists. A single commit can add a source and its layers together. Display labels keep project sources visible.
- Scope map notes to a host storage key and reuse a host reader for existing notes. Returning `null` disables storage for that scope.
- Resolve TileJSON and transform render requests in the built-in map. Preview URLs stay out of the editable document and exports.
- Connect a model list and a streaming service to the built-in AI cartography panel. The host can keep its own settings and session storage.
- Optionally store working revisions, incomplete input, annotations and AI conversations in separate asynchronous collections. The toolbar reports sync failures and conflicts. Retrying a write preserves its operation ID.
- Preview old revisions, restore them as new drafts and associate explicit saves with server versions. Recover unsent text or review a stopped conversation without running a model.
- See the [integration guide](docs/host-integration.md) and [local host example](demo/host.tsx). Existing host implementations can keep their initial style callback, custom panels and map view.

### Documentation

- Restructure [README.md](README.md) and [README.zh-CN.md](README.zh-CN.md) around repository purpose, capabilities, and key characteristics, removing low-level runtime tables and historical background.
- Align [DESIGN.md](DESIGN.md) and [DESIGN.zh-CN.md](DESIGN.zh-CN.md) with actual repository paths, tokens, components, and `.oxlintrc.json` rules, and streamline [NOTICE.md](NOTICE.md), [NOTICE.zh-CN.md](NOTICE.zh-CN.md), [AGENTS.md](AGENTS.md), and [AGENTS.zh-CN.md](AGENTS.zh-CN.md).

### Release

- Download the [0.5.0 archive](https://github.com/mapseekai/mapseek-design/releases/download/v0.5.0/mapseekai-mapseek-design-0.5.0.tgz) and verify it with [SHA256SUMS](https://github.com/mapseekai/mapseek-design/releases/download/v0.5.0/SHA256SUMS).
- Hosts require Node.js `>=22.13.0`, React and React DOM `^19.3.1`, and MapLibre GL `6.23.0`.

## [0.4.2] (2026-12-27)

### Documentation

- Rewrite [README.md](README.md), [DESIGN.md](DESIGN.md), [NOTICE.md](NOTICE.md), [AGENTS.md](AGENTS.md), and [src/workbench/i18n/README.md](src/workbench/i18n/README.md) with English as the default language.
- Add Simplified Chinese companion files (`*.zh-CN.md`) with top-level cross-links.
- Add bilingual release changelogs in [CHANGELOG.md](CHANGELOG.md) and [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md) covering all releases from `v0.1.0-alpha.3` onward.
- Align [src/workbench/i18n/README.md](src/workbench/i18n/README.md) with the current locale files and tests, and specify `@maplibre/maplibre-gl-style-spec/src/reference/v8.json` in [NOTICE.md](NOTICE.md).

### Release

- Archive: [v0.4.2](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.2) (SHA256: `c86999f3584cd47bfb7707c47c06635aa60a971ab24ae860c09be32862c0711f`)
- Host requirements: Node.js `>=22.13.0`, `react` and `react-dom` `^19.3.1`, `maplibre-gl` `6.23.0`.

## [0.4.1] (2026-12-27)

### Drafts and history

- Keep editing the active draft when pasting a style from another map in the code panel, and pause edits until initial load completes to avoid overwriting an existing draft.
- Stop triggering saves when undo or redo reaches a history boundary. Fix recovery for draft IDs containing colons and prevent malformed map names from blocking export or history recovery.
- Restrict file operations consistently during history preview and feature-pick preview. Keep diagnostics for invalid revisions and require confirmation before restoring a valid version.

### Map editing and AI cartography

- Preserve zero values in cubic-bezier curves and leading or trailing spaces in property names. Allow decimal, boolean, and mixed-type samples when creating data-driven property styles.
- Fix wrong layer selection during preview, Home jumping to a previous document's viewport, and leaked map resources on abnormal teardown.
- Add only still-existing checked items from annotation history into chat. Reset AI permissions to **Ask for approval** when switching documents. Pressing `Esc` in the search box collapses and returns focus first, and exits the active tool on the second press.

### Host upgrade notes

- Default embedded mode preserves the host URL, router state, document direction, and scroll position. Multiple mounted workbenches isolate selected layer, save state, and color picker state while built-in drafts still share same-origin storage. Standalone pages keep using `{ standalone: true }`. Check host integration details in [README.md](README.md#embed-in-a-host-app).

### Release

- Archive: [v0.4.1](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.1) (SHA256: `c5bc3228184920c105e5961435a7f07f39bfdd7bdd8979b7dec2119cb89d9b42`)
- Host requirements: Node.js `>=22.13.0`, `react` and `react-dom` `^19.3.1`, `maplibre-gl` `6.23.0`.

## [0.4.0] (2026-12-26)

### AI cartography

- Stream responses from OpenAI-compatible and Anthropic endpoints. Build the thread on Mapseek UI Chat with dedicated layer tag rows and Markdown table rendering. Scrolling up pauses auto-scroll. Click the down arrow to jump to the latest message.
- Support both direct execution and plan-first execution. Allow multi-selecting **Color**, **Labels**, and **Map check** specialist reviews.
- Add three approval levels: **Ask for approval** (default), **Auto-approve edits**, and **Full access**. Enabling **Full access** requires confirmation and should be used only with trusted endpoints.
- Support connection tests, reasoning effort, context window size, max output tokens, and input modalities in model settings, plus in-composer model and reasoning switches.
- Show context usage in the composer ring with manual compaction and automatic compaction at 80% of the context window or when remaining space cannot cover reserved max output. Original messages stay visible in the thread. Summarization uses a model call.

### Map editing and runtime

- Keep **Pick feature to style** strictly for direct manual styling. Hand locations to AI via composer annotations or **Annotation history**.
- Orchestrate map tools through `ToolLoopAgent` in Vercel AI SDK `7.1.20`. Upgrade `maplibre-style-tools` to `0.5.0` and `@maplibre/maplibre-gl-style-spec` to `27.7.0`.
- Require Node.js `>=22.13.0` and Bun `1.3.5` for local development and builds.

## [0.3.0] (2026-12-26)

### AI cartography and annotations

- Click **Add annotation** in the AI composer to pick a map location or feature and submit it to chat while keeping existing prompt text.
- Render picked scopes and annotations as reference cards. Hover to inspect details, click a card or map marker to edit, and remove cards without deleting the underlying annotation.
- Sort **Annotation history** newest first with **Unresolved**, **Added**, and **Resolved** states. After AI applies map edits and finishes a turn, unchanged annotations submitted in that turn become **Resolved** and their map markers hide by default until located from history.

### Version history

- Build **Version history** and **Annotation history** on Mapseek UI Timeline. Inspect draft timestamps, map names, and layer counts for the current session, preview revisions, return to the active draft, or restore as a new draft.
- Keep annotations in local browser storage. Legacy annotations without timestamps display **Unknown time**.

## [0.2.0] (2026-12-26)

### Workbench

- Add AI cartography model profiles, local conversation history, layer mentions, and context handoff from map annotations and feature picks.
- Show a candidate picker when clicking overlapping features, with map highlighting on hover and keyboard navigation.
- Share the inline filter editor across layers and GeoJSON sources, including condition groups, zoom ranges, and advanced expressions.
- Speed up large style imports, layer list rendering, style updates, and vector layer sampling.

### Host upgrade notes

- Consolidate map rendering on MapLibre GL. Update host peer dependencies to `maplibre-gl` `6.23.0` and `react` / `react-dom` `^19.3.1`. Remove legacy desktop sync.
- Default `mountDesignWorkbench` to embedded mode with container-scoped shortcuts and theme. Pass `{ standalone: true }` as the fourth argument for full-page usage.

## [0.1.0] (2026-12-17)

### Workbench embedding

- Expose `@mapseekai/mapseek-design/workbench` to mount the full editor and connect host storage, project saves, managed resources, and design assistants.
- Distribute workbench TSX and stylesheets as source files. Configure React and Tailwind plugins in host Vite builds to process package sources.
- Upgrade core dependencies to `maplibre-gl` `6.22.0`, `@maplibre/maplibre-gl-style-spec` `27.4.0`, and `react` `19.3.1`.

## [0.1.0-alpha.3] (2026-12-09)

Pre-release.

### Editor package

- Ship MapLibre style validation, styling modes, scoped edits, and undo history.
- Include line cap and line join controls from Mapseek Design.
- Provide a standalone editor for opening, previewing, editing, and exporting Style JSON.

[0.5.0]: https://github.com/mapseekai/mapseek-design/compare/v0.4.2...v0.5.0
[0.4.2]: https://github.com/mapseekai/mapseek-design/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/mapseekai/mapseek-design/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/mapseekai/mapseek-design/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/mapseekai/mapseek-design/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0-alpha.3...v0.1.0
[0.1.0-alpha.3]: https://github.com/mapseekai/mapseek-design/releases/tag/v0.1.0-alpha.3
