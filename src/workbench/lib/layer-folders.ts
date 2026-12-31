import type { LayerSpecification as Layer } from "maplibre-gl"
import { isLayerHidden, toggleVisibility } from "./layer-visibility"

export const folderKey = "mapseek:layer-folders"
export type Folder = { name: string; ids: string[]; position: number; icon?: string; restore?: string[] }
export type Entry = { name?: string; layers: Layer[]; icon?: string; restore?: string[] }

// Every allocated name can itself be a base, including literal names like "Road (2)".
function folderNamer() {
  const nextSuffix = new Map<string, number>()
  return (base: string) => {
    let suffix = nextSuffix.get(base)
    let name = base
    if (suffix !== undefined) {
      do {
        name = base + " (" + suffix++ + ")"
      } while (nextSuffix.has(name))
      nextSuffix.set(base, suffix)
    }
    nextSuffix.set(name, 2)
    return name
  }
}

// Resolve imported group IDs without moving layers across the paint stack.
// Non-contiguous runs need distinct names because folder actions use names as keys.
function importedFolders(metadata: unknown, layers: Layer[]): Folder[] {
  const root = metadata as Record<string, unknown> | undefined
  const folders: Folder[] = []
  const uniqueName = folderNamer()
  let previous: string | undefined
  for (const [position, layer] of layers.entries()) {
    const meta = layer.metadata as Record<string, unknown> | undefined
    const key = ["mapbox:group", "mapseek:group", "group"].find(k => typeof meta?.[k] === "string")
    const rawId = key && meta?.[key]
    const id = typeof rawId === "string" ? rawId.trim() : undefined
    if (!key || !id) {
      previous = undefined
      continue
    }
    const identity = JSON.stringify([key, id])
    if (previous === identity) {
      folders[folders.length - 1].ids.push(layer.id)
      continue
    }
    const groups = root?.[key + "s"] as Record<string, unknown> | undefined
    const group = groups?.[id]
    const label = typeof group === "string" ? group : (group as { name?: unknown } | undefined)?.name
    const base = typeof label === "string" && label.trim() ? label.trim() : id
    const name = uniqueName(base)
    folders.push({ name, position, ids: [layer.id] })
    previous = identity
  }
  return folders
}

export function readFolders(metadata: unknown, layers: Layer[] = []): Folder[] {
  const value = (metadata as Record<string, unknown> | undefined)?.[folderKey]
  if (!Array.isArray(value)) {
    const imported = importedFolders(metadata, layers)
    if (imported.length) return imported
    const uniqueName = folderNamer()
    return sourceRows(layers).reverse().flatMap(({ sourceGroup, indices }, position) => {
      if (!sourceGroup) return []
      const name = uniqueName(sourceGroup)
      return [{ name, position, ids: indices.reverse().map(i => layers[i].id) }]
    })
  }
  const names = new Set<string>()
  return value.filter(f => {
    if (!f || typeof f.name !== "string" || !f.name.trim() || names.has(f.name) ||
        !Number.isInteger(f.position) || !Array.isArray(f.ids) ||
        (f.restore !== undefined && !Array.isArray(f.restore))) return false
    names.add(f.name)
    return true
  })
}

// Compare only fields that affect grouping, type filters or search. Retain the
// latest array for the reference fast path, never feed old paint to an action.
function sameFields(layer: Layer, other: Layer) {
  return layer === other || (layer.id === other.id && layer.type === other.type &&
    layer.metadata === other.metadata &&
    ("source" in layer ? layer.source : undefined) === ("source" in other ? other.source : undefined) &&
    ("source-layer" in layer ? layer["source-layer"] : undefined) ===
      ("source-layer" in other ? other["source-layer"] : undefined))
}

function folderIndex(metadata: unknown, layers: Layer[]) {
  const folders = readFolders(metadata, layers)
  const byId = new Map<string, string>()
  for (const folder of folders) {
    for (const id of folder.ids) if (!byId.has(id)) byId.set(id, folder.name)
  }
  return { folders, names: folders.map(folder => folder.name), byId }
}

