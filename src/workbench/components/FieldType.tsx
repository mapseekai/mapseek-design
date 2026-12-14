import { v8 } from "@maplibre/maplibre-gl-style-spec"
import { InputString } from "../ui/blocks/form-inputs/index"
import React from "react"
import { useTranslation } from "react-i18next"
import Block from "./Block"
import InputSelect from "./InputSelect"

import { layerTypeLabelKey } from "../lib/layer-names"

type FieldTypeProps = {
  value: string
  wdKey?: string
  onChange(value: string): void
  wideMode?: boolean
  error?: { message: string }
  disabled?: boolean
  allowedTypes?: string[]
}

const FieldType: React.FC<FieldTypeProps> = ({
  value,
  wdKey,
  onChange,
  error,
  wideMode,
  disabled = false,
  allowedTypes,
}) => {
  const { t } = useTranslation()
  const layersTypes: [string, string][] = (
    allowedTypes ?? Object.keys(v8.layer.type.values || {})
  ).map((v) => [v, t(layerTypeLabelKey(v))])

  return (
    <Block
      wideMode={wideMode}
      label={t("Type")}
      fieldSpec={v8.layer.type}
      data-wd-key={wdKey}
      error={error}
    >
      {disabled ? (
        <InputString value={t(layerTypeLabelKey(value))} disabled={true} />
      ) : (
        <InputSelect
          options={layersTypes}
          onChange={onChange}
          value={value}
          data-wd-key={wdKey ? `${wdKey}.select` : undefined}
        />
      )}
    </Block>
  )
}

export default FieldType
