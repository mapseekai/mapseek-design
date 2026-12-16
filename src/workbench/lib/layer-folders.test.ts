import { expect, it } from "vitest"
import { layerStack, moveInto, moveInStack, serializeStack, toggleFolder } from "./layer-folders"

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
  const stack = layerStack(layers, folders)
  moveInStack(stack, layers[0], layers[1], true)
  expect(serializeStack(stack).folders[0].ids).toEqual(["roads", "base", "labels"])
  moveInStack(stack, layers[2], layers[1], false)
  expect(serializeStack(stack).folders[0].ids).toEqual(["labels", "roads", "base"])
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
