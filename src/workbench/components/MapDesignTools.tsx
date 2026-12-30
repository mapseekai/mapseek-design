import { useAnnotations, useAnnotationDraft, submitNote, type WorkbenchAnnotation } from "../lib/workbench-annotations"
import { useWorkbenchStorage, type StoredRecord } from "../lib/workbench-storage"
import { useNoteMarkers } from "./useNoteMarkers"
import type { MapContext } from "../lib/store/cartography-session"
import { useCallback, useDeferredValue, useEffectEvent, useEffect, useMemo, useRef, useState } from "react"
import { DisclosureSection } from "./DisclosureSection"
import { MapToolLoading } from "./MapToolLoading"
import { MapToolPopup } from "./MapToolPopup"
import { PickedStyleFields } from "./PickedStyleFields"
import { Marker, type Map as MapLibreMap, type MapMouseEvent } from "maplibre-gl"
import {
  buildMapStyleEditPatch,
  type MapStyleEditScope,
  type MapCommentTarget,
  type MapStyleEditChangeValue,
} from "../../index"
import { StyleEditorPanelEmpty } from "../ui/blocks/style-editor-panel"
import { Alert } from "../ui/components/alert"
import { Dialog, DialogContent, DialogFooter } from "../ui/components/dialog"
import { Button } from "../ui/components/button"
import { Tag } from "../ui/components/tag"
import { Textarea } from "../ui/components/textarea"
import { Select } from "../ui/components/select"
import { Checkbox } from "../ui/components/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/components/collapsible"
import {
  Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator,
  TimelineItem, TimelineSeparator, TimelineTitle,
} from "../ui/components/timeline"
import { IconCheck, IconClock, IconEye, IconHistory, IconMessage, IconMapPin, IconFocus2 } from "@tabler/icons-react"
import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec"
import { editableLayers, isPresetOutline } from "../lib/style-library"
import type { StyleSpecificationWithId } from "../lib/definitions"
import {
  isTextNote,
  noteLabel,
  mapNotesStorageKeys,
  readMapNotes,
  MapNoteConflict,
  orphanNoteGroups,
  writeMapNotes,
  type MapNote as Note,
  type WorkbenchNotes,
} from "../lib/map-design-notes"
import {
  buildCommentTarget,
  candidateLabel,
  deduplicateFeatureCandidates,
  featureScopeAvailable,
  featureScopeStatus,
  generatedSourceIds,
  queryBox,
  type FeatureCandidate,
} from "../lib/map-design-picking"
import { useFeatureHighlight } from "../lib/map-design-highlight"

type PickDestination = {
  candidates: FeatureCandidate[]
  anchor: [number, number]
  selected?: FeatureCandidate
}

export type MapTool = "pick" | "notes" | "history"

export type MapDesignHost = {
  map: MapLibreMap | null
  tab: MapTool
  ready: boolean
  ensureNoteOwner?(document: StyleSpecificationWithId): void
  getSnapshot(): { style: StyleSpecificationWithId; revision: number }
  onPickPreview(revision: number, layer?: LayerSpecification): void
  apply(args: Record<string, unknown>): Promise<unknown>
  replace(style: StyleSpecificationWithId, expectedRevision: number, restoring?: boolean): Promise<void>
  history: StyleSpecificationWithId[]
  historyTimes?: (number | undefined)[]
  historyIndex: number
  previewIndex: number | null
  onPreview(index: number | null): void
}
export type PickContext = {
  target: MapCommentTarget
  scope: MapStyleEditScope
  match?: { property: string; value: string | number | boolean | null }
  revision: number
}
type InlineNotes = Pick<MapDesignHost, "map" | "ready" | "getSnapshot" | "apply" | "ensureNoteOwner"> & {
  tab: "notes"
  onExit: () => void
  onAdd: (note: Note) => void
}
type Props = (MapDesignHost | InlineNotes) & Partial<WorkbenchNotes> & {
  onPrompt?(context: MapContext): void
  attachedNotes?: Note[]
  onNotesChanged?(notes: Note[]): void
  onSelection?(context: PickContext | null): void
  actions?: React.ReactNode
  busy: boolean
  invalidRevisions?: WeakSet<StyleSpecificationWithId>
  canRestore?: boolean
  onError(error: string): void
}

function loadNotes(storageKey: string | null, props: Props) {
  try {
    return { key: storageKey, items: storageKey ? readMapNotes({ current: storageKey }, props) : [] }
  } catch {
    return { key: null, items: [] }
  }
}

