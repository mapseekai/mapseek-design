import React from "react"
import { IconDatabase } from "@tabler/icons-react"
import type { GeoJSONFeatureWithSourceLayer } from "@maplibre/maplibre-gl-inspect"

export type InspectFeature = GeoJSONFeatureWithSourceLayer & {
  counter?: number
}

type FeatureGroup = { feature: InspectFeature; count: number }

function displayValue(value: unknown) {
  if (typeof value === "undefined") return undefined
  if (value instanceof Date) return value.toLocaleString()
  return typeof value === "object" ? JSON.stringify(value) : String(value)
}

function renderKeyValueTableRow(key: string, value: string | undefined) {
  return (
    <tr key={key} className="border-b border-border/60 last:border-b-0">
      <td className="px-3 py-1.5 align-top text-muted-foreground">{key}</td>
      <td className="py-1.5 pe-3 ps-1 align-top font-mono tabular-nums">{value ?? "—"}</td>
    </tr>
  )
}

function renderFeature({ feature, count }: FeatureGroup, idx: number) {
  return (
    <React.Fragment key={idx}>
      <tr>
        <td colSpan={2} className="border-b border-border bg-muted/50 py-2 ps-3 pe-9">
          <div className="flex items-center gap-1.5 font-semibold">
            <IconDatabase size={15} stroke={1.75} className="shrink-0 text-primary" aria-hidden="true" />
            <span>{[feature.layer.source, feature.layer["source-layer"]].filter(Boolean).join(" / ")}</span>
            {count > 1 && <span className="shrink-0 bg-selection-bg px-1.5 text-primary">× {count}</span>}
          </div>
        </td>
      </tr>
      {renderKeyValueTableRow("$type", feature.geometry.type)}
      {renderKeyValueTableRow("$id", displayValue(feature.id))}
      {Object.keys(feature.properties).map((propertyName) => {
        const property = feature.properties[propertyName]
        return renderKeyValueTableRow(propertyName, displayValue(property))
      })}
    </React.Fragment>
  )
}

function groupFeatures(features: InspectFeature[]) {
  const uniqueFeatures: FeatureGroup[] = []
  const groupsByKey = new Map<string, FeatureGroup>()

  for (const feature of features) {
    const id = feature.id
    if (id === undefined || Number.isNaN(id)) {
      uniqueFeatures.push({ feature, count: 1 })
      continue
    }

    const key = JSON.stringify([
      feature.layer.source,
      feature.layer["source-layer"],
      typeof id,
      String(id),
      JSON.stringify(feature.properties),
    ])
    const existing = groupsByKey.get(key)
    if (existing) {
      existing.count++
    } else {
      const group = { feature, count: 1 }
      groupsByKey.set(key, group)
      uniqueFeatures.push(group)
    }
  }

  return uniqueFeatures
}

type FeaturePropertyPopupProps = {
  features: InspectFeature[]
}

class FeaturePropertyPopup extends React.Component<FeaturePropertyPopupProps> {
  render() {
    const features = groupFeatures(this.props.features)
    return (
      <div className="max-h-40vh w-56 max-w-full overflow-auto font-sans text-body-md leading-5 text-popover-foreground" dir="ltr" data-wd-key="feature-property-popup">
        <table className="w-full table-fixed border-collapse wrap-anywhere">
          <colgroup><col className="w-2/5" /><col /></colgroup>
          <tbody>{features.map(renderFeature)}</tbody>
        </table>
      </div>
    )
  }
}

export default FeaturePropertyPopup
