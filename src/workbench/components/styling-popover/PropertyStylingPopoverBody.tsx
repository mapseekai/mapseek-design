import React, { useMemo, useState } from "react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { IconX } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../ui/components/tabs"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import labelFromFieldName from "../../lib/label-from-field-name"
import { useEditorUiApi } from "../../lib/store/editor-ui-store"
import { validateSpecValue } from "../../../spec-validation"
import {
  collapseToFixedValue,
  createDefaultModelForMode,
  getExpressionDefaultValue,
  getSupportedStyleModes,
  isStyleList,
  parsePropertyStyle,
  serializePropertyStyle,
  validateStyleModel,
  type PropertyStyleModel,
  type StyleModeId,
} from "../../../style-property-mode"
import { ExpressionFields } from "./ExpressionFields"
import { ExpressionStylingSection } from "./ExpressionStylingSection"
import { LineGradientStylingSection } from "./LineGradientStylingSection"
import { ModeSelectorCards } from "./ModeSelectorCards"
import { PropertyStylingSection } from "./PropertyStylingSection"
import { TransitionStylingSection } from "./TransitionStylingSection"
import { ZoomPropertyStylingSection } from "./ZoomPropertyStylingSection"
import { ZoomStylingSection } from "./ZoomStylingSection"
import type { PropertyStylingPopoverProps } from "./PropertyStylingPopover"

const EMPTY_LAYER_FIELDS: LayerFieldMetadata[] = []

type PropertyStylingPopoverBodyProps = Omit<PropertyStylingPopoverProps, "open" | "onOpenChange" | "trigger" | "isDynamic"> & {
  onClose(): void
}

