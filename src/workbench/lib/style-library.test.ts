import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { expect, it } from "vitest"
import type { FillLayerSpecification } from "maplibre-gl"
import type { StyleSpecificationWithId } from "./definitions"
import {
  addStyleLibrary, applyPreset, detachPreset, editableLayers, fillStroke, parseStyleLibrary, presetId,
  readPresets, removePreset, savePreset, setFillStroke, syncPresetLayers,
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
  expect(applyPreset(circle, fill).paint).toMatchObject({ "circle-color": fill.fillColor })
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
