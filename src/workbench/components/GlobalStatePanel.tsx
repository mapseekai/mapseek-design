import type * as ReactTypes from "react"
import React from "react"
import { withTranslation, type WithTranslation } from "react-i18next"
import { IconTrash, IconPlaylistAdd } from "@tabler/icons-react"
import latest from "../../style-spec"

import JsonFieldButton from "./JsonFieldButton"
import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/components/table"
import {
  StyleEditorPanelContent,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import { type StyleSpecificationWithId } from "../lib/definitions"
import { type SchemaSpecification } from "maplibre-gl"
import { Doc } from "./FieldDocLabel"

type GlobalStatePanelProps = {
  mapStyle: StyleSpecificationWithId
  onStyleChanged(style: StyleSpecificationWithId): void
  embedded?: boolean
} & WithTranslation

type GlobalStateVariable = {
  key: string
  value: unknown
  schema?: SchemaSpecification
}

const GlobalStatePanelInternal: React.FC<GlobalStatePanelProps> = (props) => {
  const uiStore = useEditorUiApi()
  const getGlobalStateVariables = (): GlobalStateVariable[] => {
    const style = props.mapStyle
    const globalState = style.state || {}

    return Object.entries(globalState).map(([key, value]) => ({
      key,
      value: value.default,
      schema: value,
    }))
  }

  const setGlobalStateVariables = (variables: GlobalStateVariable[]) => {
    const style = { ...props.mapStyle }

    // Create the globalState object from the variables array
    const globalState: Record<string, SchemaSpecification> = {}
    for (const variable of variables) {
      if (variable.key.trim() !== "") {
        globalState[variable.key] = {
          ...variable.schema,
          default: variable.value,
        }
      }
    }

    style.state = Object.keys(globalState).length > 0 ? globalState : undefined

    props.onStyleChanged(style)
  }

  const onAddVariable = () => {
    const variables = getGlobalStateVariables()
    let index = 1
    while (variables.find((v) => v.key === `key${index}`)) {
      index++
    }
    variables.push({ key: `key${index}`, value: "value" })
    setGlobalStateVariables(variables)
  }

  const onRemoveVariable = (index: number) => {
    const variables = getGlobalStateVariables()
    variables.splice(index, 1)
    setGlobalStateVariables(variables)
  }

  const onChangeVariableKey = (index: number, newKey: string) => {
    const variables = getGlobalStateVariables()
    if (!newKey.trim() || variables.some((variable, i) => i !== index && variable.key === newKey)) {
      uiStore.getState().setInfos([props.t("Variable keys must be nonempty and unique.")])
      return
    }
    variables[index].key = newKey
    setGlobalStateVariables(variables)
  }

  const onChangeVariableValue = (index: number, newValue: unknown) => {
    const variables = getGlobalStateVariables()

    variables[index].value = newValue
    setGlobalStateVariables(variables)
  }

  const variables = getGlobalStateVariables()

  const variableFields = variables.map((variable, index) => (
    <TableRow key={index}>
      <TableCell>
        <InputString
          aria-label={props.t("Variable name")}
          spellCheck={false}
          value={variable.key}
          onChange={(value) => onChangeVariableKey(index, value || "")}
          data-wd-key={"global-state-variable-key:" + index}
        />
      </TableCell>
      <TableCell>
        <JsonFieldButton
          visual="variable"
          bufferPath={["state", variable.key]}
          label={variable.key}
          lintType="json"
          value={variable.value}
          onChange={(value) => onChangeVariableValue(index, value)}
        />
      </TableCell>
      <TableCell className="text-end">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onRemoveVariable(index)}
          title={props.t("Remove variable")}
          aria-label={props.t("Remove variable")}
          data-wd-key="global-state-remove-variable"
        >
          <IconTrash className="size-3" stroke={1.75} />
        </Button>
      </TableCell>
    </TableRow>
  ))

  const body = (
    <>
      {variables.length === 0 && (
        <StyleEditorPanelSection>
          <p>
            {props.t(
              "No global state variables defined. Add variables to create reusable values in your style.",
            )}
          </p>
          <div key="doc">
            <Doc fieldSpec={latest.$root.state} />
          </div>
        </StyleEditorPanelSection>
      )}
      {variables.length > 0 && (
        <Table size="sm" className="table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{props.t("Variable name")}</TableHead>
              <TableHead scope="col">{props.t("Default value")}</TableHead>
              <TableHead scope="col" className="w-10">
                <span className="sr-only">{props.t("Remove variable")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>{variableFields}</TableBody>
        </Table>
      )}
      <StyleEditorPanelSection>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onAddVariable}
          data-wd-key="global-state-add-variable"
        >
          <IconPlaylistAdd className="size-3" data-icon="inline-start" stroke={1.75} />
          {props.t("Add Variable")}
        </Button>
      </StyleEditorPanelSection>
    </>
  )

  if (props.embedded) {
    return (
      <StyleEditorPanelSection title={props.t("Global State")}>{body}</StyleEditorPanelSection>
    )
  }

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={props.t("Global State")} />
      <StyleEditorPanelContent>{body}</StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}

const GlobalStatePanel: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof GlobalStatePanelInternal>, keyof WithTranslation>> = withTranslation()(GlobalStatePanelInternal)
export default GlobalStatePanel
