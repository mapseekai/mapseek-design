import assert from "node:assert/strict"
import { setImmediate } from "node:timers/promises"
import { RevisionStore } from "../src/revisions"
import { StyleHistory } from "../src/workbench/lib/style-history"

// A fixed-length, delta-only alternative for the same workload. Without
// checkpoints a random preview needs to replay changes from the first frame.
class DeltaHistory extends StyleHistory {
  addRevision(style) {
    if (!this.current || this.current.id !== style.id) return super.addRevision(style)
    const { layers, ...header } = style
    const changes = []
    for (let i = 0; i < layers.length; i++) {
      if (layers[i] !== this.current.layers[i]) changes.push([i, layers[i]])
    }
    this.entries.push({ frame: { header, changes }, name: style.name, layerCount: layers.length,
      invalid: false, createdAt: Date.now() })
    this.currentIdx++
    this.current = style
  }
}

const stores = { base: RevisionStore, delta: DeltaHistory, after: StyleHistory }
const history = new stores[process.argv[2]]()
function open(id) {
  const layers = Array.from({ length: 2000 }, (_, i) => ({
    id: "road-" + i, type: "line", source: id, paint: { "line-width": 1 },
  }))
  history.addRevision({ id, version: 8, sources: {}, layers })
  return new WeakRef(layers[0])
}
function edit(i, count) {
  const layers = history.current.layers.slice()
  for (let j = 0; j < count; j++) {
    const k = (i * 17 + j) % layers.length
    layers[k] = { ...layers[k], paint: { "line-width": i } }
  }
  history.addRevision({ ...history.current, layers })
}
async function heap() {
  await setImmediate()
  global.gc()
  global.gc()
  return process.memoryUsage().heapUsed
}
function measure() {
  const last = history.current.layers
  let undo = 0
  let redo = 0
  for (let i = 0; i < 10; i++) {
    const start = performance.now()
    for (let j = 0; j < 50; j++) history.undo()
    const mid = performance.now()
    for (let j = 0; j < 50; j++) history.redo()
    undo += mid - start
    redo += performance.now() - mid
  }
  assert.deepEqual(history.current.layers, last)
  const arrays = new Set([history.current.layers])
  const objects = new Set()
  if (history.revisions) {
    for (const style of history.revisions) arrays.add(style.layers)
  } else {
    for (const { frame } of history.entries) {
      if (frame.snapshot) arrays.add(frame.snapshot.layers)
      else for (const [, layer] of frame.changes) objects.add(layer)
    }
  }
  for (const layers of arrays) for (const layer of layers) objects.add(layer)
  return { undoUs: undo * 1000 / 500, redoUs: redo * 1000 / 500, arrays: arrays.size, layers: objects.size }
}
const first = open("original")
const base = await heap()
const results = []
for (let i = 1; i <= 1000; i++) {
  edit(i, 1)
  if (i % 100 === 0) edit(i, 100)
  if ([100, 500, 1000].includes(i)) results.push({ i, bytes: await heap() - base, ...measure() })
}
open("next")
console.log(JSON.stringify({ variant: process.argv[2], results, switched: await heap() - base, released: !first.deref() }))
