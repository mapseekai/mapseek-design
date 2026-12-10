import React, { type CSSProperties, type PropsWithChildren } from "react"
import { Block as UIBlock } from "../ui/blocks/layout/index"
import FieldDocLabel from "./FieldDocLabel"

// Thin wrapper over the shared `Block` layout block: injects the i18n + spec
// aware doc label when `fieldSpec` is present, otherwise lets the block render
// a plain label. See frontend/packages/ui/BLOCKS-EXTRACTION.md § layout.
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
