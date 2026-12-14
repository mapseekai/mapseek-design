import React from "react"
import { IconPalette, IconPlus, IconSparkles, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputNumber, InputString } from "../../ui/blocks/form-inputs/index"
import { Button } from "../../ui/components/button"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import {
  getExpressionDefaultValue,
  type ColorSpaceMode,
  type PropertyCategoryRow,
  type PropertyStrategy,
  type PropertyStyleModel,
} from "../../../style-property-mode"
import type { StyleFieldSpec } from "../../../style-spec-types"
import { ExpressionForm } from "../ExpressionForm"
import InputSelect from "../InputSelect"
import InputSpec from "../InputSpec"
import { FieldPicker } from "./FieldPicker"

type PropertyModel = Extract<PropertyStyleModel, { mode: "property" }>

type PropertyStylingSectionProps = {
  fieldName: string
  fieldSpec: StyleFieldSpec | undefined
  palette?: string[]
  layerFields: LayerFieldMetadata[]
  model: PropertyModel
  onChange(next: PropertyModel): void
}

export const CATEGORICAL_SWATCHES = [
  "#2563EB",
  "#16A34A",
  "#EA580C",
  "#9333EA",
  "#DC2626",
  "#0D9488",
  "#CA8A04",
  "#4F46E5",
]

export const SEQUENTIAL_RAMPS: Array<{ label: string; colors: string[] }> = [
  { label: "Sunset", colors: ["#FDE68A", "#F472B6", "#6D28D9"] },
  { label: "Blue", colors: ["#DBEAFE", "#60A5FA", "#1D4ED8"] },
  { label: "Viridis", colors: ["#440154", "#21918C", "#FDE725"] },
]

function formatKeysInput(keys: Array<string | number | boolean>): string {
  return keys.map(String).join(", ")
}

function parseKeysInput(
  raw: string,
  existing: Array<string | number | boolean>,
): Array<string | number | boolean> {
  const sample = existing[0]
  const parts = raw
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter((s, idx, arr) => s !== "" && arr.indexOf(s) === idx)
  if (parts.length === 0) return [typeof sample === "number" ? 0 : ""]
  if (typeof sample === "number") {
    return parts.map((p) => (Number.isFinite(Number(p)) ? Number(p) : p))
  }
  if (typeof sample === "boolean") {
    return parts.map((p) => (p === "true" ? true : p === "false" ? false : p))
  }
  return parts
}