export function createEditorFolderSelector() {
  let previous: Layer[] = []
  let root: unknown
  let cache: ReturnType<typeof folderIndex> | undefined
  return (metadata: unknown, layers: Layer[]) => {
    if (!cache || root !== metadata || (layers !== previous &&
      (layers.length !== previous.length || !layers.every((layer, i) => sameFields(layer, previous[i]))))) {
      cache = folderIndex(metadata, layers)
      root = metadata
    }
    previous = layers
    return cache
  }
}

function listStructure(layers: Layer[], folders: Folder[]) {
  const index = new Map(layers.map((layer, i) => [layer, i]))
  const rows = layerStack(layers, folders).map(({ name, icon, layers: members }, position) => ({
    name, icon, position, indices: members.map(layer => index.get(layer)).filter(i => i !== undefined).reverse(),
  })).reverse()
  const fields = layers.map(layer => ({
    id: layer.id, type: layer.type, metadata: layer.metadata,
    source: "source" in layer ? layer.source : "",
    sourceLayer: "source-layer" in layer ? layer["source-layer"] ?? "" : "",
  }))
  return { rows, fields, layerTypes: [...new Set(fields.map(field => field.type))] }
}

export function createLayerListSelector() {
  const select = createEditorFolderSelector()
  let previous: Folder[] | undefined
  let structure: ReturnType<typeof listStructure> | undefined
  return (metadata: unknown, layers: Layer[]) => {
    const index = select(metadata, layers)
    if (!structure || previous !== index.folders) {
      structure = listStructure(layers, index.folders)
      previous = index.folders
    }
    return { ...index, ...structure }
  }
}

// Anchor each folder at its topmost member, even when other layers are interleaved.
export function layerStack(layers: Layer[], folders: Folder[]): Entry[] {
  const membership = new Map<string, Folder>()
  for (const folder of folders) for (const id of folder.ids) membership.set(id, folder)
  const groups = new Map<Folder, Entry>()
  const stack: Entry[] = []
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]
    const folder = membership.get(layer.id)
    if (!folder) stack.push({ layers: [layer] })
    else {
      let entry = groups.get(folder)
      if (!entry) {
        entry = { name: folder.name, icon: folder.icon, layers: [], restore: folder.restore }
        groups.set(folder, entry)
        stack.push(entry)
      }
      entry.layers.push(layer)
    }
  }
  stack.reverse()
  for (const entry of groups.values()) entry.layers.reverse()
  for (const f of folders) {
    if (!groups.has(f)) stack.splice(Math.max(0, f.position), 0, { name: f.name, icon: f.icon, layers: [] })
  }
  for (const entry of stack) {
    if (!entry.restore?.length || entry.layers.some(l => !hidden(l))) entry.restore = undefined
  }
  return stack
}

