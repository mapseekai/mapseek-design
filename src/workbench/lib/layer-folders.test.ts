import { assert, expect, it } from "vitest"
import { createLayerListSelector, createEditorFolderSelector, dropBesideFolder, dropLayer, fileIntoFolder, readFolders, sourceRows, layerStack, moveInto, serializeStack, toggleFolder } from "./layer-folders"

const layers = ["base", "roads", "labels"].map(id => ({ id, type: "background" as const }))
const folders = [{ name: "交通", ids: ["roads", "labels"], position: 1 }]

it("preserves empty folders and paint order across saves and moves", () => {
  const stack = layerStack(layers, [...folders, { name: "新建", ids: [], position: 2 }])
  moveInto(stack, layers[0], stack[2])
  expect(serializeStack(stack).layers.map(l => l.id)).toEqual(["roads", "labels", "base"])
  moveInto(stack, layers[0])
  const saved = serializeStack(stack)
  expect(layerStack(saved.layers, saved.folders)).toEqual(stack)
  expect(saved.folders[1].ids).toEqual([])
})

it("keeps members contiguous and ordered during drag sorting", () => {
  const first = dropLayer(layers, folders, 0, 1, true)
  assert.isDefined(first)
  expect(first.folders[0].ids).toEqual(["roads", "base", "labels"])
  const next = dropLayer(first.layers, first.folders, 2, 0, false)
  expect(next?.folders[0].ids).toEqual(["labels", "roads", "base"])
})

it("restores only previously visible layers, including layers moved out while hidden", () => {
  const stack = layerStack(layers, folders)
  stack[1].layers[0] = { ...layers[1], layout: { visibility: "none" } }
  stack[1] = toggleFolder(stack[1])
  expect(stack[1].layers.map(l => l.layout?.visibility)).toEqual(["none", "none"])
  const saved = serializeStack(stack)
  const reopened = layerStack(saved.layers, saved.folders)
  expect(toggleFolder(reopened[1]).layers.map(l => l.layout?.visibility)).toEqual(["none", "visible"])
  moveInto(reopened, reopened[1].layers[1])
  expect(reopened[2].layers[0].layout?.visibility).toBe("visible")
})

it("groups by actual source-layer across unrelated IDs without changing paint order", () => {
  const roads = ["lift2", "label", "bridge"].map((id, i) => ({
    type: "line" as const, id, source: "tiles", "source-layer": i === 1 ? "place" : "transportation",
  }))
  expect(sourceRows(roads)).toMatchObject([
    { sourceGroup: "transportation", indices: [2, 0] },
    { sourceGroup: "place", indices: [1] },
  ])
  expect(roads.map(l => l.id)).toEqual(["lift2", "label", "bridge"])
  expect(sourceRows([...roads, { ...roads[0], source: "other" }])).toHaveLength(3)
})

it("resolves explicit group metadata and respects dissolved folders", () => {
  const meta = { "mapbox:groups": { a: { name: "交通" } } }
  const grouped = layers.map(layer => ({ ...layer, metadata: { "mapbox:group": "a" } }))
  expect(readFolders(meta, grouped)).toEqual([{ name: "交通", ids: ["base", "roads", "labels"], position: 0 }])
  expect(readFolders({ ...meta, "mapseek:layer-folders": [] }, grouped)).toEqual([])
})

it("keeps paint order on rename and visibility changes and moves only the dragged group", () => {
  const style = ["a", "b", "c", "d"].map((id, i) => ({
    id, type: "line" as const, source: "tiles", "source-layer": i % 2 ? "place" : "road",
    ...(id === "b" ? { layout: { visibility: "none" as const } } : {}),
  }))
  const stack = layerStack(style, readFolders({}, style))
  expect(stack.map(e => e.name)).toEqual(["road", "place"])
  stack[1] = toggleFolder({ ...stack[1], name: "地名" })
  const saved = serializeStack(stack, style)
  expect(saved.layers.map(l => l.id)).toEqual(["a", "b", "c", "d"])
  const reopened = layerStack(saved.layers, readFolders({ "mapseek:layer-folders": saved.folders }, saved.layers))
  expect(reopened[1].name).toBe("地名")
  const shown = toggleFolder(reopened[1])
  expect(shown.layers.map(l => l.layout?.visibility)).toEqual(["none", "visible"])
  const sorted = serializeStack([shown, reopened[0]], saved.layers, shown)
  expect(sorted.layers.map(l => l.id)).toEqual(["b", "d", "a", "c"])
  expect(layerStack(sorted.layers, sorted.folders).map(e => e.name)).toEqual(["地名", "road"])
})

it("files a layer without flattening unrelated interleaved groups", () => {
  const style = ["a", "b", "c", "d", "e"].map(id => ({ id, type: "background" as const }))
  const groups = [
    { name: "first", ids: ["a", "c"], position: 0 },
    { name: "second", ids: ["b", "d"], position: 1 },
  ]
  const result = fileIntoFolder(style, groups, 4, "first")
  expect(result.layers.map(l => l.id)).toEqual(["a", "b", "c", "e", "d"])
  expect(result.folders[0].ids).toEqual(["a", "c", "e"])
})

it("preserves GIS icons through reordering, moving out, empty groups and reload", () => {
  const groups = [{ ...folders[0], icon: "road" }, { name: "水系", ids: [], position: 2, icon: "water" }]
  const sorted = dropLayer(layers, groups, 1, 2, true)
  assert.isDefined(sorted)
  expect(sorted.layers.map(l => l.id)).toEqual(["base", "labels", "roads"])
  expect(sorted.folders[0]).toMatchObject({ icon: "road", ids: ["labels", "roads"] })
  const outside = fileIntoFolder(sorted.layers, sorted.folders, 2)
  const decoded = layerStack(outside.layers, readFolders({ "mapseek:layer-folders": outside.folders }, outside.layers))
  expect(decoded.map(entry => entry.icon)).toEqual([undefined, "road", undefined, "water"])
  expect(decoded[2].layers[0].id).toBe("roads")
})

