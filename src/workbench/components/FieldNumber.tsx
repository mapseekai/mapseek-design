import { InputNumber, type InputNumberProps } from "../ui/blocks/form-inputs/index"
import Block from "./Block"

type FieldNumberProps = InputNumberProps & {
  label?: string
  fieldSpec?: {
    doc: string
    minimum?: number
    maximum?: number
  }
}

const FieldNumber: React.FC<FieldNumberProps> = (props) => {
  return (
    <Block label={props.label} fieldSpec={props.fieldSpec}>
      <InputNumber
        min={props.fieldSpec?.minimum}
        max={props.fieldSpec?.maximum}
        aria-label={props.label}
        {...props}
      />
    </Block>
  )
}

export default FieldNumber
