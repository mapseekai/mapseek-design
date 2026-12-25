import React from "react"
import MapPopupHeading from "./MapPopupHeading"
import { Table, TableBody, TableCell, TableRow } from "../ui/components/table"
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
    <TableRow key={key}>
      <TableCell className="align-top whitespace-normal">{key}</TableCell>
      <TableCell className="align-top whitespace-normal">{value ?? "—"}</TableCell>
    </TableRow>
  )
}

function renderFeature({ feature, count }: FeatureGroup, idx: number) {
  const title = [feature.layer.source, feature.layer["source-layer"]].filter(Boolean).join(" / ")
  return (
    <section key={idx}>
      <MapPopupHeading title={title} count={count} />
      {/* Only headings contribute to intrinsic width. Long values wrap in the table. */}
      <div className="contain-inline-size">
        <Table aria-label={title} className="w-full table-fixed border-collapse wrap-anywhere">
          <colgroup><col className="w-2/5" /><col /></colgroup>
          <TableBody>
            {renderKeyValueTableRow("$type", feature.geometry.type)}
            {renderKeyValueTableRow("$id", displayValue(feature.id))}
            {Object.keys(feature.properties).map((propertyName) => {
              const property = feature.properties[propertyName]
              return renderKeyValueTableRow(propertyName, displayValue(property))
            })}
          </TableBody>
        </Table>
      </div>
    </section>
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
      <div className="max-h-40vh w-full overflow-auto font-sans text-body-md leading-5 text-popover-foreground" dir="ltr" data-wd-key="feature-property-popup">
        {features.map(renderFeature)}
      </div>
    )
  }
}

export default FeaturePropertyPopup
