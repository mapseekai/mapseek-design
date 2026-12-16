import React from "react"
import latest from "../../style-spec"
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
      fieldSpec={latest.layer.minzoom}
      error={error}
      inline={false}
      data-wd-key="min-zoom"
    >
      <NumberRangeInput
        value={value}
        onChange={onChange}
        min={latest.layer.minzoom.minimum}
        max={latest.layer.minzoom.maximum}
        defaultValue={latest.layer.minzoom.minimum}
        data-wd-key="min-zoom.input"
        aria-label={t("Min Zoom")}
      />
    </Block>
  )
}

export default FieldMinZoom
