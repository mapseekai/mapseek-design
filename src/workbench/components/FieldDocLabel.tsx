import React, { useState, type ReactNode } from "react"
import { IconInfoCircle } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Label } from "../ui/components/label"
import { Popover, PopoverTrigger, PopoverContent } from "../ui/components/popover"
import { lazyPanel } from "./lazy-panel"

export const Doc = lazyPanel(
  () => import("./Doc"),
  "Loading documentation…",
  "Could not open documentation.",
  function DocPreview({ fieldSpec }) {
    const { t } = useTranslation()
    return <div className="text-body-sm leading-snug text-muted-foreground">
      {t(fieldSpec.doc || fieldSpec.docUrlLinkText || "Loading documentation…")}
    </div>
  },
)

export const preloadDocumentation = Doc.preload

type FieldDocLabelProps = {
  label: ReactNode
  fieldSpec?: {
    doc?: string
    values?: Record<string, { doc?: string }>
    "sdk-support"?: Record<string, Record<string, string>>
    docUrl?: string
    docUrlLinkText?: string
  }
}

const hasDocContent = (fs: FieldDocLabelProps["fieldSpec"]) =>
  !!(fs && (fs.doc || fs["sdk-support"] || fs.docUrl))

const FieldDocLabel: React.FC<FieldDocLabelProps> = ({ label, fieldSpec }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (!label) return null

  const showDocButton = hasDocContent(fieldSpec)
  const docAriaLabel =
    typeof label === "string"
      ? t("{{label}} documentation", { label })
      : t("Field documentation")
  const docWdKey = typeof label === "string" ? `field-doc-button-${label}` : "field-doc-button"

  return (
    <div className="flex items-center gap-1">
      <Label tone="muted" className="min-w-0 wrap-anywhere">{label}</Label>
      {showDocButton &&
        (open ? (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="subtle"
                  size="icon-xs"
                  aria-label={docAriaLabel}
                  data-wd-key={docWdKey}
                  className="size-4"
                >
                  <IconInfoCircle size={13} stroke={1.75} />
                </Button>
              }
            />
            <PopoverContent
              side="right"
              align="start"
              className="max-h-70vh w-auto max-w-doc-popover overflow-y-auto"
            >
              {fieldSpec && <Doc fieldSpec={fieldSpec} />}
            </PopoverContent>
          </Popover>
        ) : (
          <Button
            type="button"
            variant="subtle"
            size="icon-xs"
            aria-label={docAriaLabel}
            data-wd-key={docWdKey}
            onPointerEnter={preloadDocumentation}
            onFocus={preloadDocumentation}
            onClick={() => setOpen(true)}
            className="size-4"
          >
            <IconInfoCircle size={13} stroke={1.75} />
          </Button>
        ))}
    </div>
  )
}

export default FieldDocLabel
