import { IconDatabase, IconSortDescending, IconWand } from "@tabler/icons-react"
import type { StyleFieldSpec } from "../../style-spec-types"
import { InputLineChoice } from "../../InputLineChoice"
import "../../line-choice.css"
import {
  InputAutocomplete,
  InputMultiInput,
  InputNumber,
  InputString,
  type InputAutocompleteProps,
  type InputNumberProps,
  type InputStringProps,
} from "../ui/blocks/form-inputs/index"
import capitalize from "lodash.capitalize"
import React, { type ReactElement } from "react"
import { useTranslation } from "react-i18next"
import InputArray, { type InputArrayProps } from "./InputArray"
import InputColor, { type InputColorProps } from "./InputColor"
import InputDynamicArray, { type InputDynamicArrayProps } from "./InputDynamicArray"
import InputEnum, { type InputEnumProps } from "./InputEnum"
import InputFont, { type InputFontProps } from "./InputFont"
import JsonFieldButton from "./JsonFieldButton"
import InputLineDasharray from "./InputLineDasharray"
import InputSprite from "./InputSprite"
import { AnchorOffsetsEditor, ProjectionEditor } from "./StructuredValueEditor"

const iconProperties = [
  "background-pattern",
  "fill-pattern",
  "line-pattern",
  "fill-extrusion-pattern",
  "icon-image",
]

export type FieldSpecType =
  | "projectionDefinition"
  | "number"
  | "enum"
  | "resolvedImage"
  | "formatted"
  | "string"
  | "color"
  | "boolean"
  | "array"
  | "numberArray"
  | "padding"
  | "colorArray"
  | "variableAnchorOffsetCollection"

export type InputSpecProps = {
  onChange?(fieldName: string | undefined, value: unknown): unknown
  fieldName?: string
  fieldSpec?: StyleFieldSpec
  value?: unknown
  /** Colors already used elsewhere in the style, offered inside color picker popover. */
  palette?: string[]
  /** Override the style of the field */
  style?: object
  "aria-label"?: string
  label?: string
  action?: ReactElement
  inlineDasharrayRows?: boolean | "custom"
}

