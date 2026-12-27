# Mapseek Design

English | [简体中文](README.zh-CN.md)

Mapseek Design is the standalone MapLibre style editor extracted from Muse. It ships with a sample street map for immediate preview, opens local MapLibre Style JSON files, and loads public style URLs.

Release history lives in [CHANGELOG.md](CHANGELOG.md) ([中文版](CHANGELOG.zh-CN.md)). Visual tokens and component rules live in [DESIGN.md](DESIGN.md) ([中文版](DESIGN.zh-CN.md)). Third-party notices live in [NOTICE.md](NOTICE.md) ([中文版](NOTICE.zh-CN.md)).

## Run the standalone editor

Install Node.js 22.13.0 or newer and Bun 1.3.5.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL that Vite prints. The left rail switches between layers, sources, JSON code, and style settings. Selecting a layer opens its property editor.

- Search, filter by layer type, reorder, toggle visibility, duplicate, and add layers in the layer list. The layer panel edits paint and layout properties, filters, and raw JSON.
- Add GeoJSON, TileJSON, tile URLs, PMTiles, image sources, video sources, sprite URLs, and glyph URLs in the sources panel.
- Open **AI Cartography**, **Pick feature to style**, **Annotation history**, and **Version history** from the top bar. After you click a feature on the map, choose the target scope, adjust style values, and click **Apply**. You can also place local map annotations. Selecting a past revision previews it only. Click **Restore as new draft** to apply it. Click the active tool again or press `Esc` to exit.
- **Save** stores the current style in the browser. **Export** downloads Style JSON or a PNG snapshot. To continue editing on another machine, open the exported JSON file there.

## Lint and code health

Local checks and CI run `bun run lint`, which executes Oxlint and then Knip.

Oxlint runs `@shadcn/lint` and React rules. Checks fail on invalid hook calls or dependency arrays, missing or unstable list keys, `useMemo` callbacks without return values, state derived inside effects, unstable default props or context values, and components defined inside other components. Static rules cover only the statically checkable part of React best practices. Request parallelism, asset loading order, and render cost still need code review and profiling.

Knip checks unused dependencies, files, exports, and unresolved imports. `vite.config.ts` supplies the library entry points, and `knip.json` adds the workbench, the AI map runtime, the demo, and test files. The `./workbench/*` subpath export stays available for host imports while Knip still inspects standalone files under that tree. Shared UI primitives and selected re-exported types and controls remain importable by hosts. `@types/randomcolor` stays listed because MapLibre Inspect's TypeScript source references it indirectly. Check host imports before removing any workbench subpath.

## Workbench UI

Shared components and theme tokens under `src/workbench/ui` come from [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3) (`af52f71f`). The timeline component comes from [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx).