export default function MapDesignTools(props: Props) {
  const { map, busy, tab, ready } = props
  const inline = "onAdd" in props
  const previewIndex = inline ? null : props.previewIndex
  const previewing = previewIndex !== null
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [tab])
  const [chooser, setChooser] = useState<(PickDestination & { hovered?: FeatureCandidate }) | null>(null)
  const [destination, setDestination] = useState<PickDestination | null>(null)
  const [applying, setApplying] = useState(false)
  const [hits, setHits] = useState<FeatureCandidate[]>([])
  const [hit, setHit] = useState<FeatureCandidate | null>(null)
  const formHit = useDeferredValue(hit)
  const loadingFields = tab === "pick" && hit !== null && formHit !== hit
  const [anchor, setAnchor] = useState<[number, number]>([0, 0])
  const [scope, setScope] = useState<MapStyleEditScope>("layer")
  const [property, setProperty] = useState("")
  const [changes, setChanges] = useState<Record<string, MapStyleEditChangeValue>>({})
  const [noteText, setNoteText] = useState("")
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [location, setLocation] = useState<[number, number] | null>(null)
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  const snapshot = props.getSnapshot()
  const mapUid = snapshot.style.id
  const storage = useWorkbenchStorage()
  const client = storage?.notes
  const remote = useAnnotations(tab === "notes" && !inline, props.onError)
  const draft = useAnnotationDraft(props.onError)
  const [active, setActive] = useState<Note | null>(null)
  const storageKey = client ? null : mapNotesStorageKeys(mapUid, props)?.current ?? null
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [storedNotes, setStoredNotes] = useState(() => loadNotes(storageKey, props))
  const [checked, setChecked] = useState<string[]>([])
  const notes = remote?.notes ?? storedNotes.items
  const selectedNotes = notes.filter(note => checked.includes(note.id))
  const [savingNote, setSavingNote] = useState(false)
  const layer = hit ? snapshot.style.layers.find((l) => l.id === hit.feature.layer.id) : undefined
  const target = useMemo(() => (hit ? buildCommentTarget(hit.feature, anchor) : null), [hit, anchor])
  const editing = tab === "notes" ? active ?? notes.find((n) => n.id === editingNote) : undefined
  const noteTarget = target ?? (editing && !isTextNote(editing) && editing.scope !== "location" ? editing.target : null)
  const point = noteTarget?.anchor ?? (tab === "notes" ? location : null)
  const match = useMemo(() =>
    scope === "similar" && noteTarget && property
      ? { property, value: noteTarget.properties[property] }
      : undefined, [scope, noteTarget, property])
  useEffect(() => {
    latest.current.onSelection?.(tab === "pick" && target ? { target, scope, match, revision: snapshot.revision } : null)
  }, [tab, target, scope, match, snapshot.revision])
  const scopeStatus = useMemo(
    () => hit ? featureScopeStatus(hit.feature, generatedSourceIds(snapshot.style), snapshot.style) : "unavailable",
    [hit, snapshot.style],
  )
  const stable = scopeStatus !== "unavailable"
  const available = client ? storage.isCurrent() && (inline || !!remote) : !!storageKey && storedNotes.key === storageKey
  const disabled = !ready || busy || savingNote || (tab === "notes" && !available)
  const pending = tab === "pick" && Object.keys(changes).length > 0
  const revision = snapshot.revision
  const patch = useMemo(() => {
    if (!pending || !layer || !target) return null
    try {
      return buildMapStyleEditPatch(layer, { expectedRevision: revision, target, scope, match, changes })
    } catch {
      // Partial text input and unsupported scoped expressions must never reach the renderer.
      return null
    }
  }, [pending, layer, target, revision, scope, match, changes])

  const onPickPreview = inline ? undefined : props.onPickPreview
  useEffect(() => {
    if (!onPickPreview || tab !== "pick") return
    if (!patch || !layer || disabled) {
      onPickPreview(revision)
      return
    }
    // Merge into the original layer once per frame, never into an earlier preview.
    const frame = requestAnimationFrame(() => {
      const preview = {
        ...layer,
        ...(Object.keys(patch.paint).length && { paint: { ...layer.paint, ...patch.paint } }),
        ...(Object.keys(patch.layout).length && { layout: { ...layer.layout, ...patch.layout } }),
      } as LayerSpecification
      onPickPreview(revision, preview)
    })
    return () => cancelAnimationFrame(frame)
  }, [tab, patch, layer, disabled, revision, onPickPreview])

  const openChooser = tab === "pick" && map && !disabled && !applying && !previewing ? chooser : null
  const hovered = openChooser?.hovered?.feature
  const selected = !patch && !previewing && (tab === "pick" || tab === "notes") ? hit?.feature : null
  useFeatureHighlight(map, hovered ?? selected ?? null, !!hovered)
  const previewCandidate = (candidate?: FeatureCandidate) => {
    setChooser(current => current && current.hovered !== candidate
      ? { ...current, hovered: candidate }
      : current)
  }
  if (tab !== "pick" && Object.keys(changes).length) setChanges({})
  const [previous, setPrevious] = useState({ storageKey, revision: snapshot.revision })
  if (previous.storageKey !== storageKey || previous.revision !== snapshot.revision) {
    setPrevious({ storageKey, revision: snapshot.revision })
    setChooser(null)
    setDestination(null)
    if (previous.storageKey !== storageKey) {
      setStoredNotes(loadNotes(storageKey, props))
      setNeedsRefresh(false)
      setChecked([])
      setEditingNote(null)
      setActive(null)
      setNoteText("")
    }
    if (!client || previous.storageKey !== storageKey || tab !== "notes") {
      setLocation(null)
      setHit(null)
      setHits([])
    }
    setChanges({})
  }
  useEffect(() => {
    if (storageKey && storedNotes.key !== storageKey) {
      latest.current.onError(
        "MAP_NOTES_LOAD_FAILED：批注读取失败，原数据已保留，请检查浏览器存储后重新打开地图",
      )
    }
  }, [storageKey, storedNotes.key])
  // An in-progress edit needs its original conflict base. Reload before sending notes again.
  if (needsRefresh && !editingNote && !savingNote && previous.storageKey === storageKey) {
    const next = loadNotes(storageKey, props)
    setNeedsRefresh(false)
    setStoredNotes(next)
    setChecked(ids => ids.filter(id => next.items.some(note => note.id === id)))
  }
  useEffect(() => {
    if (tab === "notes" && !inline && available) latest.current.onNotesChanged?.(notes)
  }, [tab, inline, available, notes])
  useEffect(() => {
    if (tab !== "notes" || !storageKey) return
    const refresh = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setNeedsRefresh(true)
    }
    window.addEventListener("storage", refresh)
    return () => window.removeEventListener("storage", refresh)
  }, [tab, storageKey])
  const saveNotes = useCallback(async (items: Note[]) => {
    const isCurrent = () => props.getSnapshot().style.id === mapUid &&
      (client ? storage.isCurrent() : mapNotesStorageKeys(mapUid, props)?.current === storageKey)
    setSavingNote(true)
    try {
      if (client && isCurrent()) {
        const original = notes.find(note => !items.includes(note))
        if (!original?.version) throw new Error("MAP_NOTES_SESSION_CHANGED")
        const changed = items.find(note => note.id === original.id)
        if (changed) await submitNote(storage, changed)
        else await client.write([{ id: original.id, group: "note", expectedVersion: original.version, value: null }])
        if (!isCurrent()) return false
        storage.refresh()
        setChecked(ids => ids.filter(id => items.some(note => note.id === id)))
        return items
      }
      if (!storageKey || storedNotes.key !== storageKey || !isCurrent())
        throw new Error("MAP_NOTES_SESSION_CHANGED")
      const valid = await writeMapNotes(storageKey, notes, items, () => {
        if (!isCurrent()) throw new Error("MAP_NOTES_SESSION_CHANGED")
        props.ensureNoteOwner?.(snapshot.style)
      }, props)
      if (!isCurrent()) return false
      setStoredNotes({ key: storageKey, items: valid })
      setChecked(ids => ids.filter(id => valid.some(note => note.id === id)))
      return valid
    } catch (error) {
      if (!isCurrent()) return false
      if (client) {
        props.onError("批注保存失败，请检查同步状态或重新读取最新批注。")
        return false
      }
      props.onError(error instanceof MapNoteConflict
        ? "此批注已在其他标签页修改或删除。请复制当前输入，再关闭并重新打开批注面板。"
        : "MAP_NOTES_SAVE_FAILED：批注保存失败，请检查浏览器存储空间")
      return false
    } finally {
      setSavingNote(false)
    }
  }, [storage, client, storageKey, storedNotes.key, notes, props, mapUid, snapshot.style, setStoredNotes, setSavingNote, setChecked])
  const choose = (candidate: FeatureCandidate, currentAnchor: [number, number]) => {
    setHit(candidate)
    setChanges({})
    setEditingNote(null)
    setScope(
      featureScopeAvailable(candidate.feature, generatedSourceIds(snapshot.style), snapshot.style)
        ? "feature"
        : "layer",
    )
    setProperty(Object.keys(buildCommentTarget(candidate.feature, currentAnchor).properties)[0] ?? "")
  }
  const selectDestination = (next: PickDestination) => {
    setDestination(null)
    if (panel.current && tab === "pick") panel.current.scrollTop = 0
    setLocation(next.candidates.length ? null : next.anchor)
    if (client) {
      draft.close()
      setActive(null)
      setNoteText("")
    } else if (editingNote) setNoteText("")
    setHits(next.candidates)
    setHit(null)
    setEditingNote(null)
    setAnchor(next.anchor)
    setChanges({})
    if (next.selected) choose(next.selected, next.anchor)
  }
  const requestSelection = (next: PickDestination) => {
    if (applying || destination || savingNote) return
    // Keep the current preview until a specific replacement is chosen.
    if (tab === "pick" && !next.selected && next.candidates.length > 1) {
      setChooser(next)
      return
    }
    setChooser(null)
    if (pending) {
      if (!next.candidates.length || next.selected?.key === hit?.key) return
      setDestination(next)
      return
    }
    selectDestination(next)
  }
  const chooseFromMap = useEffectEvent(requestSelection)
  useEffect(() => {
    if (!map || disabled || (tab !== "pick" && tab !== "notes")) return
    const canvas = map.getCanvas(),
      cursor = canvas.style.cursor
    canvas.style.cursor = "crosshair"
    const pick = (event: Pick<MapMouseEvent, "point" | "lngLat">) => {
      const candidates = deduplicateFeatureCandidates(
        map.queryRenderedFeatures(queryBox(event.point)).filter(feature => !isPresetOutline(feature.layer)),
      ).slice(0, 30)
      const nextAnchor: [number, number] = [event.lngLat.lng, event.lngLat.lat]
      chooseFromMap({
        candidates,
        anchor: nextAnchor,
        selected: candidates.length === 1 ? candidates[0] : undefined,
      })
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        const bounds = canvas.getBoundingClientRect(),
          point = { x: bounds.width / 2, y: bounds.height / 2 }
        pick({ point: point as MapMouseEvent["point"], lngLat: map.unproject([point.x, point.y]) })
        event.preventDefault()
      }
    }
    map.on("click", pick)
    canvas.addEventListener("keydown", keydown)
    return () => {
      map.off("click", pick)
      canvas.removeEventListener("keydown", keydown)
      canvas.style.cursor = cursor
    }
  }, [map, disabled, tab, editingNote])
  useEffect(() => {
    if (!map || !point || editing || pending || tab === "history") return
    const element = document.createElement("div")
    element.className =
      "pointer-events-none size-4 rounded-full bg-primary border-2 border-card shadow-map-float ring-4 ring-primary/25"
    const marker = new Marker({ element }).setLngLat(point).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, point, editing, pending, tab])
  const openNote = useCallback((note: Note, restored?: StoredRecord<WorkbenchAnnotation>) => {
    if (savingNote) return
    setHit(null)
    setHits([])
    if (client) {
      draft.close()
      draft.begin(note, restored)
      setActive(note)
    }
    setEditingNote(note.id)
    setNoteText(note.text)
    setLocation(note.scope === "location" ? note.target.anchor : null)
    if (isTextNote(note)) return
    if (note.scope !== "location") {
      setScope(note.scope)
      setProperty(note.match?.property ?? Object.keys(note.target.properties)[0] ?? "")
    }
    map?.easeTo({ center: note.target.anchor })
  }, [savingNote, map, client, draft, setActive])
  useNoteMarkers(!inline && tab === "notes" && !previewing ? map : null, notes, openNote, editing?.resolved ? editing.id : undefined)
  const run = async (action: () => unknown | Promise<unknown>) => {
    try {
      await action()
    } catch (error) {
      props.onError(error instanceof Error ? error.message : String(error))
    }
  }
  const apply = async () => {
    if (!layer || !patch || disabled || applying) return
    setApplying(true)
    try {
      await props.apply({
        expectedRevision: snapshot.revision,
        intentSummary: "点选要素改样式",
        transaction: { operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }] },
      })
      setChanges({})
      if (destination) {
        // The successful write advances the revision. Keep the new pick across that reset.
        setPrevious({ storageKey, revision: props.getSnapshot().revision })
        selectDestination(destination)
      }
    } catch (error) {
      setDestination(null)
      props.onError(error instanceof Error ? error.message : String(error))
    } finally {
      setApplying(false)
    }
  }
  const clearNote = useCallback(() => {
    draft.close()
    setActive(null)
    setNoteText("")
    setEditingNote(null)
    setHit(null)
    setLocation(null)
    setHits([])
  }, [draft, setActive])
  const noteRows = useMemo(() => inline || tab !== "notes" ? null :
    notes.map((note, index) => ({ note, index }))
      .sort((a, b) => (b.note.createdAt ?? 0) - (a.note.createdAt ?? 0))
      .map(({ note, index }, position) => {
        const attached = props.attachedNotes?.some(item => item.id === note.id)
        return (
          <TimelineItem
            key={note.id}
            render={<li />}
            step={position + 1}
            data-completed={note.resolved ? "" : undefined}
          >
            <TimelineIndicator variant="icon">
              {note.resolved ? <IconCheck /> : attached ? <IconMessage /> : <IconClock />}
            </TimelineIndicator>
            <TimelineSeparator />
            <TimelineHeader>
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <TimelineTitle className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="block w-full cursor-pointer truncate text-left hover:text-primary"
                    title={noteLabel(note)}
                    disabled={savingNote}
                    onClick={() => openNote(note)}
                  >
                    {index + 1}. {noteLabel(note)}
                  </button>
                </TimelineTitle>
                <div className="flex items-center gap-1.5">
                  {attached && <Tag color="blue">已添加</Tag>}
                  {note.resolved && <Tag color="green">已处理</Tag>}
                  {!attached && !note.resolved && <Tag color="gray">未处理</Tag>}
                  {props.onPrompt && (
                    <Checkbox
                      aria-label={`选择批注 ${index + 1}`}
                      checked={checked.includes(note.id)}
                      onCheckedChange={(selected) =>
                        setChecked(ids => selected ? [...ids, note.id] : ids.filter(id => id !== note.id))
                      }
                    />
                  )}
                </div>
              </div>
              <HistoryDate timestamp={note.createdAt} />
              {client && note.revisionId && <span className="truncate" title={note.revisionId}>修订 · {note.revisionId}</span>}
              {client && !isTextNote(note) && note.scope !== "location" && (
                !snapshot.style.layers.some(item => item.id === note.target.layerId)
                || (note.scope === "feature" && featureScopeStatus(
                  { id: note.target.featureId, source: note.target.sourceId },
                  generatedSourceIds(snapshot.style), snapshot.style,
                ) === "unavailable")
              ) && <Tag color="gray">原图层或要素已失效</Tag>}
            </TimelineHeader>
            <TimelineContent render={<p />}>
              <button
                type="button"
                className="block w-full cursor-pointer py-1 text-left whitespace-pre-wrap wrap-anywhere text-foreground hover:text-primary"
                disabled={savingNote}
                onClick={() => openNote(note)}
              >
                {note.text}
              </button>
            </TimelineContent>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled || (!!editingNote && editingNote !== note.id)}
                onClick={() => openNote(note)}
              >
                编辑
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled || !!editingNote}
                onClick={async () => {
                  await saveNotes(notes.map((n) => (n.id === note.id ? { ...n, resolved: !n.resolved } : n)))
                }}
              >
                {note.resolved ? "重新打开" : "标为已处理"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled || (!!editingNote && editingNote !== note.id)}
                onClick={async () => {
                  if (
                    (await saveNotes(notes.filter((n) => n.id !== note.id))) &&
                    editingNote === note.id
                  )
                    clearNote()
                }}
              >
                删除
              </Button>
              {client && <AnnotationHistory key={note.version} id={note.id} onError={props.onError} />}
            </div>
          </TimelineItem>
        )
      }),
    [inline, tab, notes, client, snapshot.style, props.onError, props.attachedNotes, props.onPrompt, checked, savingNote, openNote, disabled, editingNote, saveNotes, clearNote, setChecked],
  )
  const canSaveNote = !disabled && available &&
    !!noteText.trim() && (!noteTarget || scope !== "similar" || !!match)

  function currentNote(text: string, nextScope = scope, nextProperty = property): Note | null {
    const base = {
      id: editingNote ?? crypto.randomUUID(),
      createdAt: editing ? editing.createdAt : Date.now(),
      revisionId: editing ? editing.revisionId : storage?.currentRevisionId,
      version: editing?.version,
      text,
      resolved: editing?.resolved ?? false,
    }
    if (editing && isTextNote(editing)) return { ...editing, text }
    if (noteTarget) {
      const nextMatch = nextScope === "similar" && nextProperty
        ? { property: nextProperty, value: noteTarget.properties[nextProperty] }
        : undefined
      return { ...base, target: noteTarget, scope: nextScope, match: nextMatch }
    }
    return point ? { ...base, scope: "location", target: { anchor: point } } : null
  }
  function updateText(text: string, nextScope = scope, nextProperty = property) {
    setNoteText(text)
    if (!client) return
    const note = currentNote(text, nextScope, nextProperty)
    if (!note) return
    setActive(note)
    setEditingNote(note.id)
    draft.change(note)
  }

  async function saveCurrentNote(addToChat = false) {
    if (!canSaveNote) return
    const note = currentNote(noteText.trim())
    if (!note) return
    let stored: Note | undefined
    if (client) {
      setSavingNote(true)
      try {
        stored = await draft.save(note)
        if (!storage.isCurrent()) return
        storage.refresh()
      } catch {
        if (storage.isCurrent()) props.onError("批注保存失败，输入已保留。请检查同步状态或查看最新版本。")
        return
      } finally {
        setSavingNote(false)
      }
    } else {
      const next = editing ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note]
      const saved = await saveNotes(next)
      if (!saved) return
      stored = saved.find(item => item.id === note.id)
    }
    clearNote()
    if (!stored) return
    if (inline) props.onAdd(stored)
    else if (addToChat) props.onPrompt?.({ notes: [stored] })
  }

  const selectionFields = (
    <>
      {tab === "pick" && point && (
        <div className="flex items-center gap-2">
          <IconMapPin size={15} />
          <span className="flex-1 font-mono">{point.map((n) => n.toFixed(5)).join(", ")}</span>
          <Button size="xs" variant="outline" onClick={() => map?.easeTo({ center: point })}>
            定位
          </Button>
        </div>
      )}
      {hits.length > 1 && (
        <Select
          aria-label="拾取对象"
          className="min-w-0"
          popupClassName="w-(--anchor-width) overflow-x-hidden"
          title={hit?.feature.layer.id}
          value={hit?.key ?? ""}
          onValueChange={(value) => {
            const next = hits.find((h) => h.key === value)
            if (next) requestSelection({ candidates: hits, anchor, selected: next })
          }}
        >
          <Select.Item value="">选择叠加对象（{hits.length}）</Select.Item>
          {hits.map((h) => (
            <Select.Item key={h.key} value={h.key} className="*:min-w-0">
              <span className="block truncate" title={h.feature.layer.id}>{h.label}</span>
            </Select.Item>
          ))}
        </Select>
      )}
      {noteTarget && (
        <>
          {hits.length <= 1 && (
            <p className="min-w-0 truncate" title={noteTarget.layerId}>
              {candidateLabel(noteTarget.layerId)}
            </p>
          )}
          <Select
            aria-label="配置作用范围"
            value={scope}
            disabled={disabled}
            onValueChange={(value) => {
              if (tab === "notes" && client && editing) updateText(noteText, value as MapStyleEditScope)
              setScope(value as MapStyleEditScope)
              setChanges({})
            }}
          >
            <Select.Item value="feature" disabled={!stable && !editingNote}>
              单个要素
            </Select.Item>
            <Select.Item value="similar" disabled={!Object.keys(noteTarget.properties).length}>
              同类要素
            </Select.Item>
            <Select.Item value="layer">整个图层</Select.Item>
          </Select>
          {!stable && !editingNote && (
            <p className="text-muted-foreground">
              此数据缺少稳定且唯一的要素 ID，可按属性匹配同类要素或配置整个图层。
            </p>
          )}
          {scopeStatus === "unverified" && scope === "feature" && (
            <p className="text-muted-foreground">
              无法验证要素 ID 是否唯一，当前图层中所有同 ID 要素都会匹配。
            </p>
          )}
          {scope === "similar" && (
            <Select aria-label="匹配属性" value={property} onValueChange={(value) => {
              if (tab === "notes" && client && editing) updateText(noteText, scope, value)
              setProperty(value)
            }}>
              {Object.entries(noteTarget.properties).map(([key, value]) => (
                <Select.Item key={key} value={key}>
                  {key} = {String(value)}
                </Select.Item>
              ))}
            </Select>
          )}
          <Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" />}>
              对象属性 · EPSG:4326
            </CollapsibleTrigger>
            <CollapsibleContent>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all">
                {JSON.stringify(noteTarget, null, 2)}
              </pre>
            </CollapsibleContent>
          </Collapsible>
        </>
      )}
    </>
  )
  const popupAnchor = point ?? (hits.length > 1 ? anchor : null)
  const cancelNote = inline ? props.onExit : clearNote
  const notePopup = tab === "notes" && map && popupAnchor ? (
    <MapToolPopup
      map={map}
      anchor={popupAnchor}
      editing={!!editing}
      saving={savingNote}
      onClose={cancelNote}
    >
      {selectionFields}
      {point && (
        <>
          <Textarea
            aria-label="批注内容"
            value={noteText}
            readOnly={savingNote}
            maxLength={4000}
            onChange={(e) => updateText(e.target.value)}
            placeholder="描述这个位置需要怎样调整…"
          />
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 bg-popover">
            <Button size="sm" variant="outline" disabled={savingNote} onClick={cancelNote}>
              取消
            </Button>
            {props.onPrompt && (
              <Button
                size="sm"
                variant="outline"
                disabled={!canSaveNote}
                onClick={() => saveCurrentNote(true)}
              >
                提交到对话
              </Button>
            )}
            <Button size="sm" disabled={!canSaveNote} onClick={() => saveCurrentNote()}>
              {inline ? "提交到对话" : "保存批注"}
            </Button>
          </div>
        </>
      )}
    </MapToolPopup>
  ) : null
  if (inline) return notePopup
  return (
    <div
      ref={panel}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-body-sm [&>*]:shrink-0"
    >
      {props.actions}
      {map && openChooser && (
        <MapToolPopup
          map={map}
          anchor={openChooser.anchor}
          candidateCount={openChooser.candidates.length}
          onClose={() => setChooser(null)}
        >
          {openChooser.candidates.map((candidate, index) => (
            <Button
              key={candidate.key}
              data-candidate=""
              variant="ghost"
              size="sm"
              className="min-w-0 justify-start"
              title={candidate.feature.layer.id}
              onMouseEnter={() => previewCandidate(candidate)}
              onMouseLeave={() => previewCandidate()}
              onBlur={() => previewCandidate()}
              onKeyDown={(event) => {
                const count = openChooser.candidates.length
                const next = { ArrowDown: (index + 1) % count, ArrowUp: (index + count - 1) % count,
                  Home: 0, End: count - 1 }[event.key]
                if (next === undefined) return
                event.preventDefault()
                event.currentTarget.parentElement?.querySelectorAll<HTMLElement>("[data-candidate]")[next]?.focus()
                previewCandidate(openChooser.candidates[next])
              }}
              onClick={() => {
                map.getCanvas().focus({ preventScroll: true })
                requestSelection({ candidates: openChooser.candidates, anchor: openChooser.anchor, selected: candidate })
              }}
            >
              <span className="truncate">{candidate.label}</span>
            </Button>
          ))}
        </MapToolPopup>
      )}
      {notePopup}
      {tab === "pick" && destination && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !applying) setDestination(null)
          }}
        >
          <DialogContent
            width={420}
            title="切换要素前应用当前修改？"
            description={
              patch
                ? "放弃后将丢失当前要素的未应用修改。取消可继续编辑当前要素。"
                : "当前修改无法应用。请取消并检查输入值或作用范围，或放弃修改后切换。"
            }
          >
            <DialogFooter>
              <Button size="sm" variant="ghost" disabled={applying} onClick={() => setDestination(null)}>
                取消
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={applying}
                onClick={() => selectDestination(destination)}
              >
                放弃并切换
              </Button>
              <Button size="sm" disabled={disabled || !patch || applying} onClick={apply}>
                {applying ? "正在应用…" : "应用并切换"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {(tab === "pick" || tab === "notes") && (
        <>
          {tab === "pick" && (
            <>
              <Alert variant="primary">
                <IconFocus2 size={16} className="shrink-0" />
                <div>
                  {disabled
                    ? "地图暂不可用，请等待加载或检查样式。"
                    : location
                      ? "此处没有可拾取的要素，请点击其他位置。"
                      : "点击地图要素，选择作用范围后调整样式。"}
                  <span className="mt-1 block text-body-xs text-muted-foreground">
                    聚焦地图后按 Enter 选取中心 · Esc 退出
                  </span>
                </div>
              </Alert>
              {loadingFields ? <MapToolLoading /> : selectionFields}
            </>
          )}
          {tab === "pick" && !loadingFields && layer && hit && (
            <>
              <PickedStyleFields
                key={hit.key}
                layer={layer}
                rendered={hit.feature.layer}
                scope={scope}
                disabled={disabled || applying}
                changes={changes}
                onChange={(property, value) => setChanges((current) => ({ ...current, [property]: value }))}
              />
              <div className="sticky bottom-0 z-10 border-t border-border bg-card pt-2">
                {pending && (
                  <output className="mb-2 block text-body-sm text-muted-foreground">
                    {!patch
                      ? "无法预览，请检查输入值或作用范围"
                      : disabled
                        ? "预览已暂停"
                        : "实时预览中 · 尚未应用"}
                  </output>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={!pending} onClick={() => setChanges({})}>
                    取消
                  </Button>
                  <Button
                    className="flex-1"
                    size="sm"
                    disabled={disabled || !patch || applying}
                    onClick={apply}
                  >
                    应用配置
                  </Button>
                </div>
              </div>
            </>
          )}
          {tab === "notes" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-body-md-medium">批注 · {notes.length} 条</span>
                <span className="text-muted-foreground">{client ? storage.label : "仅保存在当前浏览器"}</span>
              </div>
              {client && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {(["document", "revision"] as const).map(kind => (
                      <Button key={kind} size="sm" variant="outline"
                        disabled={disabled || (kind === "revision" && !storage.currentRevisionId)}
                        onClick={() => openNote({
                          id: crypto.randomUUID(), text: "", target: {}, scope: kind, resolved: false,
                          revisionId: storage.currentRevisionId, createdAt: Date.now(),
                        })}>
                        {kind === "document" ? "添加文档备注" : "添加修订备注"}
                      </Button>
                    ))}
                  </div>
                  {editing && isTextNote(editing) && (
                    <>
                      <span>{noteLabel(editing)} · {editing.revisionId}</span>
                      <Textarea aria-label="备注内容" maxLength={4000} value={noteText} readOnly={savingNote}
                        onChange={event => updateText(event.target.value)} />
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" disabled={savingNote} onClick={clearNote}>关闭</Button>
                        <Button size="sm" disabled={!canSaveNote} onClick={() => saveCurrentNote()}>保存备注</Button>
                      </div>
                    </>
                  )}
                  {remote?.drafts.map(item => (
                    <div className="flex items-center gap-2" key={item.id}>
                      <span className="min-w-0 flex-1 truncate">
                        草稿 · {noteLabel(item.value.note)} · {item.value.note.text}
                      </span>
                      <Button size="xs" variant="outline" disabled={disabled || draft.id === item.id}
                        onClick={() => openNote(item.value.note, item)}>恢复草稿</Button>
                      <Button size="xs" variant="ghost" disabled={savingNote || draft.id === item.id}
                        onClick={() => run(async () => {
                          await client.write([{ id: item.id, group: "draft", value: null, expectedVersion: item.version }])
                          if (!storage.isCurrent()) return
                          if (draft.id === item.id) clearNote()
                          storage.refresh()
                        })}>放弃草稿</Button>
                    </div>
                  ))}
                </>
              )}
              {!notes.length && !client && (
                <StyleEditorPanelEmpty icon={<IconMapPin aria-hidden stroke={1.5} />}>
                  {disabled ? "地图暂不可用，请等待加载或检查样式。" : "点击地图添加第一条批注"}
                </StyleEditorPanelEmpty>
              )}
              {!client && !props.noteKey && (
                <OrphanNotes
                  key={mapUid}
                  mapUid={mapUid}
                  notes={notes}
                  saveNotes={saveNotes}
                  disabled={disabled || !!editingNote}
                />
              )}
              {notes.length > 0 && (
                <Timeline render={<ol />} value={0} aria-label="批注时间线">
                  {noteRows}
                </Timeline>
              )}
              {props.onPrompt && notes.length > 0 && (
                <div className="sticky bottom-0 z-10 mt-auto flex flex-col border-t border-border bg-card pt-3">
                  <Button
                    size="sm"
                    disabled={disabled || needsRefresh || !selectedNotes.length}
                    onClick={() => props.onPrompt?.({ notes: selectedNotes })}
                  >
                    将所选批注加入对话{selectedNotes.length > 0 && `（${selectedNotes.length}）`}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {tab === "history" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-body-md-medium">版本 · {props.history.length} 个</span>
            <span className="text-muted-foreground">仅限本次会话</span>
          </div>
          <Timeline render={<ol />} value={0} aria-label="版本时间线">
            {props.history.map((style, index) => {
              const invalid = props.invalidRevisions?.has(style)
              const current = index === props.historyIndex
              const preview = index === previewIndex
              const selected = previewIndex === null ? current : preview
              return (
                <TimelineItem
                  key={index}
                  render={<li />}
                  step={props.history.length - index}
                  data-completed={current ? "" : undefined}
                >
                  <TimelineIndicator variant="icon">
                    {current ? <IconCheck /> : preview ? <IconEye /> : <IconHistory />}
                  </TimelineIndicator>
                  <TimelineSeparator />
                  <TimelineHeader>
                    <div className="flex min-h-7 items-center justify-between gap-2">
                      <TimelineTitle className="min-w-0 flex-1">
                        <button
                          type="button"
                          className="block w-full cursor-pointer truncate text-left after:absolute after:inset-x-0 after:top-0 after:bottom-0 hover:text-primary disabled:cursor-default"
                          aria-pressed={selected}
                          disabled={busy || (invalid && !current)}
                          onClick={() => props.onPreview(current ? null : index)}
                        >
                          草稿 {index + 1}{invalid && " · 校验未通过"}
                        </button>
                      </TimelineTitle>
                      {current && <Tag color="green">当前版本</Tag>}
                      {preview && <Tag color="blue">预览中</Tag>}
                    </div>
                    <HistoryDate timestamp={props.historyTimes?.[index]} />
                  </TimelineHeader>
                  <TimelineContent>
                    <div className="flex min-w-0 items-center gap-2 py-1">
                      <span className="truncate text-foreground">
                        {typeof style.name === "string" && style.name ? style.name : "未命名地图"}
                      </span>
                      <span className="shrink-0">{editableLayers(style.layers).layers.length} 个图层</span>
                    </div>
                  </TimelineContent>
                </TimelineItem>
              )
            }).reverse()}
          </Timeline>
          {previewIndex !== null && (
            <div className="sticky bottom-0 z-10 mt-auto flex flex-wrap gap-2 border-t border-border bg-card pt-3">
              <Button size="sm" variant="outline" onClick={() => props.onPreview(null)}>
                回到当前草稿
              </Button>
              <Button
                size="sm"
                disabled={busy || props.canRestore === false}
                onClick={() =>
                  run(() => props.replace(props.history[previewIndex], props.getSnapshot().revision, true))
                }
              >
                恢复为新草稿
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function AnnotationHistory({ id, onError }: { id: string; onError(message: string): void }) {
  const storage = useWorkbenchStorage()
  const [versions, setVersions] = useState<StoredRecord<WorkbenchAnnotation>[]>([])
  const [next, setNext] = useState<string>()
  const [loading, setLoading] = useState(false)
  async function load() {
    if (!storage?.notes || loading) return
    setLoading(true)
    try {
      const page = await storage.notes.history(id, next)
      if (!storage.isCurrent()) return
      setVersions(previous => [...previous, ...page.items])
      setNext(page.next)
    } catch {
      if (storage.isCurrent()) onError("批注历史读取失败，请重试。")
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      {(!versions.length || next) && (
        <Button size="sm" variant="ghost" disabled={loading} onClick={load}>
          {next ? "更早版本" : "修改历史"}
        </Button>
      )}
      {versions.map(({ version, updatedAt, value }) => (
        <p className="w-full wrap-anywhere" key={version}>
          {new Date(updatedAt).toLocaleString()} · {value.note.resolved ? "已处理" : "未处理"} · {value.note.text}
        </p>
      ))}
    </>
  )
}

function HistoryDate({ timestamp }: { timestamp?: number }) {
  if (timestamp === undefined) return <TimelineDate render={<span />}>时间未知</TimelineDate>
  const date = new Date(timestamp)
  return (
    <TimelineDate dateTime={date.toISOString()}>
      {date.toLocaleString("zh-CN", { hour12: false })}
    </TimelineDate>
  )
}

function OrphanNotes({ mapUid, notes, disabled, saveNotes }: {
  mapUid: string
  notes: Note[]
  disabled: boolean
  saveNotes(items: Note[]): Promise<Note[] | false>
}) {
  const [orphanGroups] = useState(() => orphanNoteGroups(mapUid))
  return orphanGroups.map(group => {
    const missing = group.notes.filter(item => !notes.some(note => note.id === item.id))
    if (!missing.length) return null
    return (
      <DisclosureSection key={group.id} title={`找不到原地图的批注 · ${missing.length} 条`}>
        {missing.map(note => (
          <p className="m-0 break-words" key={note.id}>{isTextNote(note) ? noteLabel(note) : note.target.anchor.join(", ")} · {note.text}</p>
        ))}
        <Button size="sm" variant="outline" disabled={disabled}
          onClick={() => saveNotes([...notes, ...missing])}>
          复制到当前地图
        </Button>
      </DisclosureSection>
    )
  })
}
