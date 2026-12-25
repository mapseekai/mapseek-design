import React, { useMemo } from "react"
import { IconWand } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { parsePropertyStyle, type StyleModeId } from "../../../style-property-mode"
import type { StyleFieldSpec } from "../../../style-spec-types"
import FieldJson from "../FieldJson"
import { StructuredExpressionEditor } from "../StructuredValueEditor"

type ExpressionStylingSectionProps = {
  fieldName: string
  fieldType: string
  fieldSpec: StyleFieldSpec | undefined
  value: unknown
  onChange(next: unknown): void
  onInvalidChange?(invalid: boolean): void
  onSwitchVisualMode?(mode: StyleModeId): void
}

export const ExpressionStylingSection: React.FC<ExpressionStylingSectionProps> = ({
  fieldName,
  fieldType,
  fieldSpec,
  value,
  onChange,
  onSwitchVisualMode,
  onInvalidChange,
}) => {
  const { t } = useTranslation()
  const detectedVisualMode = useMemo(() => {
    const parsed = parsePropertyStyle(value, fieldSpec, fieldName)
    if (
      parsed.mode === "zoom" ||
      parsed.mode === "property" ||
      parsed.mode === "zoom_property" ||
      parsed.mode === "line_gradient"
    ) {
      return parsed.mode
    }
    return null
  }, [value, fieldSpec, fieldName])

  const outputType: string | undefined = fieldSpec?.type
  const isSpecialized =
    (outputType === "formatted" && Array.isArray(value) && value[0] === "format") ||
    (outputType === "resolvedImage" &&
      Array.isArray(value) &&
      (value[0] === "image" ||
        (value[0] === "coalesce" &&
          value.slice(1).every((item) => Array.isArray(item) && item[0] === "image"))))

  return (
    <div className="flex flex-col gap-3">
      {detectedVisualMode && onSwitchVisualMode && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5">
          <span className="text-body-sm text-muted-foreground">
            {t("Compatible with visual editor")}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onSwitchVisualMode(detectedVisualMode)}
          >
            <IconWand data-icon="inline-start" stroke={1.75} />
            {t("Edit visually")}
          </Button>
        </div>
      )}

      {isSpecialized && (
        <StructuredExpressionEditor value={value} spec={fieldSpec} onChange={onChange} />
      )}

      <FieldJson
        lintType="expression"
        onInvalidChange={onInvalidChange}
        spec={fieldSpec}
        propertyKey={fieldName}
        propertyType={fieldType}
        value={value}
        onChange={onChange}
      />
    </div>
  )
}
