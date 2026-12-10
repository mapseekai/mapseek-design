import type * as ReactTypes from "react"
import InputJson from "./InputJson"
import React from "react"
import { withTranslation, type WithTranslation } from "react-i18next"
import { type StyleSpecification } from "maplibre-gl"
import { type StyleSpecificationWithId } from "../lib/definitions"

export type CodeEditorProps = {
  value: StyleSpecification
  onChange: (value: StyleSpecificationWithId) => void
  onClose: () => void
} & WithTranslation

const CodeEditorInternal: React.FC<CodeEditorProps> = (props) => {
  return (
    <div className="h-full min-h-0 p-2">
      <InputJson
        lintType="style"
        value={props.value}
        onChange={props.onChange}
        className={"maputnik-code-editor h-full"}
        withScroll={true}
      />
    </div>
  )
}

const CodeEditor: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof CodeEditorInternal>, keyof WithTranslation>> = withTranslation()(CodeEditorInternal)

export default CodeEditor
