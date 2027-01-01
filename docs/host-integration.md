# Embedding Mapseek Design

English | [简体中文](host-integration.zh-CN.md)

Install `bun add @mapseekai/mapseek-design@0.12.1`. For local development, run `bun run build && bun link` here and `bun link @mapseekai/mapseek-design` in the host. Import types and the mount function from `@mapseekai/mapseek-design/workbench`. Share React, React DOM and MapLibre with the host.

Run `bun run dev`. The default route opens the standalone editor. In the [host demo](../demo/host.tsx), use the plug button (插槽测试) to switch theme and language, refresh map/search/AI scopes, locate the pier, verify file round trips, flush pending writes and preview a formatted AI tool error. Each scenario opens in a separate tab.

| Query | Test |
| --- | --- |
| `?host=1` | Search for “Pier”. Add a source, font, sprite and style from the project. Import 夜间交通 in the style picker and save to the project. Undo adding the pier source and inspect the linked source count. Save to advance the version. |
| `?host=1&draft=1` | Accept or decline draft recovery. |
| `?host=1&scenario=assistant` | Open the project assistant or send a prompt from a picked feature or note. This scenario omits managed models. |
| `?host=1&scenario=browser` | Create a note and chat, then reload. The two async collections are omitted to exercise browser notes and synchronous chat history. |
| `?host=1&scenario=map` | Check the custom map label and try locating the pier. |
| `?host=1&scenario=error` | Simulate an open failure and use the recovery button to reopen the default demo. |

Models, search, files and publishing are simulated. Documents and files live in page memory. Project style libraries use browser storage, as do notes and chats in the browser scenario.

## Load and save one document

Every group is optional. Omitted slots retain their built-in behavior. This example overrides document loading and explicit saving together. Either can be supplied alone.

```ts
import {
  mountDesignWorkbench,
  type StyleSpecificationWithId,
  type WorkbenchHost,
} from "@mapseekai/mapseek-design/workbench"

function attach(
  container: HTMLElement,
  savedStyle: StyleSpecificationWithId,
  draft: StyleSpecificationWithId | undefined,
  saveRemote: (style: StyleSpecificationWithId) => Promise<void>,
) {
  const host: WorkbenchHost = {
    document: {
      async open(_changed, confirm, _initial, { open, signal }) {
        const recover = draft && await confirm({ title: "Restore your local changes?" })
        signal.throwIfAborted()
        if (!recover) draft = undefined
        open({ savedStyle, draftStyle: draft })
        return {
          getLatestStyle: async () => structuredClone(draft ?? savedStyle),
          save(style) {
            draft = structuredClone(style)
            return style
          },
        }
      },
      async save(style) {
        await saveRemote(style)
        savedStyle = structuredClone(style)
      },
      onSaved() { draft = undefined },
    },
  }
  return mountDesignWorkbench(container, undefined, host)
}
```

1. Load the saved version and ask the user about recovery. Pass the same stable, nonempty document `id` on both version 8 styles. Use the supplied signal for pending work. Reject the store promise on failure. `ui.loadError` can supply a custom retry view.
2. Call `open` once. The store and the document may arrive in either order. Editing stays disabled until both arrive. A different draft adds one undo step and enables the unsaved-changes warning. Declining recovery or passing an identical draft opens a clean document. Opening does not save either version.
3. The store's `save` receives debounced local edits and an optional validation status. The toolbar calls `host.document.save(style, map)` for an explicit save. Reject on failure or a version conflict. A successful save advances the saved checkpoint. `host.document.onSaved?.()` runs only if that acknowledgement still covers the latest revision. Serialize writes per document so a late local write cannot resurrect a cleared draft.
4. Call the returned cleanup function before replacing a project or removing the container. This aborts the load and releases the map, store and subscriptions. Supply a separate host object for each mounted editor.

## Async drafts, annotations and conversations

Set `host.storage` to the object below. Each collection is optional. Reuse the same four collections to test two mounted clients with a shared data set. Give each mount its own controls. The [reference implementation](../src/workbench/lib/memory-records.ts) lives in memory. A production adapter needs durable storage and server-side access checks.

