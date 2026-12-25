import { InputString, type InputStringProps } from "../ui/blocks/form-inputs/index"
import Block from "./Block"

type FieldStringProps = InputStringProps & {
  wideMode?: boolean
  name?: string
  label?: string
  fieldSpec?: {
    doc: string
  }
}

const FieldString: React.FC<FieldStringProps> = ({ label, fieldSpec, wideMode, ...props }) => {
  return (
    <Block label={label} fieldSpec={fieldSpec} wideMode={wideMode}>
      <InputString {...props} />
    </Block>
  )
}

export default FieldString
