import React from "react"
import latest from "../../style-spec"
import Block from "./Block"
import { NumberRangeInput } from "../ui/blocks/number-range-input/index"
import { useTranslation } from "react-i18next"

type FieldMaxZoomProps = {
  value?: number
  onChange(value: number | undefined): void
  error?: { message: string }
}

const FieldMaxZoom: React.FC<FieldMaxZoomProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation()
  return (
    <Block
      label={t("Max Zoom")}
      fieldSpec={latest.layer.maxzoom}
      error={error}
      inline={false}
      data-wd-key="max-zoom"
    >
      <NumberRangeInput
        value={value}
        onChange={onChange}
        min={latest.layer.maxzoom.minimum}
        max={latest.layer.maxzoom.maximum}
        defaultValue={latest.layer.maxzoom.maximum}
        data-wd-key="max-zoom.input"
        aria-label={t("Max Zoom")}
      />
    </Block>
  )
}

export default FieldMaxZoom
