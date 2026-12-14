import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Button } from "../../ui/components/button"
import { Textarea } from "../../ui/components/textarea"
import { ToggleGroup, ToggleGroupItem } from "../../ui/components/toggle-group"
import Modal from "./Modal"
import type { StyleSpecificationWithId } from "../../lib/definitions"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"

type ExportFormat = "json" | "png"

type ExportOptions = {
  mapStyle: StyleSpecificationWithId
  onOpenToggle(): void
  getMap?: () => MapLibreMap | null
  pngSupported?: boolean
}

function safeFileName(name: string | undefined) {
  return (name || "style").replace(/[^\p{L}\p{N}_-]/gu, "_")
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** 在下一帧渲染时读取画布，避免依赖 preserveDrawingBuffer。 */
function captureMap(map: MapLibreMap): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const onRemove = () => {
      map.off("render", onRender)
      reject(new Error("Map was removed"))
    }
    const onRender = () => {
      map.off("remove", onRemove)
      try {
        map.getCanvas().toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty"))))
      } catch (error) {
        reject(error)
      }
    }
    map.once("remove", onRemove)
    map.once("render", onRender)
    map.triggerRepaint()
  })
}

function ModalExportBody({
  mapStyle,
  onOpenToggle,
  getMap,
  pngSupported = true,
}: ExportOptions) {
  const { t } = useTranslation()
  const [format, setFormat] = useState<ExportFormat>("json")
  const [message, setMessage] = useState("")
  const [capturing, setCapturing] = useState(false)
  const json = useMemo(() => JSON.stringify(mapStyle, null, 2), [mapStyle])
  const errors = useMemo(() => validateStyleMin(mapStyle), [mapStyle])
  const hasDraftErrors = useEditorUiStore((state) => Object.keys(state.draftErrors).length > 0)
  const invalid = errors.length > 0 || hasDraftErrors
  const canCapture = pngSupported && !!getMap?.()
  const baseName = safeFileName(mapStyle.name)

  const downloadPng = async () => {
    const map = pngSupported ? getMap?.() : null
    if (!map) return
    setCapturing(true)
    setMessage("")
    try {
      const image = await captureMap(map)
      if (getMap?.() === map) saveBlob(image, `${baseName}.png`)
    } catch {
      setMessage(t("Map image could not be exported."))
    } finally {
      setCapturing(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <ToggleGroup
        aria-label={t("Export format")}
        variant="outline"
        size="sm"
        value={[format]}
        onValueChange={([next]) => {
          if (next) {
            setFormat(next as ExportFormat)
            setMessage("")
          }
        }}
      >
        <ToggleGroupItem value="json">{t("Style JSON")}</ToggleGroupItem>
        <ToggleGroupItem value="png" disabled={!canCapture}>
          {t("Map image (PNG)")}
        </ToggleGroupItem>
      </ToggleGroup>
      {!pngSupported && <p>{t("PNG export is unavailable in OpenLayers.")}</p>}
      {invalid && <p role="alert">{t("Fix validation errors before exporting.")}</p>}
      {format === "json" ? (
        <Textarea aria-label={t("Style JSON")} readOnly value={json} className="max-h-80" />
      ) : null}
      {message && <p role="status">{message}</p>}
      <div className="flex gap-2">
        {format === "json" ? (
          <>
            <Button
              disabled={invalid}
              onClick={() =>
                saveBlob(new Blob([json], { type: "application/json" }), `${baseName}.json`)
              }
            >
              {t("Download JSON")}
            </Button>
            <Button
              variant="outline"
              disabled={invalid}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(json)
                  setMessage(t("Copied"))
                } catch {
                  setMessage(t("Clipboard unavailable. Select and copy the JSON."))
                }
              }}
            >
              {t("Copy JSON")}
            </Button>
          </>
        ) : (
          <Button disabled={!canCapture || capturing} onClick={() => void downloadPng()}>
            {t("Download PNG")}
          </Button>
        )}
        <Button variant="ghost" onClick={onOpenToggle}>
          {t("Close")}
        </Button>
      </div>
    </div>
  )
}

export default function ModalExport({
  mapStyle,
  isOpen,
  onOpenToggle,
  getMap,
  pngSupported,
}: ExportOptions & { isOpen: boolean }) {
  const { t } = useTranslation()

  return (
    <Modal
      isOpen={isOpen}
      onOpenToggle={onOpenToggle}
      title={t("Export style")}
      data-wd-key="modal:export"
    >
      {isOpen ? (
        <ModalExportBody
          mapStyle={mapStyle}
          onOpenToggle={onOpenToggle}
          getMap={getMap}
          pngSupported={pngSupported}
        />
      ) : null}
    </Modal>
  )
}
