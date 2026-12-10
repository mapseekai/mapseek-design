import React from "react"
import { maplibreStyleSpec as latest } from "../../index"
import { useTranslation } from "react-i18next"
import { Select } from "../ui/components/select"
import Block from "./Block"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

type FieldSourceProps = {
  value?: string
  wdKey?: string
  onChange?(value: string | undefined): void
  sourceIds?: any[]
  wideMode?: boolean
  error?: { message: string }
}

const FieldSource: React.FC<FieldSourceProps> = ({
  onChange = () => {},
  sourceIds = [],
  wdKey,
  value,
  error,
  wideMode,
}) => {
  const { t } = useTranslation()
  const sourceNames = useEditorUiStore((state) => state.sourceNames)
  return (
    <Block
      wideMode={wideMode}
      label={t("Source")}
      fieldSpec={latest.layer.source}
      error={error}
      data-wd-key={wdKey}
    >
      <Select
        title={
          value ? (sourceNames[value] ? `${sourceNames[value]} · ${value}` : value) : undefined
        }
        value={value}
        onValueChange={(v) => onChange(v || undefined)}
        placeholder={t("Source")}
        data-wd-key={wdKey ? `${wdKey}.select` : undefined}
      >
        {sourceIds.map((src) => (
          <Select.Item key={src} value={src}>
            {sourceNames[src] || src}
          </Select.Item>
        ))}
      </Select>
    </Block>
  )
}

export default FieldSource
