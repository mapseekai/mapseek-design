import type { LayerSpecification as Layer } from "maplibre-gl"
import { isLayerHidden, toggleVisibility } from "./layer-visibility"

export const folderKey = "mapseek:layer-folders"
export type Folder = { name: string; ids: string[]; position: number; restore?: string[] }
export type Entry = { name?: string; layers: Layer[]; restore?: string[] }

export function readFolders(metadata: unknown): Folder[] {
  const value = (metadata as Record<string, unknown> | undefined)?.[folderKey]
  if (!Array.isArray(value)) return []
  const names = new Set<string>()
  return value.filter(f => {
    if (!f || typeof f.name !== "string" || !f.name.trim() || names.has(f.name) ||
        !Number.isInteger(f.position) || !Array.isArray(f.ids) ||
        (f.restore !== undefined && !Array.isArray(f.restore))) return false
    names.add(f.name)
    return true
  })
}

// Preserve paint order even if a JSON edit has split a folder into disjoint runs.
export function layerStack(layers: Layer[], folders: Folder[]): Entry[] {
  const membership = new Map<string, Folder>()
  for (const folder of folders) for (const id of folder.ids) membership.set(id, folder)
  const seen = new Set<Folder>()
  const stack: Entry[] = []
  for (const layer of layers) {
    const folder = membership.get(layer.id)
    const last = stack.at(-1)
    if (folder && last?.name === folder.name) last.layers.push(layer)
    else if (folder && !seen.has(folder)) {
      seen.add(folder)
      stack.push({ name: folder.name, layers: [layer], restore: folder.restore })
    } else stack.push({ layers: [layer] })
  }
  for (const f of folders) {
    if (!seen.has(f)) stack.splice(Math.max(0, f.position), 0, { name: f.name, layers: [] })
  }
  for (const entry of stack) {
    if (!entry.restore?.length || entry.layers.some(l => !hidden(l))) entry.restore = undefined
  }
  return stack
}

export function serializeStack(stack: Entry[]) {
  const folders: Folder[] = []
  stack.forEach(({ name, layers, restore }, position) => {
    if (!name) return
    const ids = layers.map(l => l.id)
    const saved = restore?.filter(id => ids.includes(id))
    folders.push({ name, ids, position, ...(saved?.length ? { restore: saved } : {}) })
  })
  return { layers: stack.flatMap(entry => entry.layers), folders }
}

const hidden = (layer: Layer) => isLayerHidden(layer.layout?.visibility)
function toggle(layer: Layer): Layer {
  return { ...layer, layout: { ...layer.layout, visibility: toggleVisibility(layer.layout?.visibility) } } as Layer
}

export function toggleFolder(entry: Entry): Entry {
  const visible = entry.layers.filter(l => !hidden(l))
  const restore = visible.length ? visible.map(l => l.id) : undefined
  const ids = new Set(restore ?? entry.restore ?? entry.layers.map(l => l.id))
  return {
    ...entry,
    layers: entry.layers.map(l => ids.has(l.id) ? toggle(l) : l),
    restore,
  }
}

// Operate on a freshly decoded stack, never mutate style layers.
export function moveInto(stack: Entry[], layer: Layer, target?: Entry, index?: number) {
  const source = stack.find(e => e.layers.includes(layer))
  if (!source) return
  if (source === target) {
    if (index !== undefined) {
      source.layers.splice(source.layers.indexOf(layer), 1)
      source.layers.splice(index, 0, layer)
    }
    return
  }
  const pos = stack.indexOf(source)
  source.layers.splice(source.layers.indexOf(layer), 1)
  if (!source.name) stack.splice(pos, 1)
  if (source.restore?.includes(layer.id) && hidden(layer)) layer = toggle(layer)
  if (target) {
    if (target.restore && !hidden(layer)) {
      target.restore = [...target.restore, layer.id]
      layer = toggle(layer)
    }
    target.layers.splice(index ?? target.layers.length, 0, layer)
  } else {
    const standalone = { layers: [layer] }
    stack.splice(source.name ? pos + 1 : pos, 0, standalone)
    return standalone
  }
}

export function moveInStack(stack: Entry[], layer: Layer, over: Layer, up: boolean) {
  const target = stack.find(e => e.layers.includes(over))
  if (!target || layer === over) return
  if (target.name) {
    const within = target.layers.includes(layer)
    moveInto(stack, layer, target, target.layers.indexOf(over) + (up && !within ? 1 : 0))
  } else {
    const item = moveInto(stack, layer)
    if (!item) return
    stack.splice(stack.indexOf(item), 1)
    stack.splice(stack.indexOf(target) + Number(up), 0, item)
  }
}
