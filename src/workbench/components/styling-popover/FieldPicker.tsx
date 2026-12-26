import React from "react"
import { useTranslation } from "react-i18next"
import { InputString } from "../../ui/blocks/form-inputs/index"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import InputSelect from "../InputSelect"

type FieldPickerProps = {
  value: string
  layerFields: LayerFieldMetadata[]
  onChange(property: string): void
}

const CUSTOM_FIELD_SENTINEL = "__MUSE_CUSTOM_FIELD__"

export const FieldPicker: React.FC<FieldPickerProps> = ({ value, layerFields, onChange }) => {
  const { t } = useTranslation()
  const [customFrom, setCustomFrom] = React.useState<string>()
  const known = customFrom !== value && layerFields.some((f) => f.name === value)

  const formatFieldOption = (f: LayerFieldMetadata) => {
    const typeText =
      f.inferredType === "number"
        ? t("Numeric")
        : f.inferredType === "string"
          ? t("String")
          : f.inferredType === "boolean"
            ? t("Boolean")
            : null
    const parts = [f.name]
    if (typeText) parts.push(typeText)
    if (f.sampleValues.length > 0) parts.push(`${f.sampleValues.length}`)
    return parts.join(" · ")
  }

  return (
    <div className="flex flex-col gap-1.5">
      {layerFields.length > 0 ? (
        <>
          <InputSelect
            aria-label={t("Property")}
            value={known ? value : CUSTOM_FIELD_SENTINEL}
            options={[
              ...layerFields.map((f) => [f.name, formatFieldOption(f)] as [string, string]),
              [CUSTOM_FIELD_SENTINEL, t("Custom field...")],
            ]}
            onChange={(next) => {
              if (next === CUSTOM_FIELD_SENTINEL) {
                if (known) setCustomFrom(value)
              } else {
                setCustomFrom(undefined)
                onChange(next)
              }
            }}
          />
          {!known && (
            <InputString
              aria-label={t("Custom property name")}
              value={customFrom === value ? "" : value}
              onChange={(next) => {
                if (next?.trim()) setCustomFrom(undefined)
                onChange(next ?? "")
              }}
            />
          )}
        </>
      ) : (
        <InputString
          aria-label={t("Property")}
          value={value}
          onChange={(next) => onChange(next ?? "")}
        />
      )}
    </div>
  )
}
