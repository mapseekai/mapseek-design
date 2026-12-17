import React from "react"
import MapPopupHeading from "./MapPopupHeading"
import IconLayer from "./IconLayer"
import type { InspectFeature } from "./MapMaplibreGlFeaturePropertyPopup"

type GroupedLayerFeature = {
  feature: InspectFeature
  count: number
}

function groupFeaturesBySourceLayer(features: InspectFeature[]): Record<string, GroupedLayerFeature[]> {
  const sources: Record<string, GroupedLayerFeature[]> = {}
  const entriesByLayer = new Map<string, GroupedLayerFeature>()

  for (const feature of features) {
    const sourceKey = String(feature.layer["source-layer"] ?? "")
    const compoundKey = `${sourceKey}\0${feature.layer.id}`
    const existing = entriesByLayer.get(compoundKey)
    if (existing) {
      existing.count += 1
      continue
    }
    const entry: GroupedLayerFeature = { feature, count: 1 }
    entriesByLayer.set(compoundKey, entry)
    if (!sources[sourceKey]) {
      sources[sourceKey] = []
    }
    sources[sourceKey].push(entry)
  }

  return sources
}

type FeatureLayerPopupProps = {
  onLayerSelect(layerId: string): unknown
  features: InspectFeature[]
  zoom?: number
}

class FeatureLayerPopup extends React.Component<FeatureLayerPopupProps> {
  _getFeatureColor(feature: InspectFeature, _zoom?: number) {
    // Guard because openlayers won't have this
    if (!feature.layer.paint) {
      return
    }

    try {
      const paintProps = feature.layer.paint

      if ("text-color" in paintProps && paintProps["text-color"]) {
        return String(paintProps["text-color"])
      }
      if ("fill-color" in paintProps && paintProps["fill-color"]) {
        return String(paintProps["fill-color"])
      }
      if ("line-color" in paintProps && paintProps["line-color"]) {
        return String(paintProps["line-color"])
      }
      if ("fill-extrusion-color" in paintProps && paintProps["fill-extrusion-color"]) {
        return String(paintProps["fill-extrusion-color"])
      }
      // Default color
      return "black"
    } catch (err) {
      // This is quite complex, just incase there's an edgecase we're missing
      // always return black if we get an unexpected error.
      console.warn("Unable to get feature color, error:", err)
      return "black"
    }
  }

  render() {
    const sources = groupFeaturesBySourceLayer(this.props.features)

    const items = Object.keys(sources).map((vectorLayerId) => {
      const layers = sources[vectorLayerId].map((entry) => {
        const { feature, count } = entry
        const featureColor = this._getFeatureColor(feature, this.props.zoom)

        return (
          <button key={feature.layer.id} type="button" title={feature.layer.id}
            className="flex w-full min-w-0 cursor-pointer items-center gap-2 border-b border-border/60 px-3 py-2 text-left text-body-sm last:border-b-0 hover:bg-selection-bg hover:text-primary focus-visible:bg-selection-bg focus-visible:outline-primary"
            onClick={() => this.props.onLayerSelect(feature.layer.id)}>
            {featureColor && (
              <span aria-hidden className="bg-dynamic size-3 shrink-0 border border-border"
                style={{ "--bg-dynamic": featureColor } as React.CSSProperties} />
            )}
            {feature.layer.type && <IconLayer type={feature.layer.type} className="size-3.5 text-muted-foreground" />}
            <span className="min-w-0 flex-1 truncate">{feature.layer.id}</span>
            {count > 1 && <span className="shrink-0 bg-selection-bg px-1.5 text-primary">× {count}</span>}
          </button>
        )
      })
      return (
        <div key={vectorLayerId}>
          <MapPopupHeading title={vectorLayerId || sources[vectorLayerId][0].feature.layer.source || "图层"} />
          {layers}
        </div>
      )
    })

    return (
      <div data-wd-key="feature-layer-popup" dir="ltr"
        className="max-h-40vh w-full overflow-auto font-sans text-body-md leading-5 text-popover-foreground">
        {items}
      </div>
    )
  }
}

export default FeatureLayerPopup
