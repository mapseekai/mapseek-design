import React, { useCallback, useMemo } from "react"
import { IconEye, IconEyeOff, IconFilter, IconStack2 } from "@tabler/icons-react"
import { v8 } from "@maplibre/maplibre-gl-style-spec"
import type { TFunction } from "i18next"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { withTranslation, type WithTranslation } from "react-i18next"
import type { StyleSpecRoot } from "../../style-spec-types"
import type { MappedError, MappedLayerErrors, OnMoveLayerCallback } from "../lib/definitions"
import { changeProperty } from "../lib/layer"
import { layerTypeLabelKey } from "../lib/layer-names"
import { isLayerHidden } from "../lib/layer-visibility"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group"
import { LayerStyleEditor, type LayerStyleEditorTab } from "../ui/blocks/layer-style-editor"
import { Button } from "../ui/components/button"
import IconLayer from "./IconLayer"
import { LayerAppearanceEditor, type LayerPropertyGroup } from "./LayerEditor/LayerAppearanceEditor"
import LayerEditorFilter from "./LayerEditor/LayerEditorFilter"
import LayerEditorJson from "./LayerEditor/LayerEditorJson"
import LayerEditorLayer from "./LayerEditor/LayerEditorLayer"
import { StylingPopoverProvider } from "./styling-popover"

type LayerType = LayerSpecification["type"]
type LayerProperty<T extends LayerType> =
  | keyof NonNullable<Extract<LayerSpecification, { type: T }>["paint"]>
  | keyof NonNullable<Extract<LayerSpecification, { type: T }>["layout"]>

const TEXT_FIELDS = ["text-field", "text-color", "text-size", "text-opacity"] as const
const ICON_FIELDS = ["icon-image", "icon-color", "icon-size", "icon-opacity"] as const
const COMMON_FIELDS_BY_TYPE = {
  background: ["background-color", "background-opacity"],
  fill: ["fill-color", "fill-opacity", "fill-outline-color"],
  line: ["line-color", "line-width", "line-opacity", "line-dasharray"],
  circle: ["circle-color", "circle-radius", "circle-opacity", "circle-stroke-color", "circle-stroke-width"],
  "fill-extrusion": [
    "fill-extrusion-color",
    "fill-extrusion-height",
    "fill-extrusion-base",
    "fill-extrusion-opacity",
  ],
  symbol: [...TEXT_FIELDS, ...ICON_FIELDS],
  heatmap: ["heatmap-color", "heatmap-radius", "heatmap-intensity", "heatmap-opacity"],
  raster: ["raster-opacity", "raster-saturation", "raster-contrast"],
  hillshade: ["hillshade-exaggeration", "hillshade-shadow-color", "hillshade-highlight-color"],
  "color-relief": ["color-relief-color", "color-relief-opacity"],
} satisfies { [T in LayerType]: readonly LayerProperty<T>[] }

export function getLayerPropertyGroups(
  type: LayerType,
  t: TFunction,
  symbolContent: "text" | "icon" | "both" = "both",
): LayerPropertyGroup[] {
  const spec = v8 as StyleSpecRoot
  const fields = new Set([
    ...Object.keys((spec[`paint_${type}`] as Record<string, unknown> | undefined) ?? {}),
    ...Object.keys((spec[`layout_${type}`] as Record<string, unknown> | undefined) ?? {}),
  ])
  const groups: LayerPropertyGroup[] = []
  const add = (id: string, title: string, candidates: readonly string[]) => {
    const selected = candidates.filter((field) => fields.delete(field))
    if (selected.length > 0) groups.push({ id, title: t(title), fields: selected })
  }

  const common = type === "symbol" && symbolContent !== "both"
    ? symbolContent === "icon" ? ICON_FIELDS : TEXT_FIELDS
    : COMMON_FIELDS_BY_TYPE[type] ?? []
  add("common", "Common styles", common)
  add("visibility", "Visibility zoom", ["visibility"])

  if (type === "line") {
    add("patterns", "Pattern and gradient", ["line-pattern", "line-gradient"])
    add("stroke-detail", "Cap and join", [
      "line-gap-width",
      "line-cap",
      "line-join",
      "line-round-limit",
      "line-miter-limit",
    ])
    add("layout", "Layout and offset", [
      "line-offset",
      "line-translate",
      "line-translate-anchor",
      "line-sort-key",
    ])
    add("effects", "Effects", ["line-blur", "line-layer-opacity"])
  } else if (type === "symbol") {
    add("text", "Text details", [
      ...TEXT_FIELDS,
      "text-font",
      "text-halo-color",
      "text-halo-width",
      "text-halo-blur",
      "text-transform",
    ])
    add("icon", "Icon details", [...ICON_FIELDS, "icon-halo-color", "icon-halo-width", "icon-halo-blur"])
    add("position", "Position and spacing", [
      "text-anchor",
      "text-offset",
      "text-justify",
      "text-letter-spacing",
      "text-line-height",
      "text-max-width",
      "icon-anchor",
      "icon-offset",
      "text-rotate",
      "icon-rotate",
    ])
    add("placement", "Placement and collision", [
      "symbol-placement",
      "symbol-spacing",
      "text-overlap",
      "icon-overlap",
      "text-allow-overlap",
      "icon-allow-overlap",
      "text-padding",
      "icon-padding",
      "text-optional",
      "icon-optional",
    ])
  } else {
    add("patterns", "Pattern", [`${type}-pattern`])
    add("geometry", "Position and geometry", [...fields].filter(
      (field) => /-(translate|translate-anchor|offset|blur|gap-width)$/.test(field),
    ))
    if (type === "raster") {
      add("image", "Color adjustments", [
        "raster-brightness-min",
        "raster-brightness-max",
        "raster-hue-rotate",
      ])
    }
  }

  add("advanced", "Advanced rendering", [...fields])
  return groups
}