it("drops into another folder above or below a member without reordering unrelated layers", () => {
  const inputs = ["a", "b", "c", "d", "e"].map(id => ({ id, type: "background" as const }))
  const groups = [
    { name: "A", ids: ["a", "c"], position: 0 },
    { name: "B", ids: ["b", "d", "e"], position: 1 },
  ]
  for (const above of [true, false]) {
    const result = dropLayer(inputs, groups, 4, 2, above)
    assert.isDefined(result)
    expect(result.layers.map(l => l.id)).toEqual(above ? ["a","b","c","e","d"] : ["a","b","e","c","d"])
    expect(result.folders[0].ids).toEqual(above ? ["a","c","e"] : ["a","e","c"])
    expect(result.folders[1].ids).toEqual(["b","d"])
  }
})

it("keeps interleaved folders in place during a sort within one folder", () => {
  const inputs = ["a", "b", "c", "d", "e"].map(id => ({ id, type: "background" as const }))
  const groups = [
    { name: "A", ids: ["a", "c", "e"], position: 1 },
    { name: "B", ids: ["b", "d"], position: 0 },
  ]
  const result = dropLayer(inputs, groups, 4, 0, false)
  assert.isDefined(result)
  expect(result.layers.map(l => l.id)).toEqual(["e", "b", "a", "d", "c"])
  expect(layerStack(result.layers, result.folders).map(e => e.name)).toEqual(["B", "A"])
})

it.each([true, false])("unfiles a layer on the indicated folder edge (above=%s)", above => {
  const result = dropBesideFolder(layers, folders, 1, 1, above)
  expect(result?.folders[0].ids).toEqual(["labels"])
  expect(result?.layers.map(l => l.id)).toEqual(above ? ["base", "labels", "roads"] : ["base", "roads", "labels"])
})

it("keeps alternating groups unique alongside literal suffixes", () => {
  const grouped = ["A", "A (2)", "A", "B", "A", "B", "A (2)"].map((group, i) => ({
    type: "background" as const, id: String(i), metadata: { group },
  }))
  expect(readFolders({}, grouped).map(f => f.name)).toEqual([
    "A", "A (2)", "A (3)", "B", "A (4)", "B (2)", "A (2) (2)",
  ])
})

it("disambiguates source groups that collide with a qualified source label", () => {
  const grouped = ["x", "y", "z", "z"].map((source, i) => ({
    type: "line" as const, source, id: String(i), "source-layer": ["a", "a", "x / a (2)", "x / a"][i],
  }))
  expect(readFolders({}, grouped).map(f => f.name)).toEqual(["x / a", "y / a", "x / a (2)", "x / a (3)"])
})

it("reuses editor folders across previews and updates on edits and undo", () => {
  const select = createEditorFolderSelector()
  const metadata = {}
  const grouped = layers.map(layer => ({ ...layer, metadata: { group: "A" } }))
  const first = select(metadata, grouped)
  expect(select(metadata, grouped)).toBe(first)
  expect(select(metadata, layers).names).toEqual([])
  expect(select(metadata, grouped).byId.get("base")).toBe("A")
  expect(select({ "mapseek:layer-folders": folders }, grouped).byId.get("roads")).toBe("交通")
  expect(select(metadata, grouped).names).toEqual(["A"])
})

it("preserves restore order when moving between hidden folders and reopening", () => {
  const inputs = ["a", "b", "c", "d"].map(id => ({ id, type: "background" as const }))
  const stack = [
    toggleFolder({ name: "A", layers: inputs.slice(0, 3) }),
    toggleFolder({ name: "B", layers: inputs.slice(3) }),
  ]
  stack[0].layers.reverse()
  moveInto(stack, stack[0].layers[1], stack[1], 0)
  const saved = serializeStack(stack)
  expect(saved.folders.map(f => f.restore)).toEqual([["a", "c"], ["d", "b"]])
  const reopened = layerStack(saved.layers, saved.folders)
  expect(reopened.map(toggleFolder).flatMap(e => e.layers.map(l => l.layout?.visibility))).toEqual(Array(4).fill("visible"))
})

it("reuses the folder and search indices on paint and visibility edits only", () => {
  const select = createLayerListSelector()
  const a = { id: "a", type: "line" as const, source: "tiles", "source-layer": "road" }
  const b = { ...a, id: "b" }
  const first = select(undefined, [a, b])
  const next = select(undefined, [{ ...a, paint: { "line-color": "blue" } }, { ...b, layout: { visibility: "none" } }])
  expect(next.fields).toBe(first.fields)
  expect(next.rows).toBe(first.rows)
  expect(next.byId).toBe(first.byId)
  expect(select(undefined, [b, a]).rows).not.toBe(first.rows)
  expect(select(undefined, [b, { ...a, source: "other" }]).names).toEqual(["tiles / road", "other / road"])
  expect(select(undefined, [b, { ...a, "source-layer": "park" }]).fields[1].sourceLayer).toBe("park")
  expect(select(undefined, [b, { ...a, metadata: { group: "交通" } }]).names).toEqual(["交通"])
  expect(select(undefined, [b, { ...a, type: "fill" }]).layerTypes).toEqual(["line", "fill"])
})
