import { BufferTarget } from "./WorkbenchBuffers"
import React, { useCallback, useMemo } from "react"
import latest from "../../style-spec"
import type { StyleSpecification } from "maplibre-gl"
import { IconBraces, IconCompass, IconCurrentLocation, IconKey, IconMountain, IconTypography } from "@tabler/icons-react"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group"
import { useTranslation } from "react-i18next"

import SpecObjectEditor from "./SpecObjectEditor"
import FieldFunction from "./FieldFunction"
import Block from "./Block"
import JsonFieldButton from "./JsonFieldButton"
import { Button } from "../ui/components/button"
import { Tooltip } from "../ui/components/tooltip"
import FieldArray from "./FieldArray"
import FieldNumber from "./FieldNumber"
import FieldString from "./FieldString"
import FieldSelect from "./FieldSelect"
import GlobalStatePanel from "./GlobalStatePanel"
import {
  StyleEditorPanelContent,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
} from "../ui/blocks/style-editor-panel/index"
import fieldSpecAdditional from "../lib/field-spec-additional"
import type { OnStyleChangedCallback, StyleSpecificationWithId } from "../lib/definitions"
import type { StyleFieldSpec, StyleSpecRoot } from "../../style-spec-types"

export type SettingsPanelProps = {
  mapStyle: StyleSpecificationWithId
  onStyleChanged: OnStyleChangedCallback
  onAISettings?(): void
  onUseCurrentView?(): void
  onChangeMetadataProperty(property: string, value: unknown): void
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({
  mapStyle,
  onStyleChanged,
  onUseCurrentView,
  onAISettings,
  onChangeMetadataProperty,
}) => {
  const { t } = useTranslation()
  const fsa = useMemo(() => fieldSpecAdditional(t), [t])
  const styleRecord = mapStyle as StyleSpecificationWithId & Record<string, unknown>
  const specRoot = latest.$root as Record<string, StyleFieldSpec>
  const specRecord = latest as StyleSpecRoot

  const changeStyleProperty = useCallback(
    (property: keyof StyleSpecification | "owner", value: unknown) => {
      const changedStyle: Record<string, unknown> = { ...mapStyle }
      if (value === undefined) {
        delete changedStyle[property]
      } else {
        changedStyle[property] = value
      }
      onStyleChanged(changedStyle as StyleSpecificationWithId)
    },
    [mapStyle, onStyleChanged],
  )

  const metadata = (mapStyle.metadata ?? {}) as Record<string, unknown>
  const getMetaString = (key: string): string | undefined =>
    typeof metadata[key] === "string" ? metadata[key] : undefined

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader className="px-3" title={t("Style Settings")} />
      <StyleEditorPanelContent className="gap-2 p-3">
        {onAISettings && (
          <Button size="sm" variant="outline" onClick={onAISettings}>
            <IconKey /> AI 模型设置
          </Button>
        )}
        <FieldString
          label={t("Name")}
          fieldSpec={latest.$root.name}
          data-wd-key="modal:settings.name"
          value={mapStyle.name}
          onChange={(value) => changeStyleProperty("name", value)}
        />
        <div className="flex flex-col gap-1.5 border-y border-border py-3">
          <div className="flex items-center justify-between">
            <h3 className="m-0 text-body-md-strong">{t("Map view")}</h3>
            {onUseCurrentView && (
              <Tooltip content={t("Use the center, zoom, bearing and pitch shown on the map")}>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={onUseCurrentView}
                >
                  <IconCurrentLocation data-icon="inline-start" stroke={1.75} />
                  {t("Use current view")}
                </Button>
              </Tooltip>
            )}
          </div>
          <FieldArray
            label={t("Center")}
            fieldSpec={latest.$root.center}
            length={2}
            type="number"
            rangeStep={0.01}
            value={mapStyle.center || []}
            default={[0, 0]}
            itemLabels={[t("Longitude"), t("Latitude")]}
            onChange={(value) => changeStyleProperty("center", value)}
          />

          <FieldNumber
            label={t("Zoom")}
            fieldSpec={latest.$root.zoom}
            value={mapStyle.zoom}
            default={0}
            rangeStep={0.5}
            onChange={(value) => changeStyleProperty("zoom", value)}
          />

          <FieldNumber
            label={t("Bearing")}
            fieldSpec={latest.$root.bearing}
            value={mapStyle.bearing}
            default={latest.$root.bearing.default}
            unit="°"
            onChange={(value) => changeStyleProperty("bearing", value)}
          />

          <FieldNumber
            label={t("Pitch")}
            fieldSpec={latest.$root.pitch}
            value={mapStyle.pitch}
            default={latest.$root.pitch.default}
            unit="°"
            onChange={(value) => changeStyleProperty("pitch", value)}
          />

          <FieldFunction
            fieldType="projection"
            fieldName="type"
            fieldSpec={latest.projection.type}
            value={mapStyle.projection?.type}
            onChange={(_, value) =>
              changeStyleProperty("projection", value === undefined ? undefined : { type: value })
            }
          />
        </div>
        <LayerEditorGroup
          defaultOpenIds={[]}
          sections={[
            {
              id: "orientation",
              title: t("Advanced camera"),
              icon: IconCompass,
              children: (
                <div className="flex flex-col gap-2 px-3 py-2">
                  {["centerAltitude", "roll"].map((key) => {
                    const numSpec = specRoot[key]
                    return (
                      <FieldNumber
                        key={key}
                        label={key === "centerAltitude" ? t("Center altitude") : t("Roll")}
                        fieldSpec={{ ...numSpec, doc: numSpec?.doc ?? "" }}
                        value={typeof styleRecord[key] === "number" ? styleRecord[key] : undefined}
                        onChange={(value) => changeStyleProperty(key as keyof StyleSpecification, value)}
                      />
                    )
                  })}
                </div>
              ),
            },
            {
              id: "effects",
              title: t("Lighting, sky and terrain"),
              icon: IconMountain,
              children: (
                <div className="flex flex-col gap-2 px-3 py-2">
                  {Object.entries({
                    light: t("Lighting"),
                    sky: t("Sky"),
                    terrain: t("Terrain"),
                    transition: t("Style transitions"),
                  }).map(([key, label]) => (
                    <Block key={key} label={label} wideMode>
                      <div className="flex flex-col gap-2">
                        {styleRecord[key] !== undefined ? (
                          <>
                            {key === "terrain" && (
                              <FieldSelect
                                label={t("Terrain source")}
                                options={Object.keys(mapStyle.sources)
                                  .filter((id) => mapStyle.sources[id].type === "raster-dem")
                                  .map((id) => [id, id] as [string, string])}
                                value={mapStyle.terrain?.source ?? ""}
                                onChange={(source) =>
                                  changeStyleProperty("terrain", { ...mapStyle.terrain, source })
                                }
                              />
                            )}
                            <BufferTarget value={["settings", key]}>
                              <SpecObjectEditor
                                exclude={key === "terrain" ? ["source"] : []}
                                value={
                                  typeof styleRecord[key] === "object" && styleRecord[key] !== null
                                    ? (styleRecord[key] as Record<string, unknown>)
                                    : undefined
                                }
                                spec={specRecord[key] as Record<string, StyleFieldSpec>}
                                onChange={(value) =>
                                  changeStyleProperty(key as keyof StyleSpecification, value)
                                }
                              />
                            </BufferTarget>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => changeStyleProperty(key as keyof StyleSpecification, undefined)}
                            >
                              {t("Reset")}
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              key === "terrain" &&
                              !Object.values(mapStyle.sources).some((source) => source.type === "raster-dem")
                            }
                            onClick={() =>
                              changeStyleProperty(
                                key as keyof StyleSpecification,
                                key === "terrain"
                                  ? {
                                      source:
                                        Object.keys(mapStyle.sources).find(
                                          (id) => mapStyle.sources[id].type === "raster-dem",
                                        ) ?? "",
                                    }
                                  : {},
                              )
                            }
                          >
                            {t("Configure {{name}}", { name: label })}
                          </Button>
                        )}
                        {key === "terrain" &&
                          !Object.values(mapStyle.sources).some((source) => source.type === "raster-dem") && (
                            <p>{t("Add a raster DEM source to configure terrain.")}</p>
                          )}
                      </div>
                    </Block>
                  ))}
                </div>
              ),
            },
            {
              id: "fonts",
              title: t("Custom fonts"),
              icon: IconTypography,
              children: (
                <div className="flex flex-col gap-2 px-3 py-2">
                  <Block
                    label={t("Font definitions")}
                    fieldSpec={latest.$root["font-faces"]}
                    wideMode
                    action={
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={mapStyle["font-faces"] === undefined}
                        onClick={() => changeStyleProperty("font-faces", undefined)}
                      >
                        {t("Reset")}
                      </Button>
                    }
                  >
                    <JsonFieldButton visual="fonts" label={t("Custom fonts")}
                      lintType="json"
                      spec={latest.$root["font-faces"]}
                      propertyKey="font-faces"
                      value={mapStyle["font-faces"] ?? {}}
                      onChange={(value) => changeStyleProperty("font-faces", value)}
                    />
                  </Block>
                </div>
              ),
            },
            {
              id: "services",
              title: t("Map service keys"),
              icon: IconKey,
              children: (
                <div className="flex flex-col gap-2 px-3 py-2">
                  <FieldString
                    wideMode
                    label={fsa.maputnik.maptiler_access_token.label}
                    fieldSpec={fsa.maputnik.maptiler_access_token}
                    data-wd-key="modal:settings.maputnik:openmaptiles_access_token"
                    value={getMetaString("maputnik:openmaptiles_access_token")}
                    onChange={(value) => onChangeMetadataProperty("maputnik:openmaptiles_access_token", value)}
                  />
                  {(["thunderforest", "stadia", "locationiq"] as const).map((provider) => {
                    const key = `${provider}_access_token` as const
                    const metadataKey = `maputnik:${key}`
                    return (
                      <FieldString
                        key={key}
                        wideMode
                        label={fsa.maputnik[key].label}
                        fieldSpec={fsa.maputnik[key]}
                        value={getMetaString(metadataKey)}
                        onChange={(value) => onChangeMetadataProperty(metadataKey, value)}
                      />
                    )
                  })}
                </div>
              ),
            },
            {
              id: "metadata",
              title: t("Style information and variables"),
              icon: IconBraces,
              children: (
                <div className="flex flex-col gap-2 px-3 py-2">
                  <FieldString
                    label={t("Owner")}
                    fieldSpec={{
                      doc: t("Owner ID of the style. Used by Mapbox or future style APIs."),
                    }}
                    data-wd-key="modal:settings.owner"
                    value={typeof styleRecord.owner === "string" ? styleRecord.owner : undefined}
                    onChange={(value) => changeStyleProperty("owner", value)}
                  />
                  <SpecObjectEditor
                    spec={{ metadata: latest.$root.metadata }}
                    value={{ metadata: mapStyle.metadata }}
                    onChange={(next) => changeStyleProperty("metadata", next.metadata)}
                  />
                  <GlobalStatePanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} embedded />
                </div>
              ),
            },
          ]}
        />
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}

export default SettingsPanel