interface LayerEditorProps extends WithTranslation {
  layer: LayerSpecification
  sources: Record<string, SourceSpecification & { layers: string[] }>
  spec: StyleSpecRoot
  onLayerPreview?(index: number, layer?: LayerSpecification): void
  onLayerChanged(index: number, layer: LayerSpecification): void
  onLayerIdChange(index: number, oldId: string, newId: string): unknown
  onMoveLayer: OnMoveLayerCallback
  onLayerDestroy(index: number): unknown
  onLayerCopy(index: number): unknown
  onLayerVisibilityToggle(index: number): unknown
  isFirstLayer?: boolean
  isLastLayer?: boolean
  layerIndex: number
  errors?: MappedError[]
  styleColors?: string[]
  onClose?: () => void
}

function LayerEditor({
  layer,
  sources,
  spec,
  onLayerPreview,
  onLayerChanged,
  onLayerIdChange,
  onMoveLayer,
  onLayerDestroy,
  onLayerCopy,
  onLayerVisibilityToggle,
  isFirstLayer,
  isLastLayer,
  layerIndex,
  errors,
  styleColors,
  onClose,
  t,
}: LayerEditorProps) {
  const hasText = layer.type === "symbol" && Boolean(layer.layout?.["text-field"])
  const hasIcon = layer.type === "symbol" && Boolean(layer.layout?.["icon-image"])
  const symbolContent = hasText === hasIcon ? "both" : hasText ? "text" : "icon"
  const groups = useMemo(
    () => getLayerPropertyGroups(layer.type, t, symbolContent),
    [layer.type, t, symbolContent],
  )
  const changeLayerProperty = useCallback(
    (group: keyof LayerSpecification | null, property: string, newValue: unknown) => {
      onLayerChanged(layerIndex, changeProperty(layer, group, property, newValue))
    },
    [layer, layerIndex, onLayerChanged],
  )
  const errorData = useMemo(() => {
    const data: MappedLayerErrors = {}
    for (const error of errors ?? []) {
      const parsed = error.parsed
      if (parsed?.type === "layer" && parsed.data.index === layerIndex) {
        data[parsed.data.key] = { message: parsed.data.message }
      }
    }
    return data
  }, [errors, layerIndex])
  const layerSource = "source" in layer ? layer.source : undefined
  const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined
  const sourceName = [layerSource, sourceLayer].filter(Boolean).join(" / ")
  const layerType = t(layerTypeLabelKey(layer.type))
  const isHidden = isLayerHidden(layer.layout?.visibility)
  const visibilityLabel = isHidden ? t("Show") : t("Hide")
  const layerKey = JSON.stringify([layer.id, layer.type])

  const tabs: LayerStyleEditorTab[] = [
    {
      id: "style",
      label: t("Style"),
      keepMounted: true,
      content: (
        <StylingPopoverProvider key={layerKey}>
          <LayerAppearanceEditor
            layer={layer}
            layerIndex={layerIndex}
            groups={groups}
            spec={spec}
            sourceType={layerSource ? sources[layerSource]?.type : undefined}
            errors={errorData}
            palette={styleColors}
            onLayerPreview={onLayerPreview}
            onShowLayer={isHidden ? () => onLayerVisibilityToggle(layerIndex) : undefined}
            onLayerChanged={onLayerChanged}
            onChangeProperty={changeLayerProperty}
          />
        </StylingPopoverProvider>
      ),
    },
  ]
  if (layer.type !== "background") {
    tabs.push({
      id: "data",
      label: t("Data"),
      content: (
        <div className="p-3">
          <LayerEditorGroup
            key={layerKey}
            sections={[
              {
                id: "source",
                title: t("Layer data source"),
                icon: IconStack2,
                dataWdKey: "Source",
                children: (
                  <LayerEditorLayer
                    part="data"
                    layer={layer}
                    layerIndex={layerIndex}
                    sources={sources}
                    errors={errorData}
                    onLayerIdChange={onLayerIdChange}
                    onLayerChanged={onLayerChanged}
                    onChangeProperty={changeLayerProperty}
                  />
                ),
              },
              {
                id: "filter",
                title: t("Filter"),
                icon: IconFilter,
                dataWdKey: t("Filter"),
                children: (
                  <LayerEditorFilter
                    layer={layer}
                    errors={errorData}
                    onChangeProperty={changeLayerProperty}
                  />
                ),
              },
            ]}
          />
        </div>
      ),
    })
  }
  tabs.push(
    {
      id: "settings",
      label: t("Settings"),
      content: (
        <LayerEditorLayer
          part="settings"
          layer={layer}
          layerIndex={layerIndex}
          sources={sources}
          errors={errorData}
          onLayerIdChange={onLayerIdChange}
          onLayerChanged={onLayerChanged}
          onChangeProperty={changeLayerProperty}
        />
      ),
    },
    {
      id: "json",
      label: t("JSON"),
      content: (
        <LayerEditorJson
          key={layerKey}
          layer={layer}
          layerIndex={layerIndex}
          onLayerChanged={onLayerChanged}
        />
      ),
    },
  )

  return (
    <LayerStyleEditor
      ariaLabel={t("Layer editor")}
      dataWdKey="layer-editor"
      title={layer.id || t("Unnamed layer")}
      subtitle={(
        <>
          <span className="shrink-0 font-medium text-primary">{layerType}</span>
          {sourceName && (
            <span title={sourceName} className="min-w-0 truncate">
              <span aria-hidden="true" className="me-1.5">·</span>
              {sourceName}
            </span>
          )}
        </>
      )}
      icon={<IconLayer type={layer.type} className="size-4" />}
      headerActions={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={visibilityLabel}
          title={visibilityLabel}
          onClick={() => onLayerVisibilityToggle(layerIndex)}
        >
          {isHidden ? <IconEyeOff size={16} stroke={1.75} /> : <IconEye size={16} stroke={1.75} />}
        </Button>
      }
      tabs={tabs}
      defaultTabId="style"
      scrollResetKey={layerKey}
      actions={[
        {
          id: "duplicate",
          label: t("Duplicate"),
          onSelect: () => onLayerCopy(layerIndex),
          dataWdKey: "menu-duplicate-layer",
        },
        {
          id: "hide",
          label: visibilityLabel,
          onSelect: () => onLayerVisibilityToggle(layerIndex),
          dataWdKey: "menu-hide-layer",
        },
        {
          id: "moveLayerUp",
          label: t("Move layer up"),
          disabled: isFirstLayer,
          onSelect: () => onMoveLayer({ oldIndex: layerIndex, newIndex: layerIndex - 1 }),
          dataWdKey: "menu-move-layer-up",
        },
        {
          id: "moveLayerDown",
          label: t("Move layer down"),
          disabled: isLastLayer,
          onSelect: () => onMoveLayer({ oldIndex: layerIndex, newIndex: layerIndex + 1 }),
          dataWdKey: "menu-move-layer-down",
        },
        {
          id: "delete",
          label: t("Delete"),
          onSelect: () => onLayerDestroy(layerIndex),
          dataWdKey: "menu-delete-layer",
          variant: "destructive",
        },
      ]}
      actionMenuLabel={t("Layer options")}
      actionMenuDataWdKey="skip-target-layer-editor"
      backLabel={t("Back to layers")}
      closeLabel={t("Close layer editor")}
      onClose={onClose}
    />
  )
}

export default withTranslation()(React.memo(LayerEditor))
