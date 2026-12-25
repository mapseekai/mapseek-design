import type React from "react"
import latest from "../../style-spec"
import { useTranslation } from "react-i18next"
import { InputAutocomplete } from "../ui/blocks/form-inputs"
import Block from "./Block"

type FieldSourceLayerProps = {
  value?: string
  onChange?(...args: unknown[]): void
  sourceLayerIds?: string[]
  wideMode?: boolean
  error?: { message: string }
}

const FieldSourceLayer: React.FC<FieldSourceLayerProps> = ({
  onChange,
  sourceLayerIds,
  value,
  error,
  wideMode,
}) => {
  const { t } = useTranslation()
  return (
    <Block
      wideMode={wideMode}
      label={t("Source Layer")}
      fieldSpec={latest.layer["source-layer"]}
      data-wd-key="layer-source-layer"
      error={error}
    >
      <div className="min-w-0">
        <InputAutocomplete
          live
          aria-label={t("Source Layer")}
          options={sourceLayerIds?.map((id) => [id, id])}
          value={value}
          onChange={onChange}
          placeholder={t("Source Layer")}
          data-wd-key="layer-source-layer.input"
        />
      </div>
    </Block>
  )
}

export default FieldSourceLayer
