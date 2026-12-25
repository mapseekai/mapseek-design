import { IconChevronRight } from "@tabler/icons-react"
import capitalize from "lodash.capitalize"
import React, { useMemo, useState } from "react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { useTranslation } from "react-i18next"
import { type LayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { type MappedLayerErrors } from "../lib/definitions"
import { useSliderDraft } from "../hooks/use-slider-draft"
import { Button } from "../ui/components/button"
import { Slider } from "../ui/components/slider"
import { cn } from "../ui/lib/utils"
import labelFromFieldName from "../lib/label-from-field-name"
import {
  isLegacyStyleFunction,
  isStyleList,
  parsePropertyStyle,
  supportsAdvancedStyling,
} from "../../style-property-mode"
import Block from "./Block"
import { LineDasharrayRows } from "./InputLineDasharray"
import InputSpec from "./InputSpec"
import type { StyleFieldSpec } from "../../style-spec-types"
import {
  PropertyModeSummary,
  PropertyStylingPopover,
  useIsFieldPopoverOpen,
  useSetActivePopoverField,
} from "./styling-popover"
import type { TransitionSpec } from "./styling-popover/TransitionStylingSection"

export function getDataType(value: unknown, fieldSpec: StyleFieldSpec = {}) {
  if (isExpression(value)) return "expression"
  if (isLegacyStyleFunction(value)) {
    const obj = value as Record<string, unknown>
    return obj.type === "identity" || obj.property !== undefined
      ? "data_function"
      : "zoom_function"
  }
  if (
    value === undefined ||
    value === null ||
    ["string", "boolean", "number"].includes(typeof value) ||
    Array.isArray(value)
  ) {
    return "value"
  }
  const parsed = parsePropertyStyle(value, fieldSpec)
  return parsed.mode === "fixed" ? "value" : "expression"
}

export function findPropertyOrTransitionError(errors: MappedLayerErrors, fieldKey: string) {
  const transitionKey = fieldKey.startsWith("paint.") ? `${fieldKey}-transition` : undefined
  if (errors[fieldKey]) return errors[fieldKey]
  for (const [key, error] of Object.entries(errors)) {
    if (
      key.startsWith(`${fieldKey}.`) ||
      key.startsWith(`${fieldKey}[`) ||
      (transitionKey && (key === transitionKey || key.startsWith(`${transitionKey}.`)))
    ) {
      return error
    }
  }
  return undefined
}

const SIZE_SLIDER_MAX: Partial<Record<string, number>> = {
  "line-width": 24,
  "circle-radius": 32,
  "circle-stroke-width": 12,
  "text-size": 48,
  "icon-size": 4,
  "heatmap-radius": 64,
}

function getSliderRange(fieldName: string, fieldSpec?: StyleFieldSpec) {
  if (fieldSpec?.type !== "number" || fieldSpec.minimum === undefined) return undefined
  const min = fieldSpec.minimum
  const max = fieldSpec.maximum ?? SIZE_SLIDER_MAX[fieldName]
  if (max === undefined || max <= min) return undefined
  return { min, max, step: fieldSpec.units === "pixels" ? 0.25 : 0.01 }
}

export type FieldFunctionProps = {
  onChange(fieldName: string, value: unknown): unknown
  onPreview?(fieldName: string, value?: number): void
  fieldName: string
  fieldType: string
  fieldSpec?: StyleFieldSpec
  errors?: MappedLayerErrors
  value?: unknown
  isCommon?: boolean
  layerFields?: LayerFieldMetadata[]
  transitionValue?: { duration?: number; delay?: number }
  transitionSpec?: TransitionSpec
  onTransitionChange?(next: { duration?: number; delay?: number } | undefined): void
  onTransitionPropertyChange?(
    fieldName: string,
    next: { duration?: number; delay?: number } | undefined,
  ): void
}

const FieldFunction: React.FC<FieldFunctionProps> = ({
  onChange,
  onPreview,
  fieldName,
  fieldType,
  fieldSpec,
  errors,
  value,
  isCommon,
  layerFields,
  transitionValue,
  transitionSpec,
  onTransitionChange,
  onTransitionPropertyChange,
}) => {
  const { t } = useTranslation()
  const storeIsOpen = useIsFieldPopoverOpen(fieldName)
  const setStoreActiveField = useSetActivePopoverField()
  const [localOpen, setLocalOpen] = useState(false)
  const sliderId = React.useId()
  const label = t(fieldType === "projection" ? "Projection" : labelFromFieldName(fieldName))

  const displayedValue = value ?? fieldSpec?.default
  const parsed = useMemo(
    () => parsePropertyStyle(displayedValue, fieldSpec, fieldName),
    [displayedValue, fieldSpec, fieldName],
  )
  const offsets = fieldSpec?.type === "variableAnchorOffsetCollection"
  const isList = isStyleList(fieldSpec)
  const isDynamic = parsed.mode !== "fixed" || (!isList && isExpression(displayedValue))
  const listValue = isList && parsed.mode === "fixed" && Array.isArray(parsed.value) ? parsed.value : []
  const editList = isList && !isDynamic && supportsAdvancedStyling(fieldSpec, fieldName)
  const listSummary = !editList ? "" : !listValue.length ? t("Not configured")
    : offsets && listValue.length > 2 ? t("{{count}} anchors", { count: listValue.length / 2 })
    : offsets ? t(capitalize(String(listValue[0]))) + " · " + (Array.isArray(listValue[1]) ? listValue[1].join(", ") : "")
    : listValue.map(item => t(capitalize(String(item)))).join("、")
  const hasTransition = transitionValue !== undefined
  const isPopoverOpen = setStoreActiveField ? storeIsOpen : localOpen

  const setPopoverOpen = React.useCallback(
    (next: boolean) => {
      if (setStoreActiveField) {
        setStoreActiveField(next ? fieldName : null)
      } else {
        setLocalOpen(next)
      }
    },
    [setStoreActiveField, fieldName],
  )

  const handleFieldChange = React.useCallback(
    (next: unknown) => onChange(fieldName, next),
    [onChange, fieldName],
  )

  const handleTransitionChange = React.useMemo(() => {
    if (onTransitionPropertyChange) {
      return (next: { duration?: number; delay?: number } | undefined) =>
        onTransitionPropertyChange(fieldName, next)
    }
    return onTransitionChange
  }, [onTransitionPropertyChange, onTransitionChange, fieldName])

  const fieldKey = fieldType ? `${fieldType}.${fieldName}` : fieldName
  const error = errors && findPropertyOrTransitionError(errors, fieldKey)
  const slider = useSliderDraft<number>(
    (next) => onPreview?.(fieldName, next),
    (next) => {
      if (next !== displayedValue) handleFieldChange(next)
    },
  )
  const isWide =
    !isDynamic &&
    (fieldSpec?.type === "padding" ||
      (fieldSpec?.type === "array" && Number(fieldSpec?.length) > 2))

  const showStylingPopover = useMemo(
    () =>
      isDynamic ||
      supportsAdvancedStyling(fieldSpec, fieldName, {
        hasTransitionHandler: Boolean(handleTransitionChange),
      }),
    [isDynamic, fieldSpec, fieldName, handleTransitionChange],
  )

  function renderFixedInput(inPopover: boolean) {
    const sliderLabelId = inPopover ? `${sliderId}-popover` : sliderId
    const showSlider = inPopover || (isCommon && fieldName !== "fill-opacity")
    const sliderRange = showSlider ? getSliderRange(fieldName, fieldSpec) : undefined
    const sliderValue = sliderRange && typeof displayedValue === "number" && Number.isFinite(displayedValue)
      ? Math.min(sliderRange.max, Math.max(sliderRange.min, displayedValue))
      : undefined
    return (
      <div className={cn(
        "min-w-0",
        sliderValue !== undefined && "flex items-center gap-2 max-xs:flex-col-reverse max-xs:gap-0",
      )}>
        {sliderRange && sliderValue !== undefined && (
          <div className="min-w-0 flex-1 px-1.5 py-2 max-xs:w-full">
            <span id={sliderLabelId} className="sr-only">
              {t("Adjust {{property}}", { property: label })}
            </span>
            <Slider
              aria-labelledby={sliderLabelId}
              thumbAlignment="center"
              min={sliderRange.min}
              max={sliderRange.max}
              step={sliderRange.step}
              value={slider.draft ?? sliderValue}
              onValueChange={(next) => {
                if (typeof next === "number") slider.onValueChange(next)
              }}
              onValueCommitted={(next, details) => {
                if (typeof next === "number") slider.onValueCommitted(next, details)
              }}
            />
          </div>
        )}
        <div className={sliderValue === undefined ? "min-w-0" : "w-17 shrink-0 max-xs:w-full"}>
          <InputSpec
            fieldName={fieldName}
            fieldSpec={fieldSpec}
            value={editList ? listValue : slider.draft ?? value}
            aria-label={isCommon || inPopover ? label : undefined}
            inlineDasharrayRows={isCommon || inPopover ? "custom" : false}
            onChange={(_, next) => handleFieldChange(editList && Array.isArray(next) && !next.length ? undefined : next)}
          />
        </div>
      </div>
    )
  }

  const actionSlot = showStylingPopover ? (
    <PropertyStylingPopover
      fieldName={fieldName}
      fieldType={fieldType}
      fieldSpec={fieldSpec}
      value={value}
      layerFields={layerFields}
      transitionValue={transitionValue}
      transitionSpec={transitionSpec}
      fixedEditor={isPopoverOpen && !isDynamic ? editList ? renderFixedInput(true) : (
        <div className={cn("flex min-w-0 gap-2", isWide ? "flex-col" : "items-center")}>
          <span className="max-w-28 shrink-0 text-body-sm text-muted-foreground">{label}</span>
          <div className="min-w-0 flex-1">{renderFixedInput(true)}</div>
        </div>
      ) : null}
      isDynamic={isDynamic}
      open={isPopoverOpen}
      onOpenChange={setPopoverOpen}
      onChange={handleFieldChange}
      onTransitionChange={handleTransitionChange}
    />
  ) : (
    <span className="inline-block size-7 shrink-0" aria-hidden="true" />
  )

  return (
    <div
      data-wd-key={"spec-field-container:" + fieldName}
      className={cn(
        "[&_[data-slot=input-block-action]]:w-7 [&_[data-slot=input-block-action]]:flex-none [&_[data-slot=input-block-action]]:basis-7",
        "[&_[data-slot=input-block-label]]:text-body-sm [&_[data-slot=input-block-label]]:font-medium",
        !isWide && (isCommon && label.length <= 4
          ? "[&_[data-slot=input-block-label]]:w-20"
          : "[&_[data-slot=input-block-label]]:w-26"),
        !isWide && !isCommon && "[&_[data-slot=input-block-label]]:text-muted-foreground [&_fieldset>label[data-slot=choice]]:px-2",
      )}
    >
      <Block
        label={label}
        fieldSpec={fieldSpec}
        error={error}
        action={actionSlot}
        actionPosition="after"
        wideMode={isWide}
        inline={!isWide}
      >
        {isDynamic ? (
          <PropertyModeSummary
            fieldName={fieldName}
            fieldSpec={fieldSpec}
            value={displayedValue}
            hasTransition={hasTransition}
            active={isPopoverOpen}
            onClick={() => setPopoverOpen(!isPopoverOpen)}
          />
        ) : editList ? (
          <Button
            type="button"
            variant="field"
            size="sm-compact"
            aria-expanded={isPopoverOpen}
            title={listSummary}
            className="w-full min-w-0 justify-between"
            onClick={() => setPopoverOpen(!isPopoverOpen)}
          >
            <span className={cn("truncate text-body-sm", !listValue.length && "text-muted-foreground")}>{listSummary}</span>
            <IconChevronRight data-icon="inline-end" aria-hidden="true" className="text-muted-foreground" />
          </Button>
        ) : renderFixedInput(false)}
      </Block>
      {!isCommon &&
        !isDynamic &&
        fieldName === "line-dasharray" &&
        Array.isArray(value) &&
        value.length > 0 && (
          <LineDasharrayRows value={value} onChange={handleFieldChange} aligned />
        )}
    </div>
  )
}

export default React.memo(FieldFunction)
