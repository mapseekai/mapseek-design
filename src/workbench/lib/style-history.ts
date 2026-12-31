import type { LayerSpecification as Layer } from "maplibre-gl"
import type { StyleSpecificationWithId as Style } from "./definitions"
import type { EditRevision } from "./workbench-edits"
import { isPresetOutline } from "./style-library"

type Frame = { snapshot: Style } | {
  header: Omit<Style, "layers">
  changes: [number, Layer][]
}

export interface DraftSummary {
  name?: string
  layerCount: number
  invalid: boolean
  createdAt: number
}

type Entry = DraftSummary & {
  frame: Frame
  target?: Pick<EditRevision, "revisionId" | "association">
}

// Layer arrays are immutable. Store a bounded run of sparse edits between snapshots.
// Bulk replacements and structural edits start a fresh run without replaying operations.
function capture(style: Style, previous: Style | undefined, index: number): Frame {
  const layers = style.layers
  if (!previous || layers.length < 128 || index % 32 === 0 || previous.layers.length !== layers.length) {
    return { snapshot: style }
  }
  const changes: [number, Layer][] = []
  if (layers !== previous.layers) {
    for (let i = 0; i < layers.length; i++) {
      if (layers[i] === previous.layers[i]) continue
      if (changes.length === 8) return { snapshot: style }
      changes.push([i, layers[i]])
    }
  }
  const { layers: _, ...header } = style
  return { header, changes }
}

export class StyleHistory {
  readonly entries: Entry[] = []
  currentIdx = -1
  current?: Style

  get length() { return this.entries.length }

  get target() { return this.entries[this.currentIdx]?.target }
  set target(value: Entry["target"]) {
    const entry = this.entries[this.currentIdx]
    if (entry) entry.target = value
  }

  addRevision(style: Style, invalid = false) {
    const previous = this.current?.id === style.id ? this.current : undefined
    if (!previous) this.currentIdx = -1
    this.entries.length = this.currentIdx + 1
    const frame = capture(style, previous, this.length)
    let layerCount = 0
    if ("snapshot" in frame || !previous) {
      for (const layer of style.layers) if (!isPresetOutline(layer)) layerCount++
    } else {
      layerCount = this.entries[this.currentIdx].layerCount
      for (const [i, layer] of frame.changes) {
        layerCount += Number(isPresetOutline(previous.layers[i])) - Number(isPresetOutline(layer))
      }
    }
    this.entries.push({ frame, name: style.name, layerCount, invalid, createdAt: Date.now() })
    this.currentIdx++
    this.current = style
  }

  at(index: number): Style | undefined {
    if (index === this.currentIdx) return this.current
    const frame = this.entries[index]?.frame
    if (!frame) return
    if ("snapshot" in frame) return frame.snapshot
    let start = index
    let base: Frame = frame
    while (!("snapshot" in base)) base = this.entries[--start].frame
    const layers = base.snapshot.layers.slice()
    for (let i = start + 1; i <= index; i++) {
      const delta = this.entries[i].frame
      if ("changes" in delta) for (const [position, layer] of delta.changes) layers[position] = layer
    }
    return { ...frame.header, layers }
  }

  private move(index: number) {
    const next = this.at(index)
    if (next) {
      this.currentIdx = index
      this.current = next
    }
    return this.current
  }

  undo() { return this.move(this.currentIdx - 1) }
  redo() { return this.move(this.currentIdx + 1) }
}
