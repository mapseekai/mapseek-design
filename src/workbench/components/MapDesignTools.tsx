import { useEffectEvent, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import capitalize from "lodash.capitalize"
import labelFromFieldName from "../lib/label-from-field-name"
import { Marker, type Map as MapLibreMap, type MapMouseEvent } from "maplibre-gl"
import {
  buildMapStyleEditPatch,
  canScopeMapStyleControl,
  getMapStyleControls,
  isMapStyleEditValue,
  type MapStyleEditScope,
  type MapCommentTarget,
  type MapStyleEditChangeValue,
} from "../../index"
import { Dialog, DialogContent, DialogFooter } from "../ui/components/dialog"
import { Button } from "../ui/components/button"
import { Textarea } from "../ui/components/textarea"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import { Checkbox } from "../ui/components/checkbox"
import { StyleColorInput } from "../ui/blocks/style-color-input/index"
import { Field, FieldGroup, FieldLabel } from "../ui/components/field"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/components/collapsible"
import { IconMapPin, IconFocus2 } from "@tabler/icons-react"
import type { LayerSpecification } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecificationWithId } from "../lib/definitions"
import {
  mapNotesStorageKeys,
  readMapNotes,
  MapNoteConflict,
  orphanNoteGroups,
  writeMapNotes,
  type MapNote as Note,
} from "../lib/map-design-notes"
import {
  buildCommentTarget,
  deduplicateFeatureCandidates,
  featureScopeAvailable,
  featureScopeStatus,
  generatedSourceIds,
  pickedStyleValue,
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
type Props = MapDesignHost & {
  noteKey?(): string | null
  readNotes?(): Note[]
  onPrompt?(text: string): void
  onSelection?(context: PickContext | null): void
  actions?: React.ReactNode
  busy: boolean
  onError(error: string): void
}

function loadNotes(storageKey: string | null, readNotes: Props["readNotes"]) {
  try {
    return { key: storageKey, items: storageKey ? (readNotes?.() ?? readMapNotes({ current: storageKey })) : [] }
  } catch {
    return { key: null, items: [] }
  }
}

export default function MapDesignTools(props: Props) {
  const { t } = useTranslation()
  const { map, busy, tab, ready, previewIndex } = props
  const previewing = previewIndex !== null
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
  }, [tab])
  const [destination, setDestination] = useState<PickDestination | null>(null)
  const [applying, setApplying] = useState(false)
  const [hits, setHits] = useState<FeatureCandidate[]>([])
  const [hit, setHit] = useState<FeatureCandidate | null>(null)
  const [anchor, setAnchor] = useState<[number, number]>([0, 0])
  const [scope, setScope] = useState<MapStyleEditScope>("layer")
  const [property, setProperty] = useState("")
  const [changes, setChanges] = useState<Record<string, MapStyleEditChangeValue>>({})
  const [noteText, setNoteText] = useState("")
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [location, setLocation] = useState<[number, number] | null>(null)
  const openNoteRef = useRef<(note: Note) => void>(() => {})
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  const snapshot = props.getSnapshot()
  const mapUid = snapshot.style.id
  const getKey = () =>
    props.noteKey ? props.noteKey() : (mapNotesStorageKeys(mapUid)?.current ?? null)
  const storageKey = getKey()
  const [storedNotes, setStoredNotes] = useState(() => loadNotes(storageKey, props.readNotes))
  const [checked, setChecked] = useState<string[]>([])
  const notes = storedNotes.items
  const [savingNote, setSavingNote] = useState(false)
  const layer = hit ? snapshot.style.layers.find((l) => l.id === hit.feature.layer.id) : undefined
  const target = useMemo(() => (hit ? buildCommentTarget(hit.feature, anchor) : null), [hit, anchor])
  const editing = tab === "notes" ? notes.find((n) => n.id === editingNote) : undefined
  const noteTarget = target ?? (editing && editing.scope !== "location" ? editing.target : null)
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
  const disabled = !ready || busy || savingNote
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

  const { onPickPreview } = props
  useEffect(() => {
    if (tab !== "pick") return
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

  useFeatureHighlight(
    map,
    !patch && !previewing && (tab === "pick" || tab === "notes") ? (hit?.feature ?? null) : null,
  )
  if (tab !== "pick" && Object.keys(changes).length) setChanges({})
  const [previous, setPrevious] = useState({ storageKey, revision: snapshot.revision })
  if (previous.storageKey !== storageKey || previous.revision !== snapshot.revision) {
    setPrevious({ storageKey, revision: snapshot.revision })
    setDestination(null)
    if (previous.storageKey !== storageKey) {
      setStoredNotes(loadNotes(storageKey, props.readNotes))
      setChecked([])
      setEditingNote(null)
      setNoteText("")
    }
    setLocation(null)
    setHit(null)
    setHits([])
    setChanges({})
  }
  useEffect(() => {
    if (storageKey && storedNotes.key !== storageKey) {
      latest.current.onError(
        "MAP_NOTES_LOAD_FAILED：批注读取失败，原数据已保留，请检查浏览器存储后重新打开地图",
      )
    }
  }, [storageKey, storedNotes.key])
  const saveNotes = async (items: Note[]) => {
    setSavingNote(true)
    try {
      if (
        !storageKey ||
        storedNotes.key !== storageKey ||
        getKey() !== storageKey
      )
        throw new Error("MAP_NOTES_SESSION_CHANGED")
      const valid = await writeMapNotes(storageKey, notes, items, () => {
        if (props.getSnapshot().style.id !== mapUid) throw new Error("MAP_NOTES_SESSION_CHANGED")
        props.ensureNoteOwner?.(snapshot.style)
      })
      if (props.getSnapshot().style.id !== mapUid) return false
      setStoredNotes({ key: storageKey, items: valid })
      return true
    } catch (error) {
      props.onError(error instanceof MapNoteConflict
        ? "此批注已在其他标签页修改或删除。请复制当前输入，再关闭并重新打开批注面板。"
        : "MAP_NOTES_SAVE_FAILED：批注保存失败，请检查浏览器存储或减少批注（最多 50 条）")
      return false
    } finally {
      setSavingNote(false)
    }
  }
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
    if (panel.current) panel.current.scrollTop = 0
    setLocation(next.candidates.length ? null : next.anchor)
    if (editingNote) setNoteText("")
    setHits(next.candidates)
    setHit(null)
    setEditingNote(null)
    setAnchor(next.anchor)
    setChanges({})
    if (next.selected) choose(next.selected, next.anchor)
  }
  const requestSelection = (next: PickDestination) => {
    if (applying || destination) return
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
        map.queryRenderedFeatures(queryBox(event.point)),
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
    if (!map || previewing || tab !== "notes") return
    const markers = notes.map((note, index) => {
      const element = document.createElement("button")
      element.textContent = String(index + 1)
      element.className =
        "cursor-pointer rounded-full size-7 shadow-md border-2 border-white text-white font-mono " +
        (note.resolved ? "bg-muted-foreground" : "bg-primary")
      element.setAttribute("aria-label", `批注 ${index + 1}: ${note.text.slice(0, 80)}`)
      element.addEventListener("click", (event) => {
        event.stopPropagation()
        openNoteRef.current(note)
      })
      return new Marker({ element }).setLngLat(note.target.anchor).addTo(map)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, previewing, tab, notes])
  useEffect(() => {
    if (!map || !point || editing || pending || tab === "history") return
    const element = document.createElement("div")
    element.className =
      "pointer-events-none size-4 rounded-full bg-primary border-2 border-white shadow-md ring-4 ring-primary/25"
    const marker = new Marker({ element }).setLngLat(point).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, point, editing, pending, tab])
  const openNote = (note: Note) => {
    setHit(null)
    setHits([])
    setEditingNote(note.id)
    setNoteText(note.text)
    if (panel.current) panel.current.scrollTop = 0
    setLocation(note.scope === "location" ? note.target.anchor : null)
    if (note.scope !== "location") {
      setScope(note.scope)
      setProperty(note.match?.property ?? "")
    }
    map?.easeTo({ center: note.target.anchor })
  }
  useEffect(() => {
    openNoteRef.current = openNote
  })
  const run = async (action: () => unknown | Promise<unknown>) => {
    try {
      await action()
    } catch (error) {
      props.onError(error instanceof Error ? error.message : String(error))
    }
  }
  const controls = layer
    ? getMapStyleControls(layer.type).filter(
        (c) =>
          layer.type !== "symbol" || !c.property.startsWith("text-") || !!layer.layout?.["text-field"],
      )
    : []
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
  const clearNote = () => {
    setNoteText("")
    setEditingNote(null)
    setHit(null)
    setLocation(null)
    setHits([])
  }
  return (
    <div
      ref={panel}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-body-sm [&>*]:shrink-0"
    >
      {props.actions}
      {tab === "pick" && destination && (
        <Dialog open onOpenChange={(open) => { if (!open && !applying) setDestination(null) }}>
          <DialogContent
            width={420}
            title="切换要素前应用当前修改？"
            description={patch
              ? "放弃后将丢失当前要素的未应用修改。取消可继续编辑当前要素。"
              : "当前修改无法应用。请取消并检查输入值或作用范围，或放弃修改后切换。"}
          >
            <DialogFooter>
              <Button size="sm" variant="ghost" disabled={applying} onClick={() => setDestination(null)}>
                取消
              </Button>
              <Button size="sm" variant="outline" disabled={applying} onClick={() => selectDestination(destination)}>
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
          <output className="flex gap-2 bg-selection-bg p-3 text-primary">
            <IconFocus2 size={16} className="shrink-0" />
            <span>
              {disabled
                ? "地图暂不可用，请等待加载或检查样式。"
                : tab === "notes"
                  ? "点击地图添加批注，点击编号查看已有批注。"
                  : location
                    ? "此处没有可拾取的要素，请点击其他位置。"
                    : "点击地图要素，选择作用范围后调整样式。"}
              <span className="mt-1 block text-muted-foreground">聚焦地图后按 Enter 选取中心 · Esc 退出</span>
            </span>
          </output>
          {point && (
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
              value={hit?.key ?? ""}
              onValueChange={(value) => {
                const next = hits.find((h) => h.key === value)
                if (next) requestSelection({ candidates: hits, anchor, selected: next })
              }}
            >
              <Select.Item value="">选择叠加对象（{hits.length}）</Select.Item>
              {hits.map((h) => (
                <Select.Item key={h.key} value={h.key}>
                  {h.label}
                </Select.Item>
              ))}
            </Select>
          )}
          {noteTarget && (
            <>
              <p className="break-all">
                {noteTarget.layerId} {noteTarget.featureId !== undefined && `#${noteTarget.featureId}`}
              </p>
              <Select
                aria-label="配置作用范围"
                value={scope}
                disabled={disabled}
                onValueChange={(value) => {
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
                <Select aria-label="匹配属性" value={property} onValueChange={setProperty}>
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
          {tab === "pick" && layer && hit && (
            <>
              <FieldGroup density="compact">
                {controls.map((control) => {
                  const value =
                    changes[control.property] ??
                    pickedStyleValue(layer, hit.feature.layer, control)
                  const input = changes[control.property] ?? (isMapStyleEditValue(control, value) ? value : "")
                  const update = (next: MapStyleEditChangeValue) =>
                    setChanges((current) => ({ ...current, [control.property]: next }))
                  const blocked =
                    disabled || (scope !== "layer" && !canScopeMapStyleControl(layer, control))
                  return (
                    <Field
                      key={control.property}
                      orientation={control.kind === "boolean" ? "horizontal" : "vertical"}
                    >
                      <FieldLabel>
                        {t(labelFromFieldName(control.property))}
                        {control.units && ` (${control.units})`}
                      </FieldLabel>
                      {control.kind === "color" ? (
                        <StyleColorInput
                          aria-label={control.property}
                          swatchLabel={`${control.property} 调色板`}
                          value={String(input)}
                          inputPlaceholder={Array.isArray(value) ? "保留现有表达式" : "—"}
                          disabled={blocked}
                          onTextChange={update}
                        />
                      ) : control.kind === "enum" ? (
                        <Select
                          aria-label={control.property}
                          value={String(input)}
                          disabled={blocked}
                          onValueChange={update}
                        >
                          <Select.Item value="">—</Select.Item>
                          {control.options?.map((v) => (
                            <Select.Item key={v} value={v}>
                              {t(capitalize(v))}
                            </Select.Item>
                          ))}
                        </Select>
                      ) : control.kind === "boolean" ? (
                        <Checkbox
                          aria-label={control.property}
                          checked={input === true}
                          disabled={blocked}
                          onCheckedChange={update}
                        />
                      ) : (
                        <Input
                          aria-label={control.property}
                          type={control.kind === "number" ? "number" : "text"}
                          placeholder={Array.isArray(value) ? "保留现有表达式" : "—"}
                          value={Array.isArray(input) ? input.join(", ") : String(input)}
                          disabled={blocked}
                          min={control.min}
                          max={control.max}
                          step="any"
                          onChange={(e) =>
                            update(
                              control.kind === "array"
                                ? e.target.value.split(",").map(Number)
                                : control.kind === "number" && e.target.value
                                  ? Number(e.target.value)
                                  : e.target.value,
                            )
                          }
                        />
                      )}
                    </Field>
                  )
                })}
              </FieldGroup>
              <div className="sticky bottom-0 z-10 border-t border-border bg-card pt-2">
                {pending && (
                  <output className="mb-2 block text-body-sm text-muted-foreground">
                    {!patch ? "无法预览，请检查输入值或作用范围" : disabled ? "预览已暂停" : "实时预览中 · 尚未应用"}
                  </output>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={!pending} onClick={() => setChanges({})}>
                    取消
                  </Button>
                  <Button className="flex-1" size="sm" disabled={disabled || !patch || applying} onClick={apply}>
                    应用配置
                  </Button>
                  {props.onPrompt && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={disabled}
                      onClick={() =>
                        props.onPrompt?.(
                          `请按以下拾取范围修改地图：\n${JSON.stringify({ target, scope, match })}\n要求：`,
                        )
                      }
                    >
                      交给 AI
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
          {tab === "notes" && point && (
            <>
              <Textarea
                aria-label="批注内容"
                value={noteText}
                readOnly={savingNote}
                maxLength={4000}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="描述这个位置需要怎样调整…"
              />
              <Button
                size="sm"
                disabled={
                  disabled ||
                  !storageKey ||
                  storedNotes.key !== storageKey ||
                  !noteText.trim() ||
                  (!!noteTarget && scope === "similar" && !match)
                }
                onClick={async () => {
                  const base = {
                    id: editingNote ?? crypto.randomUUID(),
                    text: noteText.trim(),
                    resolved: editing?.resolved ?? false,
                  }
                  const note: Note = noteTarget
                    ? { ...base, target: noteTarget, scope, match }
                    : { ...base, scope: "location", target: { anchor: point } }
                  if (
                    await saveNotes(
                      editing ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note],
                    )
                  )
                    clearNote()
                }}
              >
                保存批注
              </Button>
            </>
          )}
          {tab === "notes" && (
            <>
              <p className="text-muted-foreground">批注 · {notes.length} / 50　仅保存在当前浏览器</p>
              {!props.noteKey && <OrphanNotes key={mapUid} mapUid={mapUid} notes={notes} saveNotes={saveNotes}
                disabled={disabled || !!editingNote} />}
              {notes.map((note, index) => (
                <div key={note.id} className="flex flex-col gap-1 border border-border p-2">
                  <div className="flex gap-2">
                    {props.onPrompt && (
                      <Checkbox
                        aria-label={`选择批注 ${index + 1}`}
                        checked={checked.includes(note.id)}
                        onCheckedChange={(checked) =>
                          setChecked((ids) =>
                            checked ? [...ids, note.id] : ids.filter((id) => id !== note.id),
                          )
                        }
                      />
                    )}
                    <Button
                      variant="link-neutral"
                      size="inline"
                      className="min-w-0"
                      disabled={savingNote}
                      onClick={() => openNote(note)}
                    >
                      <span className="truncate text-left">
                        {index + 1}. {note.scope === "location" ? "位置批注" : note.target.layerId} ·{" "}
                        {note.resolved ? "已处理" : "待处理"}
                      </span>
                    </Button>
                  </div>
                  <p className="whitespace-pre-wrap break-words">{note.text}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="ghost" disabled={disabled || (!!editingNote && editingNote !== note.id)} onClick={() => openNote(note)}>
                      编辑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={disabled || (!!editingNote && editingNote !== note.id)}
                      onClick={() =>
                        saveNotes(
                          notes.map((n) => (n.id === note.id ? { ...n, resolved: !n.resolved } : n)),
                        )
                      }
                    >
                      {note.resolved ? "重新打开" : "标为已处理"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={disabled || (!!editingNote && editingNote !== note.id)}
                      onClick={async () => {
                        if (await saveNotes(notes.filter((n) => n.id !== note.id)) && editingNote === note.id)
                          clearNote()
                      }}
                    >
                      删除
                    </Button>
                  </div>
                </div>
              ))}
              {props.onPrompt && (
                <Button
                  size="sm"
                  disabled={disabled || !checked.length}
                  onClick={() =>
                    props.onPrompt?.(
                      `请读取当前图层并处理这些地图批注，先核对目标仍存在：\n${JSON.stringify(notes.filter((n) => checked.includes(n.id)))}`,
                    )
                  }
                >
                  将所选批注加入对话
                </Button>
              )}
            </>
          )}
        </>
      )}
      {tab === "history" && (
        <>
          <p className="text-muted-foreground">
            本次会话 · {props.history.length} 个草稿版本
            <br />
            选择版本即可在地图上只读预览。
          </p>
          {props.history
            .map((style, index) => (
              <Button
                key={index}
                size="sm"
                className="justify-between"
                variant={(previewIndex ?? props.historyIndex) === index ? "secondary" : "ghost"}
                aria-pressed={(previewIndex ?? props.historyIndex) === index}
                disabled={busy}
                onClick={() => props.onPreview(index === props.historyIndex ? null : index)}
              >
                草稿 {index + 1}{" "}
                {index === props.historyIndex ? " · 当前" : index === previewIndex ? " · 预览中" : ""}
                <span className="text-muted-foreground">{style.layers.length} 个图层</span>
              </Button>
            ))
            .reverse()}
          {previewIndex !== null && (
            <div className="sticky bottom-0 mt-auto flex gap-2 border-t border-border bg-card pt-3">
              <Button size="sm" variant="outline" onClick={() => props.onPreview(null)}>
                回到当前草稿
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    props.replace(props.history[previewIndex], props.getSnapshot().revision, true),
                  )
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

function OrphanNotes({ mapUid, notes, disabled, saveNotes }: {
  mapUid: string
  notes: Note[]
  disabled: boolean
  saveNotes(items: Note[]): Promise<boolean>
}) {
  const [orphanGroups] = useState(() => orphanNoteGroups(mapUid))
  return orphanGroups.map(group => {
    const missing = group.notes.filter(item => !notes.some(note => note.id === item.id))
    if (!missing.length) return null
    return (
      <details key={group.id}>
        <summary className="cursor-pointer">找不到原地图的批注 · {missing.length} 条</summary>
        {missing.map(note => (
          <p className="break-words" key={note.id}>{note.target.anchor.join(", ")} · {note.text}</p>
        ))}
        <Button size="sm" variant="outline" disabled={disabled}
          onClick={() => saveNotes([...notes, ...missing])}>
          复制到当前地图
        </Button>
      </details>
    )
  })
}
