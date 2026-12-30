import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { sourceLayerCounts } from "./source"
import { expect, it } from "vitest"
import type { FillLayerSpecification } from "maplibre-gl"
import type { StyleSpecificationWithId } from "./definitions"
import {
  addStyleLibrary, applyPreset, detachPreset, editableLayers, fillStroke, parseStyleLibrary, presetId,
  readPresets, removePreset, savePreset, setFillStroke, syncEditedLayer, syncPresetLayers,
} from "./style-library"

const preset = { id: "one", name: "Park", fillColor: "#abc", strokeColor: "rgba(0,0,150,0.5)", strokeWidth: 2.5 }
const library = { name: "Land", presets: [preset] }
const area: FillLayerSpecification = {
  id: "area", type: "fill", source: "land", "source-layer": "use", metadata: { custom: true },
  minzoom: 5, maxzoom: 9, layout: { visibility: "none", "fill-sort-key": 3 }, filter: ["==", "kind", "park"],
  paint: { "fill-opacity": 0.7, "fill-translate": [0, 2], "fill-translate-anchor": "viewport", "fill-pattern": "checker" },
}
const map: StyleSpecificationWithId = {
  id: "map1", version: 8, metadata: { custom: true }, sources: { land: { type: "vector", url: "https://example.org/data.json" } },
  layers: [area, { id: "mapseek-outline:area", type: "background" }],
}
function styled() {
  return syncPresetLayers(savePreset({ ...map, layers: [applyPreset(area, preset), map.layers[1]] }, preset))
}

it("imports portable snapshots without leaking metadata, replacing local names or duplicating renamed imports", () => {
  const imported = addStyleLibrary(savePreset(map, { ...preset, strokeWidth: 3 }), library)
  expect(readPresets(imported.metadata).map(p => p.name)).toEqual(["Park", "Park (2)"])
  expect(readPresets(imported.metadata)[1].id).not.toBe(preset.id)
  expect(addStyleLibrary(imported, library)).toBe(imported)
  expect(parseStyleLibrary({ ...library, sources: map.sources })).toEqual({
    name: "Land", presets: [{ name: "Park", strokeWidth: 2.5, fillColor: "#abc", strokeColor: preset.strokeColor }],
  })
  expect(map.metadata).toEqual({ custom: true })
  for (const value of [null, {}, { ...library, name: " " }, { ...library, presets: [] },
    { ...library, presets: [preset, preset] }, ...[null, { ...preset, strokeWidth: -1 }, { ...preset, strokeWidth: Infinity },
      { ...preset, fillColor: "url(x)" }, { ...preset, strokeColor: "" }].map(item => ({ ...library, presets: [item] }))]) {
    expect(parseStyleLibrary(value)).toBeNull()
    expect(() => addStyleLibrary(map, value)).toThrow("Invalid style library")
  }
})

it("exports a valid matching native line for a polygon and keeps the editable indices stable", () => {
  const result = styled()
  expect(validateStyleMin(result)).toEqual([])
  const [fill, outline, other] = result.layers
  expect(fill).toMatchObject({ metadata: { custom: true }, paint: { "fill-color": "#abc" } })
  expect(fill.paint).not.toHaveProperty("fill-pattern")
  expect(other).toBe(map.layers[1])
  expect(outline).toMatchObject({
    type: "line", source: "land", "source-layer": "use", id: "mapseek-outline:area-2", minzoom: 5, maxzoom: 9,
    layout: { visibility: "none", "line-sort-key": 3 },
    paint: { "line-color": preset.strokeColor, "line-width": 2.5, "line-opacity": 0.7, "line-translate": [0, 2], "line-translate-anchor": "viewport" },
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["==", ["get", "kind"], "park"]],
  })
  expect(syncPresetLayers(result)).toBe(result)
  const list = editableLayers(result.layers)
  expect(list.layers).toEqual([fill, other])
  expect(list.row(1)).toBe(0)
  expect(list.paint(1)).toBe(2)
  const copy = { ...fill, id: "copy", filter: ["==", ["get", "a"], "b"] } as FillLayerSpecification
  const changed = syncPresetLayers({ ...result, layers: [other, copy, fill, outline] })
  expect(validateStyleMin(changed)).toEqual([])
  expect(changed.layers.map(l => l.id)).toEqual([other.id, "copy", "mapseek-outline:copy", "area", outline.id])
  expect(syncPresetLayers({ ...result, layers: [outline, other] }).layers).toEqual([other])
})

