# Source notices

English | [简体中文](NOTICE.zh-CN.md)

The style edit module and revision store came from `mapseekai/mapseek` at commit `7f67b456f` in `frontend/apps/muse`. Keep the original Muse notice and license in [LICENSES/maputnik-mit.txt](LICENSES/maputnik-mit.txt).

Muse adapted the style edit module from `mapseekai/map-design` under the [Apache License 2.0](LICENSES/map-design-apache-2.0.txt). The module retains its original attribution.

The bundle includes the MapLibre Style Spec v8 reference (`@maplibre/maplibre-gl-style-spec/src/reference/v8.json`, imported by `src/style-spec.ts`) from `@maplibre/maplibre-gl-style-spec` 27.7.0, as resolved in `bun.lock`. See [LICENSES/maplibre-style-spec.txt](LICENSES/maplibre-style-spec.txt).

The full editor and its UI components came from the Mapseek integration baseline at commit `0b1bea5fd`. The original Muse MIT notice applies to the parts adapted from Maputnik.

Shared workbench components and theme tokens came from [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3) at `af52f71f8fff86695755727c6f40087fad62a8c9`. See [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt) and [src/workbench/ui/lib/mapseek-ui-notices.md](src/workbench/ui/lib/mapseek-ui-notices.md).

The Timeline component (`src/workbench/ui/components/timeline.tsx`) came from [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx). Local changes update the utility import, memoize context values, improve connector contrast, and add a named spacing token for the original connector length. See [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt).

The workbench imports the stylesheet and worker from MapLibre GL JS 6.23.0. The standalone build resolves that version from `bun.lock`. Host applications provide the `maplibre-gl` peer dependency. See [LICENSES/maplibre-gl.txt](LICENSES/maplibre-gl.txt).

Earlier notices listed Style Spec 26.4.3 and MapLibre GL JS 6.9.1. The versions above reflect the current build.

The style mode model and line choice control came from the Mapseek Design changes included in the initial migration.

Original Mapseek material is governed by [LICENSE](LICENSE).
