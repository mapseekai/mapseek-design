import { useEffectEvent, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import capitalize from "lodash.capitalize"
import labelFromFieldName from "../lib/label-from-field-name"
import { Marker, type Map as MapLibreMap, type MapMouseEvent } from "maplibre-gl"
import {
  buildMapStyleEditPatch,
  canScopeMapStyleControl,
  getMapStyleControls,
  isMapStyleEditValue,
  mapStyleControlFallback,
  type MapStyleEditScope,
  type MapCommentTarget,
  type MapStyleEditChangeValue,
} from "../../index"
import { Button } from "../ui/components/button"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { Textarea } from "../ui/components/textarea"
import { Input } from "../ui/components/input"
import { Select } from "../ui/components/select"
import { Checkbox } from "../ui/components/checkbox"
import { StyleColorInput } from "../ui/blocks/style-color-input/index"
import { Field, FieldGroup, FieldLabel } from "../ui/components/field"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/components/collapsible"
import { IconPointer, IconMessage, IconHistory } from "@tabler/icons-react"
import type { StyleSpecificationWithId } from "../lib/definitions"
import {
  mapNotesStorageKeys,
  readMapNotes,
  mapNotesSchema,
  type MapNote as Note,
} from "../lib/map-design-notes"
import {
  buildCommentTarget,
  deduplicateFeatureCandidates,
  featureScopeAvailable,
  generatedSourceIds,
  queryBox,
  type FeatureCandidate,
} from "../lib/map-design-picking"
import { useFeatureHighlight } from "../lib/map-design-highlight"

export type MapDesignHost = {
  map: MapLibreMap | null
  active: boolean
  ready: boolean
  getSnapshot(): { style: StyleSpecificationWithId; revision: number }
  apply(args: Record<string, unknown>): Promise<unknown>
  replace(
    style: StyleSpecificationWithId,
    expectedRevision: number,
    restoring?: boolean,
  ): Promise<void>
  history: StyleSpecificationWithId[]
  historyIndex: number
  previewing: boolean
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
  const { map, busy, active, ready, previewing } = props
  const [tab, setTab] = useState("")
  const [hits, setHits] = useState<FeatureCandidate[]>([])
  const [hit, setHit] = useState<FeatureCandidate | null>(null)
  const [anchor, setAnchor] = useState<[number, number]>([0, 0])
  const [scope, setScope] = useState<MapStyleEditScope>("layer")
  const [property, setProperty] = useState("")
  const [changes, setChanges] = useState<Record<string, MapStyleEditChangeValue>>({})
  const [noteText, setNoteText] = useState("")
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [historySelection, setHistorySelection] = useState<number | null>(null)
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
  const notes = storedNotes.key === storageKey ? storedNotes.items : []
  const layer = hit ? snapshot.style.layers.find((l) => l.id === hit.feature.layer.id) : undefined
  const target = hit ? buildCommentTarget(hit.feature, anchor) : null
  const noteTarget = target ?? notes.find((n) => n.id === editingNote)?.target ?? null
  const match =
    scope === "similar" && noteTarget && property
      ? { property, value: noteTarget.properties[property] }
      : undefined
  useEffect(() => {
    latest.current.onSelection?.(
      active && target ? { target, scope, match, revision: snapshot.revision } : null,
    )
  }, [hit, scope, property, active, snapshot.revision])
  const stable =
    !!hit && featureScopeAvailable(hit.feature, generatedSourceIds(snapshot.style), snapshot.style)
  const disabled = !ready || busy
  useFeatureHighlight(
    map,
    active && !previewing && (tab === "pick" || tab === "notes") ? (hit?.feature ?? null) : null,
  )
  const [previous, setPrevious] = useState({ storageKey, active, revision: snapshot.revision })
  if (previous.storageKey !== storageKey || previous.active !== active || previous.revision !== snapshot.revision) {
    setPrevious({ storageKey, active, revision: snapshot.revision })
    if (previous.storageKey !== storageKey) {
      setStoredNotes(loadNotes(storageKey, props.readNotes))
      setChecked([])
      setEditingNote(null)
      setNoteText("")
    }
    if (!active) setTab("")
    setHit(null)
    setHits([])
    setChanges({})
  }
  useEffect(() => {
    if (storageKey && storedNotes.key !== storageKey) {
      latest.current.onError("MAP_NOTES_LOAD_FAILED：批注读取失败，原数据已保留，请检查浏览器存储后重新打开地图")
    }
  }, [storageKey, storedNotes.key])
  const saveNotes = (items: Note[]) => {
    try {
      if (
        !storageKey ||
        storedNotes.key !== storageKey ||
        getKey() !== storageKey
      )
        throw new Error("MAP_NOTES_SESSION_CHANGED")
      const valid = mapNotesSchema.parse(items)
      localStorage.setItem(storageKey, JSON.stringify(valid))
      setStoredNotes({ key: storageKey, items: valid })
      return true
    } catch {
      props.onError("MAP_NOTES_SAVE_FAILED：批注保存失败，请检查浏览器存储或减少批注（最多 50 条）")
      return false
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
  const chooseFromMap = useEffectEvent(choose)
  useEffect(() => {
    if (!map || !active || disabled || (tab !== "pick" && tab !== "notes")) return
    const canvas = map.getCanvas(),
      cursor = canvas.style.cursor
    canvas.style.cursor = "crosshair"
    const pick = (event: Pick<MapMouseEvent, "point" | "lngLat">) => {
      const candidates = deduplicateFeatureCandidates(
        map.queryRenderedFeatures(queryBox(event.point)),
      ).slice(0, 30)
      const nextAnchor: [number, number] = [event.lngLat.lng, event.lngLat.lat]
      setHits(candidates)
      setHit(null)
      setEditingNote(null)
      setAnchor(nextAnchor)
      setChanges({})
      if (candidates.length === 1) chooseFromMap(candidates[0], nextAnchor)
      if (!candidates.length) latest.current.onError("MAP_PICK_EMPTY：此处没有可拾取的要素")
    }
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHit(null)
        setHits([])
        setTab("")
      }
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
  }, [map, active, disabled, tab])
  useEffect(() => {
    if (!map || !active || previewing || tab !== "notes") return
    const markers = notes.map((note, index) => {
      const element = document.createElement("button")
      element.textContent = String(index + 1)
      element.className =
        "bg-primary text-primary-foreground border border-border px-2 py-1 font-mono"
      element.setAttribute("aria-label", `批注 ${index + 1}: ${note.text.slice(0, 80)}`)
      element.addEventListener("click", (event) => {
        event.stopPropagation()
        openNoteRef.current(note)
      })
      return new Marker({ element }).setLngLat(note.target.anchor).addTo(map)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, active, previewing, tab, notes])
  const openNote = (note: Note) => {
    setHit(null)
    setHits([])
    setEditingNote(note.id)
    setNoteText(note.text)
    setScope(note.scope)
    setProperty(note.match?.property ?? "")
    map?.jumpTo({ center: note.target.anchor })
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
          layer.type !== "symbol" ||
          !c.property.startsWith("text-") ||
          !!layer.layout?.["text-field"],
      )
    : []
  const apply = () =>
    run(async () => {
      if (!layer || !target) return
      const patch = buildMapStyleEditPatch(layer, {
        expectedRevision: snapshot.revision,
        target,
        scope,
        match,
        changes,
      })
      await props.apply({
        expectedRevision: snapshot.revision,
        intentSummary: "拾取配置",
        transaction: { operations: [{ op: "setLayerProperties", layerId: layer.id, ...patch }] },
      })
      setChanges({})
    })
  const toggle = (value: string) => {
    if (previewing) props.onPreview(null)
    setHistorySelection(null)
    setTab(tab === value ? "" : value)
  }
  const buttons = [
    ["pick", "拾取配置", IconPointer],
    ["notes", "地图批注", IconMessage],
    ["history", "历史", IconHistory],
  ] as const
  return (
    <div className="flex min-h-0 flex-1 flex-col border-b border-border text-body-sm">
      <div
        className="flex shrink-0 flex-wrap items-center gap-2 px-3 py-2"
        role="toolbar"
        aria-label="地图设计操作"
      >
        <ToggleGroup
          aria-label="地图设计工具"
          size="sm"
          value={tab ? [tab] : []}
          disabled={busy}
          onValueChange={([next]) => {
            if (next) toggle(next)
            else if (tab) toggle(tab)
          }}
        >
          {buttons.map(([value, label, Icon]) => (
            <ToggleGroupItem key={value} value={value} aria-label={label} title={label}>
              <Icon stroke={1.75} />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {props.actions}
      </div>
      {tab && (
        <div
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto border-t border-border p-3"
          aria-label={`${buttons.find(([value]) => value === tab)?.[1]}面板`}
        >
          {(tab === "pick" || tab === "notes") && (
            <>
              <p className="text-muted-foreground">
                点击地图拾取对象；键盘聚焦地图后按 Enter 拾取中心，Esc 退出。
              </p>
              {hits.length > 1 && (
                <Select
                  aria-label="拾取对象"
                  value={hit?.key ?? ""}
                  onValueChange={(value) => {
                    const next = hits.find((h) => h.key === value)
                    if (next) choose(next, anchor)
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
                    {noteTarget.layerId}{" "}
                    {noteTarget.featureId !== undefined && `#${noteTarget.featureId}`}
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
                    <Select.Item
                      value="similar"
                      disabled={!Object.keys(noteTarget.properties).length}
                    >
                      同类要素
                    </Select.Item>
                    <Select.Item value="layer">整个图层</Select.Item>
                  </Select>
                  {!stable && !editingNote && (
                    <p className="text-muted-foreground">
                      此数据没有稳定要素 ID，可按属性匹配同类要素或配置整个图层。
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
              {tab === "pick" && layer && (
                <>
                  <FieldGroup>
                    {controls.map((control) => {
                      const value =
                        changes[control.property] ??
                        layer[control.section]?.[control.property as never] ??
                        mapStyleControlFallback(layer, control)
                      const input = isMapStyleEditValue(control, value) ? value : ""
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
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={disabled || !Object.keys(changes).length}
                      onClick={apply}
                    >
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
                </>
              )}
              {tab === "notes" && noteTarget && (
                <>
                  <Textarea
                    aria-label="批注内容"
                    value={noteText}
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
                      (scope === "similar" && !match)
                    }
                    onClick={() => {
                      const note: Note = {
                        id: editingNote ?? crypto.randomUUID(),
                        target: noteTarget,
                        scope,
                        match,
                        text: noteText.trim(),
                        resolved: false,
                      }
                      if (!saveNotes([...notes.filter((n) => n.id !== note.id), note])) return
                      setNoteText("")
                      setEditingNote(null)
                      setHit(null)
                    }}
                  >
                    保存批注
                  </Button>
                </>
              )}
              {tab === "notes" && (
                <>
                  <p className="text-muted-foreground">
                    批注保存在当前浏览器，可勾选后加入 AI 对话。
                  </p>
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
                          onClick={() => openNote(note)}
                        >
                          <span className="truncate text-left">
                            {index + 1}. {note.target.layerId} ·{" "}
                            {note.resolved ? "已处理" : "待处理"}
                          </span>
                        </Button>
                      </div>
                      <p className="whitespace-pre-wrap break-words">{note.text}</p>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => openNote(note)}
                        >
                          编辑
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            saveNotes(
                              notes.map((n) =>
                                n.id === note.id ? { ...n, resolved: !n.resolved } : n,
                              ),
                            )
                          }
                        >
                          {note.resolved ? "重新打开" : "标为已处理"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => saveNotes(notes.filter((n) => n.id !== note.id))}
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
              <p>当前会话历史 · {props.history.length} 个草稿版本</p>
              {props.history.slice(-50).map((_, offset) => {
                const index = Math.max(0, props.history.length - 50) + offset
                return (
                  <Button
                    key={index}
                    size="sm"
                    variant={historySelection === index ? "secondary" : "ghost"}
                    aria-pressed={historySelection === index}
                    disabled={busy}
                    onClick={() => {
                      setHistorySelection(index)
                      props.onPreview(index)
                    }}
                  >
                    草稿 {index + 1}
                    {index === props.historyIndex ? " · 当前" : ""}
                  </Button>
                )
              })}
              {previewing && <output >正在只读预览历史版本，当前草稿保留。</output>}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!previewing}
                  onClick={() => {
                    props.onPreview(null)
                    setHistorySelection(null)
                  }}
                >
                  回到当前草稿
                </Button>
                <Button
                  size="sm"
                  disabled={busy || historySelection === null}
                  onClick={() =>
                    run(async () => {
                      if (historySelection === null) return
                      const value = props.history[historySelection],
                        revision = props.getSnapshot().revision
                      await props.replace(value, revision, true)
                      setHistorySelection(null)
                    })
                  }
                >
                  恢复为新草稿
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
