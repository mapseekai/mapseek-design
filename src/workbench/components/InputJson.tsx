import { useTranslation } from "react-i18next"
import { JsonEditor } from "../ui/blocks/json-editor/index"
import { type FC, useCallback, useId, useEffect } from "react"
import { validate, validateStyleMin, latest } from "@maplibre/maplibre-gl-style-spec"
import { validateSpecValue } from "../../index"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

export type InputJsonProps = {
  value: any
  className?: string
  onChange(object: object): void
  onFocus?(...args: unknown[]): unknown
  onBlur?(...args: unknown[]): unknown
  lintType: "layer" | "style" | "expression" | "json"
  spec?: any
  propertyKey?: string
  propertyType?: string
  validateValue?: (value: unknown) => string[]
  withScroll?: boolean
}

const InputJson: FC<InputJsonProps> = ({
  value,
  className,
  onChange,
  onFocus,
  onBlur,
  withScroll = false,
  lintType,
  spec,
  propertyKey = "value",
  propertyType = "",
  validateValue: customValidate,
}) => {
  const { t } = useTranslation()

  const id = useId()
  const validateValue = useCallback(
    (next: unknown): string[] => {
      try {
        if (lintType === "style") return validateStyleMin(next as any).map((error) => error.message)
        if (customValidate) return customValidate(next)
        if (spec || propertyKey === "filter")
          return validateSpecValue(next, spec ?? { type: "filter" }, propertyKey, propertyType, {
            version: 8,
            sources: useEditorUiStore.getState().sources,
            layers: [],
          })
        if (lintType === "layer")
          return validate({
            key: "layer",
            value: next,
            valueSpec: { type: "layer" },
            styleSpec: latest,
            style: { version: 8, sources: useEditorUiStore.getState().sources, layers: [next] },
          }).map((error) => error.message)
        return []
      } catch (error) {
        return [String(error)]
      }
    },
    [lintType, spec, propertyKey, propertyType, customValidate],
  )
  const onValidationChange = useCallback(
    (errors: string[]) => useEditorUiStore.getState().setDraftErrors(id, errors),
    [id],
  )
  useEffect(() => () => useEditorUiStore.getState().setDraftErrors(id, []), [id])

  return (
    <JsonEditor
      value={value}
      validate={validateValue}
      onValidationChange={onValidationChange}
      onChange={(nextValue) => {
        if (validateValue(nextValue).length === 0) onChange(nextValue as object)
      }}
      onFocus={onFocus}
      onBlur={onBlur}
      ariaLabel={t("JSON editor")}
      title={t(lintType === "expression" ? "Expression" : "JSON editor")}
      editorClassName={className}
      theme="app"
      withScroll={withScroll}
    />
  )
}

export default InputJson
