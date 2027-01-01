# Mapseek Design

English | [简体中文](README.zh-CN.md)

Mapseek Design is a visual editor for MapLibre Style v8 documents. You can run it as a standalone web app or embed the workbench inside a React host application.

Live demo: https://mapseekai.github.io/mapseek-design/

Documentation: [Changelog](CHANGELOG.md) ([中文](CHANGELOG.zh-CN.md)) · [Design rules](DESIGN.md) ([中文](DESIGN.zh-CN.md)) · [Notices](NOTICE.md) ([中文](NOTICE.zh-CN.md)) · [Translations](src/workbench/i18n/README.md) ([中文](src/workbench/i18n/README.zh-CN.md))

## What it does

- **Visual style editing.** Browse, search, filter, reorder, duplicate, and toggle layers. Edit paint and layout properties, data-driven expressions, zoom functions, inline filters, or raw JSON.
- **Source and asset management.** Configure GeoJSON, TileJSON, tile URLs, PMTiles, image sources, video sources, sprite sheets, and glyph URLs.
- **Direct map styling.** Click features on the map to adjust their style directly with scoped edits. When multiple features overlap, pick the target from a highlighted candidate list.
- **AI-assisted cartography.** Connect OpenAI-compatible or Anthropic models to inspect layers, propose a step-by-step plan, or apply validated style edits from natural-language prompts and map annotations.
- **Draft safety and history.** Preview session revisions on a timeline and restore any version as a new draft. Export the current style as MapLibre Style JSON or a PNG snapshot.

## Key characteristics

- **Standalone or embedded.** Ship `demo-dist/` as a static app, or mount the full workbench into any React container with `mountDesignWorkbench`.
- **Container-scoped isolation.** Embedded mode keeps keyboard shortcuts, theme state, layer selection, color picking, and save status inside each container without changing the host URL, router state, document direction, or scroll position.
- **Host-owned storage and resources.** Pass a [`WorkbenchHost`](src/workbench/components/App.tsx) adapter to own document loading, project saves, authenticated requests, font lists, map rendering, and custom panels.
- **Controlled AI edits.** Every model-generated edit validates against the MapLibre Style Spec before touching the draft, stays undoable, and follows explicit approval rules.
- **Multilingual UI.** Automatically detects the browser language with English as the fallback, and loads 7 additional locales on demand (Chinese covers the core editor, while other locales fall back to English for untranslated keys).

## Quick start

Requires Node.js `>=22.13.0` and Bun `1.3.5`.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite. The app loads a built-in street map so you can test editing right away, or open a local Style JSON file or public style URL.

