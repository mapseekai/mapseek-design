# Mapseek Design

English | [简体中文](README.zh-CN.md)

Mapseek Design is a visual editor for MapLibre Style v8 documents. You can run it as a standalone web app or embed the workbench inside a React host application.

Live demo: https://mapseekai.github.io/mapseek-design/

Documentation: [Changelog](CHANGELOG.md) ([中文](CHANGELOG.zh-CN.md)) · [Design rules](DESIGN.md) ([中文](DESIGN.zh-CN.md)) · [Notices](NOTICE.md) ([中文](NOTICE.zh-CN.md)) · [Translations](src/workbench/i18n/README.md) ([中文](src/workbench/i18n/README.zh-CN.md))

## What it does

- **Visual style editing.** Browse, search, filter, reorder, duplicate, and toggle layers. Edit paint and layout properties, data-driven expressions, zoom functions, inline filters, and raw JSON side by side.
- **Source and asset management.** Configure GeoJSON, TileJSON, tile URLs, PMTiles, image sources, video sources, sprite sheets, and glyph URLs.
- **Direct map styling.** Click features on the map to adjust their style directly with scoped edits. When multiple features overlap, pick the target from a highlighted candidate list.
- **AI-assisted cartography.** Connect OpenAI-compatible or Anthropic models to inspect layers, propose a step-by-step plan, or apply validated style edits from natural-language prompts and map annotations.
- **Draft safety and history.** Preview session revisions on a timeline and restore any version as a new draft. Export the current style as MapLibre Style JSON or a PNG snapshot.

## Key characteristics

- **Standalone or embedded.** Ship `demo-dist/` as a static app, or mount the full workbench into any React container with `mountDesignWorkbench`.
- **Container-scoped isolation.** Embedded mode keeps keyboard shortcuts, theme state, layer selection, color picking, and save status inside each container without changing the host URL, router state, document direction, or scroll position.
- **Host-owned storage and resources.** Pass a [`WorkbenchHost`](src/workbench/components/App.tsx) adapter to own document loading, project saves, authenticated requests, font lists, map rendering, and custom panels.
- **Guarded AI execution.** Every model-generated edit validates against the MapLibre Style Spec before touching the draft, remains undoable, and runs under explicit approval modes.
- **Built-in multilingual UI.** English is the default UI language, with 7 additional locales loaded on demand.

## Quick start

Requires Node.js `>=22.13.0` and Bun `1.3.5`.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite. The app loads a built-in street map so you can test editing right away, or open a local Style JSON file or public style URL.

- Use the left rail to switch between layers, sources, JSON code, and style settings.
- Use the top bar to open **AI Cartography**, **Pick feature to style**, **Annotation history**, or **Version history**. Click the active tool again or press `Esc` to exit.
- Click **Save** to store drafts in the browser, or **Export** to download Style JSON or a PNG image.

## AI cartography

Open model settings from **AI Cartography** in the top bar or **Settings** in the left rail. You can save multiple OpenAI Chat Completions and Anthropic Messages profiles and switch models from the chat composer.

- **Local privacy.** Profiles and chat threads stay in browser storage, grouped by map and profile. API keys live in page memory only and are never written to disk. Image attachments are not saved in history. Cross-origin endpoints must allow browser requests.
- **Execution modes.** Switch between **Direct execution** (default, lightning icon) and **Plan mode** (route icon). Plan mode produces a structured plan of up to 12 steps with exact layer IDs and waits for **Execute plan** before unlocking map tools.
- **Specialist reviews.** Optionally enable read-only reviews for **Color**, **Labels**, and **Map check**. Each selected review and plan step sends a separate model request.
- **Map annotations vs. feature picking.** **Pick feature to style** applies manual edits only. To pass a map location or feature to AI, click **Add annotation** in the composer or select saved items from **Annotation history**. Annotations submitted in a turn are marked **Resolved** once AI finishes applying edits.
- **Approval levels.** Models can read the current view and layer metadata. **Ask for approval** (default) confirms before reading feature properties, taking screenshots, or editing styles. **Auto-approve edits** approves layer paint and layout edits automatically. **Full access** skips confirmation and should be enabled only for trusted endpoints.

## Embed in a host app

### 1. Install and verify

Download `mapseekai-mapseek-design-0.4.2.tgz` and `SHA256SUMS` from the [GitHub release](https://github.com/mapseekai/mapseek-design/releases), verify the archive, and install it in your host project:

```sh
shasum -a 256 -c SHA256SUMS && npm install ./mapseekai-mapseek-design-0.4.2.tgz
```

Provide `react`, `react-dom`, and `maplibre-gl` matching the peer dependency ranges in [package.json](package.json).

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
| `initialStyle` | Seed style for the built-in browser store when no readable recent draft exists on the same origin. |
| `host` | [`WorkbenchHost`](src/workbench/components/App.tsx) implementation for custom storage, resource requests, map view, and panels. |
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

- **Tailwind scanning.** The workbench entry imports [globals.css](src/workbench/ui/styles/globals.css) automatically. If your host limits Tailwind scanning, add `@source "./node_modules/@mapseekai/mapseek-design/src/workbench";` to your root stylesheet.
- **Hoisted Streamdown.** If your package manager hoists `streamdown` to the host root `node_modules`, import a small `host.css` after the workbench entry so Markdown lists, tables, and blockquotes keep their styles:

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

- **TypeScript.** Align your host `tsconfig.json` with [tsconfig.json](tsconfig.json) (`moduleResolution: "Bundler"`, `jsx: "react-jsx"`, `resolveJsonModule: true`, `allowImportingTsExtensions: true`, `noEmit: true`, and types `vite/client`, `node`, `geojson`, `@types/wicg-file-system-access`). Deploy emitted locale chunks, fonts, and worker files alongside your app.

### 4. Isolate projects and drafts

Multiple mounted workbenches keep independent UI state, while the built-in browser store shares same-origin drafts. To bind each project to its own document, implement `createStore` and `save` on `WorkbenchHost` and assign each project a distinct document ID (annotations bind to document IDs):

```ts
import type { WorkbenchHost } from "@mapseekai/mapseek-design/workbench"

type DocumentStyle = Parameters<WorkbenchHost["save"]>[0]
const drafts = new Map<string, DocumentStyle>()

function forProject(host: WorkbenchHost, projectId: string, seed: DocumentStyle): WorkbenchHost {
	const read = () => structuredClone(drafts.get(projectId) ?? seed)
	const write = (style: DocumentStyle) => {
		drafts.set(projectId, structuredClone(style))
		return style
	}
	return {
		...host,
		async createStore(changed) {
			changed(read(), { initialLoad: true, save: false })
			return { getLatestStyle: async () => read(), save: write }
		},
		async save(style) { write(style) },
	}
}
```

Read per-instance state inside host callbacks through `editor.uiStore`, and preserve async write ordering per document in your persistence layer.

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

### Static deployment and caching

`bun run build:demo` writes smaller `.br` and `.gz` copies next to HTML, JS, and CSS files of at least 1 KiB while keeping the uncompressed originals.

- Upload the full `demo-dist/` directory to a static server with `Accept-Encoding` negotiation that preserves the original MIME type and sends `Content-Encoding` and `Vary: Accept-Encoding`.
- Serve entry HTML with `Cache-Control: no-cache`.
- Serve content-hashed JS, CSS, and WOFF2 files under `assets/` with `Cache-Control: public, max-age=31536000, immutable`. Upload new assets before replacing `index.html`.

For UI styling rules, component reuse, and repository conventions, see [DESIGN.md](DESIGN.md) and [AGENTS.md](AGENTS.md).
