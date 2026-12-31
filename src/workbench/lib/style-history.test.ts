import { expect, it } from "vitest"
import type { StyleSpecificationWithId as Style } from "./definitions"
import { StyleHistory } from "./style-history"

function document(): Style {
  return {
    version: 8, id: "map", sources: {},
    layers: Array.from({ length: 2000 }, (_, i) => ({ type: "background", id: String(i) })),
  }
}

it("replays sparse edits across checkpoints and bulk replacements without limiting undo depth", () => {
  const history = new StyleHistory()
  const initial = document()
  history.addRevision(initial)
  let style = initial
  for (let i = 1; i <= 1000; i++) {
    const layers = style.layers.slice()
    layers[i] = { ...layers[i], metadata: { step: i } }
    if (i === 400) layers.reverse()
    style = { ...style, layers, name: String(i) }
    history.addRevision(style)
  }
  expect(history.entries.filter(e => "snapshot" in e.frame).length).toBeLessThan(35)
  expect(history.at(399)?.layers[399].metadata).toEqual({ step: 399 })
  expect(history.at(401)?.layers[1600].metadata).toEqual({ step: 399 })
  expect(history.current).toBe(style)
  for (let i = 0; i < 1000; i++) history.undo()
  expect(history.undo()).toBe(initial)
  for (let i = 0; i < 1000; i++) history.redo()
  expect(history.redo()).toEqual(style)
})

it("keeps validation, outline counts, timestamps and edit associations on the correct branch", () => {
  const history = new StyleHistory()
  const style = document()
  history.addRevision(style)
  const layers = style.layers.slice()
  layers[0] = { id: "mapseek-outline:a", type: "line", source: "a", metadata: { "mapseek:outline-for": "a" } }
  history.addRevision({ ...style, name: "outline", layers }, true)
  history.target = { revisionId: "invalid" }
  const time = history.entries[1].createdAt
  history.addRevision({ ...style, layers: layers.slice(2) })
  expect(history.entries[2].layerCount).toBe(1998)
  expect(history.undo()?.name).toBe("outline")
  expect(history.target?.revisionId).toBe("invalid")
  expect(history.entries[1]).toMatchObject({ invalid: true, layerCount: 1999, createdAt: time })
  history.addRevision({ ...style, zoom: 5 })
  expect(history.target).toBeUndefined()
  expect(history.entries[2].layerCount).toBe(2000)
  expect(history.redo()?.zoom).toBe(5)
  history.addRevision({ ...style, id: "other" })
  expect(history.length).toBe(1)
  expect(history.undo()?.id).toBe("other")
  expect(history.at(1)).toBeUndefined()
})
