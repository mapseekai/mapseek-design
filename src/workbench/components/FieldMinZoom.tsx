import React from "react"
import { layer } from "@maplibre/maplibre-gl-style-spec/dist/latest.json"
import Block from "./Block"
import { NumberRangeInput } from "../ui/blocks/number-range-input/index"
import { useTranslation } from "react-i18next"

type FieldMinZoomProps = {
  value?: number
  onChange(value: number | undefined): void
  error?: { message: string }
}

const FieldMinZoom: React.FC<FieldMinZoomProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation()
  return (
    <Block
      label={t("Min Zoom")}
      fieldSpec={layer.minzoom}
      error={error}
      inline={false}
      data-wd-key="min-zoom"
    >
      <NumberRangeInput
        value={value}
        onChange={onChange}
        min={layer.minzoom.minimum}
        max={layer.minzoom.maximum}
        defaultValue={layer.minzoom.minimum}
        data-wd-key="min-zoom.input"
        aria-label={t("Min Zoom")}
      />
    </Block>
  )
}

export default FieldMinZoom