```ts
import {
  createMemoryRecords,
  type WorkbenchStorage,
  type WorkbenchSyncControls,
} from "@mapseekai/mapseek-design/workbench"

let controls: WorkbenchSyncControls | undefined
const storage: WorkbenchStorage = {
  label: "Demo",
  scopeKey: () => "user-17:project-3:map-8",
  edits: createMemoryRecords(),
  buffers: createMemoryRecords(),
  notes: createMemoryRecords(),
  cartography: createMemoryRecords(),
  connect(active) {
    controls = active
    return () => { if (controls === active) controls = undefined }
  },
}

async function leave(unmount: () => void) {
  await controls?.flush()
  unmount()
}
```

Call `leave` before navigating. On rejection, keep the editor open and let the user inspect the sync status. A browser closing the tab may interrupt a pending request. The host can implement `flush` to drain its own queue and `dispose(scope)` to release resources.

| Collection | Records and behavior |
| --- | --- |
| `edits` | Pass `savedVersion` to `open`. The workbench reads `head` in group `draft` before enabling edits. It records each manual edit, AI transaction, undo, redo or restore in `revisions` alongside the new head. The history panel previews a snapshot without writing it. Restoring creates a new revision and preserves the old branch. A managed draft takes precedence over the initial draft and bypasses debounced `StyleStorage.save`. |
| `buffers` | Group `invalid` stores text and field paths for incomplete style, layer, expression, JSON and form edits. Repair the input or discard it explicitly before saving. If a target was renamed or deleted, copy its text from the validation details. |
| `notes` | Groups `draft` and `note` keep unfinished text separate from submitted document, revision or map annotations. Confirmation links the draft ID to the note and removes the draft in one write. Both panels use these records, including the note version an AI turn referenced. A managed collection takes precedence over the browser key. |
| `cartography` | Group `chats` lists conversations. Each chat ID groups its composer, messages and runs. The native history panel can recover unsent text or show interrupted runs without repeating a request. Old decisions confer no permissions. Give models version-specific IDs. This collection takes precedence over synchronous history. |

With `edits`, explicit save calls `host.document.save(style, map, { revisionId, savedVersion, signal })`. Check the base version before saving. Return `{ version: "v2" }` on success. The workbench records the acknowledgement in `saves`. A newer working revision stays dirty. Keep business data outside the style with `host.document.editAssociation.capture(style)` and `restore(data)`. Stage new associations before calling `commit` so the snapshot includes them. Roll back that staging when it returns `false`.

### Implement a persistent adapter

- Implement `WorkbenchRecords<T>` with `read`, `list`, `history` and `write` for each collection. Use the public `WorkbenchEdit`, `WorkbenchBuffer`, `WorkbenchAnnotation` and `WorkbenchChat` types. Every request carries `scope`, `schemaVersion: 1` and an abort signal. Return `{ id, version, updatedAt, value }` or `null` for missing records. List newest first with `{ items, next? }` and accept the cursor on the next request. Keep previous versions available through `history`.
- Apply each write atomically. Check each `expectedVersion` against the current record, using `null` for absence. A null value deletes the record. Store the receipt by scope, collection and `operationId`. Return the original ordered results on replay, including `null` for deletions. Throw `new StorageConflict(latest)` on a stale version. Retry resends failed storage operations without rerunning a model or tool. For a draft conflict, copy local changes before reopening the remote head.
- Derive the scope from the account, project and document. Return `null` when access ends. Call the `host.environment.subscribe` listener to refresh remote data or revoke a scope. Remount for a different document or a changed edit or buffer scope. Never include credentials in keys, snapshots or chat records.
- Optional `storage.files.upload` accepts a named Blob and returns a controlled reference. `download` checks access and returns the Blob. Keep authorization and expiration on the server. Unavailable attachments are flagged. Reattach files when continuing a sent conversation.

## Theme and locale sync

The embedded workbench does not render its own theme or language switchers. Provide `host.environment.theme` (`"light" | "dark" | "system"`) and `host.environment.locale` (such as `"en"`, `"zh"`, `"zh-CN"`), then call your `host.environment.subscribe` listeners whenever the host changes theme or language. Theme classes apply only to the mounted container and its portals, leaving `document.documentElement` untouched. You can also pass initial `{ theme, locale }` in the fourth argument of `mountDesignWorkbench`, or call `setWorkbenchLocale(locale)` directly.