it("updates linked layers together, including zero width, without changing detached layers", () => {
  const start = styled()
  const layers = [
    ...start.layers,
    applyPreset({ type: "circle", id: "town", source: "land", "source-layer": "use", paint: { "circle-radius": 7 } }, preset),
    applyPreset({ type: "line", id: "road", source: "land", "source-layer": "use", paint: { "line-pattern": "a" } }, preset),
  ]
  const original = syncPresetLayers({ ...start, layers })
  expect(validateStyleMin(original)).toEqual([])
  const edited = syncPresetLayers(savePreset(original, { ...preset, fillColor: "red", strokeColor: "black", strokeWidth: 0 }))
  expect(edited.layers).toHaveLength(4)
  expect(edited.layers[2].paint).toMatchObject({ "circle-color": "red", "circle-radius": 7, "circle-stroke-width": 0, "circle-stroke-color": "black" })
  expect(edited.layers[3].paint).toMatchObject({ "line-color": "black", "line-width": 0 })
  expect(validateStyleMin(edited)).toEqual([])
  const [fill, outline, other, point, road] = original.layers
  const unlinked = syncPresetLayers({ ...original, layers: [
    { ...fill, paint: { "fill-color": "red" } } as FillLayerSpecification, outline, other, detachPreset(point), road,
  ] })
  expect(unlinked.layers.map(presetId)).toEqual([undefined, undefined, undefined, undefined, preset.id])
  expect(fillStroke(unlinked.layers[0])?.strokeWidth).toBe(2.5)
  const removed = syncPresetLayers(removePreset(original, preset.id))
  expect(removed.metadata).toEqual({ custom: true })
  expect(removed.layers.map(l => l.paint)).toEqual(original.layers.map(l => l.paint))
  const native = syncPresetLayers({ ...removed, layers: [setFillStroke(fill as FillLayerSpecification), outline] })
  expect(native.layers).toHaveLength(1)
  expect(fillStroke(native.layers[0])).toBeUndefined()
})

it("validates typed entries and preserves their geometry when saving and importing a mixed library", () => {
  const line = { name: "Creek", type: "line" as const, strokeColor: "blue", strokeWidth: 2 }
  const fill = { ...preset, type: "fill" as const }
  const items = { name: "Water", presets: [line, fill] }
  const result = addStyleLibrary(map, items)
  const saved = readPresets(result.metadata)
  expect(parseStyleLibrary({ ...items, presets: saved })).toEqual(parseStyleLibrary(items))
  expect(saved[0]).not.toHaveProperty("fillColor")
  expect(addStyleLibrary(result, items)).toBe(result)
  expect(applyPreset(area, saved[0])).toBe(area)
  const road = { id: "road", type: "line" as const, source: "land", "source-layer": "use" }
  expect(applyPreset(road, fill)).toBe(road)
  const circle = { ...road, type: "circle" as const }
  expect(applyPreset(circle, saved[0])).toBe(circle)
  expect(applyPreset(circle, fill)).toBe(circle)
  for (const type of ["fill", "unknown", 1, null]) {
    expect(parseStyleLibrary({ ...items, presets: [{ ...line, type }] })).toBeNull()
  }
})

