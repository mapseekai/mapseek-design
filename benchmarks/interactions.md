# Opening layer panels and toggling large groups

English | [简体中文](interactions.zh-CN.md)

Baseline v0.9.0 (`30e0a2e`). Both production builds used Node 24.22.3, Chromium 156.0.8078.79, SwiftShader and four shared virtual CPUs. Each round reversed the order of the builds. Times are in milliseconds, baseline → optimized. The percentage is the change in the median. P95 uses nearest rank.

## MAP-989 and MAP-991

Each build ran six times per mode in fresh browser contexts at 1280 × 760. After the map rendered, the runner selected 主干道, opened and reopened the first advanced styling control, then switched to Data and repeated the process for Filter. Timing starts at the click. A DOM observer stops it at the styling header or match control. The previous [editor report](editor.md) used Playwright polling and a different baseline. Compare within this table. With six samples P95 is the slowest run.

| Mode and panel | First open | Change | First open P95 | Reopen | Reopen P95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standalone · Filter | 340.5 → 270.1 | -20.7% | 390.7 → 398.1 | 88.3 → 60.2 | 102.8 → 155.1 |
| Hosted · Filter | 348.3 → 317.9 | -8.7% | 444.8 → 392.6 | 101.0 → 110.9 | 126.9 → 236.2 |
| Standalone · Styling | 493.5 → 299.2 | -39.4% | 524.7 → 527.8 | 104.2 → 127.7 | 216.3 → 514.4 |
| Hosted · Styling | 482.0 → 280.9 | -41.7% | 568.3 → 335.5 | 119.5 → 203.6 | 203.1 → 332.6 |

The JS interval runs from the first request start to the last response end. Module time starts at the click and includes loading and evaluation. Mount spans the first component render to DOM insertion, including any React scheduling delay. These are separate medians, with overlapping intervals.

| Mode and panel | JS interval | Module ready | Mount |
| --- | ---: | ---: | ---: |
| Standalone · Filter | 24.9 → 46.8 | 150.6 → 220.0 | 179.1 → 49.5 |
| Hosted · Filter | 35.6 → 60.7 | 145.8 → 259.6 | 204.8 → 37.4 |
| Standalone · Styling | 12.9 → 17.0 | 173.2 → 214.7 | 295.3 → 85.6 |
| Hosted · Styling | 25.1 → 9.2 | 187.6 → 169.7 | 305.8 → 113.4 |

The editor starts the import on open, shares the pending request and updates the panel when it resolves. The original Suspense fallback could stay visible after the panel started rendering. Nested components can still suspend. Both builds requested one JS file for styling and three for the filter. Reopening requested none.

Styling opened faster in five of six standalone pairs and all six hosted pairs. Filter improved in four and five pairs respectively. Longer waits for the filter module offset part of the mount savings. Both standalone first-open P95s rose slightly. Styling reopened faster in only three standalone and two hosted pairs. The slower reopens need further investigation. There was no additional module download, and these shared CPU runs do not isolate the cause.

Compressed JS requested by the first frame in the instrumented builds increased from 920,109 to 920,738 bytes standalone and from 925,767 to 926,393 bytes hosted. After the panel comparison, row selection moved from `aria-pressed`, which the drag sensor overwrites, to `aria-current`. The group runs include that adjustment.

## MAP-992

The production list at 1000 × 640 contains 10,000 layers interleaved across 20 groups. Each of eight runs per build warms up with one collapse and expand, then repeats both six times (48 observations per action). The first frame observing the changed expansion state ends the main measurement. The final column continues to the following animation frame, including a layout read and an opportunity to paint. It does not measure GPU completion.

| Action | Median | Change | P95 | Model | Through following frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Collapse | 166.2 → 90.4 | -45.6% | 387.9 → 323.4 | 1.1 → 1.0 | 195.2 → 106.1 |
| Expand | 162.2 → 106.8 | -34.1% | 359.4 → 248.1 | 1.5 → 1.0 | 186.9 → 122.5 |

The list now shares one actions menu and one context menu. Rows retain their IDs, drag handles and focus neighbors. The browser check uses Enter to collapse and expand the selected group, verifies focus and selection, then drags a layer below its neighbor and checks all 10,000 paint positions.

Comparing each run’s medians, collapse improved in six of eight pairs and expand in all eight. Both builds mounted 22 new rows on collapse and 23 on expand, rebuilding the window index once per action. The model took about 1 ms. Sharing menus reduces work per mounted row with the same viewport and overscan.

A separate Chromium DevTools trace used `devtools.timeline` on a warmed page for each build. We alternated collapse and expand six times each, summing main-thread events from the click through the second animation frame. These medians are separate from the 48 timed samples above.

| Action | UpdateLayoutTree | Layout | PrePaint | Paint |
| --- | ---: | ---: | ---: | ---: |
| Collapse | 21.87 → 30.30 | 4.88 → 5.91 | 3.95 → 2.98 | 12.17 → 4.94 |
| Expand | 19.03 → 23.66 | 5.39 → 4.26 | 2.65 → 3.05 | 5.56 → 4.66 |

Paint time fell while style tree updates took longer in both cases. Layout also rose slightly on collapse. This small trace sample cannot attribute the overall gain to layout.

## Reproduce

Install locked dependencies in both checkouts. Copy the current `benchmarks/layers.jsx` and `benchmarks/panels.mjs` to the baseline. Provide Playwright and Chromium as in the [editor benchmark](editor.md#reproduce). Marks and counters are injected only in benchmark builds.

```sh
# Both checkouts
node benchmarks/panels.mjs
node benchmarks/layers.mjs
# Optimized checkout
export CHROMIUM=/usr/bin/chromium
N=6 node benchmarks/browser.cjs panels ../before/.audit/panels .audit/panels > panels.jsonl
N=8 node benchmarks/browser.cjs groups ../before/.audit/layers .audit/layers > groups.jsonl
```
