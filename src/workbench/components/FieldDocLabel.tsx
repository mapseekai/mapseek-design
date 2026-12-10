import React, { useState, type ReactNode } from "react"
import { IconInfoCircle } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Label } from "../ui/components/label"
import { Popover, PopoverTrigger, PopoverContent } from "../ui/components/popover"
import Doc from "./Doc"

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
                  className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground/55 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <IconInfoCircle size={13} stroke={1.75} />
                </button>
              }
            />
            <PopoverContent
              side="right"
              align="start"
              className="max-h-[70vh] w-80 max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
            >
              <Doc fieldSpec={fieldSpec as React.ComponentProps<typeof Doc>["fieldSpec"]} />
            </PopoverContent>
          </Popover>
        ) : (
          <button
            type="button"
            aria-label={docAriaLabel}
            data-wd-key={docWdKey}
            onClick={() => setOpen(true)}
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center text-muted-foreground/55 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
          >
            <IconInfoCircle size={13} stroke={1.75} />
          </button>
        ))}
    </div>
  )
}

export default FieldDocLabel
