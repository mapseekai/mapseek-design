import { IconAdjustmentsHorizontal, IconPhoto, IconTypography } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import labelFromFieldName from "../lib/label-from-field-name"
import { findDefaultFromSpec } from "../../spec-helper"
import { useLayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { useTranslation } from "react-i18next"
import React, { useCallback } from "react"
import FieldFunction from "./FieldFunction"
import type { TransitionSpec } from "./styling-popover/TransitionStylingSection"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"
import type { LayerSpecification } from "maplibre-gl"
import { type MappedLayerErrors } from "../lib/definitions"

const iconProperties = [
  "background-pattern",
  "fill-pattern",
  "line-pattern",
  "fill-extrusion-pattern",
  "icon-image",
]

function getFieldSpec(
  spec: StyleSpecRoot,
  layerType: LayerSpecification["type"],
  fieldName: string,
): StyleFieldSpec {
  const groupName = getGroupName(spec, layerType, fieldName)
  const group = spec[groupName + "_" + layerType] as Record<string, StyleFieldSpec> | undefined
  const fieldSpec = group?.[fieldName] ?? {}
  if (iconProperties.indexOf(fieldName) >= 0) {
    return {
      ...fieldSpec,
      values: spec.$root?.sprite?.values,
    }
  }
  if (fieldName === "text-font") {
    return {
      ...fieldSpec,
      values: spec.$root?.glyphs?.values,
    }
  }
  return fieldSpec
}

function getGroupName(
  spec: StyleSpecRoot,
  layerType: LayerSpecification["type"],
  fieldName: string,
): "paint" | "layout" {
  const paint = (spec["paint_" + layerType] as Record<string, unknown> | undefined) || {}
  return fieldName in paint ? "paint" : "layout"
}

type PropertyGroupProps = {
  layer: LayerSpecification
  groupFields: string[]
  onPreview?(fieldName: string, value?: number): void
  onChange(group: "paint" | "layout", property: string, newValue: unknown): void
  spec: StyleSpecRoot
  errors?: MappedLayerErrors
  isCommon?: boolean
}

const PropertyGroup: React.FC<PropertyGroupProps> = ({
  layer,
  groupFields,
  onPreview,
  onChange,
  spec,
  errors,
  isCommon,
}) => {
  const { t } = useTranslation()
  const layerFields = useLayerFieldMetadata(layer)

  const onPropertyChange = useCallback(
    (property: string, newValue: unknown) => {
      const group = getGroupName(spec, layer.type, property)
      onChange(group, property, newValue)
    },
    [spec, layer.type, onChange],
  )

  const onPropertyTransitionChange = useCallback(
    (property: string, next: { duration?: number; delay?: number } | undefined) => {
      onChange("paint", `${property}-transition`, next)
    },
    [onChange],
  )

  const orderedFields = [...groupFields]
  for (const prefix of ["line", "circle-stroke", "text-halo", "icon-halo"]) {
    const width = `${prefix}-width`
    if (!orderedFields.includes(width) || !orderedFields.includes(`${prefix}-color`)) continue
    orderedFields.splice(orderedFields.indexOf(width), 1)
    orderedFields.splice(orderedFields.indexOf(`${prefix}-color`) + 1, 0, width)
  }

  const fields = orderedFields.map((fieldName) => {
    let fieldSpec = getFieldSpec(spec, layer.type, fieldName)
    if (fieldName === "text-field") {
      fieldSpec = { ...fieldSpec, values: layerFields.map((item) => `{${item.name}}`) }
    } else if (fieldName === "fill-outline-color") {
      const paintFill = spec.paint_fill as Record<string, StyleFieldSpec> | undefined
      fieldSpec = {
        ...fieldSpec,
        default:
          (layer.paint as Record<string, unknown> | undefined)?.["fill-color"] ??
          paintFill?.["fill-color"]?.default,
      }
    } else if (fieldName === "icon-overlap" || fieldName === "text-overlap") {
      const prefix = fieldName.split("-")[0]
      fieldSpec = {
        ...fieldSpec,
        default: (layer.layout as Record<string, unknown> | undefined)?.[`${prefix}-allow-overlap`]
          ? "always"
          : "never",
      }
    }

    const paint = (layer.paint || {}) as Record<string, unknown>
    const layout = (layer.layout || {}) as Record<string, unknown>
    const fieldValue = fieldName in paint ? paint[fieldName] : layout[fieldName]
    const fieldType = getGroupName(spec, layer.type, fieldName)
    const supportsTransition = fieldType === "paint" && Boolean(fieldSpec?.transition)
    const transitionKey = `${fieldName}-transition`

    return (
      <div key={fieldName} className="flex min-w-0 flex-col gap-1 py-0.5">
        <FieldFunction
          errors={errors}
          onChange={onPropertyChange}
          onPreview={onPreview}
          fieldName={fieldName}
          value={fieldValue}
          fieldType={fieldType}
          fieldSpec={fieldSpec}
          isCommon={isCommon}
          layerFields={layerFields}
          transitionValue={
            supportsTransition
              ? (paint[transitionKey] as { duration?: number; delay?: number } | undefined)
              : undefined
          }
          transitionSpec={
            supportsTransition ? (spec.transition as TransitionSpec | undefined) : undefined
          }
          onTransitionPropertyChange={supportsTransition ? onPropertyTransitionChange : undefined}
        />
        {(fieldValue === undefined ? [] : (fieldSpec.requires ?? [])).flatMap(
          (requirement, index: number) => {
            const entries: Array<[string, unknown]> =
              typeof requirement === "string"
                ? [[requirement, undefined]]
                : Object.entries(requirement)
            return entries.map(([key, expected]) => {
              const property = key === "!" ? String(expected) : key
              const group = getGroupName(spec, layer.type, property)
              const groupSpec = spec[`${group}_${layer.type}`] as
                | Record<string, StyleFieldSpec>
                | undefined
              const propertySpec = groupSpec?.[property]
              if (!propertySpec) return null
              const explicit = (layer[group] as Record<string, unknown> | undefined)?.[property]
              const effective = explicit ?? propertySpec.default
              const met =
                key === "!"
                  ? explicit === undefined
                  : expected === undefined
                    ? effective !== undefined
                    : (Array.isArray(expected) ? expected : [expected]).includes(effective)
              if (met) return null
              return (
                <Button
                  key={`${index}-${property}`}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onChange(
                      group,
                      property,
                      key === "!"
                        ? undefined
                        : expected === undefined
                          ? findDefaultFromSpec(propertySpec)
                          : Array.isArray(expected)
                            ? expected[0]
                            : expected,
                    )
                  }
                >
                  {t(
                    key === "!" ? "Remove conflicting {{property}}" : "Set required {{property}}",
                    {
                      property: t(labelFromFieldName(property)),
                    },
                  )}
                </Button>
              )
            })
          },
        )}
      </div>
    )
  })

  const mixedSymbolFields =
    layer.type === "symbol" &&
    orderedFields.some((field) => field.startsWith("text-")) &&
    orderedFields.some((field) => field.startsWith("icon-"))
  if (mixedSymbolFields) {
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {([
          ["", "Common", IconAdjustmentsHorizontal],
          ["text-", "Text", IconTypography],
          ["icon-", "Icon", IconPhoto],
        ] as const).map(([prefix, title, Icon]) => {
          const children = fields.filter((_, index) =>
            prefix
              ? orderedFields[index].startsWith(prefix)
              : !/^(text|icon)-/.test(orderedFields[index]),
          )
          return children.length ? (
            <section key={title} aria-label={t(title)} className="min-w-0">
              <h4 className="mb-1 flex items-center gap-1.5 border-b border-border pb-1 text-body-sm font-medium text-foreground">
                <Icon size={13} stroke={1.75} className="text-muted-foreground" aria-hidden="true" />
                {t(title)}
              </h4>
              {children}
            </section>
          ) : null
        })}
      </div>
    )
  }
  return <div className="min-w-0">{fields}</div>
}

export default PropertyGroup
export { getFieldSpec, getGroupName }