it("keeps existing links on older maps until the user assigns a type, then preserves the other layers' paint", () => {
  const original = styled()
  const road = applyPreset({ id: "road", type: "line", source: "land", "source-layer": "use" }, preset)
  const before = syncPresetLayers({ ...original, layers: [...original.layers, road] })
  expect(presetId(before.layers[3])).toBe(preset.id)
  const after = syncPresetLayers(savePreset(before, { ...preset, type: "fill", strokeWidth: 5 }))
  expect(presetId(after.layers[3])).toBeUndefined()
  expect(after.layers[3].paint).toEqual(road.paint)
  expect(after.layers[1].paint).toMatchObject({ "line-width": 5 })
  const converted = syncPresetLayers(savePreset(before, {
    id: preset.id, type: "line", name: preset.name, strokeColor: "orange", strokeWidth: 2,
  }))
  expect(presetId(converted.layers[0])).toBeUndefined()
  expect(converted.layers[1]).toEqual(before.layers[1])
  expect(converted.layers[3].paint).toMatchObject({ "line-color": "orange" })
  expect(validateStyleMin(converted)).toEqual([])
})

const pointStyle = {
  type: "point", name: "Station", id: "pt", radius: 8, offsetX: -2, offsetY: 4, fillColor: "#FFE8C4", fillOpacity: 0.6, blur: 0.1,
  strokeColor: "#B56414", strokeWidth: 2, strokeOpacity: 0.9,
} as const
const labelStyle = {
  type: "text" as const, id: "label", name: "District", textColor: "#374467", textSize: 17, textOpacity: 0.8,
  textFont: ["City Sans", "Arial"], haloColor: "#fff", haloWidth: 2, haloBlur: 1,
  letterSpacing: 0.1, lineHeight: 1.4, textRotate: 5,
}
const road = { id: "road", type: "line" as const, source: "land", "source-layer": "use" }
const lineStyle = { type: "line" as const, id: "route", name: "Route", strokeColor: "blue", strokeWidth: 3 }
const circle = { ...road, id: "station", type: "circle" as const }
const label = {
  ...road, id: "district", type: "symbol" as const, layout: { "text-field": "{name}", "icon-image": "city", "icon-size": 1.4 },
}

it("round trips four kinds in one portable library and rejects invalid fields and conflicting effects", () => {
  const items = [
    pointStyle, { ...lineStyle, lineStyle: "custom", dashArray: [5, 2, 1, 2] },
    { ...preset, type: "fill", fillOpacity: 0.5, lineStyle: "double", gapWidth: 4 }, labelStyle,
  ]
  const input = { name: "All types", presets: items }
  const imported = addStyleLibrary(map, input)
  const entries = readPresets(imported.metadata)
  expect(entries.map(p => p.type)).toEqual(["point", "line", "fill", "text"])
  const result = parseStyleLibrary({ name: input.name, presets: entries })
  expect(result).toEqual(parseStyleLibrary(input))
  expect(result?.presets.some(p => "id" in p || "library" in p)).toBe(false)
  if (result?.presets[3].type === "text") expect(result.presets[3].textFont).not.toBe(labelStyle.textFont)
  for (const invalid of [
    { ...pointStyle, radius: 0 }, { ...pointStyle, strokeOpacity: 1.1 }, { ...labelStyle, textSize: -1 },
    { ...labelStyle, textFont: [""] }, { ...labelStyle, textOpacity: -1 }, { ...preset, fillPattern: " " },
    { ...lineStyle, lineStyle: "invalid" }, { ...lineStyle, lineJoin: "invalid" }, { ...lineStyle, arrowSpacing: -1 },
    { ...lineStyle, lineStyle: "dot", gradientColor: "red" }, { ...lineStyle, centerColor: "red" },
    ...[[1], [1, -2], [0, 0], [2, Infinity], []].map(dashArray => ({ ...lineStyle, lineStyle: "custom", dashArray })),
  ]) expect(parseStyleLibrary({ name: "Invalid", presets: [invalid] })).toBeNull()
})

