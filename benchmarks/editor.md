# Editor performance on large maps

English | [简体中文](editor.zh-CN.md)

The baseline is v0.8.0 (`03dbf42`). Runs use Node 24.22.3 and Chromium 156.0.8078.79 on four shared virtual CPUs. The browser uses SwiftShader and English, with no network tiles. Arrows compare baseline → optimized medians. Timing varies with CPU load, especially for WebGL and DOM updates.

## MAP-977 · Editing history

Starting with 2,000 layers, the harness replaces one layer per edit and another 100 layers in a single operation after each 100 edits. Each cell uses the median of five fresh Node processes with explicit GC. Heap growth is relative to opening the document. Undo and redo each average 500 moves per process in batches of 50. This measures history storage and reconstruction only. Map rendering, validation and host persistence are outside the measurement.

| Edits · strategy | Heap Δ (MiB) | Arrays | Layer objects | Undo (µs) | Redo (µs) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 · Baseline | 1.59 | 102 | 2200 | 0.40 | 0.13 |
| 100 · Delta only | 0.11 | 2 | 2200 | 30.89 | 21.49 |
| 100 · Optimized | 0.17 | 5 | 2200 | 15.76 | 6.42 |
| 500 · Baseline | 8.00 | 506 | 3000 | 0.15 | 0.15 |
| 500 · Delta only | 0.52 | 2 | 3000 | 12.72 | 11.67 |
| 500 · Optimized | 0.79 | 21 | 3000 | 6.34 | 4.40 |
| 1,000 · Baseline | 15.86 | 1011 | 4000 | 0.04 | 0.04 |
| 1,000 · Delta only | 0.86 | 2 | 4000 | 28.85 | 28.31 |
| 1,000 · Optimized | 1.41 | 42 | 4000 | 5.39 | 7.54 |

The original array snapshots already share unchanged layer objects. Storing every change from the first version minimizes arrays but makes replay cost grow with session length. The editor keeps a snapshot every 32 entries and on a length change or more than eight changed indices. It keeps full snapshots for styles below 128 layers. A preview reconstructs at most 31 changesets from one array copy. Undo depth is unchanged. The exported generic RevisionStore and host persistence format are unchanged.

After changing map IDs and collecting garbage, the old layer was reachable in the baseline and released in the optimized store, checked with a weak reference. Switching documents starts a fresh local undo history. Timestamps, invalid markers, outline counts and host associations are indexed by history entry.

At 1,000 edits the hybrid store used 91.1% less additional heap. Pure deltas saved another 0.55 MiB, but replaying from the start took about 29 µs per undo. A periodic snapshot keeps the work bounded. Across five runs heap growth after switching documents was 16.10 MiB → 0.21 MiB.

## MAP-980 · Layer list

The list contains 20 interleaved groups, Chinese display names, four sources and two layer types. A production build mounts the list in a 360 × 600 panel. Each run discards a warm-up pass then measures three passes. For a paint edit the signal is the next list render. The browser records dispatch to the first animation frame observing the updated result, in ms. The model column measures time inside the list function before returning JSX. It excludes child rendering, browser layout and paint. Search results are checked by count and input focus.

| Action | 2k display | 2k model | 10k display | 10k model |
| --- | ---: | ---: | ---: | ---: |
| 道 | 327.3 → 130.5 | 79.50 → 1.40 | 313.8 → 166.0 | 202.50 → 4.80 |
| 道路 | 306.3 → 228.8 | 4.50 → 0.90 | 305.8 → 173.8 | 17.40 → 4.40 |
| 道路1 | 207.9 → 159.2 | 2.20 → 1.80 | 140.7 → 198.5 | 11.20 → 6.70 |
| source-3 | 251.3 → 212.2 | 71.90 → 1.20 | 301.1 → 226.2 | 215.60 → 4.40 |
| Clear | 171.6 → 163.0 | 0.50 → 0.20 | 234.6 → 197.6 | 1.95 → 0.85 |
| Type | 175.0 → 241.8 | 0.20 → 0.20 | 151.0 → 147.4 | 1.70 → 0.40 |
| All | 224.2 → 208.5 | 0.60 → 0.20 | 170.8 → 192.3 | 4.50 → 0.70 |
| Collapse | 181.7 → 163.4 | 0.20 → 0.20 | 159.8 → 207.7 | 2.30 → 1.10 |
| Expand | 252.6 → 151.8 | 0.50 → 0.20 | 151.0 → 187.2 | 1.20 → 0.50 |
| Paint | 179.4 → 55.8 | 4.50 → 0.20 | 110.3 → 125.3 | 13.30 → 0.50 |