// With an existing paint stack, only relocate explicitly moved members.
export function serializeStack(stack: Entry[], original?: Layer[], moved?: Entry) {
  const folders: Folder[] = []
  stack.forEach(({ name, layers, icon, restore }, position) => {
    if (!name) return
    const ids = layers.map(l => l.id)
    const members = restore?.length ? new Set(ids) : undefined
    const saved = members && restore?.filter(id => members.has(id))
    folders.push({ name, ids, position, ...(typeof icon === "string" && icon ? { icon } : {}), ...(saved?.length ? { restore: saved } : {}) })
  })
  const layers = stack.flatMap(entry => entry.layers)
  if (!original) return { layers, folders }
  const byId = new Map(layers.map(layer => [layer.id, layer]))
  const moving = new Set(moved?.layers.map(l => l.id))
  const ordered = original.filter(l => !moving.has(l.id)).map(l => byId.get(l.id) ?? l)
  if (moved?.layers.length) {
    const previous = stack.slice(0, stack.indexOf(moved)).flatMap(e => e.layers).at(-1)
    const index = previous ? ordered.indexOf(previous) + 1 : 0
    ordered.splice(index, 0, ...moved.layers)
  }
  return { layers: ordered, folders }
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

// Derive initial folders from the source without modifying the style.
export function sourceRows(layers: Layer[]) {
  type Row = { position: number; indices: number[]; sourceGroup?: string; name?: string }
  const rows: Row[] = []
  const groups = new Map<string, Row>()
  const sources = new Map<string, Set<string>>()
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]
    const label = "source-layer" in layer ? layer["source-layer"] : undefined
    if (!label || !("source" in layer) || typeof layer.source !== "string") {
      rows.push({ position: i, indices: [i] })
      continue
    }
    const key = JSON.stringify([layer.source, label])
    const row = groups.get(key)
    if (row) row.indices.push(i)
    else {
      const next = { position: i, indices: [i], sourceGroup: label }
      groups.set(key, next)
      rows.push(next)
      if (!sources.has(label)) sources.set(label, new Set())
      sources.get(label)?.add(layer.source)
    }
  }
  for (const row of rows) {
    const label = row.sourceGroup
    if (label && (sources.get(label)?.size ?? 0) > 1) {
      const layer = layers[row.position]
      if ("source" in layer) row.sourceGroup = layer.source + " / " + label
    }
  }
  return rows
}

export function fileIntoFolder(layers: Layer[], folders: Folder[], index: number, name?: string) {
  const stack = layerStack(layers, folders)
  const target = name ? stack.find(e => e.name === name) : undefined
  const layer = layers[index]
  const previous = target?.layers.at(-1)
  const standalone = moveInto(stack, layer, target)
  if (standalone) return serializeStack(stack, layers, standalone)
  if (!previous && target) return serializeStack(stack, layers, target)
  // Only the filed layer moves. Other source groups can be interleaved.
  const result = serializeStack(stack, layers)
  if (previous) {
    const [moved] = result.layers.splice(index, 1)
    result.layers.splice(result.layers.indexOf(previous) + 1, 0, moved)
  }
  return result
}

function dropBeside(stack: Entry[], layers: Layer[], layer: Layer, target: Entry, above: boolean) {
  const item = moveInto(stack, layer)
  if (!item) return
  stack.splice(stack.indexOf(item), 1)
  stack.splice(stack.indexOf(target) + Number(above), 0, item)
  return serializeStack(stack, layers, item)
}

export function dropBesideFolder(layers: Layer[], folders: Folder[], index: number, position: number, above: boolean) {
  const stack = layerStack(layers, folders)
  const target = stack[position]
  if (!target?.name || !layers[index]) return
  return dropBeside(stack, layers, layers[index], target, above)
}

// The UI lists topmost layers first, opposite to the style's paint order.
export function dropLayer(layers: Layer[], folders: Folder[], index: number, overIndex: number, above: boolean) {
  const layer = layers[index]
  const over = layers[overIndex]
  if (!layer || !over || layer === over) return
  const stack = layerStack(layers, folders)
  const target = stack.find(e => e.layers.includes(over))
  if (!target) return
  if (!target.name) {
    return dropBeside(stack, layers, layer, target, above)
  }
  const current = target.layers.indexOf(layer)
  let insert = target.layers.indexOf(over) + Number(above)
  if (current !== -1 && current < insert) insert--
  if (current === insert) return
  moveInto(stack, layer, target, insert)
  const result = serializeStack(stack, layers)
  if (current !== -1) {
    // Keep interleaved groups in their original paint slots when sorting within a folder.
    const members = new Set(target.layers.map(item => item.id))
    let cursor = 0
    result.layers = result.layers.map(item => members.has(item.id) ? target.layers[cursor++] : item)
    return result
  }
  const [moved] = result.layers.splice(index, 1)
  result.layers.splice(result.layers.indexOf(over) + Number(above), 0, moved)
  return result
}
