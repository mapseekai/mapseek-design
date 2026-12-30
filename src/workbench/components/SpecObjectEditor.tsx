import type { StyleFieldSpec } from "../../style-spec-types"
import SourcePropertyEditor from "./SourcePropertyEditor"
import { DisclosureSection } from "./DisclosureSection"
import { useTranslation } from "react-i18next"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import latest from "../../style-spec"
import labelFromFieldName from "../lib/label-from-field-name"
import FieldFunction from "./FieldFunction"
import FieldSpec from "./FieldSpec"
import JsonFieldButton from "./JsonFieldButton"
import Block from "./Block"
import { Button } from "../ui/components/button"

const sourceLabels: Record<string, string> = {
  url: "Source URL",
  tiles: "Tile URLs",
  bounds: "Source bounds",
  scheme: "Tile scheme",
  minzoom: "Minimum zoom",
  maxzoom: "Maximum zoom",
  attribution: "Attribution",
  promoteId: "Feature ID property",
  volatile: "Skip tile caching",
  encoding: "Tile encoding",
  tileSize: "Tile size",
  redFactor: "Red channel factor",
  greenFactor: "Green channel factor",
  blueFactor: "Blue channel factor",
  baseShift: "Elevation offset",
  data: "GeoJSON data",
  buffer: "Tile buffer",
  filter: "Feature filter",
  tolerance: "Simplification tolerance",
  cluster: "Point clustering",
  clusterRadius: "Cluster radius",
  clusterMaxZoom: "Maximum cluster zoom",
  clusterMinPoints: "Minimum cluster points",
  clusterProperties: "Cluster properties",
  lineMetrics: "Line distance metrics",
  generateId: "Generate feature IDs",
  urls: "Video URLs",
  coordinates: "Corner coordinates",
  type: "Source type",
}

const specFieldLabels: Record<string, string> = {
  anchor: "Light anchor",
  position: "Light position",
  color: "Color",
  intensity: "Intensity",
  "shadow-intensity": "Shadow intensity",
  "ambient-color": "Ambient color",
  "ambient-intensity": "Ambient intensity",
  "sky-color": "Sky color",
  "horizon-color": "Horizon color",
  "fog-color": "Fog color",
  "fog-ground-blend": "Fog ground blend",
  "horizon-fog-blend": "Horizon fog blend",
  "sky-horizon-blend": "Sky horizon blend",
  "atmosphere-blend": "Atmosphere blend",
  exaggeration: "Exaggeration",
  duration: "Duration",
  delay: "Delay",
  metadata: "Metadata",
}

const EMPTY_VALUE: Record<string, unknown> = {}

export default function SpecObjectEditor({
  value = EMPTY_VALUE,
  spec,
  onChange,
  exclude,
}: {
  value?: Record<string, unknown>
  spec: Record<string, StyleFieldSpec>
  onChange(value: Record<string, unknown>): void
  exclude?: string[]
}) {
  const { t } = useTranslation()
  const isSource = typeof value.type === "string" && !!spec.type
  const change = (key: string, next: unknown) => {
    if (next === undefined && spec[key]?.required) return
    const result = { ...value }
    if (next === undefined) delete result[key]
    else result[key] = next
    onChange(result)
  }
  return (
    <div
      className={
        isSource
          ? "grid min-w-0 grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 [&_input]:box-border [&_textarea]:box-border"
          : "flex flex-col gap-3"
      }
    >
      {Object.entries(spec)
        .filter(([key]) => key !== "*" && !exclude?.includes(key))
        .map(([key, fieldSpec]) => {
          const label = isSource
            ? t(sourceLabels[key] ?? key)
            : t(specFieldLabels[key] ?? labelFromFieldName(key))
          const complex =
            typeof fieldSpec.type !== "string" ||
            ["*", "object", "filter", "promoteId", "data"].includes(fieldSpec.type) ||
            (value[key] !== null &&
              typeof value[key] === "object" &&
              !Array.isArray(value[key]) &&
              !fieldSpec.expression) ||
            (fieldSpec.type === "array" && typeof fieldSpec.value !== "string")
          const sourceValidation =
            typeof value.type === "string" && spec.type
              ? (next: unknown) => {
                  const errors = validateStyleMin({
                    version: 8,
                    sources: {
                      editing: {
                        ...value,
                        ...(key === "clusterProperties" ? { cluster: true } : {}),
                        [key]: next,
                      },
                    },
                    layers: [],
                  } as unknown as Parameters<typeof validateStyleMin>[0])
                  return errors
                    .filter(
                      (error) =>
                        error.message.startsWith(`sources.editing.${key}`) ||
                        (key === "clusterProperties" && /\.(map|reduce):/.test(error.message)),
                    )
                    .map((error) => error.message)
                }
              : undefined
          const featureId = isSource && key === "promoteId"
          const jsonButton = complex && (
            <JsonFieldButton label={label} compact={featureId}
              lintType="json" spec={fieldSpec} propertyKey={key}
              validateValue={sourceValidation} value={value[key] ?? fieldSpec.default}
              onChange={(next) => change(key, next)}
            />
          )
          return (
            <div
              key={key}
              className={`min-w-0 flex flex-col gap-2 ${isSource && (complex || fieldSpec.type !== "number") ? "sm:col-span-2" : ""}`}
            >
              {fieldSpec.expression ? (
                <FieldFunction
                  fieldName={key}
                  fieldType=""
                  fieldSpec={fieldSpec}
                  value={value[key]}
                  onChange={change}
                />
              ) : complex ? (
                <Block
                  label={label}
                  fieldSpec={fieldSpec}
                  action={featureId && value[key] !== undefined && jsonButton ? jsonButton : undefined}
                  wideMode
                >
                  {featureId && (
                    <p className="mb-2 text-body-sm text-muted-foreground">
                      {t(
                        "Use an attribute as the feature ID, optionally configured per source layer.",
                      )}
                    </p>
                  )}
                  {value[key] === undefined && !fieldSpec.required ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        change(
                          key,
                          fieldSpec.type === "filter"
                            ? ["all"]
                            : fieldSpec.type === "promoteId"
                              ? "id"
                              : {},
                        )
                      }
                    >
                      {t("Configure {{name}}", { name: label })}
                    </Button>
                  ) : !featureId && jsonButton}
                  {value[key] !== undefined &&
                    sourceValidation &&
                    (key === "promoteId" || key === "clusterProperties") && (
                      <SourcePropertyEditor
                        name={key}
                        value={value[key]}
                        validate={sourceValidation}
                        onChange={(next) => change(key, next)}
                      />
                    )}
                </Block>
              ) : (
                <FieldSpec
                  fieldName={key}
                  label={label}
                  aria-label={key}
                  fieldSpec={fieldSpec}
                  value={value[key]}
                  onChange={(_, next) => change(key, next)}
                />
              )}
              {fieldSpec.transition && (
                <DisclosureSection title={`${t("Transition")} · ${key}`}>
                  <SpecObjectEditor
                    spec={latest.transition as Record<string, StyleFieldSpec>}
                    value={
                      value[`${key}-transition`] &&
                      typeof value[`${key}-transition`] === "object" &&
                      !Array.isArray(value[`${key}-transition`])
                        ? (value[`${key}-transition`] as Record<string, unknown>)
                        : undefined
                    }
                    onChange={(next) =>
                      change(`${key}-transition`, Object.keys(next).length ? next : undefined)
                    }
                  />
                </DisclosureSection>
              )}
            </div>
          )
        })}
    </div>
  )
}