At both sizes the median list render count is one per action. Search, filtering and collapse already avoid regrouping, and still rebuild the visible row index once. A paint edit now triggers zero folder and row index rebuilds, down from one each. Folder actions resolve the current layers at invocation time to preserve interleaved paint order.

Each size and build has nine samples per action and 18 for clear. Initial text input after clearing improved in every paired round at both sizes. Other interactions were mixed. At 10k rows, entering the final digit, toggling folders, returning to All and editing paint were slower end to end despite lower model time. At 2k, type filtering also regressed. The model now accounts for a small part of these timings. Mounting visible rows and browser scheduling remain candidates for profiling.

## MAP-979 · Cold startup

A local server serves gzip assets to fresh 1,280 × 760 contexts. The [build inventory and first-run waterfall](editor-assets.csv) includes all JS bundles and the initial requests through the later of map draw and editor readiness. Blank start times mean the bundle was outside that window. Worker timing origins can differ, so inconsistent end times are omitted. Sizes are encoded bodies, excluding headers. The build groups the demo's static editor imports, leaving dynamic imports separate. MapLibre, its worker and the style specification remain available for the initial map. The JSON editor, AI panel, other languages, visual filter and advanced styling load on demand.

| Mode | JS requests | Gzip KiB | Compile ms | Script ms | Editable ms | Draw ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Standalone | 77 → 9 | 942.4 → 898.5 | 1.3 → 2.8 | 1696.8 → 1784.5 | 3391.9 → 2791.9 | 3530.0 → 2943.1 |
| Hosted | 79 → 11 | 948.1 → 904.0 | 0.2 → 0.2 | 1135.2 → 2340.5 | 2188.6 → 3765.0 | 2302.7 → 3974.0 |

Both modes transferred about 4.7% less JS. Median standalone readiness improved by 600 ms. Hosted readiness regressed by 1,576 ms in the three mixed rounds. Six additional hosted-only pairs alternated the order without panel interactions. Readiness was 3,431 → 2,903 ms, draw was 3,602 → 3,046 ms and script execution was 1,882 → 1,632 ms. The optimized editor was ready earlier in five of these six pairs. The two protocols disagree, so only the request and transfer savings are conclusive for hosted startup.

Editor readiness means the map canvas and a selectable layer row are present. First draw records the first MapLibre WebGL drawElements call. The Chrome DevTools Protocol reports main-thread V8 compilation and script execution through both milestones. These measures do not include worker CPU or guarantee completion of all map tiles.

| Panel | Standalone | Hosted |
| --- | ---: | ---: |
| Styling | 242.4 → 470.5 | 391.0 → 590.2 |
| Filter | 207.0 → 590.8 | 166.9 → 465.8 |
| Settings | 594.1 → 520.2 | 517.2 → 427.5 |
| Styles | 408.1 → 398.7 | 455.9 → 476.5 |
| Fonts | 395.7 → 400.3 | 394.8 → 393.5 |
| Icons | 356.1 → 563.7 | 353.7 → 374.0 |
| Data Sources | 349.8 → 416.2 | 362.9 → 381.2 |

Panel times measure the first opening in the order shown, in ms. The first two use the main road layer and wait for the panel header and match controls. Navigation panels wait for a visible heading or action. These costs include loading, React scheduling and rendering. Later panels may reuse shared code.

First use of styling and filtering cost about 228 and 384 ms extra in standalone mode and 199 and 299 ms extra when hosted. Deferring these modules moves part of the startup cost to first use. The host-resources.test.tsx suite covers locale changes and host slots. LazyPanels.test.tsx simulates a module failure and verifies retry with updated props.

## Reproduce

Install the locked project dependencies in both checkouts and copy `benchmarks/layers.{html,jsx,mjs}` into the baseline. For browser runs, provide Playwright in the Node resolution path and a Chromium installation. The runner alternates the build order across three rounds and reports raw JSON lines. The history script imports the unchanged generic store as the baseline and uses a fixed-length delta-only example for comparison.

```sh
# Run in each checkout, keeping the output directories separate.
bun run build:demo
node benchmarks/layers.mjs
# Run in the optimized checkout. Set CHROMIUM to use a system browser.
node benchmarks/browser.cjs layers ../before/.audit/layers .audit/layers > layers.jsonl
node benchmarks/browser.cjs startup ../before/demo-dist demo-dist > startup.jsonl
N=6 node benchmarks/browser.cjs hosted demo-dist ../before/demo-dist > hosted.jsonl
bun build benchmarks/history.mjs --target=node --outfile=.audit/history.mjs
for run in 1 2 3 4 5; do
  for mode in base delta after; do
    node --expose-gc .audit/history.mjs "$mode"
  done
done > history.jsonl
```
