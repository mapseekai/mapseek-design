import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react"
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"
import { IconAt } from "@tabler/icons-react"
import type { StyleSpecificationWithId } from "../lib/definitions"
import { layerTypeLabelKey } from "../lib/layer-names"
import { Compartment, EditorState, StateField } from "@codemirror/state"
import { Decoration, EditorView, keymap, placeholder } from "@codemirror/view"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import IconLayer from "./IconLayer"

type Layers = StyleSpecificationWithId["layers"]
const simple = /^[\p{L}\p{M}\p{N}_-]+$/u
export function layerReference(id: string) {
  return "@" + (simple.test(id) ? id : JSON.stringify(id))
}

// Parse only unambiguous references to IDs that exist in this draft.
function mentionRanges(text: string, ids: ReadonlySet<string>) {
  const matches: { start: number; end: number; id: string }[] = []
  for (const match of text.matchAll(/(?<![\w.])[@＠]("(?:[^"\\]|\\.)*"|[\p{L}\p{M}\p{N}_-]+)/gu)) {
    try {
      const id = match[1].startsWith('"') ? JSON.parse(match[1]) : match[1]
      if (ids.has(id)) matches.push({ start: match.index, end: match.index + match[0].length, id })
    } catch {
      /* Unfinished quoted ID. */
    }
  }
  return matches
}

export function referencedLayers(text: string, layers: Layers) {
  return [...new Set(mentionRanges(text, new Set(layers.map((l) => l.id))).map((m) => m.id))]
}

// Only the transcript separates references. Keep the original prompt for the model and history.
export function layerMessageText(text: string, ids: readonly string[]) {
  const mentions = mentionRanges(text, new Set(ids))
  if (!mentions.length) return text

  // A leading list such as “@街区 和 @河流” is already represented by the tag row.
  // Keep inline names when different parts of a sentence address different layers.
  let offset = 0
  let leadingList = mentions[0].start === 0
  const parts: string[] = []
  for (const { start, end, id } of mentions) {
    const between = text.slice(offset, start)
    if (!/^[\s、,，&]*(?:(?:和|与|及|and)\s*)?$/iu.test(between)) leadingList = false
    parts.push(between, id)
    offset = end
  }
  const rest = text.slice(offset)
  if (leadingList) return rest.replace(/^[\s、,，:：]+/u, "")
  return parts.join("") + rest
}

const rowHeight = 34
const menuHeight = 224
const overscan = 3

