import React, { useMemo, useState } from "react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { useTranslation } from "react-i18next"
import { type LayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { type MappedLayerErrors } from "../lib/definitions"
import labelFromFieldName from "../lib/label-from-field-name"
import {
  isLegacyStyleFunction,
  parsePropertyStyle,
  supportsAdvancedStyling,
} from "../../index"
import Block from "./Block"
import { LineDasharrayRows } from "./InputLineDasharray"
import InputSpec from "./InputSpec"
import {
  PropertyModeSummary,
  PropertyStylingPopover,
  useIsFieldPopoverOpen,
  useSetActivePopoverField,
} from "./styling-popover"

export function getDataType(value: any, fieldSpec = {} as any) {
  if (isExpression(value)) return "expression"
  if (isLegacyStyleFunction(value)) {
    const obj = value as Record<string, any>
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

export type FieldFunctionProps = {
  onChange(fieldName: string, value: any): unknown
  fieldName: string
  fieldType: string
  fieldSpec: any
  errors?: MappedLayerErrors
  value?: any
  palette?: string[]
  layerFields?: LayerFieldMetadata[]
  transitionValue?: { duration?: number; delay?: number }
  transitionSpec?: any
  onTransitionChange?(next: { duration?: number; delay?: number } | undefined): void
  onTransitionPropertyChange?(
    fieldName: string,
    next: { duration?: number; delay?: number } | undefined,
  ): void
}

const FieldFunction: React.FC<FieldFunctionProps> = ({
  onChange,
  fieldName,
  fieldType,
  fieldSpec,
  errors = {},
  value,
  palette,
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
    (next: any) => onChange(fieldName, next),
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
  const error = errors[fieldKey]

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
      className={`${!isWide ? "[&_.maputnik-input-block-label]:w-[108px] " : ""}[&_.maputnik-input-block-action]:w-7 [&_.maputnik-input-block-action]:flex-[0_0_28px] [&_.maputnik-input-block-label]:text-body-sm [&_.maputnik-input-block-label]:font-medium [&_.maputnik-input-block-label]:text-muted-foreground`}
    >
      <Block
        label={t(labelFromFieldName(fieldName))}
        fieldSpec={fieldSpec}
        error={error}
        action={actionSlot}
        actionPosition="after"
        wideMode={isWide}
        inline={!isWide}
      >
        <div className="min-w-0">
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
              value={value}
              palette={palette}
              inlineDasharrayRows={false}
              onChange={(_, next) => onChange(fieldName, next)}
            />
          )}
        </div>
      </Block>
      {!isDynamic &&
        fieldName === "line-dasharray" &&
        Array.isArray(value) &&
        value.length > 0 && (
          <LineDasharrayRows value={value} onChange={handleFieldChange} aligned />
        )}
    </div>
  )
}

export default React.memo(FieldFunction)
