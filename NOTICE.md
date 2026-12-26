# Source notices

The style edit module and the revision store were extracted from `mapseekai/mapseek` at commit `7f67b456f` in `frontend/apps/muse`. Preserve the original Muse notice and license in [Maputnik MIT](LICENSES/maputnik-mit.txt).

The style edit module was adapted in Muse from `mapseekai/map-design` under the [Apache License 2.0](LICENSES/map-design-apache-2.0.txt). The module retains its source attribution.

The bundle includes the MapLibre Style Spec v8 reference (`src/reference/v8.json`) from `@maplibre/maplibre-gl-style-spec` 27.7.0, as resolved in `bun.lock`. [MapLibre Style Spec license](LICENSES/maplibre-style-spec.txt)

The full editor and the UI components it uses were extracted from the Mapseek integration baseline at commit `0b1bea5fd`. The original Muse MIT notice applies to the portions adapted from Maputnik.

Shared workbench components and theme tokens were adapted from [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3) at `af52f71f8fff86695755727c6f40087fad62a8c9`. See the [Mapseek UI MIT license](LICENSES/mapseek-ui-mit.txt) and [registry source notices](src/workbench/ui/lib/mapseek-ui-notices.md).

The Timeline component comes from [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx). Local adaptations cover the utility import, context memoization, connector contrast, and a named spacing token for the original connector length. [Mapseek UI MIT license](LICENSES/mapseek-ui-mit.txt)

The workbench imports the stylesheet and worker from MapLibre GL JS 6.23.0. The standalone build uses that version from `bun.lock`. Hosts supply the `maplibre-gl` peer dependency. [MapLibre GL JS license](LICENSES/maplibre-gl.txt)

Earlier notices referred to Style Spec 26.4.3 and MapLibre GL JS 6.9.1. The versions above identify the assets used by this build.

The style mode model and line choice control come from the pending Mapseek Design changes included in this migration.

New Mapseek material is covered by the repository [license](LICENSE).