const PropertyStylingPopoverBody: React.FC<PropertyStylingPopoverBodyProps> = ({
  fieldName,
  fieldType,
  fieldSpec,
  value,
  palette,
  layerFields = EMPTY_LAYER_FIELDS,
  transitionValue,
  transitionSpec,
  onChange,
  onTransitionChange,
  onClose,
  fixedEditor,
  extraActions,
}) => {
  const uiStore = useEditorUiApi()
  const { t } = useTranslation()
  const [view, setView] = useState<"json" | "visual" | null>(null)
  const [invalidJson, setInvalidJson] = useState(false)
  const [pendingMode, setPendingMode] = useState<StyleModeId | null>(null)
  const [backup, setBackup] = useState<{ raw: unknown } | null>(null)
  const [validationError, setValidationError] = useState("")

  const [previous, setPrevious] = useState({ value, fieldName })
  if (previous.fieldName !== fieldName || !Object.is(previous.value, value)) {
    setPrevious({ value, fieldName })
    setPendingMode(null)
    setValidationError("")
  }

  const supported = useMemo(
    () => getSupportedStyleModes(fieldSpec, fieldName),
    [fieldSpec, fieldName],
  )
  const hasVisualModes =
    supported.zoom || supported.property || supported.zoomProperty || supported.lineGradient
  const effectiveInput =
    value === undefined && fieldSpec && isExpression(fieldSpec.default) ? fieldSpec.default : value
  const parsedModel = useMemo(
    () => parsePropertyStyle(effectiveInput, fieldSpec, fieldName),
    [effectiveInput, fieldSpec, fieldName],
  )
  const listField = isStyleList(fieldSpec)
  const custom = parsedModel.mode === "expression" ||
    (parsedModel.mode === "fixed" && isExpression(effectiveInput) && !fixedEditor)
  const isJsonTab = (!hasVisualModes && supported.expression) || (view ? view === "json" : custom)
  const jsonValue = effectiveInput !== undefined ? effectiveInput
    : listField ? getExpressionDefaultValue(fieldSpec, fieldName)
    : serializePropertyStyle(createDefaultModelForMode("expression", value, fieldSpec, { fieldName }), fieldSpec)

  const rememberExpression = () => {
    if (custom && !backup) setBackup({ raw: effectiveInput })
  }

  const commitModel = (nextModel: PropertyStyleModel) => {
    const errors = validateStyleModel(nextModel, fieldSpec, fieldName, fieldType)
    if (errors.length > 0) {
      setValidationError(errors.join("; "))
      return
    }
    setValidationError("")
    onChange(serializePropertyStyle(nextModel, fieldSpec))
  }

  const switchToMode = (targetMode: StyleModeId) => {
    rememberExpression()
    setPendingMode(null)
    setView("visual")
    if (targetMode === "fixed") {
      const currentZoom = uiStore.getState().mapView.zoom
      const collapsed = collapseToFixedValue(value, fieldSpec, currentZoom)
      setValidationError("")
      onChange(collapsed)
      return
    }
    const preferredFieldMeta =
      layerFields.find((f) => f.inferredType === "number") ??
      layerFields[0]
    const defaultField = preferredFieldMeta?.name || "class"
    const nextModel = createDefaultModelForMode(targetMode, value, fieldSpec, {
      fieldName,
      defaultProperty: defaultField,
      defaultPropertyType: preferredFieldMeta?.inferredType,
      preferNumericGrid:
        targetMode === "zoom_property" && preferredFieldMeta?.inferredType === "number",
      sampleValues: preferredFieldMeta?.sampleValues,
    })
    commitModel(nextModel)
  }

  const fieldTitle = t(labelFromFieldName(fieldName))
  const canSwitchView = supported.expression && hasVisualModes
  const currentView = isJsonTab ? "json" : "visual"

  const header = (
    <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-popover px-3.5">
      <h4 className="m-0 min-w-0 truncate font-sans text-body-md leading-none font-semibold text-foreground">
        {t("{{field}} settings", { field: fieldTitle })}
      </h4>

      <div className="flex shrink-0 items-center gap-2">
        {canSwitchView && (
          <>
            <TabsList aria-label={t("Editor view")}>
              <TabsTrigger
                value="visual"
                disabled={invalidJson}
                title={invalidJson ? t("Fix JSON errors before switching to Visual.") : undefined}
              >
                {t("Visual")}
              </TabsTrigger>
              <TabsTrigger value="json">JSON</TabsTrigger>
            </TabsList>
            <span aria-hidden="true" className="h-3.5 w-px bg-border" />
          </>
        )}

        <Button
          type="button"
          size="icon-xs"
          variant="subtle"
          aria-label={t("Close")}
          title={t("Close")}
          onClick={onClose}
        >
          <IconX size={14} stroke={1.75} />
        </Button>
      </div>
    </div>
  )

  const content = (
    <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto p-3.5">
      {validationError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-2.5 text-body-sm text-destructive"
        >
          {validationError}
        </p>
      )}

      {invalidJson && isJsonTab && (
        <p className="text-body-sm text-destructive">{t("Fix JSON errors before switching to Visual.")}</p>
      )}
      {backup && !invalidJson && (
        <div className="flex items-center justify-between gap-2 rounded-md bg-muted p-2 text-body-sm">
          {t("Original kept until this panel closes")}
          <Button type="button" size="xs" variant="outline" onClick={() => {
            onChange(backup.raw)
            setBackup(null)
            setPendingMode(null)
            setView("json")
          }}>{t("Restore original")}</Button>
        </div>
      )}
      {isJsonTab ? (
        <ExpressionStylingSection
          fieldName={fieldName}
          fieldType={fieldType}
          fieldSpec={fieldSpec}
          value={jsonValue}
          onInvalidChange={setInvalidJson}
          onChange={(next) => {
            setView("json")
            const errors = validateSpecValue(next, fieldSpec, fieldName, fieldType)
            if (errors.length > 0) {
              setValidationError(errors.join("; "))
              return
            }
            setValidationError("")
            onChange(next)
          }}
        />
      ) : (
        <>
          {hasVisualModes && (
            <ModeSelectorCards
              activeMode={custom ? "expression" : parsedModel.mode}
              supported={supported}
              onSelect={custom ? setPendingMode : switchToMode}
            />
          )}

          {pendingMode && custom && (
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-body-sm">
              {t("Replacing this expression starts a new visual rule. You can restore the original until this panel closes.")}
              <div className="mt-2 flex justify-end gap-2">
                <Button type="button" size="xs" variant="outline" onClick={() => setPendingMode(null)}>{t("Cancel")}</Button>
                <Button type="button" size="xs" onClick={() => switchToMode(pendingMode)}>{t("Replace expression")}</Button>
              </div>
            </div>
          )}
          {custom && (
            <ExpressionFields value={effectiveInput} layerFields={layerFields} onChange={next => {
              rememberExpression()
              commitModel({ mode: "expression", raw: next })
            }} />
          )}
          {parsedModel.mode === "fixed" && fixedEditor}

          {parsedModel.mode === "zoom" && (
            <div>
              <ZoomStylingSection
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                model={parsedModel}
                onChange={commitModel}
              />
            </div>
          )}

          {parsedModel.mode === "property" && (
            <div>
              <PropertyStylingSection
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                layerFields={layerFields}
                model={parsedModel}
                onChange={commitModel}
              />
            </div>
          )}

          {parsedModel.mode === "zoom_property" && (
            <div>
              <ZoomPropertyStylingSection
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                layerFields={layerFields}
                model={parsedModel}
                onChange={commitModel}
              />
            </div>
          )}

          {parsedModel.mode === "line_gradient" && (
            <div>
              <LineGradientStylingSection
                palette={palette}
                model={parsedModel}
                onChange={commitModel}
              />
            </div>
          )}
        </>
      )}

      {extraActions}

      {supported.transition && onTransitionChange && (
        <TransitionStylingSection
          fieldName={fieldName}
          transitionValue={transitionValue}
          transitionSpec={transitionSpec}
          onChange={onTransitionChange}
        />
      )}
    </div>
  )

  if (!canSwitchView) return <>{header}{content}</>

  return (
    <Tabs
      variant="flush"
      className="min-h-0"
      value={currentView}
      onValueChange={(next) => {
        if (next === "json") {
          setPendingMode(null)
          setView("json")
        } else if (next === "visual" && !invalidJson) {
          setView("visual")
        }
      }}
    >
      {header}
      <TabsContent value={currentView} className="flex min-h-0 flex-col">
        {content}
      </TabsContent>
    </Tabs>
  )
}

export default PropertyStylingPopoverBody
