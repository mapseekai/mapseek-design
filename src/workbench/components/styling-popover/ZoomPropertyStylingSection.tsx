import React, { useMemo, useState } from "react"
import { IconChevronDown, IconChevronUp, IconPlus, IconSparkles, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { InputNumber, InputString } from "../../ui/blocks/form-inputs/index"
import { Button } from "../../ui/components/button"
import { type LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"
import {
  createDefaultNumericGrid,
  getExpressionDefaultValue,
  type ColorSpaceMode,
  type PropertyStyleModel,
} from "../../../style-property-mode"
import type { StyleFieldSpec } from "../../../style-spec-types"
import { ExpressionForm, description } from "../ExpressionForm"
import InputColor from "../InputColor"
import InputSelect from "../InputSelect"
import InputSpec from "../InputSpec"
import { FieldPicker } from "./FieldPicker"
import { CATEGORICAL_SWATCHES } from "./PropertyStylingSection"
import { Surface2DPreview } from "./Surface2DPreview"

type ZoomPropertyModel = Extract<PropertyStyleModel, { mode: "zoom_property" }>

type ZoomPropertyStylingSectionProps = {
  fieldName: string
  fieldSpec: StyleFieldSpec | undefined
  palette?: string[]
  layerFields: LayerFieldMetadata[]
  model: ZoomPropertyModel
  onChange(next: ZoomPropertyModel): void
}

export const ZoomPropertyStylingSection: React.FC<ZoomPropertyStylingSectionProps> = ({
  fieldName,
  fieldSpec,
  palette,
  layerFields,
  model,
  onChange,
}) => {
  const { t } = useTranslation()
  const [tableOpen, setTableOpen] = useState(false)
  const interpolated = Boolean(fieldSpec?.expression?.interpolated)
  const selectedMeta = layerFields.find((f) => f.name === model.property)
  const sampleValues = selectedMeta?.sampleValues ?? []

  const zoomMethodOptions: [string, string][] = interpolated
    ? [
        ["linear", t("Linear interpolation")],
        ["exponential", t("Exponential interpolation")],
        ["step", t("Step interpolation")],
      ]
    : [["step", t("Step interpolation")]]

  const propertyMethodOptions: [string, string][] = interpolated
    ? [
        ["linear", t("Linear interpolation")],
        ["exponential", t("Exponential interpolation")],
        ["step", t("Step interpolation")],
        ["match", t("Category match")],
      ]
    : [["match", t("Category match")]]

  const switchToNumericGrid = (
    nextPropertyMethod: "linear" | "exponential" | "step" = "linear",
  ) => {
    const baseVal = getExpressionDefaultValue(fieldSpec, fieldName)
    const fallbackGrid = createDefaultNumericGrid(fieldSpec, fieldName, baseVal)
    const zoomLevels =
      model.zoomLevels.length >= 2 ? model.zoomLevels : fallbackGrid.zoomLevels
    const propertyStops =
      model.propertyStops.length >= 2 ? model.propertyStops : fallbackGrid.propertyStops
    const hasUniformGrid =
      model.gridValues.length === 0 ||
      model.gridValues.flat().every((v) => v === model.gridValues[0]?.[0])
    const gridValues =
      !hasUniformGrid &&
      model.gridValues.length === zoomLevels.length &&
      model.gridValues.every((row) => row.length === propertyStops.length)
        ? model.gridValues
        : zoomLevels.map((_, zIdx) =>
            propertyStops.map(
              (__, pIdx) =>
                fallbackGrid.gridValues[zIdx % fallbackGrid.gridValues.length]?.[
                  pIdx % fallbackGrid.propertyStops.length
                ] ?? baseVal,
            ),
          )
    onChange({
      ...model,
      variant: "numeric_grid",
      propertyMethod: nextPropertyMethod,
      zoomLevels,
      propertyStops,
      gridValues,
    })
  }

  const switchToMatrix = () => {
    const levels =
      model.zoomLevels.length >= 2
        ? model.zoomLevels
        : model.perZoomStops.length >= 2
          ? model.perZoomStops.map((s) => s.zoom)
          : [6, 12]
    const fallback = getExpressionDefaultValue(fieldSpec, fieldName)
    const prop = model.property || layerFields[0]?.name || "class"
    const rows =
      model.matrixRows.length > 0 && model.variant === "matrix"
        ? model.matrixRows
        : sampleValues.length > 0
          ? sampleValues.slice(0, 6).map((v) => ({
              keys: [v],
              values: levels.map(() => fallback),
            }))
          : [{ keys: ["primary"], values: levels.map(() => fallback) }]

    onChange({
      ...model,
      variant: "matrix",
      property: prop,
      zoomLevels: levels,
      matrixRows: rows,
      matrixFallback: levels.map(() => fallback),
    })
  }

  const isNumericGrid = model.variant === "numeric_grid"

  // Build Surface2DPreview grid inputs for both numeric_grid and categorical matrix.
  const surfaceXLabels = useMemo(
    () =>
      isNumericGrid
        ? model.propertyStops.map(String)
        : model.matrixRows.map((r) => r.keys.map(String).join(",")),
    [isNumericGrid, model.propertyStops, model.matrixRows],
  )
  const surfaceValues: unknown[][] = useMemo(
    () =>
      isNumericGrid
        ? model.gridValues
        : model.zoomLevels.map((_, zIdx) =>
            model.matrixRows.map((row) => row.values[zIdx]),
          ),
    [isNumericGrid, model.gridValues, model.zoomLevels, model.matrixRows],
  )

  if (model.variant === "per_zoom") {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border border-border bg-muted/40 px-2.5 py-2">
          <span className="text-body-sm text-muted-foreground">
            {t("Per-zoom rule mode (preserves nested conditions)")}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {interpolated && (fieldSpec?.type === "color" || fieldSpec?.type === "number") && (
              <Button
                type="button"
                size="sm-compact"
                variant="outline"
                onClick={() => switchToNumericGrid("linear")}
              >
                {t("2D surface")}
              </Button>
            )}
            <Button type="button" size="sm-compact" variant="outline" onClick={switchToMatrix}>
              {t("Matrix view")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <span className="block text-body-sm text-muted-foreground">{t("Change method")}</span>
            <InputSelect
              aria-label={t("Interpolation")}
              value={model.zoomMethod}
              options={zoomMethodOptions}
              onChange={(next) =>
                onChange({
                  ...model,
                  zoomMethod: next as ZoomPropertyModel["zoomMethod"],
                })
              }
            />
          </div>
          {model.zoomMethod === "exponential" && (
            <div className="flex flex-col gap-1">
              <span className="block text-body-sm text-muted-foreground">
                {t("Exponent base")}
              </span>
              <InputNumber
                aria-label={t("Exponent base")}
                min={0.01}
                max={10}
                value={model.zoomBase}
                onChange={(next) => onChange({ ...model, zoomBase: next ?? 1 })}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {model.perZoomStops.map((stop, idx) => {
            const nested = isExpression(stop.value)
            return (
              <div key={idx} className="flex flex-col gap-2 border border-border bg-card p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-body-sm font-medium">Z</span>
                    <InputNumber
                      aria-label={`${t("Zoom")} ${idx + 1}`}
                      min={0}
                      max={24}
                      value={stop.zoom}
                      className="w-16"
                      onChange={(next) => {
                        const perZoomStops = model.perZoomStops.map((item, i) =>
                          i === idx ? { ...item, zoom: next ?? 0 } : item,
                        )
                        onChange({ ...model, perZoomStops })
                      }}
                    />
                    {nested && (
                      <span className="truncate text-body-sm text-muted-foreground">
                        {description(stop.value)}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    disabled={model.perZoomStops.length <= (model.zoomMethod === "step" ? 1 : 2)}
                    aria-label={t("Remove stop")}
                    onClick={() =>
                      onChange({
                        ...model,
                        perZoomStops: model.perZoomStops.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <IconTrash size={14} stroke={1.75} />
                  </Button>
                </div>

                {nested ? (
                  <ExpressionForm
                    value={stop.value}
                    spec={fieldSpec}
                    compact
                    onChange={(next) => {
                      const perZoomStops = model.perZoomStops.map((item, i) =>
                        i === idx ? { ...item, value: next } : item,
                      )
                      onChange({ ...model, perZoomStops })
                    }}
                  />
                ) : (
                  <InputSpec
                    aria-label={`${t("Output value")} ${idx + 1}`}
                    fieldName={fieldName}
                    fieldSpec={fieldSpec}
                    palette={palette}
                    value={stop.value}
                    onChange={(_, next) => {
                      const perZoomStops = model.perZoomStops.map((item, i) =>
                        i === idx ? { ...item, value: next } : item,
                      )
                      onChange({ ...model, perZoomStops })
                    }}
                  />
                )}
              </div>
            )
          })}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const last = model.perZoomStops[model.perZoomStops.length - 1]
            onChange({
              ...model,
              perZoomStops: [
                ...model.perZoomStops,
                {
                  zoom: Math.min(24, (last?.zoom ?? 6) + 2),
                  value: last?.value ?? getExpressionDefaultValue(fieldSpec, fieldName),
                },
              ],
            })
          }}
        >
          <IconPlus data-icon="inline-start" stroke={1.75} />
          {t("Add stop")}
        </Button>
      </div>
    )
  }

  const isColorField = fieldSpec?.type === "color"

  const renderMatrixCell = (
    ariaLabel: string,
    cellValue: unknown,
    onCellUpdate: (next: unknown) => void,
  ) => {
    if (isColorField) {
      return (
        <InputColor
          mode="button"
          aria-label={ariaLabel}
          value={typeof cellValue === "string" ? cellValue : undefined}
          palette={palette}
          onChange={(next: string | undefined) => onCellUpdate(next)}
        />
      )
    }
    return (
      <InputSpec
        aria-label={ariaLabel}
        fieldName={fieldName}
        fieldSpec={fieldSpec}
        palette={palette}
        value={cellValue}
        onChange={(_, next) => onCellUpdate(next)}
      />
    )
  }

  const handleSurfaceCellChange = (zIdx: number, pIdx: number, next: unknown) => {
    if (isNumericGrid) {
      const gridValues = model.gridValues.map((row, r) =>
        r === zIdx ? row.map((cell, c) => (c === pIdx ? next : cell)) : row,
      )
      onChange({ ...model, gridValues })
    } else {
      const matrixRows = model.matrixRows.map((row, r) =>
        r === pIdx
          ? {
              ...row,
              values: row.values.map((val, c) => (c === zIdx ? next : val)),
            }
          : row,
      )
      onChange({ ...model, matrixRows })
    }
  }

  // Matrix add/remove helpers
  const addZoomCol = () => {
    const lastZoom = model.zoomLevels[model.zoomLevels.length - 1] ?? 6
    const nextZoom = Math.min(22, lastZoom + 4)
    if (isNumericGrid) {
      const lastRow = model.gridValues[model.gridValues.length - 1] ?? []
      onChange({
        ...model,
        zoomLevels: [...model.zoomLevels, nextZoom],
        gridValues: [...model.gridValues, [...lastRow]],
      })
      return
    }
    onChange({
      ...model,
      zoomLevels: [...model.zoomLevels, nextZoom],
      matrixRows: model.matrixRows.map((row) => ({
        ...row,
        values: [
          ...row.values,
          row.values[row.values.length - 1] ?? getExpressionDefaultValue(fieldSpec, fieldName),
        ],
      })),
      matrixFallback: [
        ...model.matrixFallback,
        model.matrixFallback[model.matrixFallback.length - 1] ??
          getExpressionDefaultValue(fieldSpec, fieldName),
      ],
    })
  }

  const removeZoomCol = (colIdx: number) => {
    const minCols = model.zoomMethod === "step" ? 1 : 2
    if (model.zoomLevels.length <= minCols) return
    if (isNumericGrid) {
      onChange({
        ...model,
        zoomLevels: model.zoomLevels.filter((_, i) => i !== colIdx),
        gridValues: model.gridValues.filter((_, i) => i !== colIdx),
      })
      return
    }
    onChange({
      ...model,
      zoomLevels: model.zoomLevels.filter((_, i) => i !== colIdx),
      matrixRows: model.matrixRows.map((row) => ({
        ...row,
        values: row.values.filter((_, i) => i !== colIdx),
      })),
      matrixFallback: model.matrixFallback.filter((_, i) => i !== colIdx),
    })
  }

  const addCategoryRow = () => {
    const fallback = getExpressionDefaultValue(fieldSpec, fieldName)
    onChange({
      ...model,
      matrixRows: [
        ...model.matrixRows,
        {
          keys: [`cat_${model.matrixRows.length + 1}`],
          values: model.zoomLevels.map((_, idx) => model.matrixFallback[idx] ?? fallback),
        },
      ],
    })
  }

  const importSampleRows = () => {
    if (sampleValues.length === 0) return
    const fallback = getExpressionDefaultValue(fieldSpec, fieldName)
    onChange({
      ...model,
      matrixRows: sampleValues.slice(0, 8).map((val, rowIdx) => ({
        keys: [val],
        values: model.zoomLevels.map((_, colIdx) =>
          fieldSpec?.type === "color"
            ? CATEGORICAL_SWATCHES[rowIdx % CATEGORICAL_SWATCHES.length]
            : (model.matrixFallback[colIdx] ?? fallback),
        ),
      })),
    })
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* 1. 属性字段（单行水平，对齐参考图） */}
      <div className="flex items-center gap-2.5">
        <span className="w-16 shrink-0 text-body-sm font-medium text-muted-foreground">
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

      {/* 2. 交互式二维渐变/数值画布 */}
      <div className="border-t border-border/60 pt-3">
        <Surface2DPreview
          fieldName={fieldName}
          fieldSpec={fieldSpec}
          palette={palette}
          propertyName={model.property}
          zoomLevels={model.zoomLevels}
          xLabels={surfaceXLabels}
          values={surfaceValues}
          onCellChange={handleSurfaceCellChange}
        />
      </div>

      {/* 3. 插值方式（双行整齐排列） */}
      <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
        <div className="text-body-sm font-medium text-foreground">{t("Interpolation")}</div>

        <div className="flex items-center gap-2.5">
          <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
            {t("Zoom level")}
          </span>
          <div className="min-w-0 flex-1">
            <InputSelect
              aria-label={`${t("Interpolation")} · ${t("Zoom level")}`}
              value={model.zoomMethod}
              options={zoomMethodOptions}
              onChange={(next) =>
                onChange({
                  ...model,
                  zoomMethod: next as ZoomPropertyModel["zoomMethod"],
                })
              }
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="w-16 shrink-0 text-body-sm text-muted-foreground">
            {t("Property value")}
          </span>
          <div className="min-w-0 flex-1">
            <InputSelect
              aria-label={`${t("Interpolation")} · ${t("Property value")}`}
              value={isNumericGrid ? model.propertyMethod : "match"}
              options={propertyMethodOptions}
              onChange={(next) => {
                if (next === "match") {
                  switchToMatrix()
                } else {
                  const nextMethod = next as "linear" | "exponential" | "step"
                  if (!isNumericGrid) {
                    switchToNumericGrid(nextMethod)
                  } else {
                    onChange({
                      ...model,
                      variant: "numeric_grid",
                      propertyMethod: nextMethod,
                    })
                  }
                }
              }}
            />
          </div>
        </div>

        {(model.zoomMethod === "exponential" ||
          (isNumericGrid && model.propertyMethod === "exponential") ||
          fieldSpec?.type === "color") && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            {(model.zoomMethod === "exponential" ||
              (isNumericGrid && model.propertyMethod === "exponential")) && (
              <label className="flex flex-col gap-1">
                <span className="block text-body-xs text-muted-foreground">
                  {t("Exponent base")}
                </span>
                <InputNumber
                  aria-label={t("Exponent base")}
                  min={0.01}
                  max={10}
                  value={isNumericGrid ? model.propertyBase : model.zoomBase}
                  onChange={(next) =>
                    onChange({
                      ...model,
                      zoomBase: next ?? 1,
                      propertyBase: next ?? 1,
                    })
                  }
                />
              </label>
            )}
            {fieldSpec?.type === "color" && model.zoomMethod !== "step" && (
              <label className="flex flex-col gap-1">
                <span className="block text-body-xs text-muted-foreground">{t("Color space")}</span>
                <InputSelect
                  aria-label={t("Color space")}
                  value={model.colorSpace}
                  options={[
                    ["rgb", "RGB"],
                    ["lab", "Lab"],
                    ["hcl", "HCL"],
                  ]}
                  onChange={(next) => onChange({ ...model, colorSpace: next as ColorSpaceMode })}
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* 4. 颜色/数值控制点（可折叠详细矩阵表） */}
      <div className="border-t border-border/60 pt-2.5">
        <div className="relative flex items-center justify-between">
          <span className="text-body-sm font-medium text-foreground">
            {fieldSpec?.type === "color" ? t("Color control points") : t("Control points")}
          </span>
          <button
            type="button"
            aria-expanded={tableOpen}
            aria-label={fieldSpec?.type === "color" ? t("Color control points") : t("Control points")}
            onClick={() => setTableOpen((open) => !open)}
            className="grid size-7 cursor-pointer place-items-center border border-border bg-card text-muted-foreground transition-colors hover:border-border-strong hover:bg-muted hover:text-foreground"
          >
            {tableOpen ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
          </button>
        </div>

        {tableOpen && (
          <div className="mt-2.5 flex flex-col gap-2.5">
            {isNumericGrid ? (
              <>
                <div className="overflow-x-auto border border-border">
                  <table className="w-full border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="min-w-14.5 p-1 text-left font-mono text-body-xs font-medium text-muted-foreground">
                          Z \ X
                        </th>
                        {model.propertyStops.map((x, pIdx) => (
                          <th
                            key={pIdx}
                            className={
                              isColorField
                                ? "min-w-16 p-1 text-left"
                                : "min-w-20.5 p-1.5 text-left"
                            }
                          >
                            <div className="flex items-center gap-1">
                              <InputNumber
                                aria-label={`${t("Input value")} ${pIdx + 1}`}
                                controlSize="sm"
                                density={isColorField ? "tight" : "compact"}
                                value={x}
                                className={isColorField ? "h-7 w-11" : "h-7 w-14"}
                                onChange={(next) => {
                                  const propertyStops = model.propertyStops.map((v, i) =>
                                    i === pIdx ? (next ?? 0) : v,
                                  )
                                  onChange({ ...model, propertyStops })
                                }}
                              />
                              {model.propertyStops.length > 2 && (
                                <button
                                  type="button"
                                  aria-label={t("Remove stop")}
                                  onClick={() =>
                                    onChange({
                                      ...model,
                                      propertyStops: model.propertyStops.filter((_, i) => i !== pIdx),
                                      gridValues: model.gridValues.map((row) =>
                                        row.filter((_, i) => i !== pIdx),
                                      ),
                                    })
                                  }
                                  className="cursor-pointer text-muted-foreground hover:text-destructive"
                                >
                                  <IconTrash size={12} />
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                        <th className="w-7 p-0.5 text-center">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={t("Add stop")}
                            onClick={() => {
                              const lastX = model.propertyStops[model.propertyStops.length - 1] ?? 50
                              onChange({
                                ...model,
                                propertyStops: [...model.propertyStops, lastX + 50],
                                gridValues: model.gridValues.map((row) => [
                                  ...row,
                                  row[row.length - 1] ?? getExpressionDefaultValue(fieldSpec, fieldName),
                                ]),
                              })
                            }}
                          >
                            <IconPlus size={13} />
                          </Button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.zoomLevels.map((z, zIdx) => (
                        <tr key={zIdx} className="border-b border-border/60 last:border-0">
                          <td className={isColorField ? "p-1 align-middle" : "p-1.5 align-middle"}>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-body-xs text-muted-foreground">Z</span>
                              <InputNumber
                                aria-label={`${t("Zoom")} ${zIdx + 1}`}
                                controlSize="sm"
                                density={isColorField ? "tight" : "compact"}
                                min={0}
                                max={24}
                                value={z}
                                className={isColorField ? "h-7 w-10" : "h-7 w-11"}
                                onChange={(next) => {
                                  const zoomLevels = model.zoomLevels.map((lvl, i) =>
                                    i === zIdx ? (next ?? 0) : lvl,
                                  )
                                  onChange({ ...model, zoomLevels })
                                }}
                              />
                            </div>
                          </td>
                          {model.propertyStops.map((_, pIdx) => (
                            <td
                              key={pIdx}
                              className={isColorField ? "p-1 align-middle" : "p-1.5 align-middle"}
                            >
                              {renderMatrixCell(
                                `Z${z} X${model.propertyStops[pIdx]}`,
                                model.gridValues[zIdx]?.[pIdx],
                                (next) => handleSurfaceCellChange(zIdx, pIdx, next),
                              )}
                            </td>
                          ))}
                          <td className="p-0.5 text-center align-middle">
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              disabled={model.zoomLevels.length <= (model.zoomMethod === "step" ? 1 : 2)}
                              aria-label={t("Remove zoom level")}
                              onClick={() => removeZoomCol(zIdx)}
                            >
                              <IconTrash size={12} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addZoomCol}
                >
                  <IconPlus data-icon="inline-start" stroke={1.75} />
                  {t("Add zoom stop")}
                </Button>
              </>
            ) : (
              <>
                <div className="overflow-x-auto border border-border">
                  <table className="w-full border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40">
                        <th className="min-w-19.5 p-1 text-left font-medium text-muted-foreground">
                          {t("Category")}
                        </th>
                        {model.zoomLevels.map((z, colIdx) => (
                          <th
                            key={colIdx}
                            className={
                              isColorField
                                ? "min-w-16 p-1 text-left font-medium"
                                : "min-w-21 p-1.5 text-left font-medium"
                            }
                          >
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-muted-foreground">Z</span>
                              <InputNumber
                                aria-label={`${t("Zoom")} ${colIdx + 1}`}
                                controlSize="sm"
                                density={isColorField ? "tight" : "compact"}
                                min={0}
                                max={24}
                                value={z}
                                className={isColorField ? "h-7 w-10" : "h-7 w-12"}
                                onChange={(next) => {
                                  const zoomLevels = model.zoomLevels.map((lvl, i) =>
                                    i === colIdx ? (next ?? 0) : lvl,
                                  )
                                  onChange({ ...model, zoomLevels })
                                }}
                              />
                              {model.zoomLevels.length > (model.zoomMethod === "step" ? 1 : 2) && (
                                <button
                                  type="button"
                                  aria-label={t("Remove zoom level")}
                                  onClick={() => removeZoomCol(colIdx)}
                                  className="cursor-pointer text-muted-foreground hover:text-destructive"
                                >
                                  <IconTrash size={12} />
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                        <th className="w-7 p-0.5 text-center">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={t("Add zoom column")}
                            title={t("Add zoom column")}
                            onClick={addZoomCol}
                          >
                            <IconPlus size={13} />
                          </Button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {model.matrixRows.map((row, rowIdx) => (
                        <tr key={rowIdx} className="border-b border-border/60 last:border-0">
                          <td className={isColorField ? "p-1 align-middle" : "p-1.5 align-middle"}>
                            <InputString
                              aria-label={`${t("Category")} ${rowIdx + 1}`}
                              value={row.keys.map(String).join(", ")}
                              onChange={(raw) => {
                                const sample = row.keys[0]
                                const nextKeys = (raw ?? "")
                                  .split(/[,，]/)
                                  .map((s) => s.trim())
                                  .filter(Boolean)
                                const typedKeys =
                                  nextKeys.length === 0
                                    ? [""]
                                    : typeof sample === "number"
                                      ? nextKeys.map((k) =>
                                          Number.isFinite(Number(k)) ? Number(k) : k,
                                        )
                                      : nextKeys
                                const matrixRows = model.matrixRows.map((item, i) =>
                                  i === rowIdx ? { ...item, keys: typedKeys } : item,
                                )
                                onChange({ ...model, matrixRows })
                              }}
                            />
                          </td>
                          {model.zoomLevels.map((_, colIdx) => (
                            <td
                              key={colIdx}
                              className={isColorField ? "p-1 align-middle" : "p-1.5 align-middle"}
                            >
                              {renderMatrixCell(
                                `${row.keys[0] ?? rowIdx} Z${model.zoomLevels[colIdx]}`,
                                row.values[colIdx],
                                (next) => handleSurfaceCellChange(colIdx, rowIdx, next),
                              )}
                            </td>
                          ))}
                          <td className="p-0.5 text-center align-middle">
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              disabled={model.matrixRows.length <= 1}
                              aria-label={t("Remove category")}
                              onClick={() =>
                                onChange({
                                  ...model,
                                  matrixRows: model.matrixRows.filter((_, i) => i !== rowIdx),
                                })
                              }
                            >
                              <IconTrash size={12} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t border-border bg-muted/20">
                        <td
                          className={
                            isColorField
                              ? "p-1 text-body-sm text-muted-foreground"
                              : "p-1.5 text-body-sm text-muted-foreground"
                          }
                        >
                          {t("Fallback value")}
                        </td>
                        {model.zoomLevels.map((_, colIdx) => (
                          <td
                            key={colIdx}
                            className={isColorField ? "p-1 align-middle" : "p-1.5 align-middle"}
                          >
                            {renderMatrixCell(
                              `${t("Fallback value")} Z${model.zoomLevels[colIdx]}`,
                              model.matrixFallback[colIdx],
                              (next) => {
                                const matrixFallback = model.matrixFallback.map((v, j) =>
                                  j === colIdx ? next : v,
                                )
                                onChange({ ...model, matrixFallback })
                              },
                            )}
                          </td>
                        ))}
                        <td aria-hidden="true" />
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addCategoryRow}
                  >
                    <IconPlus data-icon="inline-start" stroke={1.75} />
                    {t("Add category")}
                  </Button>
                  {sampleValues.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={importSampleRows}
                    >
                      <IconSparkles data-icon="inline-start" stroke={1.75} />
                      {t("Import categories ({{count}})", {
                        count: Math.min(sampleValues.length, 8),
                      })}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
