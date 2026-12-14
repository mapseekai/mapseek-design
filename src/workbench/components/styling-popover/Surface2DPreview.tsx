import Color from "color"
import React, { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { cn } from "../../lib/utils"
import type { StyleFieldSpec } from "../../../style-spec-types"
import InputSpec from "../InputSpec"

export type Surface2DNode = {
  zIdx: number
  pIdx: number
  zoom: number
  propLabel: string
  value: unknown
}

type Surface2DPreviewProps = {
  fieldName: string
  fieldSpec: StyleFieldSpec | undefined
  palette?: string[]
  propertyName: string
  zoomLevels: number[]
  xLabels: string[]
  /** Rows ordered matching zoomLevels (low -> high); rendered high zoom at top, low zoom at bottom. */
  values: unknown[][]
  onCellChange(zIdx: number, pIdx: number, nextValue: unknown): void
}

function parseRgbTuple(val: unknown): [number, number, number, number] {
  if (typeof val !== "string") return [180, 180, 180, 1]
  try {
    const c = Color(val).rgb()
    return [c.red(), c.green(), c.blue(), c.alpha()]
  } catch {
    return [180, 180, 180, 1]
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export const Surface2DPreview: React.FC<Surface2DPreviewProps> = ({
  fieldName,
  fieldSpec,
  palette,
  propertyName,
  zoomLevels,
  xLabels,
  values,
  onCellChange,
}) => {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isColor = fieldSpec?.type === "color"
  const [selected, setSelected] = useState<{ zIdx: number; pIdx: number } | null>(() =>
    zoomLevels.length > 0 && xLabels.length > 0
      ? { zIdx: Math.floor(zoomLevels.length / 2), pIdx: Math.floor(xLabels.length / 2) }
      : null,
  )

  const rowCount = zoomLevels.length
  const colCount = xLabels.length

  const safeSelected =
    selected && selected.zIdx < rowCount && selected.pIdx < colCount
      ? selected
      : rowCount > 0 && colCount > 0
        ? { zIdx: 0, pIdx: 0 }
        : null

  useEffect(() => {
    if (!isColor || rowCount === 0 || colCount === 0) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext?.("2d")
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height
    const img = ctx.createImageData(width, height)
    const rgbGrid = values.map((row) => row.map((cell) => parseRgbTuple(cell)))

    for (let py = 0; py < height; py++) {
      // Top is high zoom (rowCount - 1), bottom is low zoom (0).
      const yNorm = 1 - py / Math.max(1, height - 1)
      const zFloat = yNorm * Math.max(0, rowCount - 1)
      const z0 = Math.min(rowCount - 1, Math.floor(zFloat))
      const z1 = Math.min(rowCount - 1, z0 + 1)
      const zt = zFloat - z0

      for (let px = 0; px < width; px++) {
        const xNorm = px / Math.max(1, width - 1)
        const xFloat = xNorm * Math.max(0, colCount - 1)
        const x0 = Math.min(colCount - 1, Math.floor(xFloat))
        const x1 = Math.min(colCount - 1, x0 + 1)
        const xt = xFloat - x0

        const c00 = rgbGrid[z0]?.[x0] ?? [180, 180, 180, 1]
        const c10 = rgbGrid[z0]?.[x1] ?? c00
        const c01 = rgbGrid[z1]?.[x0] ?? c00
        const c11 = rgbGrid[z1]?.[x1] ?? c00

        const r = lerp(lerp(c00[0], c10[0], xt), lerp(c01[0], c11[0], xt), zt)
        const g = lerp(lerp(c00[1], c10[1], xt), lerp(c01[1], c11[1], xt), zt)
        const b = lerp(lerp(c00[2], c10[2], xt), lerp(c01[2], c11[2], xt), zt)
        const a = lerp(lerp(c00[3], c10[3], xt), lerp(c01[3], c11[3], xt), zt)

        const offset = (py * width + px) * 4
        img.data[offset] = Math.round(r)
        img.data[offset + 1] = Math.round(g)
        img.data[offset + 2] = Math.round(b)
        img.data[offset + 3] = Math.round(a * 255)
      }
    }
    ctx.putImageData(img, 0, 0)
  }, [isColor, rowCount, colCount, values])

  if (rowCount === 0 || colCount === 0) return null

  const numericMax = !isColor
    ? Math.max(
        1,
        ...values.flat().map((v) => (typeof v === "number" ? Math.abs(v) : 1)),
      )
    : 1

  const displayedZoomTicks = [...zoomLevels].reverse()
  const activeValue = safeSelected ? values[safeSelected.zIdx]?.[safeSelected.pIdx] : undefined

  const fallbackGradient =
    isColor && typeof values[0]?.[0] === "string"
      ? `linear-gradient(135deg, ${String(values[0][0])}, ${String(
          values[rowCount - 1]?.[colCount - 1] ?? values[0][0],
        )})`
      : undefined

  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-body-sm font-medium text-foreground">
        {isColor ? t("2D color ramp") : t("2D value surface")}
      </div>

      <div className="flex items-stretch gap-2">
        <div className="flex items-center gap-1">
          <span className="writing-vertical-rl text-body-xs tracking-wide text-muted-foreground">
            {t("Zoom level")}
          </span>
          <div className="flex h-35 flex-col justify-between py-0.5 text-right font-mono text-body-xs tabular-nums text-muted-foreground">
            {displayedZoomTicks.map((z, idx) => (
              <span key={idx} className="leading-none">
                {z}
              </span>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div
            className={cn(
              "relative h-35 w-full overflow-hidden border border-border bg-muted/30",
              fallbackGradient && "bg-dynamic",
            )}
            style={
              fallbackGradient
                ? ({ "--bg-dynamic": fallbackGradient } as React.CSSProperties)
                : undefined
            }
          >
            {isColor ? (
              <canvas
                ref={canvasRef}
                width={180}
                height={110}
                className="block size-full"
              />
            ) : (
              <div
                className="grid-cols-dynamic grid-rows-dynamic grid size-full gap-px bg-border/40 p-1"
                style={
                  {
                    "--grid-cols": `repeat(${colCount}, minmax(0, 1fr))`,
                    "--grid-rows": `repeat(${rowCount}, minmax(0, 1fr))`,
                  } as React.CSSProperties
                }
              >
                {[...zoomLevels].reverse().map((_, revIdx) => {
                  const zIdx = rowCount - 1 - revIdx
                  return xLabels.map((__, pIdx) => {
                    const cell = values[zIdx]?.[pIdx]
                    const ratio =
                      typeof cell === "number"
                        ? Math.min(1, Math.max(0.15, Math.abs(cell) / numericMax))
                        : 0.4
                    const isActive =
                      safeSelected?.zIdx === zIdx && safeSelected?.pIdx === pIdx
                    return (
                      <button
                        key={`${zIdx}-${pIdx}`}
                        type="button"
                        onClick={() => setSelected({ zIdx, pIdx })}
                        className={cn(
                          "flex cursor-pointer items-center justify-center bg-card/85 font-mono text-body-xs tabular-nums transition-colors hover:bg-card",
                          isActive && "ring-2 ring-primary ring-inset",
                        )}
                      >
                        <span
                          className="shadow-cell-dynamic bg-primary/20 px-1.5 py-0.5 text-foreground"
                          style={
                            { "--cell-mix": `${Math.round(ratio * 70)}%` } as React.CSSProperties
                          }
                        >
                          {typeof cell === "number" ? cell : String(cell ?? "")}
                        </span>
                      </button>
                    )
                  })
                })}
              </div>
            )}

            {isColor &&
              zoomLevels.map((z, zIdx) => {
                const topPct =
                  rowCount === 1 ? 50 : (1 - zIdx / Math.max(1, rowCount - 1)) * 100
                return xLabels.map((label, pIdx) => {
                  const leftPct =
                    colCount === 1 ? 50 : (pIdx / Math.max(1, colCount - 1)) * 100
                  const isActive =
                    safeSelected?.zIdx === zIdx && safeSelected?.pIdx === pIdx
                  const nodeColor = values[zIdx]?.[pIdx]
                  const edgeShiftX =
                    pIdx === 0
                      ? "-translate-x-0.5"
                      : pIdx === colCount - 1
                        ? "-translate-x-2.5"
                        : "-translate-x-1/2"
                  const edgeShiftY =
                    zIdx === rowCount - 1
                      ? "-translate-y-0.5"
                      : zIdx === 0
                        ? "-translate-y-2.5"
                        : "-translate-y-1/2"

                  return (
                    <button
                      key={`${zIdx}-${pIdx}`}
                      type="button"
                      aria-label={`Z${z} · ${label}`}
                      title={`Z${z} · ${label}`}
                      onClick={() => setSelected({ zIdx, pIdx })}
                      className={cn(
                        "top-(--cell-top) left-(--cell-left) bg-(--cell-bg) absolute size-3 cursor-pointer border-2 border-white shadow-sm transition-transform hover:scale-125 focus-visible:outline-none",
                        edgeShiftX,
                        edgeShiftY,
                        isActive && "z-10 scale-125 ring-2 ring-primary",
                      )}
                      style={
                        {
                          "--cell-top": `${topPct}%`,
                          "--cell-left": `${leftPct}%`,
                          "--cell-bg": typeof nodeColor === "string" ? nodeColor : "var(--primary)",
                        } as React.CSSProperties
                      }
                    />
                  )
                })
              })}
          </div>

          <div className="flex justify-between font-mono text-body-xs tabular-nums text-muted-foreground">
            {xLabels.map((label, idx) => (
              <span key={idx} className="max-w-18 truncate">
                {label}
              </span>
            ))}
          </div>
          <div className="text-center text-body-xs text-muted-foreground">
            {t("Property value")} ({propertyName || "?"})
          </div>
        </div>
      </div>

      {safeSelected && (
        <div className="flex items-center gap-2 border border-border bg-muted/30 px-2.5 py-2">
          <span className="shrink-0 font-mono text-body-sm font-medium text-foreground">
            Z{zoomLevels[safeSelected.zIdx]} · {xLabels[safeSelected.pIdx]}
          </span>
          <div className="min-w-0 flex-1">
            <InputSpec
              aria-label={`Z${zoomLevels[safeSelected.zIdx]} ${xLabels[safeSelected.pIdx]}`}
              fieldName={fieldName}
              fieldSpec={fieldSpec}
              palette={palette}
              value={activeValue}
              onChange={(_, next) =>
                onCellChange(safeSelected.zIdx, safeSelected.pIdx, next)
              }
            />
          </div>
        </div>
      )}
    </div>
  )
}
