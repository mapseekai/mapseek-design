import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Alert, AlertDescription } from "../../ui/components/alert"
import { Button } from "../../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../../ui/components/dialog"
import { Tabs, TabsList, TabsTrigger } from "../../ui/components/tabs"
import { Textarea } from "../../ui/components/textarea"
import type { StyleSpecificationWithId } from "../../lib/definitions"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"

type ExportFormat = "json" | "png"

type ExportOptions = {
  mapStyle: StyleSpecificationWithId
  onOpenToggle(): void
  getMap?: () => MapLibreMap | null
}

function safeFileName(name: unknown) {
  return (typeof name === "string" && name ? name : "style").replace(/[^\p{L}\p{N}_-]/gu, "_")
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
}: ExportOptions) {
  const { t } = useTranslation()
  const [format, setFormat] = useState<ExportFormat>("json")
  const [message, setMessage] = useState("")
  const [capturing, setCapturing] = useState(false)
  const json = useMemo(() => JSON.stringify(mapStyle, null, 2), [mapStyle])
  const errors = useMemo(() => validateStyleMin(mapStyle), [mapStyle])
  const hasDraftErrors = useEditorUiStore((state) => Object.keys(state.draftErrors).length > 0)
  const invalid = errors.length > 0 || hasDraftErrors
  const canCapture = !!getMap?.()
  const baseName = safeFileName(mapStyle.name)

  const downloadPng = async () => {
    const map = getMap?.()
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
    <>
      <DialogBody>
        <div className="flex flex-col gap-3">
          <Tabs
            value={format}
            onValueChange={(next) => {
              if (next === "json" || next === "png") {
                setFormat(next)
                setMessage("")
              }
            }}
          >
            <TabsList aria-label={t("Export format")} className="w-fit">
              <TabsTrigger value="json">{t("Style JSON")}</TabsTrigger>
              <TabsTrigger value="png" disabled={!canCapture}>
                {t("Map image (PNG)")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
          {invalid && (
            <Alert variant="destructive">
              <AlertDescription>{t("Fix validation errors before exporting.")}</AlertDescription>
            </Alert>
          )}
          {format === "json" ? (
            <Textarea
              aria-label={t("Style JSON")}
              readOnly
              value={json}
              className="max-h-80"
            />
          ) : null}
          {message && (
            <output className="text-body-sm text-muted-foreground">{message}</output>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onOpenToggle}>
          {t("Close")}
        </Button>
        {format === "json" ? (
          <>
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
            <Button
              disabled={invalid}
              onClick={() =>
                saveBlob(new Blob([json], { type: "application/json" }), `${baseName}.json`)
              }
            >
              {t("Download JSON")}
            </Button>
          </>
        ) : (
          <Button disabled={!canCapture || capturing} onClick={() => void downloadPng()}>
            {t("Download PNG")}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

export default function ModalExport({
  mapStyle,
  isOpen,
  onOpenToggle,
  getMap,
}: ExportOptions & { isOpen: boolean }) {
  const { t } = useTranslation()

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onOpenToggle()
      }}
    >
      <DialogContent title={t("Export style")} width="42rem" data-wd-key="modal:export">
        {isOpen ? (
          <ModalExportBody
            mapStyle={mapStyle}
            onOpenToggle={onOpenToggle}
            getMap={getMap}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