```ts
let theme: "light" | "dark" = "light"
let locale = "zh-CN"
const environment = {
  theme: () => theme,
  locale: () => locale,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => listeners.delete(notify)
  },
}
```

## Toolbar actions

The top toolbar reserves one slot right after **Save** (`ui.toolbar.primary`, typically for a **Publish** button) and places export (**Style JSON** and **Map image (PNG)**) plus any extra host actions (`ui.toolbar.more`) inside the **More actions** (`⋯`) dropdown menu. The legacy `host.actions` slot has been removed.

```tsx
import type { WorkbenchToolbarActions } from "@mapseekai/mapseek-design/workbench"

const toolbar: WorkbenchToolbarActions = {
  primary: ({ style, canEdit }) => (
    <button type="button" disabled={!canEdit} onClick={() => publishStyle(style)}>
      Publish
    </button>
  ),
  more: ({ style }) => [
    { id: "share", label: "Copy share link", onSelect: () => copyShareLink(style.id) },
  ],
}
```

## Project resources

Each resource panel has its own Add dialog. Provide `resources.sources.select`, `resources.fonts.select`, `resources.icons.select` or `resources.styles.select` independently. Return a React element to show it on the **From project** tab, selected by default. Render the picker directly in the tab or return a button that opens a host picker. The host manages the catalog, permissions and association records. **Add manually** keeps the native form and preserves input across tab switches. Omit an action or return `null` to show the native form without tabs. Editing an existing resource always opens the native editor.

```tsx
import type { WorkbenchResourceContext } from "@mapseekai/mapseek-design/workbench"

function addSites({ style, canEdit, commit }: WorkbenchResourceContext) {
  if (!canEdit || style.sources.sites) return
  return commit({
    ...style,
    sources: {
      ...style.sources,
      sites: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [...style.layers, { id: "Sites", type: "circle", source: "sites" }],
  })
}
```

Keep the context captured when the picker opens. Its `style` is a detached snapshot. A successful `commit` closes the dialog and adds one undo step, even for a whole batch. Leaving the project tab or closing the dialog invalidates pending selections. A stale revision, a closed picker or panel, an invalid or unchanged edit, or a read-only state returns `false`. Ask the user to review a fresh selection in that case. For an external font catalog, call `setFontLabels` with the matching glyph URL and labels. After success, optionally call `fitBounds([west, south, east, north], options)`. Recompute associations from current sources on save and undo.

`resources.sources.labels` accepts an ID-to-label map or a function of the current sources. The native row shows both label and ID. Legacy `sourceNames` entries normally hide externally managed rows. An explicit `resources.sources.labels` entry keeps that row visible.

### Reusable layer styles

Open **Styles → Add style**. **From project** uses the same optional picker mechanism as fonts, icons and data sources. **Add manually** opens the native form, which appears directly when both project slots are empty. Choose a point, line, area or text tab, name the style and edit **Basic style**. Click the stroke previews to compare patterns. Expand **Advanced style** for additional controls. Choose a compatible style from the layer’s **Style** tab.

The project picker (`resources.styles.select`), custom import (`resources.styles.import`), save slot (`resources.styles.save`) and JSON files all use the same `StyleLibrary`. A single library can mix all four types. The picker and custom importer share the **From project** tab. Try the [riverfront library](examples/riverfront.styles.json) with the demo map.

```json
{
  "name": "Riverfront",
  "presets": [
    { "type": "point", "name": "Stop", "radius": 6, "fillColor": "#fff", "strokeColor": "#ad4a26", "strokeWidth": 2 },
    { "type": "line", "name": "Trail", "strokeColor": "#89643b", "strokeWidth": 2, "lineStyle": "short-dash" },
    { "type": "fill", "name": "Park", "fillColor": "#b8e2c5", "strokeColor": "#308367", "strokeWidth": 1 },
    { "type": "text", "name": "District", "textColor": "#234a62", "textSize": 16, "haloColor": "#fff", "haloWidth": 1 }
  ]
}
```

