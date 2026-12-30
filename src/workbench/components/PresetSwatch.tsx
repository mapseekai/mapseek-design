import { useId } from "react"
import { useTranslation } from "react-i18next"
import {
  isPresetColor, strokeCap, strokeDashes, validDashes,
  type LineStroke, type StylePreset, type PresetType, type LineStyle,
} from "../lib/style-preset"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

export const typeLabels = {
  point: "Point style", line: "Line style", fill: "Area style", text: "Text style",
} as const
export const lineLabels = {
  solid: "Solid", "short-dash": "Short dash", "long-dash": "Long dash", dot: "Dotted",
  "dash-dot": "Dash-dot", double: "Double line", custom: "Custom dash",
} as const

export function sizeLabel(preset: StylePreset) {
  const size = preset.type === "text" ? preset.textSize : preset.type === "point" ? preset.radius : preset.strokeWidth
  return size + " px"
}

function safeColor(value?: string) {
  return isPresetColor(value) ? value : "none"
}

function dashLengths(stroke: LineStroke, width: number) {
  const array = strokeDashes(stroke)
  if (validDashes(array)) return array.map(v => v * width).join(" ")
}

export function LineSample({ kind, dashArray }: { kind: LineStyle; dashArray: number[] }) {
  const stroke = { strokeColor: "", strokeWidth: 2, lineStyle: kind, dashArray }
  return (
    <svg aria-hidden="true" className="size-full h-3" viewBox="0 0 66 12" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d={kind === "double" ? "M2 3.5H64M2 8.5H64" : "M2 6H64"}
        strokeDasharray={dashLengths(stroke, 2)} strokeLinecap={strokeCap(stroke)} />
    </svg>
  )
}

type Preview = StylePreset | (LineStroke & { type?: undefined; fillColor?: string })

export function PresetSwatch({ preset, type, large = false }: {
  preset: Preview
  type?: PresetType
  large?: boolean
}) {
  const { t } = useTranslation()
  const key = useId()
  const pattern = "fillPattern" in preset ? preset.fillPattern : undefined
  const sprite = useEditorUiStore(state => pattern ? state.spritePreviews[pattern] : undefined)
  const shape = type ?? preset.type ?? "fill"
  const w = large ? 284 : 34
  const h = large ? 76 : 30
  const frame = {
    viewBox: [0, 0, w, h].join(" "),
    className: large ? "sprite-preview h-20 w-full rounded-md" : "sprite-preview size-7 shrink-0 rounded-sm",
    "aria-hidden": true,
  }
  if (preset.type === "text") {
    const size = large ? Math.min(36, preset.textSize) : 16
    return (
      <svg {...frame}>
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" paintOrder="stroke"
          transform={large ? "rotate(" + (preset.textRotate ?? 0) + " 142 38)" : undefined}
          fontSize={size} fontFamily={preset.textFont?.join(",")} letterSpacing={(preset.letterSpacing ?? 0) * size}
          stroke={safeColor(preset.haloColor)} strokeWidth={Math.min(large ? 12 : 4, (preset.haloWidth ?? 0) * 2)}
          fill={safeColor(preset.textColor)} opacity={preset.textOpacity} strokeLinejoin="round">
          {large ? t("Riverside Park") : "Aa"}
        </text>
      </svg>
    )
  }
  const width = Math.min(large ? 12 : 3, preset.strokeWidth)
  const color = safeColor(preset.strokeColor)
  const fill = "fillColor" in preset ? safeColor(preset.fillColor) : "none"
  const fillOpacity = "fillOpacity" in preset ? preset.fillOpacity : undefined
  if (shape === "point" || preset.type === "point") {
    const radius = preset.type === "point" ? preset.radius : 8
    const point = large && preset.type === "point" ? preset : undefined
    const dx = Math.max(-95, Math.min(95, point?.offsetX ?? 0))
    const dy = Math.max(-20, Math.min(20, point?.offsetY ?? 0))
    const blur = Math.min(8, (point?.blur ?? 0) * radius / 2)
    return (
      <svg {...frame}>
        <circle cx={w / 2 + dx} cy={h / 2 + dy} r={large ? Math.min(28, radius) + width / 2 : 9}
          filter={blur ? "blur(" + blur + "px)" : undefined}
          fill={fill} fillOpacity={fillOpacity} stroke={color} strokeWidth={width} strokeOpacity={preset.strokeOpacity} />
      </svg>
    )
  }
  const line = shape === "line"
  const d = line
    ? large ? "M19 57 70 28 109 48 171 16 222 44 265 22" : "M2 23 12 10 21 17 32 6"
    : large ? "M82 26 137 11 187 21 202 50 157 65 91 55Z" : "M4 11 17 4 29 9 27 22 10 26 4 19Z"
  const gradient = preset.type === "line" && preset.gradientColor
  const center = preset.type === "line" && preset.centerColor
  const gap = preset.lineStyle === "double" ? Math.min(large ? 12 : 3, preset.gapWidth ?? 3) : 0
  const edgeWidth = gap ? Math.min(large ? 6 : 1.6, width) : width
  const offset = line && large ? Math.max(-10, Math.min(10, preset.offset ?? 0)) : 0
  const arrow = large && preset.type === "line" && preset.arrowSpacing
  return (
    <svg {...frame} strokeLinejoin={preset.lineJoin ?? "round"} strokeLinecap={strokeCap(preset)}>
      <defs>
        {gradient && <linearGradient id={key + "gradient"}>
          <stop stopColor={color} /><stop offset="1" stopColor={safeColor(gradient)} />
        </linearGradient>}
        {sprite && <pattern id={key + "pattern"} patternUnits="userSpaceOnUse" width={sprite.width} height={sprite.height}>
          <image href={sprite.image} x={-sprite.x} y={-sprite.y} />
        </pattern>}
        {gap > 0 && <mask id={key + "gap"} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
          <rect width={w} height={h} fill="var(--color-white)" />
          <path d={d} fill="none" stroke="var(--color-black)" strokeWidth={gap} />
        </mask>}
        {arrow && <marker id={key + "arrow"} viewBox="0 0 10 10" refX="5" refY="5"
          markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0 0 10 5 0 10Z" fill={color} />
        </marker>}
      </defs>
      {!line && <path d={d} fill={sprite ? "url(#" + key + "pattern)" : fill} fillOpacity={fillOpacity} />}
      <g transform={"translate(0 " + offset + ")"} opacity={preset.strokeOpacity} fill="none"
        filter={large && preset.blur ? "blur(" + Math.min(6, preset.blur) + "px)" : undefined}>
        <path d={d} stroke={gradient ? "url(#" + key + "gradient)" : color} strokeWidth={width ? edgeWidth * (gap ? 2 : 1) + gap : 0}
          strokeDasharray={dashLengths(preset, width)} mask={gap ? "url(#" + key + "gap)" : undefined}
          markerMid={arrow ? "url(#" + key + "arrow)" : undefined} />
        {center && <path d={d} stroke={safeColor(center)} strokeWidth={gap} />}
      </g>
    </svg>
  )
}
