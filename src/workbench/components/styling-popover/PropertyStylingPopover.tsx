import React, { useMemo, useRef, useState } from "react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { IconAdjustmentsHorizontal, IconX } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/components/popover"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import labelFromFieldName from "../../lib/label-from-field-name"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import { validateSpecValue } from "../../../spec-validation"
import {
  collapseToFixedValue,
  createDefaultModelForMode,
  getExpressionDefaultValue,
  getSupportedStyleModes,
  isStyleList,
  parsePropertyStyle,
  serializePropertyStyle,
  type PropertyStyleModel,
  type StyleModeId,
} from "../../../style-property-mode"
import type { StyleFieldSpec } from "../../../style-spec-types"
import { cn } from "../../lib/utils"
import { ExpressionFields } from "./ExpressionFields"
import { ExpressionStylingSection } from "./ExpressionStylingSection"
import { LineGradientStylingSection } from "./LineGradientStylingSection"
import { ModeSelectorCards } from "./ModeSelectorCards"
import { PropertyStylingSection } from "./PropertyStylingSection"
import { useIsFieldPopoverOpen, useSetActivePopoverField } from "./StylingPopoverContext"
import { TransitionStylingSection, type TransitionSpec } from "./TransitionStylingSection"
import { ZoomPropertyStylingSection } from "./ZoomPropertyStylingSection"
import { ZoomStylingSection } from "./ZoomStylingSection"

export type PropertyStylingPopoverProps = {
  fieldName: string
  fieldType: string
  fieldSpec: StyleFieldSpec | undefined
  value: unknown
  palette?: string[]
  layerFields?: LayerFieldMetadata[]
  transitionValue?: { duration?: number; delay?: number }
  transitionSpec?: TransitionSpec
  onChange(value: unknown): void
  onTransitionChange?(next: { duration?: number; delay?: number } | undefined): void
  open?: boolean
  onOpenChange?(open: boolean): void
  trigger?: React.ReactElement
  fixedEditor?: React.ReactNode
  extraActions?: React.ReactNode
  isDynamic?: boolean
}

