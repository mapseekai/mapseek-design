import type { StyleFieldSpec } from "../../style-spec-types"
import Block, { type BlockProps } from "./Block"
import InputSpec, { type InputSpecProps } from "./InputSpec"
import Fieldset, { type FieldsetProps } from "./Fieldset"

function getElementFromType(fieldSpec?: StyleFieldSpec): typeof Fieldset | typeof Block {
  if (!fieldSpec) return Block
  switch (fieldSpec.type) {
    case "color":
      return Block
    case "enum":
      return Block
    case "boolean":
      return Block
    case "array":
      if (typeof fieldSpec.length === "number" && fieldSpec.length > 0) {
        return Block
      }
      return Fieldset
    case "resolvedImage":
      return Block
    case "number":
      return Block
    case "string":
      return Block
    case "formatted":
      return Block
    case "padding":
      return Block
    case "numberArray":
      return Block
    case "colorArray":
      return Fieldset
    case "projectionDefinition":
    case "variableAnchorOffsetCollection":
      return Fieldset
    default:
      console.warn("No such type for: " + fieldSpec.type)
      return Block
  }
}

export type FieldSpecProps = InputSpecProps & BlockProps & FieldsetProps

const FieldSpec: React.FC<FieldSpecProps> = (props) => {
  const Wrapper = getElementFromType(props.fieldSpec)

  // When FunctionButtons are present (action slot), use wideMode so the input
  // gets full width instead of being compressed to ~140px in the three-column layout.
  const trailingAction = props.actionPosition === "after"
  const isWide =
    (!!props.action && !trailingAction) ||
    props.fieldSpec?.type === "padding" ||
    (props.fieldSpec?.type === "array" && Number(props.fieldSpec.length) > 2)

  const isInline =
    !isWide &&
    (props.inline ||
      (props.fieldSpec?.type === "array" &&
        typeof props.fieldSpec.length === "number" &&
        props.fieldSpec.length > 0) ||
      props.fieldSpec?.type === "numberArray" ||
      props.fieldSpec?.type === "enum" ||
      props.fieldSpec?.type === "number" ||
      props.fieldSpec?.type === "string" ||
      props.fieldSpec?.type === "boolean" ||
      props.fieldSpec?.type === "color")

  const blockProps = {
    label: props.label, action: props.action, fieldSpec: props.fieldSpec, error: props.error,
    actionPosition: props.actionPosition, wideMode: isWide, inline: isInline,
  }
  const content = <div className="min-w-0"><InputSpec {...props} /></div>
  return Wrapper === Fieldset
    ? <Fieldset {...blockProps}>{content}</Fieldset>
    : <Block {...blockProps}>{content}</Block>

}

export default FieldSpec
