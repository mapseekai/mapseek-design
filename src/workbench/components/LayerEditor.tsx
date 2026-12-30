import { LayerPresetPicker } from "./LayerEditor/LayerPresetPicker"
import { fillStroke } from "../lib/style-library"
import { LayerActionsMenu, type LayerMenuOptions } from "./LayerActionsMenu"
import { BufferTarget } from "./WorkbenchBuffers"
import React, { useCallback, useMemo } from "react"
import { IconEye, IconEyeOff, IconStack2 } from "@tabler/icons-react"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { withTranslation, type WithTranslation } from "react-i18next"
import type { StyleSpecRoot } from "../../style-spec-types"
import type { MappedError, MappedLayerErrors, OnMoveLayerCallback } from "../lib/definitions"
import { changeProperty } from "../lib/layer"
import { layerTypeLabelKey } from "../lib/layer-names"
import { isLayerHidden } from "../lib/layer-visibility"
import { LayerDataPopover } from "./LayerEditor/LayerDataPopover"
import { LayerStyleEditor, type LayerStyleEditorTab } from "../ui/blocks/layer-style-editor"
import { Button } from "../ui/components/button"
import { Tooltip } from "../ui/components/tooltip"
import { preloadJsonEditor } from "./InputJson"
import IconLayer from "./IconLayer"
import { LayerAppearanceEditor } from "./LayerEditor/LayerAppearanceEditor"
import { FilterPopover } from "./LayerEditor/FilterPopover"
import LayerEditorJson from "./LayerEditor/LayerEditorJson"
import LayerEditorLayer from "./LayerEditor/LayerEditorLayer"
import { StylingPopoverProvider } from "./styling-popover"
import { getLayerPropertyGroups } from "./LayerEditor/property-groups"
export { getLayerPropertyGroups } from "./LayerEditor/property-groups"

interface LayerEditorProps extends WithTranslation, LayerMenuOptions {
  layer: LayerSpecification
  styleMetadata?: unknown
  sources: Record<string, SourceSpecification & { layers: string[] }>
  spec: StyleSpecRoot
  onLayerPreview?(index: number, layer?: LayerSpecification): void
  onLayerChanged(index: number, layer: LayerSpecification): void
  onLayerIdChange(index: number, oldId: string, newId: string): unknown
  onMoveLayer: OnMoveLayerCallback
  onLayerDestroy(index: number): unknown
  onLayerCopy(index: number): unknown
  onLayerVisibilityToggle(index: number): unknown
  layerIndex: number
  errors?: MappedError[]
  onClose?: () => void
}

function LayerEditor({
  layer,
  styleMetadata,
  sources,
  spec,
  onLayerPreview,
  onLayerChanged,
  onLayerIdChange,
  folders, folder, onFile,
  onMoveLayer,
  onLayerDestroy,
  onLayerCopy,
  onLayerVisibilityToggle,
  isFirstLayer,
  isLastLayer,
  layerIndex,
  errors,
  onClose,
  t,
}: LayerEditorProps) {

  const hasText = layer.type === "symbol" && Boolean(layer.layout?.["text-field"])
  const hasIcon = layer.type === "symbol" && Boolean(layer.layout?.["icon-image"])
  const symbolContent = hasText === hasIcon ? "both" : hasText ? "text" : "icon"
  const managedStroke = !!fillStroke(layer)
  const groups = useMemo(() => {
    const fields = getLayerPropertyGroups(layer.type, t, symbolContent)
    return managedStroke
      ? fields.map(group => ({ ...group, fields: group.fields.filter(field => field !== "fill-outline-color") }))
      : fields
  }, [layer.type, t, symbolContent, managedStroke])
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
          <LayerEditorLayer
            part="settings"
            onLayerPreview={onLayerPreview}
            layer={layer}
            layerIndex={layerIndex}
            sources={sources}
            errors={errorData}
            onLayerIdChange={onLayerIdChange}
            onLayerChanged={onLayerChanged}
            onChangeProperty={changeLayerProperty}
          />
          <LayerPresetPicker layer={layer} metadata={styleMetadata}
            sourceType={layerSource ? sources[layerSource]?.type : undefined} onChange={next => onLayerChanged(layerIndex, next)} />
          <LayerAppearanceEditor
            layer={layer}
            layerIndex={layerIndex}
            groups={groups}
            spec={spec}
            sourceType={layerSource ? sources[layerSource]?.type : undefined}
            errors={errorData}
            onLayerPreview={onLayerPreview}
            onShowLayer={isHidden ? () => onLayerVisibilityToggle(layerIndex) : undefined}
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
        <div className="flex flex-col gap-2 p-3">
          <LayerDataPopover
            key={`source-${layerKey}`}
            icon={IconStack2}
            label={t("Layer data source")}
            title={t("Data source settings")}
            summary={sourceName || "—"}
          >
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
          </LayerDataPopover>
          <FilterPopover
            key={layerKey}
            layer={layer}
            errors={errorData}
            onChangeProperty={changeLayerProperty}
          />
        </div>
      ),
    })
  }
  tabs.push(
    {
      id: "json",
      preload: preloadJsonEditor,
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

  const editor = (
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
      headerActions={<>
        <Tooltip content={visibilityLabel}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={visibilityLabel}
            onClick={() => onLayerVisibilityToggle(layerIndex)}
          >
            {isHidden ? <IconEyeOff size={16} stroke={1.75} /> : <IconEye size={16} stroke={1.75} />}
          </Button>
        </Tooltip>
        <LayerActionsMenu layerIndex={layerIndex} hidden={isHidden}
          folders={folders} folder={folder} onFile={onFile}
          isFirstLayer={isFirstLayer} isLastLayer={isLastLayer} onMoveLayer={onMoveLayer}
          onLayerCopy={onLayerCopy} onLayerDestroy={onLayerDestroy} onLayerVisibilityToggle={onLayerVisibilityToggle} />
      </>}
      tabs={tabs}
      defaultTabId="style"
      scrollResetKey={layerKey}
      backLabel={t("Back to layers")}
      closeLabel={t("Close layer editor")}
      onClose={onClose}
    />
  )
  return <BufferTarget value={["layer", layer.id]}>{editor}</BufferTarget>
}

export default withTranslation()(React.memo(LayerEditor))
