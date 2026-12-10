import type { ComponentType } from "react"
import React, { type JSX, useMemo, useCallback, useState } from "react"
import {
  IconBrush,
  IconEye,
  IconEyeOff,
  IconFilter,
  IconFlag,
  IconLayout,
  IconMapPin,
  IconPaint,
  IconSearch,
  IconStack2,
  IconTypography,
  IconX,
  type IconProps,
} from "@tabler/icons-react"
import { Input } from "../ui/components/input"
import { Button } from "../ui/components/button"
import { Slider } from "../ui/components/slider"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group/index"
import { LayerStyleEditor } from "../ui/blocks/layer-style-editor/index"
import { type LayerSpecification, type SourceSpecification } from "maplibre-gl"
import { v8 } from "@maplibre/maplibre-gl-style-spec"

import { changeProperty } from "../lib/layer"
import { formatLayerId } from "../lib/format"
import labelFromFieldName from "../lib/label-from-field-name"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { type WithTranslation, withTranslation } from "react-i18next"
import { type TFunction } from "i18next"
import {
  type MappedError,
  type MappedLayerErrors,
  type OnMoveLayerCallback,
} from "../lib/definitions"

// Import new sub-components
import IconLayer from "./IconLayer"
import LayerEditorLayer from "./LayerEditor/LayerEditorLayer"
import LayerEditorFilter from "./LayerEditor/LayerEditorFilter"
import LayerEditorProperties from "./LayerEditor/LayerEditorProperties"
import LayerEditorJson from "./LayerEditor/LayerEditorJson"
import { StylingPopoverProvider } from "./styling-popover"

type MaputnikLayoutGroup = {
  id: string
  title: string
  type: string
  fields: string[]
}

const groupIconById: Record<string, React.ComponentType<IconProps>> = {
  appearance: IconBrush,
  "stroke-detail": IconPaint,
  layout: IconLayout,
  effects: IconEye,
  text: IconTypography,
  icon: IconMapPin,
  position: IconMapPin,
  placement: IconLayout,
  geometry: IconLayout,
  advanced: IconPaint,
  source: IconStack2,
  filter: IconFilter,
  basics: IconStack2,
}

export function getLayoutForType(
  type: LayerSpecification["type"],
  t: TFunction,
): MaputnikLayoutGroup[] {
  const fields = [
    ...Object.keys((v8 as any)[`paint_${type}`] ?? {}),
    ...Object.keys((v8 as any)[`layout_${type}`] ?? {}),
  ]
  const common: Record<string, string[]> = {
    background: ["background-color", "background-opacity", "background-pattern"],
    fill: ["fill-color", "fill-outline-color", "fill-opacity", "fill-pattern"],
    circle: [
      "circle-color",
      "circle-radius",
      "circle-opacity",
      "circle-stroke-color",
      "circle-stroke-width",
      "circle-stroke-opacity",
    ],
    "fill-extrusion": [
      "fill-extrusion-color",
      "fill-extrusion-height",
      "fill-extrusion-base",
      "fill-extrusion-opacity",
      "fill-extrusion-pattern",
    ],
    heatmap: [
      "heatmap-color",
      "heatmap-radius",
      "heatmap-weight",
      "heatmap-intensity",
      "heatmap-opacity",
    ],
    raster: [
      "raster-opacity",
      "raster-brightness-min",
      "raster-brightness-max",
      "raster-saturation",
      "raster-contrast",
    ],
    hillshade: [
      "hillshade-exaggeration",
      "hillshade-shadow-color",
      "hillshade-highlight-color",
      "hillshade-accent-color",
    ],
    "color-relief": ["color-relief-color", "color-relief-opacity"],
  }
  const groups: MaputnikLayoutGroup[] = []
  const add = (id: string, title: string, candidates: string[]) => {
    const selected = candidates.filter((field) => fields.includes(field))
    if (selected.length) groups.push({ id, title: t(title), type: "properties", fields: selected })
  }
  if (type === "line") {
    add("appearance", "Basic appearance", [
      "line-color",
      "line-width",
      "line-opacity",
      "line-dasharray",
      "line-pattern",
      "line-gradient",
    ])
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
    add("effects", "Effects", ["line-blur", "line-layer-opacity", "visibility"])
  } else if (type === "symbol") {
    add("text", "Text appearance", [
      "text-field",
      "text-font",
      "text-size",
      "text-color",
      "text-opacity",
      "text-halo-color",
      "text-halo-width",
    ])
    add("icon", "Icon appearance", [
      "icon-image",
      "icon-size",
      "icon-color",
      "icon-opacity",
      "icon-halo-color",
      "icon-halo-width",
    ])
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
    add("appearance", "Basic appearance", common[type] ?? [])
    add(
      "geometry",
      "Position and geometry",
      fields.filter((field) => /-(translate|translate-anchor|offset|blur|gap-width)$/.test(field)),
    )
  }
  const assigned = new Set(groups.flatMap((group) => group.fields))
  add(
    "advanced",
    "Advanced rendering",
    fields.filter((field) => !assigned.has(field)),
  )
  return groups
}

