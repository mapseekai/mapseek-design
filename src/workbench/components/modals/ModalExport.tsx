import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import { Alert, AlertDescription } from "../../ui/components/alert"
import { Button } from "../../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../../ui/components/dialog"
import { Textarea } from "../../ui/components/textarea"
import type { StyleSpecificationWithId } from "../../lib/definitions"
import { safeFileName, saveBlob } from "../../lib/export-style"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"

type ExportOptions = {
  mapStyle: StyleSpecificationWithId
  onOpenToggle(): void
}

function ModalExportBody({ mapStyle, onOpenToggle }: ExportOptions) {
  const { t } = useTranslation()
  const [message, setMessage] = useState("")
  const json = useMemo(() => JSON.stringify(mapStyle, null, 2), [mapStyle])
  const errors = useMemo(() => validateStyleMin(mapStyle), [mapStyle])
  const hasDraftErrors = useEditorUiStore((state) => Object.keys(state.draftErrors).length > 0)
  const invalid = errors.length > 0 || hasDraftErrors
  const baseName = safeFileName(mapStyle.name)

  return (
    <>
      <DialogBody>
        <div className="flex flex-col gap-3">
          {invalid && (
            <Alert variant="destructive">
              <AlertDescription>{t("Fix validation errors before exporting.")}</AlertDescription>
            </Alert>
          )}
          <Textarea
            aria-label={t("Style JSON")}
            readOnly
            value={json}
            className="max-h-80"
          />
          {message && (
            <output className="text-body-sm text-muted-foreground">{message}</output>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onOpenToggle}>
          {t("Close")}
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
        <Button
          disabled={invalid}
          onClick={() =>
            saveBlob(new Blob([json], { type: "application/json" }), `${baseName}.json`)
          }
        >
          {t("Download JSON")}
        </Button>
      </DialogFooter>
    </>
  )
}

export default function ModalExport({
  mapStyle,
  isOpen,
  onOpenToggle,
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
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
