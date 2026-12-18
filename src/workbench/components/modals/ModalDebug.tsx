import React, { useMemo } from "react"
import { Trans, useTranslation } from "react-i18next"
import { Checkbox } from "../../ui/components/checkbox"
import { StyleEditorModalSection } from "../../ui/blocks/style-editor-modal/index"

import Modal from "./Modal"

export type ModalDebugProps = {
  isOpen: boolean
  renderer: string
  onChangeMaplibreGlDebug(key: string, checked: boolean): void
  onChangeOpenlayersDebug(key: string, checked: boolean): void
  onOpenToggle(): void
  maplibreGlDebugOptions?: Record<string, boolean>
  openlayersDebugOptions?: Record<string, boolean>
  mapView: {
    zoom: number
    center: {
      lng: number
      lat: number
    }
  }
}

const EMPTY_DEBUG_OPTIONS: Record<string, boolean> = {}

const ModalDebug: React.FC<ModalDebugProps> = ({
  isOpen,
  renderer,
  onChangeMaplibreGlDebug,
  onChangeOpenlayersDebug,
  onOpenToggle,
  maplibreGlDebugOptions = EMPTY_DEBUG_OPTIONS,
  openlayersDebugOptions = EMPTY_DEBUG_OPTIONS,
  mapView,
}) => {
  const { t } = useTranslation()

  const osmLinkData = useMemo(() => {
    const osmZoom = Math.round(mapView.zoom) + 1
    const osmLon = +mapView.center.lng.toFixed(5)
    const osmLat = +mapView.center.lat.toFixed(5)
    return { osmZoom, osmLon, osmLat }
  }, [mapView])

  return (
    <Modal data-wd-key="modal:debug" isOpen={isOpen} onOpenToggle={onOpenToggle} title={t("Debug")}>
      <StyleEditorModalSection title={t("Options")}>
        {renderer === "mlgljs" && (
          <ul className="flex flex-col gap-2">
            {Object.entries(maplibreGlDebugOptions).map(([key, val]) => (
              <li key={key}>
                <label className="flex cursor-pointer items-center gap-2 p-1 transition-colors hover:bg-accent/50">
                  <Checkbox
                    checked={val}
                    onCheckedChange={(checked) => onChangeMaplibreGlDebug(key, checked === true)}
                  />
                  <span className="text-body-md-medium">{key}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {renderer === "ol" && (
          <ul className="flex flex-col gap-2">
            {Object.entries(openlayersDebugOptions).map(([key, val]) => (
              <li key={key}>
                <label className="flex cursor-pointer items-center gap-2 p-1 transition-colors hover:bg-accent/50">
                  <Checkbox
                    checked={val}
                    onCheckedChange={(checked) => onChangeOpenlayersDebug(key, checked === true)}
                  />
                  <span className="text-body-md-medium">{key}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </StyleEditorModalSection>
      <StyleEditorModalSection title={t("Links")}>
        <p className="text-body-md text-muted-foreground">
          <Trans t={t}>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={`https://www.openstreetmap.org/#map=${osmLinkData.osmZoom}/${osmLinkData.osmLat}/${osmLinkData.osmLon}`}
              className="font-medium text-primary hover:underline"
            >
              Open in OSM
            </a>
            . Opens the current view on openstreetmap.org
          </Trans>
        </p>
      </StyleEditorModalSection>
    </Modal>
  )
}

export default ModalDebug