type Props = {
  layers: Layers
  value: string
  disabled: boolean
  hidePlaceholder?: boolean
  onChange: (text: string) => void
  onSend: () => void
  composer: RefObject<HTMLElement | null>
  container: RefObject<HTMLDivElement | null>
}
export function LayerMentionInput({
  layers,
  value,
  disabled,
  hidePlaceholder = false,
  onChange,
  onSend,
  composer: composerRef,
  container,
}: Props) {
  const { t } = useTranslation()
  const ids = useMemo(() => new Set(layers.map((l) => l.id)), [layers])
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const hint = useMemo(() => placeholder(t("Describe styling requirements, type @ to select a layer")), [t])
  const config = useMemo(() => new Compartment(), [])
  const latest = useRef({ value, onChange })
  useLayoutEffect(() => {
    latest.current = { value, onChange }
  })
  const listId = useId()
  const [token, setToken] = useState<{ start: number; end: number; text: string } | null>(null)
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const [firstVisible, setFirstVisible] = useState(0)

  const composing = useRef(false)
  const open = !!token && token.text === value && !disabled
  const query = open ? value.slice(token.start + 1, token.end).toLowerCase() : ""
  const options = useMemo(() => {
    if (!open) return []
    const ordered = layers.slice().reverse()
    if (!query) return ordered
    const prefix = [],
      other = []
    for (const layer of ordered) {
      const id = layer.id.toLowerCase()
      if (id.startsWith(query)) prefix.push(layer)
      else if (id.includes(query)) other.push(layer)
    }
    return [...prefix, ...other]
  }, [layers, query, open])
  const active = Math.max(0, Math.min(index, options.length - 1))
  useLayoutEffect(() => {
    const viewport = list.current
    if (!viewport) return
    const top = active * rowHeight
    const bottom = top + rowHeight + 8 // Include the menu's vertical padding.
    const height = viewport.clientHeight || menuHeight
    if (top < viewport.scrollTop) viewport.scrollTop = top
    else if (bottom > viewport.scrollTop + height) viewport.scrollTop = bottom - height
    setFirstVisible(Math.floor(viewport.scrollTop / rowHeight))
  }, [active, options])

  const start = Math.max(0, firstVisible - overscan)
  const end = Math.min(options.length, firstVisible + Math.ceil(menuHeight / rowHeight) + overscan + 1)
  const rows = []
  for (let i = start; i < end; i++) rows.push(i)
  // Manual scrolling must keep the editor's aria-activedescendant mounted.
  if (options.length && active < start) rows.unshift(active)
  else if (options.length && active >= end) rows.push(active)

  function update(view: EditorView) {
    const text = view.state.doc.toString()
    const { head: end, empty } = view.state.selection.main
    const match = /(?<![\w.])[@＠][^\s@＠"，。；！？、]*$/u.exec(text.slice(0, end))
    setToken(match && empty ? { start: match.index, end, text } : null)
    setIndex(0)
  }
  const createBase = useCallback(
    () => [
      EditorView.lineWrapping,
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) {
          latest.current.onChange(u.state.doc.toString())
          if (!composing.current) update(u.view)
        } else if (u.selectionSet && !composing.current) setToken(null)
      }),
    ],
    [],
  )
  useLayoutEffect(() => {
    const view = new EditorView({
      parent: host.current ?? undefined,
      doc: latest.current.value,
      extensions: [createBase(), config.of([])],
    })
    composerRef.current = view.contentDOM
    editor.current = view
    return () => {
      composerRef.current = null
      editor.current = null
      view.destroy()
    }
  }, [composerRef, config, createBase])

  const tags = useMemo(() => {
    const build = (state: EditorState) =>
      Decoration.set(
        mentionRanges(state.doc.toString(), ids).map(({ id, start, end }) =>
          Decoration.mark({ tagName: "mark", attributes: { "data-layer-mention": id } }).range(start, end),
        ),
      )
    const decorations = StateField.define({
      create: build,
      update: (prev, tr) => (tr.docChanged ? build(tr.state) : prev),
      provide: (field) => EditorView.decorations.from(field),
    })
    return [decorations, EditorView.atomicRanges.of((view) => view.state.field(decorations))]
  }, [ids])

  useLayoutEffect(() => {
    const view = editor.current
    if (!view) return
    view.dispatch({
      effects: config.reconfigure([
        tags,
        hidePlaceholder ? [] : hint,
        EditorView.editable.of(!disabled),
        EditorState.readOnly.of(disabled),
        EditorView.contentAttributes.of({
          "aria-label": t("Styling prompt"),
          "data-slot": "input-group-control",
          "aria-autocomplete": "list",
          "aria-disabled": String(disabled),
          ...(open ? { "aria-controls": listId } : {}),
          ...(open && options.length ? { "aria-activedescendant": listId + "-" + active } : {}),
        }),
      ]),
    })
  }, [tags, config, hidePlaceholder, hint, disabled, open, listId, active, options.length, t])
  useLayoutEffect(() => {
    const view = editor.current
    if (!view) return
    if (view.state.doc.toString() === value) return
    // External prompt changes (send, new conversation) start a fresh undo history.
    view.setState(
      EditorState.create({
        doc: value,
        selection: { anchor: value.length },
        extensions: [createBase(), config.of(config.get(view.state) ?? [])],
      }),
    )
    setToken(null)
  }, [value, createBase, config])

  function replace(from: number, to: number, insert: string) {
    const view = editor.current
    if (!view) return
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
      scrollIntoView: true,
    })
    setToken(null)
    view.focus()
  }
  function choose(id: string) {
    if (!token) return
    replace(token.start, token.end, layerReference(id) + (/^\s/.test(value.slice(token.end)) ? "" : " "))
  }
  return (
    <>
      <div
        ref={host}
        className="w-full min-w-0 text-body-sm"
        data-wd-key="layer-composer"
        onBlur={() => setToken(null)}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={() => {
          composing.current = false
          if (editor.current) update(editor.current)
        }}
        onKeyDownCapture={(e) => {
          if (disabled) return
          if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) {
            if (e.key === "Enter") e.stopPropagation()
            return
          }
          if (!editor.current) return
          const { head, empty } = editor.current.state.selection.main
          if (
            !open &&
            empty &&
            e.key === "Backspace" &&
            value[head - 1] === " " &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey
          ) {
            const tag = mentionRanges(value, ids).find((m) => m.end === head - 1)
            if (tag) {
              e.preventDefault()
              e.stopPropagation()
              replace(tag.start, head, "")
              return
            }
          }
          if (open) {
            if (e.key === "Escape") {
              e.preventDefault()
              e.stopPropagation()
              setToken(null)
              return
            }
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault()
              e.stopPropagation()
              if (options.length)
                setIndex((active + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length)
              return
            }
            if (!e.shiftKey && (e.key === "Enter" || (e.key === "Tab" && options.length))) {
              e.preventDefault()
              e.stopPropagation()
              if (options[active]) choose(options[active].id)
              return
            }
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            e.stopPropagation()
            onSend()
          }
        }}
      />
      {open &&
        container.current &&
        createPortal(
          <div
            className="absolute inset-x-3 bottom-full z-20 overflow-hidden rounded-lg border border-border bg-popover text-body-sm text-popover-foreground shadow-(--elevation-popup)"
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-body-md-strong">
              <IconAt className="size-4 text-primary" />
              {t("Select layer")}
              <span className="ms-auto text-body-sm text-muted-foreground">
                {options.length} / {layers.length}
              </span>
            </div>
            <div
              ref={list}
              role="listbox"
              aria-label={t("Referenceable layers")}
              id={listId}
              className="max-h-(--menu-height) overflow-y-auto overscroll-contain p-1"
              style={{
                "--menu-height": menuHeight + "px",
                "--row-height": rowHeight + "px",
                "--list-height": options.length * rowHeight + "px",
              } as CSSProperties}
              onScroll={(event) => setFirstVisible(Math.floor(event.currentTarget.scrollTop / rowHeight))}
            >
              <ul role="presentation" className="relative h-(--list-height)">
                {rows.map((i) => {
                  const layer = options[i]
                  return (
                    <li
                      key={layer.id}
                      id={listId + "-" + i}
                      role="option"
                      aria-posinset={i + 1}
                      aria-setsize={options.length}
                      aria-selected={i === active}
                      onClick={() => choose(layer.id)}
                      style={{ "--row-top": i * rowHeight + "px" } as CSSProperties}
                      className="absolute inset-x-0 top-(--row-top) flex h-(--row-height) cursor-pointer items-center gap-2 rounded-sm px-2 hover:bg-accent/50 aria-selected:bg-selection-bg aria-selected:text-primary"
                    >
                      <IconLayer type={layer.type} />
                      <span title={layer.id} className="min-w-0 flex-1 truncate">
                        {layer.id}
                      </span>
                      <span className="shrink-0 text-muted-foreground">{t(layerTypeLabelKey(layer.type))}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
            {!options.length && (
              <p role="status" className="px-3 pb-3 text-muted-foreground">
                {layers.length ? t("No matching layers found") : t("No layers in current map")}
              </p>
            )}
          </div>,
          container.current,
        )}
    </>
  )
}