function isInsideNestedPortal(target: EventTarget | null, selfEl: HTMLElement | null): boolean {
  if (!(target instanceof Element)) return false
  if (selfEl && selfEl.contains(target)) return true
  const nestedSelector =
    '[data-slot="popover-content"], [data-slot="select-content"], [data-slot="combobox-content"], [role="listbox"], [role="option"]'
  const matched = target.closest(nestedSelector)
  if (!matched) return false
  return !selfEl || matched !== selfEl
}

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
    const serialized = serializePropertyStyle(nextModel, fieldSpec)
    const errors = validateSpecValue(serialized, fieldSpec, fieldName, fieldType)
    if (errors.length > 0) {
      setValidationError(errors.join("; "))
      return
    }
    setValidationError("")
    onChange(serialized)
  }

  const switchToMode = (targetMode: StyleModeId) => {
    rememberExpression()
    setPendingMode(null)
    setView("visual")
    if (targetMode === "fixed") {
      const currentZoom = useEditorUiStore.getState().mapView.zoom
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

  return (
    <>
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-popover px-3.5">
        <h4 className="m-0 min-w-0 truncate font-sans text-body-md leading-none font-semibold text-foreground">
          {t("{{field}} settings", { field: fieldTitle })}
        </h4>

        <div className="flex shrink-0 items-center gap-2">
          {supported.expression && hasVisualModes && (
            <>
              <div
                role="tablist"
                aria-label={t("Editor view")}
                className="inline-flex h-7 items-center rounded-md bg-muted p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isJsonTab}
                  disabled={invalidJson}
                  title={invalidJson ? t("Fix JSON errors before switching to Visual.") : undefined}
                  onClick={() => setView("visual")}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center rounded-sm border px-2 font-sans text-body-sm leading-none transition-colors",
                    "disabled:cursor-not-allowed disabled:opacity-50",
                    !isJsonTab
                      ? "border-primary/35 bg-selection-bg font-medium text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t("Visual")}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isJsonTab}
                  onClick={() => { setPendingMode(null); setView("json") }}
                  className={cn(
                    "inline-flex h-full cursor-pointer items-center rounded-sm border px-2 font-sans text-body-sm leading-none transition-colors",
                    isJsonTab
                      ? "border-primary/35 bg-selection-bg font-medium text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  JSON
                </button>
              </div>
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

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-3.5">
        {validationError && (
          <p
            role="alert"
            className="border border-destructive/40 bg-destructive/5 p-2.5 text-body-sm text-destructive"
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
              <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-body-sm">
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
    </>
  )
}

export const PropertyStylingPopover: React.FC<PropertyStylingPopoverProps> = ({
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
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  fixedEditor,
  extraActions,
  isDynamic: propIsDynamic,
}) => {
  const { t } = useTranslation()
  const storeIsOpen = useIsFieldPopoverOpen(fieldName)
  const setStoreActiveField = useSetActivePopoverField()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)

  const isOpen =
    controlledOpen !== undefined
      ? controlledOpen
      : setStoreActiveField
        ? storeIsOpen
        : uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (controlledOnOpenChange) {
      controlledOnOpenChange(next)
    } else if (setStoreActiveField) {
      setStoreActiveField(next ? fieldName : null)
    } else {
      setUncontrolledOpen(next)
    }
  }

  const hasDynamic = useMemo(() => {
    if (propIsDynamic !== undefined) return propIsDynamic
    const effectiveInput =
      value === undefined && fieldSpec && isExpression(fieldSpec.default) ? fieldSpec.default : value
    return parsePropertyStyle(effectiveInput, fieldSpec, fieldName).mode !== "fixed"
  }, [propIsDynamic, value, fieldSpec, fieldName])

  const hasTransition = transitionValue !== undefined

  const defaultTrigger = (
    <Button
      type="button"
      size="icon-sm"
      variant={hasDynamic ? "outline" : "subtle"}
      data-active={hasDynamic || undefined}
      aria-label={t("Value options")}
      aria-description={t(labelFromFieldName(fieldName))}
      title={t("Open settings for {{field}}", { field: t(labelFromFieldName(fieldName)) })}
      className="relative"
    >
      <IconAdjustmentsHorizontal size={14} stroke={1.75} />
      {hasTransition && !hasDynamic && (
        <span className="absolute top-0.5 right-0.5 size-1.5 bg-primary" />
      )}
    </Button>
  )

  return (
    <Popover
      open={isOpen}
      modal={false}
      onOpenChange={(nextOpen, details) => {
        const popoverDetails = details as
          | { reason?: string; event?: { target?: EventTarget | null }; cancel?: () => void }
          | undefined
        if (
          !nextOpen &&
          (popoverDetails?.reason === "outside-press" || popoverDetails?.reason === "focus-out") &&
          isInsideNestedPortal(popoverDetails.event?.target ?? null, contentRef.current)
        ) {
          popoverDetails.cancel?.()
          return
        }
        setOpen(nextOpen)
      }}
    >
      <PopoverTrigger render={trigger ?? defaultTrigger} />
      <PopoverContent
        ref={contentRef}
        side="right"
        align="start"
        sideOffset={40}
        collisionAvoidance={{ side: "shift", align: "shift" }}
        padding="none"
        className="max-h-popover-styling w-popover-styling overflow-hidden"
      >
        {isOpen ? (
          <PropertyStylingPopoverBody
            key={fieldType + "." + fieldName}
            fieldName={fieldName}
            fieldType={fieldType}
            fieldSpec={fieldSpec}
            value={value}
            palette={palette}
            layerFields={layerFields}
            transitionValue={transitionValue}
            transitionSpec={transitionSpec}
            onChange={onChange}
            onTransitionChange={onTransitionChange}
            onClose={() => setOpen(false)}
            fixedEditor={fixedEditor}
            extraActions={extraActions}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
