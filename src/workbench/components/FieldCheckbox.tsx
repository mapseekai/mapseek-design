import { InputCheckbox, type InputCheckboxProps } from "../ui/blocks/form-inputs/index"
import Block from "./Block"

type FieldCheckboxProps = InputCheckboxProps & {
  label?: string
}

const FieldCheckbox: React.FC<FieldCheckboxProps> = (props) => {
  return (
    <Block label={props.label}>
      <InputCheckbox {...props} />
    </Block>
  )
}

export default FieldCheckbox