export const PropertyStylingSection: React.FC<PropertyStylingSectionProps> = ({
  fieldName,
  fieldSpec,
  palette,
  layerFields,
  model,
  onChange,
}) => {
  const { t } = useTranslation()
  const interpolated = Boolean(fieldSpec?.expression?.interpolated)
  const selectedFieldMeta = layerFields.find((f) => f.name === model.property)
  const sampleValues = selectedFieldMeta?.sampleValues ?? []

  const strategyOptions: [string, string][] = [
    ["match", t("Category match")],
    ...(interpolated ? ([["interpolate", t("Numeric gradient")]] as [string, string][]) : []),
    ["step", t("Numeric steps")],
    ["identity", t("Direct field value")],
    ["case", t("Conditional rules")],
  ]

  const importSamplesAsCategories = () => {
    if (sampleValues.length === 0) return
    const fallback = model.defaultValue ?? getExpressionDefaultValue(fieldSpec, fieldName)
    const categories: PropertyCategoryRow[] = sampleValues.slice(0, 10).map((sample, idx) => ({
      keys: [sample],
      value:
        fieldSpec?.type === "color"
          ? CATEGORICAL_SWATCHES[idx % CATEGORICAL_SWATCHES.length]
          : (model.categories[idx]?.value ?? fallback),
    }))
    onChange({ ...model, categories })
  }

  const applyCategoricalPalette = () => {
    if (fieldSpec?.type !== "color") return
    onChange({
      ...model,
      categories: model.categories.map((row, idx) => ({
        ...row,
        value: CATEGORICAL_SWATCHES[idx % CATEGORICAL_SWATCHES.length],
      })),
    })
  }

  const applySequentialRamp = (colors: string[]) => {
    if (fieldSpec?.type !== "color") return
    const stops = model.stops
    const min = stops[0]?.input ?? 0
    const max = stops[stops.length - 1]?.input ?? 100
    const span = max - min || 100
    const nextStops = colors.map((color, idx) => ({
      input: Math.round((min + (span * idx) / (colors.length - 1)) * 100) / 100,
      value: color,
    }))
    onChange({ ...model, stops: nextStops })
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
            {t("Mapping mode")}
          </span>
          <div className="min-w-0 flex-1">
            <InputSelect
              aria-label={t("Mapping mode")}
              value={model.strategy}
              options={strategyOptions}
              onChange={(next) => onChange({ ...model, strategy: next as PropertyStrategy })}
            />
          </div>
        </div>

        {model.strategy !== "case" && (
          <div className="flex items-center gap-2.5">
            <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
              {t("Attribute field")}
            </span>
            <div className="min-w-0 flex-1">
              <FieldPicker
                value={model.property}
                layerFields={layerFields}
                onChange={(next) => onChange({ ...model, property: next })}
              />
            </div>
          </div>
        )}
      </div>

      {model.strategy === "match" && (
        <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {sampleValues.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={importSamplesAsCategories}
              >
                <IconSparkles data-icon="inline-start" stroke={1.75} />
                {t("Import categories ({{count}})", { count: Math.min(sampleValues.length, 10) })}
              </Button>
            )}
            {fieldSpec?.type === "color" && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={applyCategoricalPalette}
              >
                <IconPalette data-icon="inline-start" stroke={1.75} />
                {t("Auto palette")}
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="grid-cols-category-row grid gap-2 px-1 text-body-sm text-muted-foreground">
              <span>{t("Field values")}</span>
              <span>{t("Output value")}</span>
              <span />
            </div>
            {model.categories.map((row, idx) => (
              <div key={idx} className="grid-cols-category-row grid items-center gap-2">
                <InputString
                  aria-label={`${t("Match value")} ${idx + 1}`}
                  value={formatKeysInput(row.keys)}
                  onChange={(raw) => {
                    const nextKeys = parseKeysInput(raw ?? "", row.keys)
                    const categories = model.categories.map((item, i) =>
                      i === idx ? { ...item, keys: nextKeys } : item,
                    )
                    onChange({ ...model, categories })
                  }}
                />
                <div className="min-w-0">
                  <InputSpec
                    aria-label={`${t("Output value")} ${idx + 1}`}
                    fieldName={fieldName}
                    fieldSpec={fieldSpec}
                    palette={palette}
                    value={row.value}
                    onChange={(_, next) => {
                      const categories = model.categories.map((item, i) =>
                        i === idx ? { ...item, value: next } : item,
                      )
                      onChange({ ...model, categories })
                    }}
                  />
                </div>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={model.categories.length <= 1}
                  aria-label={t("Remove category")}
                  onClick={() =>
                    onChange({
                      ...model,
                      categories: model.categories.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <IconTrash size={14} stroke={1.75} />
                </Button>
              </div>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              onChange({
                ...model,
                categories: [
                  ...model.categories,
                  {
                    keys: [`item_${model.categories.length + 1}`],
                    value: model.defaultValue ?? getExpressionDefaultValue(fieldSpec, fieldName),
                  },
                ],
              })
            }
          >
            <IconPlus data-icon="inline-start" stroke={1.75} />
            {t("Add category")}
          </Button>

          <div className="flex items-center gap-2 border-t border-border/60 pt-2.5">
            <span className="w-24 shrink-0 text-body-sm text-muted-foreground">
              {t("Fallback value")}
            </span>
            <div className="min-w-0 flex-1">
              <InputSpec
                aria-label={t("Fallback value")}
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                value={model.defaultValue}
                onChange={(_, next) => onChange({ ...model, defaultValue: next })}
              />
            </div>
          </div>
        </div>
      )}

      {(model.strategy === "interpolate" || model.strategy === "step") && (
        <div className="flex flex-col gap-3 border-t border-border/60 pt-3">
          {model.strategy === "interpolate" && fieldSpec?.type === "color" && (
            <div className="flex flex-col gap-1.5">
              {model.stops.every((s) => typeof s.value === "string") && (
                <div
                  className="bg-dynamic h-6 w-full border border-border/70"
                  style={
                    {
                      "--bg-dynamic": `linear-gradient(to right, ${model.stops
                        .map((s) => String(s.value))
                        .join(", ")})`,
                    } as React.CSSProperties
                  }
                />
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                {SEQUENTIAL_RAMPS.map((ramp) => (
                  <button
                    key={ramp.label}
                    type="button"
                    title={ramp.label}
                    onClick={() => applySequentialRamp(ramp.colors)}
                    className="bg-dynamic h-4 w-12 cursor-pointer border border-border"
                    style={
                      {
                        "--bg-dynamic": `linear-gradient(to right, ${ramp.colors.join(", ")})`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {model.strategy === "interpolate" && (
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <span className="block text-body-sm text-muted-foreground">
                  {t("Change method")}
                </span>
                <InputSelect
                  aria-label={t("Interpolation")}
                  value={model.interpolation}
                  options={[
                    ["linear", t("Linear interpolation")],
                    ["exponential", t("Exponential interpolation")],
                  ]}
                  onChange={(next) =>
                    onChange({ ...model, interpolation: next as "linear" | "exponential" })
                  }
                />
              </div>
              {model.interpolation === "exponential" ? (
                <div className="flex flex-col gap-1">
                  <span className="block text-body-sm text-muted-foreground">
                    {t("Exponent base")}
                  </span>
                  <InputNumber
                    aria-label={t("Exponent base")}
                    min={0.01}
                    max={10}
                    value={model.base}
                    onChange={(next) => onChange({ ...model, base: next ?? 1 })}
                  />
                </div>
              ) : (
                fieldSpec?.type === "color" && (
                  <div className="flex flex-col gap-1">
                    <span className="block text-body-sm text-muted-foreground">
                      {t("Color space")}
                    </span>
                    <InputSelect
                      aria-label={t("Color space")}
                      value={model.colorSpace}
                      options={[
                        ["rgb", "RGB"],
                        ["lab", "Lab"],
                        ["hcl", "HCL"],
                      ]}
                      onChange={(next) =>
                        onChange({ ...model, colorSpace: next as ColorSpaceMode })
                      }
                    />
                  </div>
                )
              )}
            </div>
          )}

          {model.strategy === "step" && (
            <div className="flex items-center gap-2 border border-border bg-muted/30 p-2">
              <span className="w-24 shrink-0 font-mono text-body-sm text-muted-foreground">
                &lt; {model.stops[0]?.input ?? 0}
              </span>
              <div className="min-w-0 flex-1">
                <InputSpec
                  aria-label={t("Fallback value")}
                  fieldName={fieldName}
                  fieldSpec={fieldSpec}
                  palette={palette}
                  value={model.defaultValue}
                  onChange={(_, next) => onChange({ ...model, defaultValue: next })}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="grid-cols-stop-row grid gap-2 px-1 text-body-sm text-muted-foreground">
              <span>{t("Input value")}</span>
              <span>{t("Output value")}</span>
              <span />
            </div>
            {model.stops.map((stop, idx) => (
              <div key={idx} className="grid-cols-stop-row grid items-center gap-2">
                <InputNumber
                  aria-label={`${t("Input value")} ${idx + 1}`}
                  value={stop.input}
                  onChange={(next) => {
                    const stops = model.stops.map((item, i) =>
                      i === idx ? { ...item, input: next ?? 0 } : item,
                    )
                    onChange({ ...model, stops })
                  }}
                />
                <div className="min-w-0">
                  <InputSpec
                    aria-label={`${t("Output value")} ${idx + 1}`}
                    fieldName={fieldName}
                    fieldSpec={fieldSpec}
                    palette={palette}
                    value={stop.value}
                    onChange={(_, next) => {
                      const stops = model.stops.map((item, i) =>
                        i === idx ? { ...item, value: next } : item,
                      )
                      onChange({ ...model, stops })
                    }}
                  />
                </div>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={model.stops.length <= (model.strategy === "step" ? 1 : 2)}
                  aria-label={t("Remove stop")}
                  onClick={() =>
                    onChange({
                      ...model,
                      stops: model.stops.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <IconTrash size={14} stroke={1.75} />
                </Button>
              </div>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="dashed"
            className="w-full"
            onClick={() => {
              const last = model.stops[model.stops.length - 1]
              onChange({
                ...model,
                stops: [
                  ...model.stops,
                  {
                    input: (last?.input ?? 0) + 10,
                    value: last?.value ?? getExpressionDefaultValue(fieldSpec, fieldName),
                  },
                ],
              })
            }}
          >
            <IconPlus data-icon="inline-start" stroke={1.75} />
            {t("Add")}
          </Button>
        </div>
      )}

      {model.strategy === "identity" && (
        <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
          <div className="text-body-sm text-muted-foreground">
            {t("Reads style value directly from the selected feature property.")}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <span className="w-24 shrink-0 text-body-sm text-muted-foreground">
              {t("Fallback value")}
            </span>
            <div className="min-w-0 flex-1">
              <InputSpec
                aria-label={t("Fallback value")}
                fieldName={fieldName}
                fieldSpec={fieldSpec}
                palette={palette}
                value={model.defaultValue}
                onChange={(_, next) => onChange({ ...model, defaultValue: next })}
              />
            </div>
          </div>
        </div>
      )}

      {model.strategy === "case" && (
        <div className="border-t border-border/60 pt-3">
          <ExpressionForm
            value={[
              "case",
              ...model.cases.flatMap((c) => [c.condition, c.value]),
              model.defaultValue ?? getExpressionDefaultValue(fieldSpec, fieldName),
            ]}
            spec={fieldSpec}
            label={t("Conditional rules")}
            onChange={(expr) => {
              if (!Array.isArray(expr) || expr[0] !== "case") return
              const cases = []
              for (let i = 1; i < expr.length - 1; i += 2) {
                cases.push({ condition: expr[i], value: expr[i + 1] })
              }
              onChange({
                ...model,
                cases,
                defaultValue: expr[expr.length - 1],
              })
            }}
          />
        </div>
      )}
    </div>
  )
}
