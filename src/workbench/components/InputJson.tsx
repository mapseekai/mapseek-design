import { useWorkbenchBuffer } from "./WorkbenchBuffers"
import type { JsonEditorProps } from "../ui/blocks/json-editor"
import type { StyleFieldSpec } from "../../style-spec-types"
import { useTranslation } from "react-i18next"
import { type FC, useCallback, useId, useEffect } from "react"
import { validateDocument } from "../../style-document"
import { validate, latest } from "@maplibre/maplibre-gl-style-spec"
import { validateSpecValue } from "../../spec-validation"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"
import { lazyPanel } from "./lazy-panel"
import { cn } from "../lib/utils"

const LazyJsonEditor = lazyPanel<JsonEditorProps>(
  () => import("../ui/blocks/json-editor").then((m) => ({ default: m.JsonEditor })),
  "JSON editor",
  "Could not open JSON editor.",
  function JsonPreview({ value, withScroll, editorClassName, ariaLabel }) {
    return (
      <pre
        className={cn(
          "m-0 h-90 max-h-full min-h-0 w-full overflow-auto rounded-lg border border-input bg-background p-2 font-mono text-body-md",
          withScroll && "h-full",
          editorClassName,
        )}
        data-wd-key="json-editor"
        aria-label={ariaLabel}
        aria-busy="true"
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    )
  },
)

export const preloadJsonEditor = LazyJsonEditor.preload

export type InputJsonProps = {
  value: unknown
  className?: string
  onChange(object: object): void
  onFocus?(...args: unknown[]): unknown
  onBlur?(...args: unknown[]): unknown
  bufferPath?: string[]
  lintType: "layer" | "style" | "expression" | "json"
  spec?: StyleFieldSpec
  propertyKey?: string
  propertyType?: string
  hideTitle?: boolean
  onInvalidChange?(invalid: boolean): void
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
  bufferPath,
  lintType,
  spec,
  propertyKey = "value",
  propertyType = "",
  hideTitle,
  onInvalidChange,
  validateValue: customValidate,
}) => {
  const { t } = useTranslation()

  const buffer = useWorkbenchBuffer(lintType, ...(bufferPath ?? (
    lintType === "style" ? [] : [propertyType, propertyKey]
  )))
  const uiStore = useEditorUiApi()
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
          return validateDocument(next as Parameters<typeof validateDocument>[0]).map(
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
    (errors: string[]) => {
      uiStore.getState().setDraftErrors(id, errors)
      onInvalidChange?.(errors.length > 0)
    },
    [id, onInvalidChange, uiStore],
  )
  useEffect(() => () => uiStore.getState().setDraftErrors(id, []), [id, uiStore])

  if (buffer.loading) return <div aria-busy="true">{t("Loading draft…")}</div>
  return (
    <LazyJsonEditor
      key={buffer.key}
      initialText={buffer.text}
      onTextEdit={buffer.key ? (text, invalid) => buffer.edit(invalid ? text : undefined) : undefined}
      fullDocument={lintType === "style"}
      value={value}
      validate={validateValue}
      onValidationChange={onValidationChange}
      onChange={(nextValue) => onChange(nextValue as object)}
      onFocus={onFocus}
      onBlur={onBlur}
      ariaLabel={t("JSON editor")}
      title={hideTitle ? null : t(lintType === "expression" ? "Expression" : "JSON editor")}
      editorClassName={className}
      theme="app"
      withScroll={withScroll}
    />
  )
}

export default InputJson
