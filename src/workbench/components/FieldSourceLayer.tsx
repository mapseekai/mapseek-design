import React, { useId } from "react"
import { maplibreStyleSpec as latest } from "../../index"
import { useTranslation } from "react-i18next"
import { Input } from "../ui/components/input"
import Block from "./Block"

type FieldSourceLayerProps = {
  value?: string
  onChange?(...args: unknown[]): void
  sourceLayerIds?: any[]
  wideMode?: boolean
  error?: { message: string }
}

const FieldSourceLayer: React.FC<FieldSourceLayerProps> = ({
  onChange = () => {},
  sourceLayerIds = [],
  value,
  error,
  wideMode,
}) => {
  const { t } = useTranslation()
  const listId = useId()
  return (
    <Block
      wideMode={wideMode}
      label={t("Source Layer")}
      fieldSpec={latest.layer["source-layer"]}
      data-wd-key="layer-source-layer"
      error={error}
    >
      <div className="min-w-0">
        <Input
          aria-label={t("Source Layer")}
          list={listId}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || undefined)}
          placeholder={t("Source Layer")}
          data-wd-key="layer-source-layer.input"
        />
        <datalist id={listId}>
          {sourceLayerIds.map((id) => (
            <option key={id} value={id} />
          ))}
        </datalist>
      </div>
    </Block>
  )
}

export default FieldSourceLayer