| Type | Target layer | Additional fields |
| --- | --- | --- |
| `point` | `circle` | `fillOpacity`, `strokeOpacity`, `blur`, `offsetX`, `offsetY` |
| `line` | `line` | Stroke options below, `centerColor` to fill the gap in a double line, `arrowSpacing` for direction arrows, `gradientColor` for the end of a solid GeoJSON line |
| `fill` | `fill` | Stroke options below, `fillOpacity`, `fillPattern` for a sprite on the target map. The pattern replaces the fill color. |
| `text` | `symbol` with a `text-field` | `textFont` (ordered font names available to the map), `textOpacity`, `haloColor`, `haloWidth`, `haloBlur`, `letterSpacing` and `lineHeight` in em, `textRotate` in degrees. Label content and icons stay in place. |

Use opacity values from 0 to 1 in JSON. Widths, radii, offsets, spacing between arrows and font sizes use pixels. The editor enables `lineMetrics` for GeoJSON gradients. Direction arrows use the ▶ glyph in the map’s default font stack.

Lines and polygon borders share `strokeOpacity`, `offset`, `blur`, `lineCap` (`butt`, `round`, `square`), `lineJoin` (`miter`, `round`, `bevel`) and `lineStyle`. The six previews map to `solid`, `short-dash`, `long-dash`, `dot`, `dash-dot` and `double`. Dots use round caps. Use `gapWidth` for double lines. For `custom`, supply a `dashArray` of alternating dash and gap lengths in multiples of the line width, such as `[4, 2, 1, 2]`. Use nonnegative pairs with at least one positive length. The manual editor offers a fixed width. Existing styles and host imports retain `widthAtZoom18` for linear interpolation from `strokeWidth` at zoom 10 to this width at zoom 18.

Older entries without a type work for fills, circles and lines. Circles linked to an older area style keep their appearance on load. Applying a style replaces conflicting patterns, gradients and native polygon outlines. Editing a local style updates its linked layers in one undo step. Changing its type unlinks incompatible layers. Editing a controlled property on the layer unlinks just that layer. Unlinking or removing a style preserves the current appearance.

Polygon borders, double-line centers and direction arrows use adjacent native MapLibre layers. The editor moves and hides them with their owner. Preserve generated layers and map and layer metadata beginning with `mapseek:` when saving. Exported maps render without the plugin.

Use a nonempty library name, unique nonempty style names, MapLibre colors and finite nonnegative pixel widths. `parseStyleLibrary` returns a sanitized copy or `null`. `addStyleLibrary` returns a new map snapshot for valid additions and throws on invalid data. Imports skip identical styles and suffix conflicting names, leaving local changes intact. Updating a project library does not rewrite maps that already imported it.

The host provides the components below. Install any of these slots independently and merge `styles` with existing resource actions.

```tsx
import { addStyleLibrary, parseStyleLibrary, type WorkbenchHost } from "@mapseekai/mapseek-design/workbench"

const slots: WorkbenchHost = {
  resources: {
    styles: {
      select: ctx => <ProjectLibraries
        disabled={!ctx.canEdit}
        onSelect={(data: unknown) => {
          const library = parseStyleLibrary(data)
          return !!library && ctx.commit(addStyleLibrary(ctx.style, library))
        }}
      />,

      import: ({ canEdit, commit }) =>
        <ImportLibrary disabled={!canEdit} onImport={commit} />,
      save: ({ library, close }) =>
        <SaveLibrary library={library} onSuccess={close} />,
    },
  },
}
```

`resources.styles.select` receives the standard project resource context. Its `commit` accepts the updated map. Supply `resources.styles.import` alone or alongside the project picker. Its `commit` accepts a `StyleLibrary` and returns `true` after a successful import. The editor validates and merges the library as one undoable change. Invalid, duplicate or stale submissions return `false`. Leaving the project tab or closing the dialog invalidates pending imports.

With `resources.styles.save` connected, **Save to project** in the panel header sends the entire library. The upload button on a style card sends only that style. Both controls are hidden when the slot is absent. The save slot receives just the portable library and a close callback. Choose the destination in the host, check access, handle conflicts and call `close()` after persistence succeeds. Show any errors inside the slot. The [demo host](../demo/style-library.tsx) uses browser storage at `?host=1`. Connect your own shared storage for use across devices or accounts.

## Notes and changes of scope

