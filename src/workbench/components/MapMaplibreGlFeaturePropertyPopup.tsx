import React from "react"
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
    <tr key={key}>
      <td>{key}</td>
      <td>{value}</td>
    </tr>
  )
}

function renderFeature({ feature, count }: FeatureGroup, idx: number) {
  return (
    <React.Fragment key={idx}>
      <tr>
        <td colSpan={2}>
          {feature.layer["source"]}: {feature.layer["source-layer"]}
          {count > 1 && <span> × {count}</span>}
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

  features.forEach((feature) => {
    const group = uniqueFeatures.find(({ feature: feature2 }) => {
      return (
        feature.id !== undefined &&
        feature.id === feature2.id &&
        feature.layer["source"] === feature2.layer["source"] &&
        feature.layer["source-layer"] === feature2.layer["source-layer"] &&
        JSON.stringify(feature.properties) === JSON.stringify(feature2.properties)
      )
    })

    if (!group) {
      uniqueFeatures.push({ feature, count: 1 })
    } else {
      group.count++
    }
  })

  return uniqueFeatures
}

type FeaturePropertyPopupProps = {
  features: InspectFeature[]
}

class FeaturePropertyPopup extends React.Component<FeaturePropertyPopupProps> {
  render() {
    const features = groupFeatures(this.props.features)
    return (
      <div className="max-h-[40vh] overflow-auto" dir="ltr" data-wd-key="feature-property-popup">
        <table>
          <tbody>{features.map(renderFeature)}</tbody>
        </table>
      </div>
    )
  }
}

export default FeaturePropertyPopup
