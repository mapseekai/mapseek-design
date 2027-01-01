# Source notices

English | [简体中文](NOTICE.zh-CN.md)

This file lists third-party components and attributions included in Mapseek Design. Original Mapseek material is governed by [LICENSE](LICENSE).

## MapLibre

- **MapLibre Style Spec v8** (`@maplibre/maplibre-gl-style-spec/src/reference/v8.json`, imported by `src/style-spec.ts`): resolved from `@maplibre/maplibre-gl-style-spec` 27.7.0 in `bun.lock`. License: [LICENSES/maplibre-style-spec.txt](LICENSES/maplibre-style-spec.txt).
- **MapLibre GL JS 6.23.0**: the editor and workbench import the stylesheet, worker, and runtime classes (`Map`, `NavigationControl`, `Marker`, and related APIs) from `maplibre-gl` (resolved in `bun.lock` for the standalone build, and supplied by the host as a peer dependency when embedded). License: [LICENSES/maplibre-gl.txt](LICENSES/maplibre-gl.txt).

## Mapseek UI, shadcn/ui, and Vercel AI Elements

- **Shared workbench components and theme tokens**: adapted from [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3) (`af52f71f8fff86695755727c6f40087fad62a8c9`), including adaptations of `shadcn/ui` (MIT) under `src/workbench/ui/components/` and `Vercel AI Elements` (Apache License 2.0) under `src/workbench/ui/ai-elements/`. Licenses and upstream notices: [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt) and [src/workbench/ui/lib/mapseek-ui-notices.md](src/workbench/ui/lib/mapseek-ui-notices.md).
- **Timeline component** (`src/workbench/ui/components/timeline.tsx`): adapted from [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx) with local updates to utility imports, context memoization, connector contrast, and a named connector spacing token. License: [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt).

## Editor, style-edit, and accessibility attributions

- **Maputnik derivatives**: portions of the workbench editor, UI components, style edit module, and revision store carry Maputnik MIT attribution (from `mapseekai/mapseek` commits `7f67b456f` and `0b1bea5fd`). License: [LICENSES/maputnik-mit.txt](LICENSES/maputnik-mit.txt).
- **map-design derivatives**: the style edit module (`src/style-edit.ts`) and workbench helpers (`src/workbench/lib/map-design-highlight.ts`, `src/workbench/lib/map-design-picking.ts`, `src/workbench/lib/ai-style.ts`) retain attribution to `mapseekai/map-design` under Apache License 2.0. License: [LICENSES/map-design-apache-2.0.txt](LICENSES/map-design-apache-2.0.txt).
- **Color-blindness emulation filters**: the inline SVG color-matrix filters in `index.html` come from [hail2u/color-blindness-emulation](https://github.com/hail2u/color-blindness-emulation).
- **gcoord 1.0.7** converts place search coordinates. [MIT](LICENSES/gcoord-mit.txt)
