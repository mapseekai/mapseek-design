// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { StyleStore, prepareImport } from "./stylestore"
import {
  MapNoteConflict, orphanNoteGroups, readMapNotes, writeMapNotes, mapNotesStorageKeys, type MapNote,
} from "../map-design-notes"

const sample = { version: 8 as const, sources: {}, layers: [] }
const saved = { ...sample, id: "city", name: "current" }
const note = (id: string): MapNote => ({
  id, text: id, target: { anchor: [121, 31] }, scope: "location", resolved: false,
})
const key = "mapseek-design:notes:city"
const ensure = () => {}
afterEach(() => localStorage.clear())

it("imports an older export as a copy without overwriting its saved namesake", async () => {
  const store = new StyleStore()
  store.save(saved)
  const copy = prepareImport({ ...saved, name: "older" })
  expect(copy.id).not.toBe(saved.id)
  store.save(copy)
  expect(await new StyleStore().getLatestStyle()).toEqual(copy)
  expect(JSON.parse(localStorage.getItem("mapseek-design:style:city") ?? "null")).toEqual(saved)
  expect(prepareImport(saved, saved.id).id).not.toBe(saved.id)
})

it("reloads the valid style and exposes invalid edits as recovery text until repaired", async () => {
  const store = new StyleStore()
  store.save(saved)
  const broken = { ...saved, layers: [{ id: "river", type: "line" as const, source: "missing" }] }
  store.save(broken)
  const recover = vi.fn()
  expect(await new StyleStore(sample, recover).getLatestStyle()).toEqual(saved)
  expect(recover).toHaveBeenCalledWith(JSON.stringify(broken))
  store.save(saved)
  await new StyleStore(sample, recover).getLatestStyle()
  expect(recover).toHaveBeenCalledTimes(1)
})

it("persists a pristine map with its first note and locates orphan groups without deleting them", async () => {
  const store = new StyleStore(sample)
  const map = await store.getLatestStyle()
  const keys = mapNotesStorageKeys(map.id)
  if (!keys) throw new Error("Missing storage key")
  localStorage.setItem(key, JSON.stringify([note("legacy")]))
  await writeMapNotes(keys.current, [], [note("first")], () => store.ensureNoteOwner(map))
  const reloaded = await new StyleStore(sample).getLatestStyle()
  expect(reloaded.id).toBe(map.id)
  expect(readMapNotes(keys)).toEqual([note("first")])
  expect(orphanNoteGroups(reloaded.id)).toEqual([{ id: "city", notes: [note("legacy")] }])
  expect(readMapNotes({ current: key })).toEqual([note("legacy")])
})

it("merges stale tab writes without resurrecting deleted notes", async () => {
  const first = await writeMapNotes(key, [], [note("a")], ensure)
  expect(await writeMapNotes(key, [], [note("b")], ensure)).toEqual([...first, note("b")])
  expect(await writeMapNotes(key, first, [], ensure)).toEqual([note("b")])
  expect(await writeMapNotes(key, first, [...first, note("c")], ensure)).toEqual([note("b"), note("c")])
})

it("refuses conflicting edits and deletions to the same note", async () => {
  const base = await writeMapNotes(key, [], [note("a")], ensure)
  const newer = [{ ...note("a"), text: "newer" }]
  await writeMapNotes(key, base, newer, ensure)
  await expect(writeMapNotes(key, base, [], ensure)).rejects.toThrow(MapNoteConflict)
  await expect(writeMapNotes(key, base, [{ ...note("a"), resolved: true }], ensure))
    .rejects.toThrow(MapNoteConflict)
  expect(readMapNotes({ current: key })).toEqual(newer)
})

it("can edit a newly stored layer note with omitted optional fields", async () => {
  const layer: MapNote = {
    id: "water", text: "blue", scope: "layer", resolved: false, match: undefined,
    target: {
      anchor: [121, 31], layerId: "water", sourceId: "source", properties: {},
      geometryType: "Polygon", sourceLayer: undefined, featureId: undefined,
    },
  }
  const first = await writeMapNotes(key, [], [layer], ensure)
  expect(first).toStrictEqual(readMapNotes({ current: key }))
  const edited = await writeMapNotes(key, first, [{ ...layer, text: "green" }], ensure)
  expect(edited[0].text).toBe("green")
  await expect(writeMapNotes(key, first, [{ ...layer, text: "red" }], ensure)).rejects.toThrow(MapNoteConflict)
})
