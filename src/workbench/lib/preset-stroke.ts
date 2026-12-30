import type { LineLayerSpecification, SymbolLayerSpecification } from "maplibre-gl"
import { strokeCap, strokeDashes, type LineStroke } from "./style-preset"

type Paint = NonNullable<LineLayerSpecification["paint"]>
type Layout = NonNullable<LineLayerSpecification["layout"]>

export function setLineProperties(stroke: LineStroke, paint: Paint, layout: Layout) {
  paint["line-color"] = stroke.strokeColor
  paint["line-width"] = stroke.widthAtZoom18 === undefined ? stroke.strokeWidth : [
    "interpolate", ["linear"], ["zoom"], 10, stroke.strokeWidth, 18, stroke.widthAtZoom18,
  ]
  delete paint["line-pattern"]
  delete paint["line-gradient"]
  if (stroke.strokeOpacity !== undefined) paint["line-opacity"] = stroke.strokeOpacity
  if (stroke.offset !== undefined) paint["line-offset"] = stroke.offset
  if (stroke.blur !== undefined) paint["line-blur"] = stroke.blur
  if (stroke.lineStyle || stroke.lineCap) layout["line-cap"] = strokeCap(stroke)
  if (stroke.lineJoin) {
    layout["line-join"] = stroke.lineJoin
    if (stroke.lineJoin !== "miter") delete layout["line-miter-limit"]
    if (stroke.lineJoin !== "round") delete layout["line-round-limit"]
  }
  if (stroke.lineStyle) {
    const dashes = strokeDashes(stroke)
    if (dashes) paint["line-dasharray"] = dashes
    else delete paint["line-dasharray"]
    if (stroke.lineStyle === "double") paint["line-gap-width"] = stroke.gapWidth ?? 3
    else delete paint["line-gap-width"]
  }
}

export type LineDetail = { centerColor?: string; arrowSpacing?: number }

// Cores and direction markers are native layers so the saved map works outside the editor.
export function lineDetails(layer: LineLayerSpecification, details: LineDetail) {
  const lines: (LineLayerSpecification | SymbolLayerSpecification)[] = []
  const paint = layer.paint
  if (!paint) return lines
  const { centerColor, arrowSpacing } = details
  if (centerColor && paint["line-gap-width"]) {
    const core: Paint = { ...paint, "line-color": centerColor, "line-width": paint["line-gap-width"] }
    delete core["line-gap-width"]
    delete core["line-pattern"]
    delete core["line-gradient"]
    lines.push({ ...layer, id: "core:" + layer.id, paint: core })
  }
  if (arrowSpacing && paint["line-width"] !== 0) {
    const arrow: SymbolLayerSpecification = {
      id: "direction:" + layer.id, type: "symbol", source: layer.source,
      layout: {
        "symbol-placement": "line", "symbol-spacing": arrowSpacing, "text-field": "▶",
        "text-size": 16, "text-rotation-alignment": "map", "text-keep-upright": false, "text-allow-overlap": true,
      },
      paint: { "text-color": typeof paint["line-color"] === "string" ? paint["line-color"] : "#333333" },
    }
    if (layer.layout?.visibility !== undefined) arrow.layout = { ...arrow.layout, visibility: layer.layout.visibility }
    if (typeof paint["line-opacity"] === "number") arrow.paint = { ...arrow.paint, "text-opacity": paint["line-opacity"] }
    if (layer.filter !== undefined) arrow.filter = layer.filter
    if (layer.minzoom !== undefined) arrow.minzoom = layer.minzoom
    if (layer.maxzoom !== undefined) arrow.maxzoom = layer.maxzoom
    if (layer["source-layer"] !== undefined) arrow["source-layer"] = layer["source-layer"]
    lines.push(arrow)
  }
  return lines
}
