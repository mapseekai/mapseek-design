import React, { useMemo, useState } from "react"
import { Color, isExpression } from "@maplibre/maplibre-gl-style-spec"
import { useTranslation } from "react-i18next"
import { type LayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { type MappedLayerErrors } from "../lib/definitions"
import { useSliderDraft } from "../hooks/use-slider-draft"
import { Slider } from "../ui/components/slider"
import { cn } from "../ui/lib/utils"
import labelFromFieldName from "../lib/label-from-field-name"
import {
  isLegacyStyleFunction,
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
  palette?: string[]
  isCommon?: boolean
  showPalette?: boolean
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
  errors = {},
  value,
  palette,
  isCommon,
  showPalette,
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
  const sliderLabelId = React.useId()
  const label = t(fieldType === "projection" ? "Projection" : labelFromFieldName(fieldName))

  const displayedValue = value ?? fieldSpec?.default
  const parsed = useMemo(
    () => parsePropertyStyle(displayedValue, fieldSpec, fieldName),
    [displayedValue, fieldSpec, fieldName],
  )
  const isDynamic = parsed.mode !== "fixed" || isExpression(displayedValue)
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
  const error = findPropertyOrTransitionError(errors, fieldKey)
  const sliderRange = isCommon && !isDynamic ? getSliderRange(fieldName, fieldSpec) : undefined
  const sliderValue = sliderRange && typeof displayedValue === "number" && Number.isFinite(displayedValue)
    ? Math.min(sliderRange.max, Math.max(sliderRange.min, displayedValue))
    : undefined
  const slider = useSliderDraft<number>(
    (next) => onPreview?.(fieldName, next),
    (next) => {
      if (next !== displayedValue) handleFieldChange(next)
    },
  )
  const [initialPalette] = useState(() => {
    if (!showPalette || fieldSpec?.type !== "color") return []
    const colors = (palette ?? []).filter((color) => Color.parse(color))
    if (typeof value === "string" && Color.parse(value) && !colors.slice(0, 8).includes(value)) {
      return [...colors.slice(0, 7), value]
    }
    return colors.slice(0, 8)
  })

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

  const actionSlot = showStylingPopover ? (
    <PropertyStylingPopover
      fieldName={fieldName}
      fieldType={fieldType}
      fieldSpec={fieldSpec}
      value={value}
      palette={palette}
      layerFields={layerFields}
      transitionValue={transitionValue}
      transitionSpec={transitionSpec}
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
        !isWide && (isCommon
          ? label.length <= 4
            ? "[&_[data-slot=input-block-label]]:w-20"
            : "[&_[data-slot=input-block-label]]:w-25"
          : "[&_[data-slot=input-block-label]]:w-27 [&_[data-slot=input-block-label]]:text-muted-foreground"),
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
            {isDynamic ? (
              <PropertyModeSummary
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                value={displayedValue}
                hasTransition={hasTransition}
                active={isPopoverOpen}
                onClick={() => setPopoverOpen(!isPopoverOpen)}
              />
            ) : (
              <InputSpec
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                value={slider.draft ?? value}
                palette={palette}
                aria-label={isCommon ? label : undefined}
                inlineDasharrayRows={isCommon ? "custom" : false}
                onChange={(_, next) => handleFieldChange(next)}
              />
            )}
          </div>
        </div>
      </Block>
      {!isDynamic && initialPalette.length > 0 && (
        <div className="flex items-center gap-2 pb-1 pt-0.5">
          <span className="w-20 shrink-0 text-body-sm text-muted-foreground">{t("Style palette")}</span>
          <div role="group" aria-label={t("Colors used in this style")} className="grid min-w-0 flex-1 grid-cols-8 gap-1">
            {initialPalette.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={t("Use color {{color}}", { color })}
                title={color}
                aria-pressed={color === displayedValue}
                className="aspect-square w-full max-w-5 cursor-pointer rounded-sm border border-border-strong bg-(--swatch-color) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:ring-1 aria-pressed:ring-offset-1 aria-pressed:ring-ring hover:ring-1 hover:ring-ring"
                style={{ "--swatch-color": color } as React.CSSProperties}
                onClick={() => {
                  if (color !== displayedValue) handleFieldChange(color)
                }}
              />
            ))}
          </div>
        </div>
      )}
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