- Use the left rail to switch between **Layers**, **Data Sources**, **Fonts**, **Icons**, **Styles**, **Code**, and **Settings**.
- Use **Styles → Add style** to create point, line, area and text styles. In **Basic style**, pick a stroke by its preview and adjust opacity with the slider or numeric field. For custom dashes, paste a sequence such as `4, 2, 1, 2` or edit each dash and gap pair. Expand **Advanced style** to adjust caps, joins and other details. Each layer lists compatible styles. Share one style or the whole library through [project library slots](docs/host-integration.md#reusable-layer-styles).
- Use the top bar to open AI cartography, feature picking, annotation history, or version history. Click the active tool again or press `Esc` to exit.
- Click **Save** to store drafts in the browser, or open **More actions** (`⋯`) to export Style JSON or a PNG map image.

## Place search

Set `host.services.placeSearch` to hide place search settings and route all searches and retries exclusively through the host. [Integration example](docs/host-integration.md#place-search)

Choose a service under **Settings → Place search**. Enter at least two characters and press Enter or click Search for up to five matches. The default public OpenStreetMap Nominatim service is limited to one request per second. Follow its [usage policy](https://operations.osmfoundation.org/policies/nominatim/).

Amap uses POI Search 2.0 (Web Service key), Baidu uses Place Search v2 (AK with optional region), and Google uses Places API (New) Text Search. Check billing and provider terms, especially Google's restrictions on displaying results on non-Google maps. GCJ-02 and BD-09 coordinates are converted approximately to WGS84.

The browser remembers the provider and Baidu region. Keys and endpoint URLs stay in page memory and must be re-entered after reload. They are excluded from styles. Only use restricted keys suitable for browser requests. For private keys or CORS restrictions, enter an HTTPS or same-origin proxy endpoint. The proxy must supply credentials and preserve the native request parameters and response format. It receives no key from the editor.

Custom GeoJSON endpoints receive GET parameters `q`, `limit=5` and `format=geojson`. Return a WGS84 FeatureCollection with Point coordinates, `properties.name` or `properties.display_name`, and optional `bbox`.

## AI cartography

In standalone mode, use **AI cartography** to configure OpenAI Chat Completions and Anthropic Messages profiles. With `host.services.cartography`, the panel offers only host models for selection and refresh. The host manages configuration. Hosts with an existing custom panel can keep using `host.assistant`.

Note: the AI cartography, feature-picking, annotation-history, and version-history panels currently render Chinese labels in the UI (`AI 配图`, `点选要素改样式`, `批注历史`, `版本历史`).

- **Local privacy.** Profiles and chat threads stay in browser storage, grouped by map and profile. API keys live in page memory only and are never written to disk. Image attachments are not saved in history. Cross-origin endpoints must allow browser requests.
- **Execution modes.** Switch between direct execution (default, lightning icon) and plan mode (route icon). Plan mode produces a structured plan of up to 12 steps with exact layer IDs and waits for confirmation before unlocking map tools.
- **Specialist reviews.** Optionally enable read-only reviews for color, labels, and map checks. Each selected review and each plan generation sends one separate model request.
- **Map annotations vs. feature picking.** Feature picking applies manual edits only. To pass a map location or feature to AI, add a map annotation from the composer or pick saved items from annotation history. Unchanged annotations submitted in a turn are marked resolved once AI finishes applying edits.
- **Approval levels.** Models can read the current view and layer metadata, validate styles, and adjust the map viewport without confirmation. Ask-for-approval mode (default) prompts before reading feature properties, taking screenshots, or editing styles. Auto-approve mode approves layer paint and layout edits automatically. Full-access mode skips confirmation and should be enabled only for trusted endpoints.

## Embed in a host app

### 1. Install

Install `@mapseekai/mapseek-design` from the public npm registry:

```sh
bun add @mapseekai/mapseek-design
# or pin an exact version / prerelease
bun add @mapseekai/mapseek-design@0.12.1
```

Provide `react`, `react-dom`, and `maplibre-gl` matching the peer dependency ranges in [package.json](package.json). Release tarballs (`mapseekai-mapseek-design-<version>.tgz`) and `SHA256SUMS` are also attached to [GitHub Releases](https://github.com/mapseekai/mapseek-design/releases) when offline verification is needed.

For local cross-repo development before publishing:

- **Link locally:** run `bun run build && bun link` in this repository, then `bun link @mapseekai/mapseek-design` in the host repository. Run `bun unlink @mapseekai/mapseek-design && bun install` when finished.
- **Test a local tarball:** run `bun run build && npm pack --ignore-scripts` here, then `bun add /path/to/mapseekai-mapseek-design-<version>.tgz` in the host repository to verify the packaged `exports` and file list.

### 2. Mount the workbench

Give the target element an explicit width and height (for example `width: 100%; height: 600px`), then mount the editor and keep the returned cleanup function:

```ts
import { mountDesignWorkbench } from "@mapseekai/mapseek-design/workbench"

const unmount = mountDesignWorkbench(document.getElementById("editor")!)
// Call unmount() when leaving the page or removing the container.
```

`mountDesignWorkbench(container, initialStyle?, host?, options?)` accepts four arguments:

| Argument | Purpose |
|---|---|
| `container` | Host `HTMLElement` that owns the mounted workbench. |
| `initialStyle` | Seed style for the built-in browser store (when no readable recent draft exists on the same origin), the sample style in the Open dialog, and the third argument forwarded to `host.document.open`. |
| `host` | [`WorkbenchHost`](src/workbench/components/App.tsx) implementation for custom storage, resource requests, map view, assistant, and panels. |
| `options` | `{ themeStorageKey?: string, standalone?: boolean }`. Embedded mode defaults to `mapseek-design:embedded:theme`. Set `standalone: true` only when the editor owns the full page (`mapseek-design:theme`, global shortcuts, and `?style=` URL loading). |

### 3. Configure the host build

`./workbench` ships TypeScript, TSX, CSS, and static assets directly as source files. Your bundler must compile `.ts`-extension imports, JSON, CSS, `import.meta.glob` (locales and style thumbnails), `?url` (icons), and `?worker&url` (MapLibre worker). The package entry points `.`, `./editor`, and `./line-choice` ship prebuilt output in `dist/`.

For Vite 8, `@vitejs/plugin-react` 6, and `@tailwindcss/vite` 4:

```ts
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default {
	plugins: [react(), tailwindcss()],
	define: { global: "globalThis" },
	resolve: {
		alias: { "@tabler/icons-react": "@tabler/icons-react/dist/esm/icons/index.mjs" },
		dedupe: ["@codemirror/state", "@codemirror/view", "@codemirror/language"],
	},
	worker: { format: "es" },
}
```

- **Tailwind scanning.** The workbench entry imports [globals.css](src/workbench/ui/styles/globals.css) automatically. If your host limits Tailwind scanning, add `@source` pointing to `node_modules/@mapseekai/mapseek-design/src/workbench` relative to your CSS file (for example `./node_modules/...` at the project root, or `../node_modules/...` inside `src/`).
- **Hoisted Streamdown.** If your package manager hoists `streamdown` to the host root `node_modules`, import a small `host.css` after the workbench entry (adjusting the relative paths to your CSS file location) so Markdown lists, tables, and blockquotes keep their styles:

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

- **TypeScript.** Align your host `tsconfig.json` with [tsconfig.json](tsconfig.json) (`moduleResolution: "Bundler"`, `jsx: "react-jsx"`, `resolveJsonModule: true`, `allowImportingTsExtensions: true`, `noEmit: true`, and types `vite/client`, `node`, `geojson`, `@types/wicg-file-system-access`). Deploy emitted locale chunks, fonts, and worker files alongside your app.

### 4. Isolate projects and drafts

Mounted editors share same-origin browser drafts by default. Provide `document.open` for local drafts and `document.save` for explicit project saves. Assign a stable document `id` and pass the saved version and approved draft together to `open({ savedStyle, draftStyle })`. Users can then undo back to the saved version.

Run `bun run dev` and append `?host=1` to try the [in-memory host](demo/host.tsx). The [host integration guide](docs/host-integration.md) covers revision history, async storage, resource panels, note isolation, rendering requests, AI cartography and migration. Add `?host=1&draft=1` to try undo after recovery.

When using the built-in browser store, `maputnik:*_access_token` metadata keys for OpenMapTiles, Thunderforest, Stadia, and LocationIQ are stripped from stored drafts and backups and kept only in tab-scoped `sessionStorage`. This protection does not apply to credentials placed directly in URLs or custom host stores.

## Development and deployment

| Command | Purpose |
|---|---|
| `bun run dev` | Start the local standalone editor |
| `bun run lint` | Run Oxlint (`@shadcn/lint` and React rules) and Knip unused-code checks |
| `bun run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `bun run test` | Run the Vitest test suite |
| `bun run build` | Build library entry points under `dist/` |
| `bun run build:demo` | Build the static standalone app into `demo-dist/` |
| `bun run preview` | Preview `demo-dist/` with precompressed asset negotiation |

### Publishing to npm

Releases publish `@mapseekai/mapseek-design` as a public package on `https://registry.npmjs.org` via [.github/workflows/publish.yml](.github/workflows/publish.yml).

#### One-time npm setup

1. Create the `@mapseekai` organization on npmjs.com if it does not exist yet.
2. **Preferred (npm Trusted Publishing / OIDC):** configure a Trusted Publisher for `@mapseekai/mapseek-design` on npmjs.com with owner `mapseekai`, repository `mapseek-design`, workflow `publish.yml`, and environment `npm`. No long-lived token is needed in GitHub Secrets. (For the very first publish before the package exists on npm, publish once manually or use a temporary `NPM_TOKEN`.)
3. **Fallback (`NPM_TOKEN`):** generate a Granular Access Token with publish permission for `@mapseekai/mapseek-design` and store it in GitHub repository **Settings → Secrets and variables → Actions** as `NPM_TOKEN`.

#### Release steps

1. Update `version` in [package.json](package.json) (for example `0.12.1` for stable, or `0.12.1-rc.1` for a prerelease) and update [CHANGELOG.md](CHANGELOG.md) and [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md).
2. Run local verification and tarball dry-run:

```sh
bun run lint && bun run typecheck && bun run test && bun run build
npm pack --ignore-scripts --dry-run
npm publish --ignore-scripts --dry-run --access public
```

3. Commit the changes, push a matching version tag, and let GitHub Actions publish:

```sh
git tag v0.12.1
git push origin main v0.12.1
```

The release workflow validates that the tag matches `package.json`, runs `lint`, `typecheck`, `test`, and `build`, publishes with `--provenance --access public` (`--tag latest` for stable versions, `--tag next` for prerelease versions containing `-`), and attaches the `.tgz` archive and `SHA256SUMS` to the GitHub Release. You can also trigger the workflow manually via `workflow_dispatch` with `dry_run: true` to test the pipeline without publishing.

### Static deployment and caching

`bun run build:demo` writes smaller `.br` and `.gz` copies next to HTML, JS, and CSS files of at least 1 KiB while keeping the uncompressed originals.

- Upload the full `demo-dist/` directory to a static server with `Accept-Encoding` negotiation that preserves the original MIME type and sends `Content-Encoding` and `Vary: Accept-Encoding`.
- Serve entry HTML with `Cache-Control: no-cache`.
- Serve content-hashed JS, CSS, and WOFF2 files under `assets/` with `Cache-Control: public, max-age=31536000, immutable`. Upload new assets before replacing `index.html`.

For UI styling rules, component reuse, and repository conventions, see [DESIGN.md](DESIGN.md) and [AGENTS.md](AGENTS.md).