it("applies point and text style without overwriting a label field, icon, or unrelated layout", () => {
  const doc = savePreset(savePreset(map, pointStyle), labelStyle)
  const point = applyPreset(circle, pointStyle)
  const town = applyPreset(label, labelStyle)
  expect(point.paint).toMatchObject({ "circle-radius": 8, "circle-blur": 0.1, "circle-opacity": 0.6, "circle-stroke-opacity": 0.9 })
  expect(point.paint).toHaveProperty("circle-translate", [-2, 4])
  expect(town.layout).toMatchObject({ ...label.layout, "text-size": 17, "text-font": labelStyle.textFont, "text-rotate": 5 })
  expect(town.paint).toMatchObject({ "text-halo-width": 2, "text-opacity": 0.8 })
  const icon = { ...label, layout: { "icon-image": "city" } }
  expect(applyPreset(icon, labelStyle)).toBe(icon)
  expect(applyPreset(label, pointStyle)).toBe(label)
  const result = syncPresetLayers({ ...doc, layers: [point, town] })
  expect(validateStyleMin(result)).toEqual([])
  expect(result.layers.map(presetId)).toEqual(["pt", "label"])
  const changed = syncPresetLayers({ ...result, layers: [
    { ...point, type: "circle", source: "land", paint: { "circle-radius": 7 } },
    { ...label, layout: town.layout as typeof label.layout, paint: { "text-color": "red" } },
  ] })
  expect(changed.layers.map(presetId)).toEqual([undefined, undefined])
  expect(syncPresetLayers(savePreset(result, { ...labelStyle, textSize: 20 })).layers[1].layout).toMatchObject({ "text-size": 20 })
})

it("keeps previously assigned circle appearances and links on load without suggesting area styles for new points", () => {
  const areaPreset = { ...preset, type: "fill" as const }
  const previous = applyPreset(circle, preset)
  const doc = savePreset({ ...map, layers: [previous] }, areaPreset)
  expect(syncPresetLayers(doc).layers[0]).toBe(previous)
  expect(applyPreset(circle, areaPreset)).toBe(circle)
})

it("maps visual line choices and polygon outlines to native line properties, including independent opacity", () => {
  for (const lineStyleName of ["solid", "short-dash", "long-dash", "dot", "dash-dot", "double", "custom"] as const) {
    const props = {
      lineStyle: lineStyleName, strokeOpacity: 0.75, offset: 2, blur: 0.5, lineJoin: "bevel" as const,
      lineCap: "square" as const, widthAtZoom18: 7,
      ...(lineStyleName === "custom" && { dashArray: [1, 1, 2, 2] }),
    }
    const route = { ...lineStyle, ...props }
    const boundary = { ...preset, type: "fill" as const, ...props, strokeWidth: 3, fillOpacity: 0.2 }
    const result = syncPresetLayers({
      ...savePreset(savePreset(map, route), boundary),
      layers: [applyPreset({ ...road, paint: { "line-dasharray": [2, 3], "line-gap-width": 2 } }, route), applyPreset(area, boundary)],
    })
    expect(validateStyleMin(result)).toEqual([])
    expect(result.layers[1].paint).toMatchObject({ "fill-opacity": 0.2 })
    expect(result.layers[2].paint).toMatchObject({
      "line-opacity": 0.75, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3, 18, 7],
      "line-blur": 0.5, "line-offset": 2,
    })
    for (const i of [0, 2]) {
      expect(result.layers[i].layout).toMatchObject({ "line-join": "bevel", "line-cap": ["dot", "dash-dot"].includes(lineStyleName) ? "round" : "square" })
      if (lineStyleName === "double") expect(result.layers[i].paint).toHaveProperty("line-gap-width", 3)
      if (lineStyleName === "solid" || lineStyleName === "double") expect(result.layers[i].paint).not.toHaveProperty("line-dasharray")
      else expect(result.layers[i].paint).toHaveProperty("line-dasharray")
    }
    expect(syncPresetLayers(result)).toBe(result)
  }
})

