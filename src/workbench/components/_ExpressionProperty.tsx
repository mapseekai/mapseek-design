import { useWorkbenchBuffer } from "./WorkbenchBuffers"
import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { ExpressionForm } from "./ExpressionForm"
import { validateSpecValue } from "../../spec-validation"
import { StructuredExpressionEditor } from "./StructuredValueEditor"
import React from "react"
import { IconTrash, IconArrowBackUp } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { StyleFunctionIconButton } from "../ui/blocks/style-function-editor/index"

import Block from "./Block"
import labelFromFieldName from "../lib/label-from-field-name"
import { Alert, AlertDescription } from "../ui/components/alert"
import { DisclosureSection } from "./DisclosureSection"
import FieldJson from "./FieldJson"
import type { StyleFieldSpec } from "../../style-spec-types"
import type { MappedLayerErrors } from "../lib/definitions"

type ExpressionPropertyProps = {
  fieldName: string
  fieldType?: string
  fieldSpec?: StyleFieldSpec
  value?: unknown
  errors?: MappedLayerErrors
  onDelete?(...args: unknown[]): unknown
  onChange(value: object): void
  onUndo?(...args: unknown[]): unknown
  canUndo?(...args: unknown[]): unknown
  onFocus?(...args: unknown[]): unknown
  onBlur?(...args: unknown[]): unknown
}

function restoredExpression(text: string | undefined, fallback: unknown) {
  if (text !== undefined) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // Invalid stored text remains available in BufferRecovery for copying or discard.
    }
  }
  return fallback
}

const ExpressionProperty: React.FC<ExpressionPropertyProps> = (props) => {
  const { t } = useTranslation()
  const buffer = useWorkbenchBuffer("form", props.fieldType ?? "", props.fieldName)
  if (buffer.loading) return <div aria-busy="true">{t("Loading edit draft…")}</div>
  return <ExpressionField key={buffer.key} {...props} buffer={buffer} />
}

function ExpressionField({
  buffer,
  fieldName,
  fieldType,
  fieldSpec,
  value,
  errors,
  onDelete,
  onChange,
  onUndo,
  canUndo,
  onFocus,
  onBlur,
}: ExpressionPropertyProps & { buffer: ReturnType<typeof useWorkbenchBuffer> }) {
  const { t } = useTranslation()
  const undoDisabled = canUndo ? !canUndo() : true
  const [draft, setDraft] = React.useState<unknown>(() => restoredExpression(buffer.text, value))
  const [editError, setEditError] = React.useState(() => buffer.text === undefined
    ? "" : validateSpecValue(draft, fieldSpec, fieldName, fieldType).join("; "))
  const uiStore = useEditorUiApi()
  const draftId = React.useId()
  React.useEffect(() => {
    uiStore.getState().setDraftErrors(draftId, [])
    return () => uiStore.getState().setDraftErrors(draftId, [])
  }, [value, draftId, uiStore])
  const [previousValue, setPreviousValue] = React.useState(value)
  if (!Object.is(previousValue, value)) {
    setPreviousValue(value)
    if (buffer.text === undefined) {
      setDraft(value)
      setEditError("")
    }
  }
  const changeForm = (next: unknown) => {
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
    buffer.edit(errors.length ? JSON.stringify(next) : undefined)
    uiStore.getState().setDraftErrors(draftId, errors)
    if (!errors.length && next !== null && typeof next === "object") onChange(next)
  }
  const outputType: string | undefined = fieldSpec?.type
  const specialized =
    (outputType === "formatted" && Array.isArray(draft) && draft[0] === "format") ||
    (outputType === "resolvedImage" &&
      Array.isArray(draft) &&
      (draft[0] === "image" ||
        (draft[0] === "coalesce" &&
          draft.slice(1).every((item) => Array.isArray(item) && item[0] === "image"))))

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
      {onDelete && <StyleFunctionIconButton
        onClick={onDelete}
        variant="destructive"
        title={t("Delete expression")}
        aria-label={t("Delete expression")}
      >
        <IconTrash stroke={1.75} />
      </StyleFunctionIconButton>}
    </div>
  )

  const fieldKey = fieldType ? `${fieldType}.${fieldName}` : fieldName
  const error = errors?.[fieldKey]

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
        <ExpressionForm value={draft} spec={fieldSpec} label={t("Configure rules")} onChange={changeForm} />
      )}
      {editError && (
        <Alert variant="destructive">
          <AlertDescription>{editError}</AlertDescription>
        </Alert>
      )}
      {fieldName !== "filter" && (
        <DisclosureSection title={t("Advanced expression")}>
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
        </DisclosureSection>
      )}
    </Block>
  )
}

export default ExpressionProperty
