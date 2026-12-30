import { useEffect, useRef, useState, type RefObject } from "react"
import { useTranslation } from "react-i18next"
import { Separator } from "../ui/components/separator"

export const panels = {
  history: { storageKey: "mapseek:tool-history-width", minWidth: 320, maxWidth: 720, label: "Resize history panel" },
  notes: { storageKey: "mapseek:tool-notes-width", minWidth: 320, maxWidth: 720, label: "Resize map notes panel" },
  pick: { storageKey: "mapseek:tool-pick-width", minWidth: 320, maxWidth: 720, label: "Resize feature styling panel" },
  ai: { storageKey: "mapseek:tool-ai-width", minWidth: 320, maxWidth: 720, label: "Resize AI cartography panel" },
  list: { storageKey: "mapseek:layer-list-width", minWidth: 208, maxWidth: 640, label: "Resize layer list" },
  editor: { storageKey: "mapseek:layer-editor-width", minWidth: 280, maxWidth: 640, label: "Resize layer editor" },
  sources: { storageKey: "mapseek:sources-width", minWidth: 280, maxWidth: 640, label: "Resize data sources panel" },
  fonts: { storageKey: "mapseek:fonts-width", minWidth: 280, maxWidth: 640, label: "Resize fonts panel" },
  icons: { storageKey: "mapseek:icons-width", minWidth: 280, maxWidth: 640, label: "Resize icons panel" },
  styles: { storageKey: "mapseek:styles-width", minWidth: 280, maxWidth: 640, label: "Resize style library" },
  settings: { storageKey: "mapseek:settings-width", minWidth: 280, maxWidth: 640, label: "Resize settings panel" },
  codeEditor: { storageKey: "mapseek:code-editor-width", minWidth: 280, maxWidth: 1280, label: "Resize code editor" },
}
export type Panel = keyof typeof panels

export function readPanelWidth(kind: Panel) {
  const { storageKey, minWidth, maxWidth } = panels[kind]
  try {
    const width = Number(localStorage.getItem(storageKey))
    if (width >= minWidth && width <= maxWidth) return width
  } catch {
    // Browser storage can be disabled.
  }
  return null
}

export function PanelResizeHandle({ kind, panel, mapPanel, rtl, startEdge = false, onChange }: {
  kind: Panel
  panel: RefObject<HTMLDivElement | null>
  mapPanel: RefObject<HTMLDivElement | null>
  rtl: boolean
  startEdge?: boolean
  onChange: (width: number | null) => void
}) {
  const { t } = useTranslation()
  const { storageKey, minWidth, maxWidth } = panels[kind]
  const label = t(panels[kind].label)
  const drag = useRef<{ id: number; x: number; width: number } | null>(null)
  const [size, setSize] = useState({ width: minWidth, max: maxWidth })
  const direction = rtl !== startEdge ? -1 : 1

  useEffect(() => {
    const node = panel.current
    const map = mapPanel.current
    if (!node || !map) return
    const measure = () => {
      if (!node.offsetWidth) return
      // Leave room for the map regardless of the editor and rail widths.
      const available = node.offsetWidth + map.clientWidth - 320
      const max = Math.max(minWidth, Math.min(maxWidth, available))
      setSize({ width: node.offsetWidth, max })
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    observer.observe(map)
    return () => observer.disconnect()
  }, [panel, mapPanel, minWidth, maxWidth])

  const clamp = (width: number) => Math.max(minWidth, Math.min(size.max, Math.round(width)))
  const commit = (width: number | null) => {
    onChange(width)
    try {
      if (width === null) localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, String(width))
    } catch {
      // Keep the in-memory preference for this session.
    }
  }

  return (
    <Separator orientation="vertical" tabIndex={0} aria-label={label}
      title={t("Drag to resize. Double-click to reset.")}
      aria-valuemin={minWidth} aria-valuemax={size.max} aria-valuenow={size.width}
      data-resize-handle=""
      className={`absolute inset-y-0 z-10 hidden cursor-col-resize touch-none select-none sm:block ${startEdge ? "-start-px" : "-end-px"}`}
      onGotPointerCapture={event => { event.currentTarget.dataset.resizing = "true" }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || !panel.current) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { id: event.pointerId, x: event.clientX, width: panel.current.offsetWidth }
      }}
      onPointerMove={event => {
        const start = drag.current
        if (start?.id === event.pointerId) onChange(clamp(start.width + direction * (event.clientX - start.x)))
      }}
      onPointerUp={event => {
        const start = drag.current
        if (start?.id !== event.pointerId) return
        drag.current = null
        if (event.clientX !== start.x) commit(clamp(start.width + direction * (event.clientX - start.x)))
      }}
      onLostPointerCapture={event => {
        delete event.currentTarget.dataset.resizing
        drag.current = null
      }}
      onDoubleClick={() => commit(null)}
      onKeyDown={event => {
        const step = event.shiftKey ? 32 : 8
        switch (event.key) {
          case "ArrowLeft": commit(clamp(size.width - direction * step)); break
          case "ArrowRight": commit(clamp(size.width + direction * step)); break
          case "Home": commit(minWidth); break
          case "End": commit(size.max); break
          case "Enter": commit(null); break
          default: return
        }
        event.preventDefault()
      }}
    />
  )
}
