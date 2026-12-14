import type { StyleFieldSpec } from "../../style-spec-types"
import { useTranslation } from "react-i18next"
import { Suspense, lazy, type FC, useCallback, useId, useEffect } from "react"
import { validate, validateStyleMin, latest } from "@maplibre/maplibre-gl-style-spec"
import { validateSpecValue } from "../../spec-validation"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { cn } from "../lib/utils"

const LazyJsonEditor = lazy(() =>
  import("../ui/blocks/json-editor/JsonEditor").then((m) => ({ default: m.JsonEditor })),
)

export type InputJsonProps = {
  value: unknown
  className?: string
  onChange(object: object): void
  onFocus?(...args: unknown[]): unknown
  onBlur?(...args: unknown[]): unknown
  lintType: "layer" | "style" | "expression" | "json"
  spec?: StyleFieldSpec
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
  const needsSources =
    lintType !== "style" &&
    !customValidate &&
    (lintType === "layer" || spec !== undefined || propertyKey === "filter")
  const sources = useEditorUiStore((state) => (needsSources ? state.sources : undefined))
  const validateValue = useCallback(
    (next: unknown): string[] => {
      try {
        if (lintType === "style")
          return validateStyleMin(next as Parameters<typeof validateStyleMin>[0]).map(
            (error) => error.message,
          )
        if (customValidate) return customValidate(next)
        if (spec || propertyKey === "filter")
          return validateSpecValue(next, spec ?? { type: "filter" }, propertyKey, propertyType, {
            version: 8,
            sources: sources ?? {},
            layers: [],
          })
        if (lintType === "layer")
          return validate({
            key: "layer",
            value: next,
            valueSpec: { type: "layer" },
            styleSpec: latest,
            style: { version: 8, sources: sources ?? {}, layers: [next] },
          }).map((error) => error.message)
        return []
      } catch (error) {
        return [String(error)]
      }
    },
    [lintType, spec, propertyKey, propertyType, customValidate, sources],
  )
  const onValidationChange = useCallback(
    (errors: string[]) => useEditorUiStore.getState().setDraftErrors(id, errors),
    [id],
  )
  useEffect(() => () => useEditorUiStore.getState().setDraftErrors(id, []), [id])

  return (
    <Suspense
      fallback={
        <div
          className={cn(
            "relative flex h-90 max-h-full min-h-0 w-full flex-col overflow-hidden border border-input bg-background",
            withScroll && "h-full",
            className,
          )}
          data-wd-key="json-editor"
          role="group"
          aria-busy="true"
        />
      }
    >
      <LazyJsonEditor
        value={value}
        validate={validateValue}
        onValidationChange={onValidationChange}
        onChange={(nextValue) => onChange(nextValue as object)}
        onFocus={onFocus}
        onBlur={onBlur}
        ariaLabel={t("JSON editor")}
        title={t(lintType === "expression" ? "Expression" : "JSON editor")}
        editorClassName={className}
        theme="app"
        withScroll={withScroll}
      />
    </Suspense>
  )
}

export default InputJson
