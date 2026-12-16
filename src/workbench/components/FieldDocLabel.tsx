import React, { useState, type ReactNode } from "react"
import { IconInfoCircle } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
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
      <Label tone="muted">{label}</Label>
      {showDocButton &&
        (open ? (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-label={docAriaLabel}
                  data-wd-key={docWdKey}
                  className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground/55 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <IconInfoCircle size={13} stroke={1.75} />
                </button>
              }
            />
            <PopoverContent
              side="right"
              align="start"
              className="max-h-70vh max-w-doc-popover w-80 overflow-y-auto"
            >
              {fieldSpec && <Doc fieldSpec={fieldSpec} />}
            </PopoverContent>
          </Popover>
        ) : (
          <button
            type="button"
            aria-label={docAriaLabel}
            data-wd-key={docWdKey}
            onPointerEnter={preloadDocumentation}
            onFocus={preloadDocumentation}
            onClick={() => setOpen(true)}
            className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground/55 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
          >
            <IconInfoCircle size={13} stroke={1.75} />
          </button>
        ))}
    </div>
  )
}

export default FieldDocLabel
