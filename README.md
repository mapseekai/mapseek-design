# Mapseek Design

Mapseek Design maintains the browser editor and MapLibre style operations used by Mapseek. The standalone application opens, edits, previews, undoes, and exports Style JSON. It starts with embedded GeoJSON.

## Run the editor

Use Node 22.12 or later and Bun 1.3.5.

```sh
bun install --frozen-lockfile
bun run dev
```

Open a Style JSON file or edit the example. Select a layer, change its color, and choose **应用颜色**. Use **撤销**, **重做**, and **下载 JSON** to manage the draft.

## Build the package

```sh
bun run typecheck
bun run test
bun run build
bun run build:demo
npm pack --ignore-scripts
```

The package root exports style validation, scoped style patches, styling mode conversions, and revision history. Import `DesignEditor` from `@mapseekai/mapseek-design/editor` and `@mapseekai/mapseek-design/style.css` to mount the editor. The host supplies a MapLibre style and receives each validated edit through `onStyleChange`. The Mapseek application owns Cloud sessions, Mapset persistence, and managed assets.

The editor entry exports `maplibreWorkerUrl` for MapLibre GL JS 6.9.1. If the host owns worker setup, pass that URL to MapLibre's `setWorkerUrl` before creating or prewarming a map. A host that already serves the MapLibre worker can use its existing setup.

The `@mapseekai/mapseek-design/line-choice` entry and its `line-choice.css` stylesheet can be used in an existing property panel.

Mapseek consumes the versioned archive through `frontend/vendor`. For each update, build the new version, replace the archive and dependency reference, regenerate `frontend/bun.lock`, and run the Mapseek frontend checks.