```ts
let key: string | null = "notes:user-17:project-3:map-8"
const listeners = new Set<() => void>()
const scope = {
  document: { notes: { noteKey: () => key } },
  environment: {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
  },
}
function changeOwner(nextKey: string | null) {
  key = nextKey
  for (const notify of listeners) notify()
}
```

Spread `scope` into the host. Use a stable key for the current user, project and document. Never put credentials in a key. `null` disables note storage. Omitting `notes` retains the standalone style-ID behavior. A host with an existing migration can implement synchronous `readNotes(): MapNote[]`. It must read the latest contents of the same localStorage key, including writes from other tabs. The workbench merges edits and checks ownership before writing. Host-scoped panels omit unrelated standalone drafts.

Call subscribers after changing the note key, rendering scope or AI session, even if the style ID stays the same. The returned function unregisters the subscriber. Mount a fresh editor for a different document.

## Rendering and metadata

The editor keeps the original style for editing, undo, save and JSON export. Only the map sees resolved tiles. In the hosted demo, open **Data Sources → Add New Source → From project** and select **添加** next to **码头**. Undo removes both the source and its layer. Redo, save and export. The `piers` source still points to `https://catalog.example.invalid/places.json`.

| Consumer | Request order |
| --- | --- |
| Editor metadata | Share the async `rendering.transformRequest(url, type, signal)` hook with the map for `Source`, `SpriteJSON`, `SpriteImage` and `Glyphs`. Direct `pmtiles://` archives retain their original addresses. Return a label map from `resources.fonts.labels(glyphs)` or return `undefined` for built-in lookup. |
| Render style | After token substitution the workbench gives `rendering.resolveStyle` a detached style. Return a version 8 style, synchronously or asynchronously. The workbench then applies its label handling, style diff and camera rules. No resolver is required for ordinary MapLibre styles. |
| MapLibre requests | The map's existing `options.transformRequest` runs first. `rendering.transformRequest(url, type, signal)` can then return new request parameters or `undefined` to keep them. Include `url` in an override. Later headers take precedence regardless of case. The internal resource handler runs last for eligible HTTP GETs for known TileJSON sources, `SpriteJSON` and `SpriteImage`. Tiles, glyphs and other resources continue with the transformed request. An omitted resource type defaults to `Unknown`. |

`context.transformRequest` inside a resolver runs the first two transformations without the internal protocol wrapper. Pass the request parameters and `context.signal` to fetch. Match only your catalog URLs before adding authorization. The [demo resolver](../demo/host.tsx) expands a specific source and leaves the other sources alone.

Cancel work on abort. A new style supersedes the previous resolution. Ordinary paint edits can reuse tile requests. Change `rendering.scopeKey()` and notify subscribers to invalidate old requests and cached metadata, even for identical URLs. Use an opaque generation number encoded as a string. A resolver error offers a retry on the map. `rendering.onMap(map)` can install listeners and return a cleanup function. Leave `rendering.MapView` unset to retain the built-in map.

## Place search

Set `host.services.placeSearch` to hide place search settings and route all searches and retries exclusively through the host. Omit the slot to keep local configuration. Pass the object below as `host.services.placeSearch` and manage authentication in the host. Optional `attribution` appears below the results. Queries are trimmed and the control displays up to five results. Forward the abort signal and return a `WorkbenchPlace[]`, empty for no matches. Use WGS84 longitude and latitude with optional `bbox` in west, south, east, north order.

```ts
import type { WorkbenchPlaceSearch } from "@mapseekai/mapseek-design/workbench"

const placeSearch: WorkbenchPlaceSearch = {
  attribution: "Project places",
  async search({ query, limit, signal }) {
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    const response = await fetch(`/api/places?${params}`, { signal })
    if (!response.ok) throw new Error("Search failed")
    return response.json()
  },
}
```

```json
[{"label":"Paris","center":[2.35,48.86],"bbox":[2.22,48.81,2.47,48.91]}]
```

```ts
mountDesignWorkbench(container, initialStyle, { services: { placeSearch } })
```

On user or project changes, change the value returned by `services.placeSearch.scopeKey()` and notify through `environment.subscribe`. This cancels the old request and clears the query and results.

## Native AI cartography

Standalone users still add models, configure endpoints and enter API keys in the editor. Supply `host.services.cartography` at mount to have the native panel list only host models and send all model requests through the host. The panel leaves local profiles untouched. An empty list, failed refresh or failed request never switches to a personal model. Manage models in the host application.

