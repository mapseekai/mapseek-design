import React, { type CSSProperties, type PropsWithChildren } from "react"
import { Block as UIBlock } from "../ui/blocks/layout/index"
import FieldDocLabel from "./FieldDocLabel"

export type BlockProps = PropsWithChildren & {
  "data-wd-key"?: string
  label?: string
  action?: React.ReactElement
  actionPosition?: "before" | "after"
  style?: CSSProperties
  onChange?(...args: unknown[]): unknown
  fieldSpec?: { doc?: string } | object
  wideMode?: boolean
  inline?: boolean
  error?: { message: string }
}

const Block: React.FC<BlockProps> = ({
  fieldSpec,
  label,
  children,
  // `onChange` was accepted but unused by the original Block; keep it in the
  // public props for caller compatibility, don't forward it.
  onChange: _onChange,
  ...rest
}) => {
  const labelSlot = fieldSpec ? <FieldDocLabel label={label} fieldSpec={fieldSpec} /> : undefined

  return (
    <UIBlock {...rest} label={label} labelSlot={labelSlot}>
      {children}
    </UIBlock>
  )
}

export default Block
