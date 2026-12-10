import { InputString } from "../ui/blocks/form-inputs/index"
import { useTranslation } from "react-i18next"
import { maplibreStyleSpec as latest } from "../../index"
import Block from "./Block"

type FieldIdProps = {
  value: string
  wdKey: string
  onChange(value: string | undefined): unknown
  wideMode?: boolean
  error?: { message: string }
}

const FieldId: React.FC<FieldIdProps> = (props) => {
  const { t } = useTranslation()
  return (
    <Block
      wideMode={props.wideMode}
      label={t("ID")}
      fieldSpec={latest.layer.id}
      data-wd-key={props.wdKey}
      error={props.error}
    >
      <InputString
        value={props.value}
        onInput={props.onChange}
        data-wd-key={props.wdKey + ".input"}
      />
    </Block>
  )
}

export default FieldId