const InputSpec: React.FC<InputSpecProps> = ({
  onChange,
  fieldName,
  fieldSpec,
  value,
  palette,
  style,
  "aria-label": ariaLabel,
  label,
  action,
  inlineDasharrayRows = true,
}) => {
  const { t } = useTranslation()
  const enumOptions = React.useMemo(
    () =>
      Object.keys(fieldSpec?.values || {}).map((v) => [v, t(capitalize(v))] as [string, string]),
    [fieldSpec?.values, t],
  )
  const values = fieldSpec?.values
  const autocompleteOptions = React.useMemo(
    () =>
      (Array.isArray(values) ? values : []).map(
        (f) => [f, f] as [string, string],
      ),
    [values],
  )
  const normalizedArrayValue = React.useMemo(
    () =>
      value === undefined
        ? undefined
        : ((Array.isArray(value) ? value : [value]) as (string | number | undefined)[]),
    [value],
  )

  const commonProps = {
    fieldSpec,
    label,
    action,
    style,
    value,
    default: fieldSpec?.default,
    name: fieldName,
    "data-wd-key": `spec-field-input:${fieldName}`,
    onChange: (newValue: unknown) => onChange?.(fieldName, newValue),
    "aria-label": ariaLabel || label || fieldName,
  }

  const renderInput = () => {
    if (!fieldSpec) return null

    switch (fieldSpec.type) {
      case "number": {
        const input = (
          <InputNumber
            {...(commonProps as InputNumberProps)}
            min={fieldSpec.minimum}
            max={fieldSpec.maximum}
            adornment={fieldSpec.units === "pixels" ? "end" : undefined}
          />
        )
        if (fieldSpec.units === "pixels") {
          return (
            <div className="relative flex items-center">
              {input}
              <span className="pointer-events-none absolute right-2 text-body-sm text-muted-foreground">
                px
              </span>
            </div>
          )
        }
        return input
      }
      case "enum": {
        if (fieldName === "symbol-z-order") {
          return (
            <InputMultiInput
              name={fieldName}
              aria-label={commonProps["aria-label"]}
              value={String(value ?? fieldSpec.default ?? "auto")}
              options={[
                ["auto", t("Auto")],
                ["viewport-y", t("Viewport-y")],
                ["source", t("Source order")],
              ]}
              icons={{
                auto: <IconWand size={14} aria-hidden="true" />,
                "viewport-y": <IconSortDescending size={14} aria-hidden="true" />,
                source: <IconDatabase size={14} aria-hidden="true" />,
              }}
              onChange={commonProps.onChange}
            />
          )
        }
        if (fieldName === "line-cap" || fieldName === "line-join") {
          return (
            <InputLineChoice
              kind={fieldName}
              translate={(key) => t(key)}
              name={fieldName}
              value={value}
              default={fieldSpec.default as string | undefined}
              onChange={commonProps.onChange}
              aria-label={commonProps["aria-label"]}
            />
          )
        }
        return (
          <InputEnum {...(commonProps as Omit<InputEnumProps, "options">)} options={enumOptions} />
        )
      }
      case "resolvedImage":
      case "formatted":
      case "string":
        if (fieldName && iconProperties.includes(fieldName)) {
          return (
            <InputSprite
              value={typeof value === "string" ? value : undefined}
              names={Array.isArray(fieldSpec.values) ? (fieldSpec.values as string[]) : []}
              onChange={commonProps.onChange}
              aria-label={commonProps["aria-label"]}
            />
          )
        }
        if (fieldName === "text-field") {
          return (
            <InputAutocomplete
              emptyText={t("No results found.")}
              {...(commonProps as Omit<InputAutocompleteProps, "options">)}
              controlSize="sm"
              options={autocompleteOptions}
            />
          )
        } else {
          return <InputString {...(commonProps as InputStringProps)} />
        }
      case "color":
        return <InputColor {...(commonProps as InputColorProps)} palette={palette} />
      case "boolean": {
        const checked = Boolean(value ?? fieldSpec.default ?? false)
        return (
          <InputMultiInput
            name={fieldName}
            aria-label={commonProps["aria-label"]}
            options={[
              ["true", t("true")],
              ["false", t("false")],
            ]}
            value={checked ? "true" : "false"}
            onChange={(next: string) => commonProps.onChange(next === "true")}
          />
        )
      }
      case "array":
        if (fieldName === "text-font") {
          return (
            <InputFont
              {...(commonProps as InputFontProps)}
              onChange={next => commonProps.onChange(next.length ? next : undefined)}
              fonts={Array.isArray(fieldSpec.values) ? (fieldSpec.values as string[]) : undefined}
            />
          )
        } else if (fieldSpec.length) {
          const itemLabels =
            fieldName === "bounds"
              ? [t("West"), t("South"), t("East"), t("North")]
              : fieldSpec.length === 2 && /(?:translate|offset)$/.test(fieldName ?? "")
                ? [t("X"), t("Y")]
                : undefined
          return (
            <InputArray
              {...(commonProps as InputArrayProps)}
              type={fieldSpec.value as InputArrayProps["type"]}
              length={fieldSpec.length}
              itemLabels={itemLabels}
            />
          )
        } else {
          if (fieldName === "line-dasharray") {
            return (
              <InputLineDasharray
                value={Array.isArray(value) ? value : undefined}
                onChange={commonProps.onChange}
                aria-label={commonProps["aria-label"]}
                inlineRows={inlineDasharrayRows}
              />
            )
          }
          return (
            <InputDynamicArray
              {...(commonProps as InputDynamicArrayProps)}
              fieldSpec={fieldSpec}
              type={fieldSpec.value as InputDynamicArrayProps["type"]}
            />
          )
        }
      case "numberArray":
        return (
          <InputDynamicArray
            {...(commonProps as InputDynamicArrayProps)}
            fieldSpec={fieldSpec}
            type="number"
            value={normalizedArrayValue}
            default={
              fieldSpec.default === undefined
                ? undefined
                : Array.isArray(fieldSpec.default)
                  ? fieldSpec.default
                  : ([fieldSpec.default] as InputDynamicArrayProps["default"])
            }
          />
        )
      case "colorArray":
        return (
          <InputDynamicArray
            {...(commonProps as InputDynamicArrayProps)}
            fieldSpec={fieldSpec}
            type="color"
            value={normalizedArrayValue}
            default={
              fieldSpec.default === undefined
                ? undefined
                : Array.isArray(fieldSpec.default)
                  ? fieldSpec.default
                  : ([fieldSpec.default] as InputDynamicArrayProps["default"])
            }
          />
        )
      case "padding":
        return (
          <InputArray
            {...(commonProps as InputArrayProps)}
            type="number"
            value={expandPadding(value)}
            default={expandPadding(fieldSpec.default)}
            length={4}
            itemLabels={[t("Top"), t("Right"), t("Bottom"), t("Left")]}
          />
        )
      case "projectionDefinition":
        return (
          <ProjectionEditor
            value={value ?? fieldSpec.default}
            onChange={(next) => onChange?.(fieldName, next)}
          />
        )
      case "variableAnchorOffsetCollection":
        return (
          <AnchorOffsetsEditor
            value={Array.isArray(value) ? value : undefined}
            onChange={(next) => onChange?.(fieldName, next.length ? next : undefined)}
          />
        )
      default:
        console.warn(`No proper field input for ${fieldName} type: ${fieldSpec?.type}`)
        return (
          <JsonFieldButton label={label ?? fieldName ?? t("JSON editor")}
            lintType="json"
            value={value ?? fieldSpec.default ?? {}}
            onChange={(next) => onChange?.(fieldName, next)}
          />
        )
    }
  }

  return <div data-wd-key={`spec-field:${fieldName}`}>{renderInput()}</div>
}

export default InputSpec

export function expandPadding(value: unknown): number[] | undefined {
  if (value === undefined) return undefined
  const values = Array.isArray(value) ? value : [value]
  const [top, right = top, bottom = top, left = right] = values
  return [top, right, bottom, left] as number[]
}
