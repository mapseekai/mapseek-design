import { IconArrowUp, IconCheck, IconPlus, IconTypography, IconX } from "@tabler/icons-react"
import { useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import type { InputFontProps } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Popover, PopoverContent, PopoverTitle, PickerTrigger } from "../ui/components/popover"
import { Select } from "../ui/components/select"
export type { InputFontProps }

export default function InputFont(props: InputFontProps) {
  const { t } = useTranslation()
  const searchInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState("all")
  const [search, setSearch] = useState("")
  const [target, setTarget] = useState(0)
  const names = useEditorUiStore(state => state.fontNames)
  const glyphs = useEditorUiStore(state => state.spec.$root.glyphs?.values)
  const custom = useEditorUiStore(state => state.customFonts)
  const service = useMemo(() => [...new Set([
    ...Object.keys(names), ...(props.fonts ?? []),
    ...(Array.isArray(glyphs) ? glyphs.filter((name): name is string => typeof name === "string") : []),
  ])], [names, glyphs, props.fonts])
  const label = (id: string) => Object.hasOwn(names, id) ? names[id] : id
  const available = source === "custom" ? custom : source === "service" ? service : [...new Set([...service, ...custom])]
  const stack = Array.isArray(props.value) ? props.value : service.length ? [] : props.default ?? []
  const query = search.trim()
  const lower = query.toLowerCase()
  const matches = open ? available.filter(id =>
    id.toLowerCase().includes(lower) || label(id).toLowerCase().includes(lower)) : []
  const index = Math.min(target, stack.length)
  const choose = (id: string) => {
    const next = [...stack]
    const previous = next.indexOf(id)
    if (previous !== -1 && previous !== index) {
      if (index === next.length) return
      next[previous] = next[index]
    }
    next[index] = id
    props.onChange(next)
    setOpen(false)
  }
  const manual = query && !matches.some(id => id === query || label(id) === query)
  const title = t("Choose font from source")
  return (
    <Popover open={open} onOpenChange={next => {
      if (next) {
        setSearch("")
        setSource("all")
        setTarget(0)
      }
      setOpen(next)
    }}>
      <PickerTrigger
        style={props.style}
        aria-label={title}
        title={stack.map(label).join(" → ") || title}
        variant="field"
      >
        <IconTypography size={14} className="shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-start">{stack.length ? label(stack[0]) : title}</span>
        {stack.length > 1 && <span className="shrink-0 text-primary">+{stack.length - 1}</span>}
      </PickerTrigger>
      <PopoverContent initialFocus={searchInput} side="right" align="start" sideOffset={40} className="max-w-screen-gutter w-80 max-h-popover-styling overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <PopoverTitle>{title}</PopoverTitle>
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-body-sm text-muted-foreground">{t("Font source")}</span>
            <Select size="sm" className="w-32 min-w-0" aria-label={t("Font source")} value={source} onValueChange={setSource}>
              <Select.Item value="all">{t("All")}</Select.Item>
              <Select.Item value="service">{t("Font service")}</Select.Item>
              <Select.Item value="custom">{t("Custom fonts")}</Select.Item>
            </Select>
          </div>
        </div>
        {stack.length > 0 && (
          <fieldset className="w-full min-w-0 space-y-1 border-y border-border py-2" aria-label={t("Font priority")}>
            {stack.map((id, i) => (
              <div key={i} className="flex min-w-0 items-center gap-1">
                <button type="button" title={label(id)} aria-pressed={index === i}
                  className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 text-body-sm hover:bg-muted aria-pressed:bg-selection-bg aria-pressed:text-primary"
                  onClick={() => { setTarget(i); setSearch("") }}>
                  <span className="w-14 shrink-0 text-start">{t(i ? "Fallback font" : "Primary font")}</span>
                  <span className="min-w-0 truncate text-start">{label(id)}</span>
                </button>
                <Button size="icon-xs" variant="ghost" disabled={!i} aria-label={t("Move font up")} onClick={() => {
                  const next = [...stack]
                  next.splice(i - 1, 0, ...next.splice(i, 1))
                  props.onChange(next)
                  setTarget(i - 1)
                }}><IconArrowUp /></Button>
                <Button size="icon-xs" variant="ghost" aria-label={t("Remove font")} onClick={() => {
                  props.onChange(stack.filter((_, k) => k !== i))
                  setTarget(0)
                }}><IconX /></Button>
              </div>
            ))}
            <Button size="sm" variant="dashed" className="w-full"
              aria-pressed={index === stack.length} onClick={() => { setTarget(stack.length); setSearch("") }}>
              <IconPlus />{t("Add fallback font")}
            </Button>
          </fieldset>
        )}
        <Input ref={searchInput} controlSize="sm" placeholder={t("Search or enter a font name")} aria-label={t("Search fonts")}
          value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing || !query) return
            e.preventDefault()
            choose(matches.find(id => id === query || label(id) === query) ?? query)
          }} />
        {manual && <Button size="sm" variant="ghost-primary" className="justify-start" onClick={() => choose(query)}>
          <IconPlus />{t("Use font name")}<span className="truncate">{query}</span>
        </Button>}
        {matches.length > 0 ? (
          <div className="max-h-48 shrink-0 overflow-y-auto">
            {matches.map(id => (
              <button type="button" key={id} title={id} disabled={index === stack.length && stack.includes(id)}
                aria-pressed={stack[index] === id}
                className="flex h-8 w-full cursor-pointer items-center gap-2 px-2 text-body-sm hover:bg-muted disabled:opacity-50 aria-pressed:bg-selection-bg aria-pressed:text-primary"
                onClick={() => choose(id)}>
                <IconTypography size={14} className="shrink-0" />
                <span className="min-w-0 truncate text-start">{label(id)}</span>
                {stack[index] === id && <IconCheck size={14} className="ms-auto shrink-0" />}
              </button>
            ))}
          </div>
        ) : !manual && <p className="py-2 text-center text-body-sm text-muted-foreground">{t(query ? "No matching fonts." : "No fonts available.")}</p>}
        <Button variant="outline" size="sm" type="button" onClick={() => {
          setOpen(false)
          useEditorUiStore.getState().setActiveSideView("fonts")
        }}>{t("Manage fonts")}</Button>
      </PopoverContent>
    </Popover>
  )
}
