import type * as ReactTypes from "react"
import InputJson from "./InputJson"
import React from "react"
import { withTranslation, type WithTranslation } from "react-i18next"
import { type StyleSpecification } from "maplibre-gl"
import { type StyleSpecificationWithId } from "../lib/definitions"
import {
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
} from "../ui/blocks/style-editor-panel/index"

export type CodeEditorProps = {
  value: StyleSpecification
  onChange: (value: StyleSpecificationWithId) => void
} & WithTranslation

const CodeEditorInternal: React.FC<CodeEditorProps> = ({ value, onChange, t }) => {
  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={t("Code")} />
      <div className="min-h-0 flex-1 p-2">
        <InputJson
          lintType="style"
          value={value}
          onChange={onChange}
          className="maputnik-code-editor h-full"
          withScroll={true}
        />
      </div>
    </StyleEditorPanelRoot>
  )
}

const CodeEditor: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof CodeEditorInternal>, keyof WithTranslation>> = withTranslation()(CodeEditorInternal)

export default CodeEditor
