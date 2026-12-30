import { useEffect, useEffectEvent } from "react"
import { useTranslation } from "react-i18next"
import { Marker, type Map as MapLibreMap } from "maplibre-gl"
import { isTextNote, type MapNote } from "../lib/map-design-notes"

export function useNoteMarkers(
  map: MapLibreMap | null,
  notes: MapNote[],
  onOpen: (note: MapNote) => void,
  activeId?: string,
  order?: Map<string, number>,
) {
  const { t } = useTranslation()
  const open = useEffectEvent(onOpen)
  useEffect(() => {
    if (!map) return
    const markers = notes.flatMap((note, position) => {
      if (isTextNote(note) || (note.resolved && note.id !== activeId)) return []
      const index = order?.get(note.id) ?? position
      const element = document.createElement("button")
      element.textContent = String(index + 1)
      element.className =
        "cursor-pointer rounded-full size-7 shadow-map-float border-2 border-card font-mono text-body-sm-medium focus-visible:outline-ring " +
        (note.resolved ? "bg-muted-foreground text-background" : "bg-primary text-primary-foreground")
      element.setAttribute("aria-label", t("Note {{index}}: {{text}}", { index: index + 1, text: note.text.slice(0, 80) }))
      element.addEventListener("click", (event) => {
        event.stopPropagation()
        open(note)
      })
      return new Marker({ element }).setLngLat(note.target.anchor).addTo(map)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, notes, activeId, order, t])
}
