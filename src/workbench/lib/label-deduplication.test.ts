import { expect, it } from "vitest"
import type { Feature } from "geojson"
import { diff } from "@maplibre/maplibre-gl-style-spec"
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl"
import {
  deduplicateLabels,
  labelRenderStyle,
  LABEL_DEDUP_KEY,
  labelSourceId,
  polygonLabelPoint,
} from "./label-deduplication"
function polygon(id: string | number | undefined, x = 0, properties = { name: "same" }): Feature {
  return {
    type: "Feature",
    id,
    properties,
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [x, 0],
          [x + 2, 0],
          [x + 2, 2],
          [x, 2],
          [x, 0],
        ],
      ],
    },
  }
}
it("deduplicates fragments by typed ID, retaining different features with the same name", () => {
  const result = deduplicateLabels([
    polygon(1),
    polygon(1, 2),
    polygon(2),
    polygon("1"),
    polygon(undefined),
  ])
  expect(result.features.map((feature) => feature.id)).toEqual([1, 2, "1"])
  expect(result.features[0].geometry).toEqual({ type: "Point", coordinates: [1, 1] })
  const moved = deduplicateLabels([polygon(1, 5)], undefined, result)
  expect(moved.features[0].geometry).toEqual(result.features[0].geometry)
  expect(moved.features).toHaveLength(1)
})
it("uses a selected property as identity and respects polygon holes", () => {
  const result = deduplicateLabels(
    [polygon(1, 0, { name: "a" }), polygon(2, 2, { name: "a" }), polygon(3, 4, { name: "b" })],
    "name",
  )
  expect(result.features).toHaveLength(2)
  const point = polygonLabelPoint({
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
      [
        [4, 4],
        [6, 4],
        [6, 6],
        [4, 6],
        [4, 4],
      ],
    ],
  })
  expect(point?.point).toEqual([2, 5])
})
it("creates a runtime point source without changing the saved source or layer", () => {
  const style: Parameters<typeof labelRenderStyle>[0] = {
    version: 8,
    sources: { areas: { type: "vector", tiles: ["https://example.test/{z}/{x}/{y}.pbf"] } },
    layers: [
      {
        id: "labels",
        type: "symbol",
        source: "areas",
        "source-layer": "areas",
        filter: ["==", "$type", "Polygon"],
        metadata: { [LABEL_DEDUP_KEY]: { enabled: true } },
        layout: { "text-field": "{name}" },
      },
    ],
  }
  const result = labelRenderStyle(style)
  expect(style.layers).toHaveLength(1)
  expect(Object.keys(style.sources)).toEqual(["areas"])
  expect(result.layers).toHaveLength(2)
  expect(result.layers[1]).toMatchObject({
    id: "labels",
    source: "__muse_labels_labels",
    layout: { "symbol-placement": "point" },
  })
  expect("filter" in result.layers[1] && result.layers[1].filter).toBe(false)
  expect(result.layers[0]).toMatchObject({
    source: "areas",
    paint: { "text-opacity": 0, "icon-opacity": 0 },
  })
})

it("keeps computed points in the MapLibre style diff until a label input changes", () => {
  const initial: StyleSpecification = {
    version: 8,
    sources: { areas: { type: "geojson", data: { type: "FeatureCollection", features: [polygon(1)] } } },
    layers: [
      { id: "base", source: "areas", type: "fill", paint: { "fill-color": "#ff0000" } },
      {
        id: "labels",
        source: "areas",
        type: "symbol",
        filter: ["==", "$type", "Polygon"],
        metadata: { [LABEL_DEDUP_KEY]: { enabled: true } },
      },
    ],
  }
  const id = labelSourceId("labels")
  const data = deduplicateLabels([polygon(1)])
  const before = labelRenderStyle(initial)
  before.sources[id] = { type: "geojson", data }
  const map = { getSource: () => ({ type: "geojson", serialize: () => ({ data }) }) } as unknown as MapLibreMap
  const repaint: StyleSpecification = {
    ...initial,
    layers: [
      { id: "base", source: "areas", type: "fill", paint: { "fill-color": "#0000ff" } },
      initial.layers[1],
    ],
  }
  const after = labelRenderStyle(repaint, initial, map)
  expect(diff(before, after).map((operation) => operation.command)).toEqual(["setPaintProperty"])
  expect(after.sources[id]).toEqual({ type: "geojson", data })

  const changed = {
    ...initial,
    sources: { areas: { type: "geojson" as const, data: { type: "FeatureCollection" as const, features: [polygon(1, 20)] } } },
  }
  expect(labelRenderStyle(changed, initial, map).sources[id]).toEqual({
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  })

  const labels = initial.layers[1]
  const differentFilter: StyleSpecification = {
    ...initial,
    layers: [{ ...labels, filter: ["==", "$type", "MultiPolygon"] } as typeof labels],
  }
  expect(labelRenderStyle(differentFilter, initial, map).sources[id]).toEqual({
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  })
  expect(labelRenderStyle({ ...initial, layers: [] }, initial, map).sources[id]).toBeUndefined()
})