Mapseek Design consumes component source from the [shadcn registry](https://mapseekai.github.io/mapseek-ui/r/registry.json) rather than an npm package. The registry URL tracks new releases. Before upgrading a component, compare local changes with a command such as `bunx --no-install --bun shadcn add @mapseek/button --diff`, then merge the diff. Keep relative imports inside source files distributed to hosts.

This repository keeps embedded theme and portal scoping, accessible field associations, coordinate keyboard navigation, and the layer, color, range, filter, and function editors removed upstream. Numeric editor inputs must accept invalid draft text and revert cleanly, so do not replace them with controls that truncate input on keystroke.

## AI cartography

Open model settings from **AI Cartography** in the top bar or **Settings** in the left rail. You can configure multiple OpenAI Chat Completions and Anthropic Messages profiles and switch between them in the chat composer. Enter a service endpoint (such as `https://api.anthropic.com/v1`) and a model name that supports tool calling. Cross-origin endpoints must allow browser requests.

Model profiles and chat history stay in browser storage, grouped by map and profile. API keys remain in page memory only. Use the history button next to **New chat** to resume or delete a thread. Image attachments are not stored in history.

### Execution modes and specialist reviews

The lightning icon at the bottom of the composer runs **Direct execution** (the default). The route icon runs **Plan mode**. Hover to inspect the active mode and selected reviews, or click to switch.

In **Plan mode**, the model reads your prompt and a layer summary and outputs a plan with steps, exact layer IDs, and planned changes (up to 12 steps). Map editing tools unlock only after you click **Execute plan**, and execution still enforces the active approval level and checks layer scope. Clicking **Keep plan only** saves the plan in the thread and restores the composer.

You can toggle optional read-only specialist reviews for **Color**, **Labels**, and **Map check**. Each selected review and each plan generation sends a separate request to the active model, requires the matching output format, and can incur extra model cost.

### Tool orchestration and limits

Map editing runs through Vercel AI SDK's `ToolLoopAgent`. Both OpenAI-compatible and Anthropic endpoints stream replies. Tools execute sequentially under these hard limits:

- Up to 12 model steps per send.
- Up to 32 tool calls per step.
- Up to 262,144 cumulative input and output tokens per send.
- Up to 2 automatic repair attempts for fixable tool arguments, re-validated and re-approved before execution.
- Automatic stop on the third identical consecutive tool call, the second consecutive failed edit, or the third consecutive failed tool call.

Stopping generation cancels subsequent tool calls. Changes already applied to the draft remain undoable.

The chat thread uses Mapseek UI Chat with streaming replies and Markdown tables. Referenced layers render as tags above the sent prompt. Expand **Cartography actions** to inspect step results and error details. Scrolling up pauses auto-scroll. Click the down arrow at the bottom to jump to the latest message.

### Context usage and compaction

Per-turn duration and token usage save locally with each conversation. The ring indicator at the bottom of the composer shows usage from the latest main request while idle and estimates the next request while you edit. Click the ring to inspect reasoning tokens, cache hits, cumulative conversation totals, compaction summaries, or trigger manual compaction. When a provider omits usage counts, the editor shows estimates. Check your provider for billing totals.

Long runs prune older read-only tool calls and results. Before sending and after tool calls, if estimated context reaches 80% of the model's context window or leaves less room than the reserved max output, the editor calls the active model to summarize earlier turns. Compaction requests omit map tools, raw screenshots, and tool payloads. Recent turns and active work stay intact, and older messages remain readable in the thread. Split tasks that exceed the window on their own.

### Annotations and approvals

Click **Add annotation** at the bottom of the **AI Cartography** composer, click a location or feature on the map, write your note, and click **Add to chat**. You can also pick saved notes from **Annotation history**, which sorts newest first and marks notes already in the composer as **Added**. Once AI finishes a turn after applying map edits, notes submitted in that turn are marked **Resolved**. Annotations stay in the current browser only.

Review your prompt before sending it to a trusted endpoint. Models can read the current map view and layer metadata. By default (**Ask for approval**), the editor prompts before reading feature properties, taking screenshots, or editing the style. **Auto-approve edits** approves layer paint and layout changes automatically. **Full access** runs all of those actions without confirmation. Enable it only for trusted endpoints. Every edit validates before writing to the draft and can be undone. Stopping a request does not revert already confirmed edits.

**Pick feature to style** is strictly for manual editing and never inserts picked features into AI chat. Use map annotations to hand a map location to AI. You can inspect annotation chips before sending. Removing a chip leaves your typed text untouched.

## Embed in a host app

Download `mapseekai-mapseek-design-0.4.1.tgz` and `SHA256SUMS` from the GitHub release, then verify the checksum in the download directory before installing the archive in your host app:

```sh
shasum -a 256 -c SHA256SUMS
```

The host must supply `react`, `react-dom`, and `maplibre-gl` matching the peer dependency ranges in [package.json](package.json).

```ts
import { mountDesignWorkbench } from "@mapseekai/mapseek-design/workbench"

const unmount = mountDesignWorkbench(document.getElementById("editor")!)
// Call unmount() when the host page leaves or tears down the container.
```

### Host build setup

`./workbench` ships source files rather than prebuilt bundles. The host build must compile TypeScript, TSX, `.ts`-extension imports, JSON, CSS, and static assets from this package. Locale files and style thumbnails load through `import.meta.glob`, icons use `?url`, and MapLibre loads its worker through `?worker&url`. The legacy style-operation and small-widget entry points (`.`, `./editor`, `./line-choice`) still ship compiled output under `dist/`.

The `vite.config.mts` example below targets Vite 8, `@vitejs/plugin-react` 6, and `@tailwindcss/vite` 4. Give `#editor` an explicit size such as `width: 500px; height: 400px`. The workbench entry imports its stylesheet automatically. Tailwind 4 must process [globals.css](src/workbench/ui/styles/globals.css) and its `@source` directives so it scans TSX files under `node_modules/@mapseekai/mapseek-design/src/workbench`. If your host restricts Tailwind scanning, add `@source "./node_modules/@mapseekai/mapseek-design/src/workbench";` to your root Tailwind stylesheet.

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

If your package manager hoists `streamdown` to the host root `node_modules`, the relative `@source` paths in `globals.css` may miss Markdown classes. Create `host.css` at the host root and import `./host.css` after the workbench entry. Adjust the paths below to match where both packages live so lists, table headers, and blockquotes keep their styles.

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

For host type-checking, match the compiler options in [tsconfig.json](tsconfig.json): `moduleResolution: "Bundler"`, `jsx: "react-jsx"`, `resolveJsonModule: true`, `allowImportingTsExtensions: true`, `noEmit: true`, and the `vite/client`, `node`, `geojson`, and `@types/wicg-file-system-access` types. Other bundlers must perform equivalent asset transforms. Deploy the emitted locale chunks, fonts, and worker files alongside the app.

### Initial style and project isolation

The second argument, `initialStyle`, seeds the built-in browser store. If the same origin already has a readable recent draft A, passing style B still opens A. Style B loads when no recent draft exists. Omitting it falls back to the built-in default style. If the latest draft is missing or corrupted, the editor tries the previous revision and other readable drafts before opening `initialStyle` or a blank style under a new ID. When raw text is recoverable, the recovery banner lets the user expand and copy it. Standalone mode also supports opening a `?style=` URL after user confirmation.

The third argument, [`WorkbenchHost`](src/workbench/components/App.tsx), lets the host own storage, resource requests, the map view, and panels. Multiple mounted instances keep separate UI state, while built-in drafts still share same-origin storage. To open a specific project deterministically, select the document in `createStore`, pass it to the initial `changed` callback, and persist explicit saves in `host.save`. The example below stores drafts per project in memory and resets on reload. Replace it with your own persistence layer in production. Annotations bind to document IDs, so give each project a distinct document ID.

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

Inside host callbacks, read per-instance state through `editor.uiStore`. The workbench ignores stale autosave results, but the host must still preserve write ordering for a given document, for example by serializing writes or rejecting stale versions.

Pass `{ themeStorageKey: "my-app:map-theme" }` as the fourth argument to isolate theme preferences. Embedded mode defaults to `mapseek-design:embedded:theme` and scopes keyboard shortcuts to the workbench container. Pass `{ standalone: true }` only when the editor owns the entire page (default theme key `mapseek-design:theme`).

The built-in draft store strips OpenMapTiles, Thunderforest, Stadia, and LocationIQ `maputnik:*_access_token` metadata keys from valid drafts and invalid backups. Tokens from valid drafts stay in tab-scoped `sessionStorage` keyed by draft ID, so users may need to re-enter them after closing the tab or disabling session storage. Startup migrates legacy drafts and leaves unparseable or unwritable records untouched. This handling does not cover credentials embedded in URLs or custom host stores.

## Check and build

```sh
bun run typecheck
bun run test
bun run build:demo
```

`demo-dist/` contains the static standalone app. Run `bun run build` to build the library entry points under `dist/`.

### Precompressed assets and caching

After `bun run build:demo`, run `bun run preview` to verify the standalone build. The demo build writes smaller `.br` and `.gz` copies next to HTML, JS, and CSS files that are at least 1 KiB, while keeping the original files. Library builds skip precompression.

Upload all of `demo-dist/` to a static server with precompressed content negotiation enabled. Browsers request the original URL. The server picks `.br` or `.gz` from `Accept-Encoding`, preserves the original MIME type, and sets `Content-Encoding` and `Vary: Accept-Encoding`. Basic static file servers may serve only the uncompressed files.

- Serve the entry HTML with `Cache-Control: no-cache` so clients revalidate on every load.
- Serve content-hashed JS, CSS, and WOFF2 files under `assets/` with `Cache-Control: public, max-age=31536000, immutable`. Upload new assets before replacing `index.html`, and keep older hashed assets available for open sessions.
