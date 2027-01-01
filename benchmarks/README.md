# Large map performance

English | [简体中文](README.zh-CN.md)

[Editor history, startup and layer search](editor.md) · [Layer panels and large groups](interactions.md)

This benchmark compares the editor at `eede699` with the MAP-976 and MAP-978 changes. The page mounts the production workbench with a local GeoJSON polygon and no network tiles. The viewport is 1,000 × 640 with a 960 × 600 editor. Each fill has one zoom interval out of 20, so zoom 2 displays 100 of 2,000 fills and their 100 outlines when enabled. All 4,000 style layers participate in validation and editing.

## Reproduce

Run `node benchmarks/build.mjs` and `bunx vite preview --outDir .audit/large-map`. Open the paths below at the printed address in a fresh Chromium context. Results appear below the editor and in the console. For the baseline, copy this directory into a checkout of `eede699` and replace the validation import in `large-map.js` with `import { validateStyleMin as validateDocument } from "@maplibre/maplibre-gl-style-spec"`.

- `/benchmarks/large-map.html?count=500` opens a plain style. Use 500 or 2000 and add `&borders` for automatic outlines.
- `/benchmarks/large-map.html?count=2000&borders&bulk` hides and restores all layers, changes the library colors, moves the first fill and outline to the end and replaces the GeoJSON source by changing its tolerance. Add `&reload` on the baseline to force all setStyle calls to reload. Add `&stress` for all layers at once.
- `/benchmarks/large-map.html?count=2000&single` changes one visible layer's color ten times, waiting for idle after each edit.

## Measurements

Chromium 156.0.8078.79 used WebGL2 via SwiftShader on four virtual CPUs. We ran each variant three times in the order A/B, B/A, A/B. Each run used a new browser and a fresh context per case in the order 500, 500 with outlines, 2,000, 2,000 with outlines. Compare **within each row** because the first case also initializes the graphics stack. Values are medians in milliseconds, before → after. The software renderer and shared CPU introduce noise. Timings are specific to this fixture.

Cold opening starts at mount after the JS bundle loads. Editable means the editor reports loaded and a layer row is in the DOM. First frame is the first MapLibre render with the target style. The longest task comes from the browser Long Tasks API up to idle. Stage timings are separate measurements after opening, with one warm-up and three timed passes per run. They cannot be summed to obtain opening time.

| Fills | Editable | First frame | Idle | Longest task |
| --- | ---: | ---: | ---: | ---: |
| 500 | 1864.3 → 1359.9 | 3611.9 → 2831 | 4952 → 4429.7 | 1791 → 1649 |
| 500 + outlines | 1156.5 → 1237.8 | 1415.5 → 1535.7 | 2817.9 → 2504.8 | 567 → 628 |
| 2,000 | 1377.9 → 1146 | 1771.8 → 1331.6 | 2636.6 → 1992.9 | 724 → 621 |
| 2,000 + outlines | 2317.4 → 1590.9 | 3076.9 → 2043.6 | 4265.5 → 3364.1 | 1426 → 939 |

| Fills | Parse | Normalize | Sync library | Full validation |
| --- | ---: | ---: | ---: | ---: |
| 500 | 1.5 → 1.3 | 0 → 0 | 0 → 0 | 10.4 → 4.9 |
| 500 + outlines | 2.1 → 1.6 | 0.1 → 0.1 | 16.8 → 17.5 | 51.6 → 23.2 |
| 2,000 | 3.1 → 4.3 | 0.2 → 0.1 | 0 → 0 | 100 → 45.3 |
| 2,000 + outlines | 3.4 → 3 | 0.1 → 0.1 | 24.7 → 20.7 | 293.5 → 51.2 |

The 500-fill case with outlines took 81 ms longer to become editable despite faster validation. Three trials do not establish a reliable improvement for that case. At 2,000 fills with outlines, validation fell by 83% and time to editable fell by 31%.

| 2,000 fills + outlines | Idle | Long frames | setStyle diffs | Full reloads |
| --- | ---: | ---: | ---: | ---: |
| Hide all | 1493.4 → 1202.9 | 3 → 3 | 1 → 0 | 0 → 0 |
| Show all | 1576 → 1395.1 | 6 → 6 | 1 → 0 | 0 → 0 |
| Recolor library | 786.1 → 614.2 | 3 → 3 | 1 → 1 | 0 → 0 |
| Reorder | 950.6 → 411.3 | 4 → 3 | 1 → 0 | 0 → 0 |
| Replace source | 1195.4 → 873 | 6 → 6 | 0 → 0 | 1 → 1 |

Stable means the MapLibre idle event. A long frame is a requestAnimationFrame gap over 50 ms. Each bulk action starts after draining the previous WebGL work. The benchmark checks layer IDs and order, colors, visibility, camera and map errors. Editor tests also check selection, generated outlines and the last valid preview after an invalid edit.

A separate baseline trial forced a full reload for every operation. Time to idle was 2,520 ms for hide, 2,135 ms for show, 1,547 ms for library recoloring and 1,338 ms for reordering. Replacing a source took 966 ms and already used the same full load path. This single check supports keeping the existing threshold for structural replacements. There were no repeated setStyle calls within an action. Adding a debounce would delay single edits.

The improved full validation takes about 51 ms on the largest fixture. The longest opening task still takes 939 ms and includes other work. Moving validation to a worker would also require copying or transferring documents and discarding stale results. Reassess that trade-off on real styles with more complex expressions.

### Single visible layer in a 2,000-fill style

Each page changed the same visible fill ten times. Across five fresh browser launches per version, time to idle was 103.3 → 107.2 ms and first frame was 57.6 → 68.1 ms. We also tested both builds in a single browser with a fresh context for every page, in the order A/B, B/A, B/A, A/B. For those 40 edits per version, synchronous submission was 1.4 → 1.2 ms, first frame 65.1 → 62.2 ms and idle 112.0 → 105.3 ms. Both variants used zero setStyle calls on every single edit. The direction of the difference varied across runs, so the tests do not show a consistent speedup or regression for single edits.

## Implementation

Large valid version 8 documents with at least 128 layers use a set for duplicate IDs and the official root and layer validators. Legacy references, unexpected input and errors go through the original validator for identical diagnostics. The fast path is synchronous, so there are no delayed validation results to attach to a newer document. An embedded host's initial document is already copied at the storage boundary.

The single-layer slider path stays separate. At 32 layers or more, compatible batches update scalar paint and visibility directly, or preserve a longest ordered subsequence and move the remaining layers. A preflight checks the runtime order and all changes before mutation. MapLibre schedules the resulting updates for the next frame. Mixed edits, extra runtime layers and library metadata changes retain the existing diff path. Replacing a source with 32 or more dependent layers still requests one full load.