it("preserves composite road details on move and detach, and removes them with the owner", () => {
  const route = { ...lineStyle, lineStyle: "double" as const, gapWidth: 6, centerColor: "white", arrowSpacing: 110 }
  const owner = applyPreset({ ...road, layout: { visibility: "none" }, minzoom: 5, filter: ["==", "kind", "trail"] }, route)
  const doc = syncPresetLayers({ ...savePreset(map, route), layers: [owner, area] })
  expect(validateStyleMin(doc)).toEqual([])
  expect(doc.layers[1].paint).toMatchObject({ "line-color": "white", "line-width": 6 })
  expect(doc.layers[2]).toMatchObject({ type: "symbol", layout: { visibility: "none", "symbol-spacing": 110 }, minzoom: 5, filter: ["==", "kind", "trail"] })
  expect(editableLayers(doc.layers).row(2)).toBe(0)
  const moved = syncPresetLayers({ ...doc, layers: [area, owner] })
  expect(moved.layers.slice(2)).toEqual(doc.layers.slice(1, 3))
  expect(syncPresetLayers(removePreset(doc, route.id)).layers.slice(1)).toEqual(doc.layers.slice(1))
  expect(syncPresetLayers({ ...doc, layers: doc.layers.slice(1) }).layers).toEqual([area])
  const plain = syncPresetLayers(savePreset(doc, { ...lineStyle, lineStyle: "solid" }))
  expect(plain.layers).toHaveLength(2)
})

it("renders sprite fills with independent outlines and gradient line presets on GeoJSON", () => {
  const patterned = { ...preset, type: "fill" as const, fillPattern: "hatch", lineStyle: "short-dash" as const }
  const source = { type: "geojson" as const, lineMetrics: true, data: { type: "FeatureCollection" as const, features: [] } }
  const gradient = { ...lineStyle, gradientColor: "red", lineStyle: "solid" as const }
  const doc = syncPresetLayers({ ...savePreset(savePreset(map, patterned), gradient), sources: { ...map.sources, source },
    layers: [applyPreset(area, patterned), applyPreset({ type: "line", source: "source", id: "geo" }, gradient)] })
  expect(validateStyleMin(doc)).toEqual([])
  expect(doc.layers[0].paint).toMatchObject({ "fill-pattern": "hatch" })
  expect(doc.layers[1].paint).toMatchObject({ "line-dasharray": [2, 2] })
  expect(doc.layers[2].paint).toHaveProperty("line-gradient")
  expect(doc.layers.map(presetId)).toEqual([preset.id, undefined, gradient.id])
})

it("keeps local edits equivalent to full synchronization for arrows, borders and ID collisions", () => {
  const route = { ...lineStyle, lineStyle: "double" as const, gapWidth: 6, centerColor: "white", arrowSpacing: 110 }
  const owner = applyPreset(road, route)
  const doc = syncPresetLayers({ ...savePreset(styled(), route), layers: [owner, ...styled().layers] })
  const counts = sourceLayerCounts(editableLayers(doc.layers).layers)
  expect([...counts]).toEqual([["land", 2]])
  expect(doc.layers[4].id).toBe("mapseek-outline:area-2")
  for (const [index, layer] of [
    [0, { ...owner, minzoom: 7 }], [0, road], [0, { ...owner, id: "renamed" }],
    [3, { ...doc.layers[3], minzoom: 3 }], [3, area],
  ] as const) {
    const layers = doc.layers.slice()
    layers[index] = layer
    const next = { ...doc, layers }
    const result = syncEditedLayer(doc, next, index)
    expect(result).toEqual(syncPresetLayers(next))
    expect(validateStyleMin(result)).toEqual([])
  }
  const layers = doc.layers.slice()
  layers[0] = { ...owner, minzoom: 8 }
  layers[3] = { ...layers[3], maxzoom: 10 }
  expect(syncEditedLayer(doc, { ...doc, layers }, 0)).toEqual(syncPresetLayers({ ...doc, layers }))
})
