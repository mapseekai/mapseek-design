import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { ExpressionForm } from "./ExpressionForm"
import { validateSpecValue } from "../../index"
import { StructuredExpressionEditor } from "./StructuredValueEditor"
import React from "react"
import { IconTrash, IconArrowBackUp } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { StyleFunctionIconButton } from "../ui/blocks/style-function-editor/index"

import Block from "./Block"
import labelFromFieldName from "../lib/label-from-field-name"
import FieldJson from "./FieldJson"
import type { StylePropertySpecification } from "maplibre-gl"
import { type MappedLayerErrors } from "../lib/definitions"

type ExpressionPropertyProps = {
  fieldName: string
  fieldType?: string
  fieldSpec?: StylePropertySpecification | { type: "filter"; doc?: string }
  value?: any
  errors?: MappedLayerErrors
  onDelete?(...args: unknown[]): unknown
  onChange(value: object): void
  onUndo?(...args: unknown[]): unknown
  canUndo?(...args: unknown[]): unknown
  onFocus?(...args: unknown[]): unknown
  onBlur?(...args: unknown[]): unknown
}

const ExpressionProperty: React.FC<ExpressionPropertyProps> = ({
  fieldName,
  fieldType,
  fieldSpec,
  value,
  errors = {},
  onDelete,
  onChange,
  onUndo,
  canUndo,
  onFocus = () => {},
  onBlur = () => {},
}) => {
  const { t } = useTranslation()
  const undoDisabled = canUndo ? !canUndo() : true
  const [draft, setDraft] = React.useState(value)
  const [editError, setEditError] = React.useState("")
  const draftId = React.useId()
  React.useEffect(() => {
    useEditorUiStore.getState().setDraftErrors(draftId, [])
    return () => useEditorUiStore.getState().setDraftErrors(draftId, [])
  }, [value, draftId])
  React.useEffect(() => {
    setDraft(value)
    setEditError("")
  }, [value])
  const changeForm = (next: any) => {
    setDraft(next)
    const errors = validateSpecValue(next, fieldSpec, fieldName, fieldType)
    setEditError(
      errors
        .map((error) =>
          error.includes("must be arranged with input values in strictly ascending order")
            ? t("Stop thresholds must increase without duplicates.")
            : error,
        )
        .join("; "),
    )
    useEditorUiStore.getState().setDraftErrors(draftId, errors)
    if (!errors.length) onChange(next)
  }
  const outputType: string | undefined = fieldSpec?.type
  const specialized =
    (outputType === "formatted" && draft?.[0] === "format") ||
    (outputType === "resolvedImage" &&
      (draft?.[0] === "image" ||
        (draft?.[0] === "coalesce" && draft.slice(1).every((item: any) => item?.[0] === "image"))))

  const actionButtons = (
    <div className="flex gap-1">
      {onUndo && (
        <StyleFunctionIconButton
          onClick={onUndo}
          disabled={undoDisabled}
          title={t("Revert from expression")}
          aria-label={t("Revert from expression")}
        >
          <IconArrowBackUp stroke={1.75} />
        </StyleFunctionIconButton>
      )}
      <StyleFunctionIconButton
        onClick={onDelete}
        variant="destructive"
        title={t("Delete expression")}
        aria-label={t("Delete expression")}
      >
        <IconTrash stroke={1.75} />
      </StyleFunctionIconButton>
    </div>
  )

  const fieldKey = fieldType ? `${fieldType}.${fieldName}` : fieldName
  const error = errors[fieldKey]

  return (
    <Block
      fieldSpec={fieldSpec}
      label={t(labelFromFieldName(fieldName))}
      action={actionButtons}
      wideMode={true}
      error={error}
    >
      {specialized ? (
        <StructuredExpressionEditor value={draft} spec={fieldSpec} onChange={changeForm} />
      ) : (
        <ExpressionForm value={draft} spec={fieldSpec} label="设置规则" onChange={changeForm} />
      )}
      {editError && (
        <p role="alert" className="text-body-sm text-destructive">
          {editError}
        </p>
      )}
      <details>
        <summary className="cursor-pointer text-body-sm text-muted-foreground">高级表达式</summary>
        <FieldJson
          lintType="expression"
          spec={fieldSpec}
          propertyKey={fieldName}
          propertyType={fieldType}
          onFocus={onFocus}
          onBlur={onBlur}
          value={value}
          onChange={onChange}
        />
      </details>
    </Block>
  )
}

export default ExpressionProperty
