import InputUrl, { type FieldUrlProps as InputUrlProps } from "./InputUrl"
import Block from "./Block"

type FieldUrlProps = InputUrlProps & {
  label: string
  wideMode?: boolean
  fieldSpec?: {
    doc: string
  }
}

const FieldUrl: React.FC<FieldUrlProps> = ({ wideMode, ...props }) => {
  return (
    <Block label={props.label} fieldSpec={props.fieldSpec} wideMode={wideMode}>
      <InputUrl {...props} />
    </Block>
  )
}

export default FieldUrl
