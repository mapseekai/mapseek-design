import React, { type PropsWithChildren, type ReactElement } from "react"
import { Fieldset as UIFieldset } from "../ui/blocks/layout/index"
import FieldDocLabel from "./FieldDocLabel"

// Thin wrapper over the shared `Fieldset` layout block: injects the doc-aware
// label when `fieldSpec` is present. See frontend/packages/ui/BLOCKS-EXTRACTION.md § layout.
export type FieldsetProps = PropsWithChildren & {
  label?: string
  fieldSpec?: { doc?: string }
  action?: ReactElement
  error?: { message: string }
}

const Fieldset: React.FC<FieldsetProps> = ({ fieldSpec, label, children, ...rest }) => {
  const labelSlot = fieldSpec ? <FieldDocLabel label={label} fieldSpec={fieldSpec} /> : undefined

  return (
    <UIFieldset {...rest} label={label} labelSlot={labelSlot}>
      {children}
    </UIFieldset>
  )
}

export default Fieldset