Run `bun run dev` and open `?host=1` to try two simulated models. The second is the default. Switch models, refresh the list and send a prompt to see the selected name in the canned response. No provider credentials are needed.

Assign the return value below to `host.services.cartography`. This example assumes a same-origin server that lists models authorized for the current account and project and accepts OpenAI-compatible chat completions. Check model access on every request and keep provider credentials on the server.

```ts
import type { WorkbenchCartography } from "@mapseekai/mapseek-design/workbench"

function gateway(sessionKey: () => string): WorkbenchCartography {
  return {
    scopeKey: sessionKey,
    async listModels(signal) {
      const response = await fetch("/api/cartography/models", { signal })
      if (!response.ok) throw new Error("Cannot load models")
      return response.json()
    },
    request({ body, signal }) {
      return fetch("/api/cartography/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      })
    },
  }
}
```

Example response for `GET /api/cartography/models`

```json
[
  { "id": "quick-v1", "name": "Quick", "model": "quick", "imageInput": false },
  { "id": "project-v1", "name": "Project", "model": "cartography", "isDefault": true }
]
```

- Provide a stable unique `id`, display `name` and server-side `model` identifier. All three must be nonempty strings. Set `imageInput` or `textInput` to `false` for unsupported inputs.
- The panel calls `listModels` on open and on **Refresh models**. It keeps the current selection if available, otherwise selects the first model marked `isDefault: true` or the first list entry. A single model is selected automatically. Empty or failed lists disable sending and offer a retry.
- `request({ model, body, signal, turn })` receives the selected model and a JSON-compatible body. Return a `Response` with `text/event-stream` for streaming or `application/json` for a completed reply. Support non-streaming requests for planning, reviews and compression. Keep tool call IDs and arguments intact. One turn can make multiple calls. Use the shared `turn` signal as a WeakMap key for continuation data. Respect each request's `signal`. Throw a user-safe error or return an unsuccessful HTTP response. `formatToolError` can translate platform tool errors.
- The workbench handles suggestions, `@` mentions, approvals, revision checks and undo. Closing the panel stops active work and retains unsent input. Stop preserves edits already applied to the draft. Set `textAttachments: true` to accept up to three UTF-8 TXT, MD, CSV or JSON files of 32 KiB each. Original attachments are excluded from history writes. Model replies can still quote them.
- For a hosted model without `storage.cartography`, history defaults to memory. Supply synchronous `history.readChats`, `saveChat` and `deleteChat` to persist it. The exported `browserCartographyHistory` uses localStorage keyed by model ID and document ID. When using it, namespace model IDs by account, project and model version. Change the non-secret `services.cartography.scopeKey()` and notify on session changes. Changing the note key also clears in-memory conversations and approval. The host owns isolation of stored history.

## Migration from 0.11.0

Breaking change. Old fields are no longer read. Group the third mount argument as follows and merge siblings within each group. A cartography service uses the native panel and takes precedence over a custom assistant.

| Previous | Current |
| --- | --- |
| `createStore`, `save`, `saved`, `notes`, `editAssociation` | `document.open`, `document.save`, `document.onSaved`, `document.notes`, `document.editAssociation` |
| `resourceActions.<kind>` | `resources.<kind>.select` |
| `sourceLabels`, `fonts` | `resources.sources.labels`, `resources.fonts.labels` |
| `styleLibraryImport`, `styleLibrarySave` | `resources.styles.import`, `resources.styles.save` |
| `cartography`, `placeSearch` | `services.cartography`, `services.placeSearch` |
| `request`, `MapView` | `rendering.transformRequest`, `rendering.MapView` |
| `toolbarActions`, `assistant`, `onPrompt`, `toolsLabel`, `loadError` | `ui.toolbar`, `ui.assistant`, `ui.onPrompt`, `ui.toolsLabel`, `ui.loadError` |
| `subscribe`, `theme`, `locale` | `environment.subscribe`, `environment.theme`, `environment.locale` |
| `storage` | `storage` |

Remove the old `resources(editor, panel)` wrapper and `cartography.openSettings`. Use per-resource selectors and manage models in the host.