type LayerEditorInternalProps = {
  layer: LayerSpecification
  sources: { [key: string]: SourceSpecification & { layers: string[] } }
  vectorLayers: { [key: string]: any }
  spec: any
  onLayerChanged(index: number, layer: LayerSpecification): void
  onLayerIdChange(...args: unknown[]): unknown
  onMoveLayer: OnMoveLayerCallback
  onLayerDestroy(...args: unknown[]): unknown
  onLayerCopy(...args: unknown[]): unknown
  onLayerVisibilityToggle(...args: unknown[]): unknown
  isFirstLayer?: boolean
  isLastLayer?: boolean
  layerIndex: number
  errors?: MappedError[]
  /** Colors already used elsewhere in the style, offered as quick picks. */
  styleColors?: string[]
  onClose?: () => void
} & WithTranslation

const VisibilityZoomMarker: React.FC = () => {
  const currentMapZoom = useEditorUiStore((state) => state.mapView.zoom)
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-foreground/50"
      style={{ left: `${Math.min(100, Math.max(0, (currentMapZoom / 24) * 100))}%` }}
    />
  )
}

const LayerEditorInternal: React.FC<LayerEditorInternalProps> = ({
  layer,
  sources,
  vectorLayers,
  spec,
  onLayerChanged,
  onLayerIdChange,
  onMoveLayer,
  onLayerDestroy,
  onLayerCopy,
  onLayerVisibilityToggle,
  isFirstLayer,
  isLastLayer,
  layerIndex,
  errors = [],
  styleColors,
  onClose,
  t,
}) => {
  const [query, setQuery] = useState("")
  const [onlyConfigured, setOnlyConfigured] = useState(false)
  const groups = useMemo(() => getLayoutForType(layer.type, t), [layer.type, t])

  const handleChangeProperty = useCallback(
    (group: keyof LayerSpecification | null, property: string, newValue: any) => {
      onLayerChanged(layerIndex, changeProperty(layer, group, property, newValue))
    },
    [layer, layerIndex, onLayerChanged],
  )

  const errorData: MappedLayerErrors = useMemo(() => {
    const data: MappedLayerErrors = {}
    errors.forEach((error) => {
      if (error.parsed && error.parsed.type === "layer" && error.parsed.data.index === layerIndex) {
        data[error.parsed.data.key] = {
          message: error.parsed.data.message,
        }
      }
    })
    return data
  }, [errors, layerIndex])

  const renderGroupType = useCallback(
    (type: string, fields?: string[]): JSX.Element => {
      switch (type) {
        case "layer-data":
        case "layer-settings":
          return (
            <LayerEditorLayer
              part={type === "layer-data" ? "data" : "settings"}
              layer={layer}
              layerIndex={layerIndex}
              sources={sources}
              errors={errorData}
              onLayerIdChange={onLayerIdChange as any}
              onLayerChanged={onLayerChanged}
              onChangeProperty={handleChangeProperty}
            />
          )
        case "filter":
          return (
            <LayerEditorFilter
              layer={layer}
              vectorLayers={vectorLayers}
              errors={errorData}
              onChangeProperty={handleChangeProperty}
            />
          )
        case "properties":
          return (
            <LayerEditorProperties
              layer={layer}
              groupFields={fields!}
              spec={spec}
              errors={errorData}
              palette={styleColors}
              onChangeProperty={handleChangeProperty}
            />
          )
        case "jsoneditor":
          return (
            <LayerEditorJson
              layer={layer}
              layerIndex={layerIndex}
              onLayerChanged={onLayerChanged}
            />
          )
        default:
          return <></>
      }
    },
    [
      layer,
      layerIndex,
      sources,
      errorData,
      onLayerIdChange,
      onLayerChanged,
      handleChangeProperty,
      vectorLayers,
      spec,
      styleColors,
    ],
  )

  const moveLayer = useCallback(
    (offset: number) => {
      onMoveLayer({
        oldIndex: layerIndex,
        newIndex: layerIndex + offset,
      })
    },
    [layerIndex, onMoveLayer],
  )

  const layout = layer.layout || {}

  const actions = useMemo(
    () => [
      {
        id: "delete",
        label: t("Delete"),
        onSelect: () => onLayerDestroy(layerIndex),
        dataWdKey: "menu-delete-layer",
        variant: "destructive" as const,
      },
      {
        id: "duplicate",
        label: t("Duplicate"),
        onSelect: () => onLayerCopy(layerIndex),
        dataWdKey: "menu-duplicate-layer",
      },
      {
        id: "hide",
        label: layout.visibility === "none" ? t("Show") : t("Hide"),
        onSelect: () => onLayerVisibilityToggle(layerIndex),
        dataWdKey: "menu-hide-layer",
      },
      {
        id: "moveLayerUp",
        label: t("Move layer up"),
        disabled: isFirstLayer,
        onSelect: () => moveLayer(-1),
        dataWdKey: "menu-move-layer-up",
      },
      {
        id: "moveLayerDown",
        label: t("Move layer down"),
        disabled: isLastLayer,
        onSelect: () => moveLayer(+1),
        dataWdKey: "menu-move-layer-down",
      },
    ],
    [
      t,
      onLayerDestroy,
      layerIndex,
      onLayerCopy,
      layout.visibility,
      onLayerVisibilityToggle,
      isFirstLayer,
      moveLayer,
      isLastLayer,
    ],
  )

  const needle = query.trim().toLowerCase()
  const filtering = !!needle || onlyConfigured
  const layerSourceType =
    "source" in layer && layer.source ? sources[layer.source]?.type : undefined
  const isConfigured = useCallback(
    (field: string) => {
      const paint = (layer.paint ?? {}) as Record<string, unknown>
      const layout = (layer.layout ?? {}) as Record<string, unknown>
      return (
        paint[field] !== undefined ||
        layout[field] !== undefined ||
        paint[`${field}-transition`] !== undefined
      )
    },
    [layer.paint, layer.layout],
  )
  const matches = useCallback(
    (field: string) => {
      if (
        field === "line-gradient" &&
        !filtering &&
        layerSourceType !== "geojson" &&
        !isConfigured(field)
      ) {
        return false
      }
      return (
        (!onlyConfigured || isConfigured(field)) &&
        (!needle ||
          field.toLowerCase().includes(needle) ||
          t(labelFromFieldName(field)).toLowerCase().includes(needle))
      )
    },
    [needle, onlyConfigured, filtering, layerSourceType, isConfigured, t],
  )
  const configuredCount = useMemo(
    () =>
      getLayoutForType(layer.type, t).reduce(
        (count, group) => count + group.fields.filter((field) => isConfigured(field)).length,
        0,
      ),
    [layer.type, t, isConfigured],
  )

  const sectionTitle = (title: string, fields: string[]) => {
    const count = fields.filter((field) => isConfigured(field)).length
    return count ? (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{title}</span>
        <span
          className="shrink-0 bg-primary/10 px-1.5 text-body-sm text-primary"
          title={t("Configured properties")}
        >
          {count}
        </span>
      </span>
    ) : (
      title
    )
  }

  const styleSections = useMemo(
    () =>
      groups
        .map((group) => ({ ...group, shown: group.fields.filter((field) => matches(field)) }))
        .filter((group) => group.shown.length > 0)
        .map((group) => ({
          dataWdKey: group.title,
          id: group.id,
          title: sectionTitle(group.title, group.fields),
          icon: groupIconById[group.id] ?? IconFlag,
          children: renderGroupType("properties", group.shown),
        })),
    [groups, matches, renderGroupType, isConfigured],
  )

  const defaultOpenStyleIds = useMemo(
    () =>
      styleSections
        .filter(
          (section, index) =>
            filtering ||
            (section.id !== "advanced" &&
              (index === 0 ||
                groups
                  .find((group) => group.id === section.id)
                  ?.fields.some((field) => isConfigured(field)))),
        )
        .map((section) => section.id),
    [styleSections, filtering, groups, isConfigured],
  )

  const minZoom = layer.minzoom ?? 0
  const maxZoom = layer.maxzoom ?? 24

  const searchToolbar = (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <IconSearch
            size={14}
            stroke={1.75}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            controlSize="sm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search properties")}
            aria-label={t("Search properties")}
            adornment="both"
          />
          {query && (
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={t("Clear search")}
              title={t("Clear search")}
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setQuery("")}
            >
              <IconX size={14} stroke={1.75} />
            </Button>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant={onlyConfigured ? "secondary" : "outline"}
          className={onlyConfigured ? undefined : "border-input"}
          aria-pressed={onlyConfigured}
          disabled={!onlyConfigured && configuredCount === 0}
          title={t("Show only configured properties")}
          onClick={() => setOnlyConfigured((value) => !value)}
        >
          {t("Configured")}
          {configuredCount > 0 && <span className="text-primary">{configuredCount}</span>}
        </Button>
      </div>
      {layer.type !== "background" && (
        <div className="flex items-center gap-2 pt-0.5">
          <span className="w-[80px] shrink-0 text-body-sm font-medium text-muted-foreground">
            {t("Visibility zoom")}
          </span>
          <div className="relative min-w-0 flex-1">
            <Slider
              aria-label={t("Visibility zoom")}
              min={0}
              max={24}
              step={1}
              value={[minZoom, maxZoom]}
              onValueChange={(next) => {
                if (!Array.isArray(next) || next.length < 2) return
                const [nextMin, nextMax] = next
                let updated = changeProperty(
                  layer,
                  null,
                  "minzoom",
                  nextMin <= 0 ? undefined : nextMin,
                )
                updated = changeProperty(
                  updated,
                  null,
                  "maxzoom",
                  nextMax >= 24 ? undefined : nextMax,
                )
                onLayerChanged(layerIndex, updated)
              }}
            />
            <VisibilityZoomMarker />
          </div>
          <span className="w-11 shrink-0 text-right font-mono text-body-sm tabular-nums text-muted-foreground">
            {minZoom}–{maxZoom}
          </span>
        </div>
      )}
    </div>
  )

  const isBackground = layer.type === "background"
  const dataSections = useMemo(
    () => [
      ...(layer.type === "background"
        ? []
        : [
            {
              dataWdKey: "Source",
              id: "source",
              title: t("Layer data source"),
              icon: groupIconById.source,
              children: renderGroupType("layer-data"),
            },
            {
              dataWdKey: t("Filter"),
              id: "filter",
              title: t("Filter"),
              icon: groupIconById.filter,
              children: renderGroupType("filter"),
            },
          ]),
    ],
    [layer.type, t, renderGroupType],
  )

  const editorTabs = useMemo(
    () => [
      {
        id: "style",
        label: t("Style"),
        groupKey: JSON.stringify([layer.id, layer.type, needle, onlyConfigured]),
        defaultOpenIds: defaultOpenStyleIds,
        keepMounted: true,
        toolbar: searchToolbar,
        sections: styleSections,
        content: styleSections.length ? undefined : (
          <p className="p-6 text-center text-body-sm text-muted-foreground">
            {onlyConfigured && !needle
              ? t("No configured properties")
              : t("No properties match “{{query}}”", { query })}
          </p>
        ),
      },
      ...(isBackground
        ? []
        : [
            {
              id: "data",
              label: t("Data"),
              groupKey: layer.type,
              sections: dataSections,
              renderContent: () => <LayerEditorGroup key={layer.type} sections={dataSections} />,
            },
          ]),
      {
        id: "settings",
        label: t("Settings"),
        groupKey: layer.type,
        sections: [],
        renderContent: () => renderGroupType("layer-settings"),
      },
      {
        id: "json",
        label: t("JSON"),
        groupKey: layer.type,
        sections: [],
        renderContent: () => renderGroupType("jsoneditor"),
      },
    ],
    [
      t,
      layer.type,
      needle,
      query,
      defaultOpenStyleIds,
      styleSections,
      isBackground,
      dataSections,
      renderGroupType,
      searchToolbar,
    ],
  )

  const sourceInfo = [
    layer.type,
    "source" in layer && layer.source
      ? "source-layer" in layer && layer["source-layer"]
        ? `${layer.source} / ${layer["source-layer"]}`
        : layer.source
      : null,
    layer.minzoom !== undefined || layer.maxzoom !== undefined
      ? `Z ${layer.minzoom ?? 0}–${layer.maxzoom ?? 24}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <StylingPopoverProvider>
      <LayerStyleEditor
        ariaLabel={t("Layer editor")}
        dataWdKey="layer-editor"
        title={t("Layer: {{layerId}}", { layerId: formatLayerId(layer.id) })}
        subtitle={sourceInfo}
        icon={<IconLayer type={layer.type} className="size-4" />}
        headerActions={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-pressed={layout.visibility === "none"}
            aria-label={layout.visibility === "none" ? t("Show") : t("Hide")}
            title={layout.visibility === "none" ? t("Show") : t("Hide")}
            onClick={() => onLayerVisibilityToggle(layerIndex)}
          >
            {layout.visibility === "none" ? (
              <IconEyeOff size={16} stroke={1.75} />
            ) : (
              <IconEye size={16} stroke={1.75} />
            )}
          </Button>
        }
        tabs={editorTabs}
        defaultTabId="style"
        actions={actions}
        actionMenuLabel={t("Layer options")}
        actionMenuDataWdKey="skip-target-layer-editor"
        closeLabel={t("Close layer editor")}
        onClose={onClose}
      />
    </StylingPopoverProvider>
  )
}

const LayerEditor: ComponentType<Omit<React.ComponentProps<typeof LayerEditorInternal>, keyof WithTranslation>> =
  withTranslation()(React.memo(LayerEditorInternal))
export default LayerEditor
