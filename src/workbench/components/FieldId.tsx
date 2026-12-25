import { InputString } from "../ui/blocks/form-inputs/index"
import { useTranslation } from "react-i18next"
import latest from "../../style-spec"
import Block from "./Block"

type FieldIdProps = {
  value: string
  wdKey: string
  onChange(value: string | undefined): unknown
  wideMode?: boolean
  live?: boolean
  error?: { message: string }
}

const FieldId: React.FC<FieldIdProps> = (props) => {
  const { t } = useTranslation()
  return (
    <Block
      wideMode={props.wideMode}
      label={t("ID")}
      fieldSpec={props.wideMode ? latest.layer.id : undefined}
      data-wd-key={props.wdKey}
      error={props.error}
    >
      <InputString
        value={props.value}
        onInput={props.live ? props.onChange : undefined}
        onChange={props.live ? undefined : props.onChange}
        data-wd-key={props.wdKey + ".input"}
      />
    </Block>
  )
}

export default FieldId
