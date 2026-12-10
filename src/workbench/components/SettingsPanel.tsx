import React, { useCallback, useMemo } from "react"
import { maplibreStyleSpec as latest } from "../../index"
import type { StyleSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"

import SpecObjectEditor from "./SpecObjectEditor"
import FieldFunction from "./FieldFunction"
import Block from "./Block"
import InputJson from "./InputJson"
import { Button } from "../ui/components/button"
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

export type SettingsPanelProps = {
  mapStyle: StyleSpecificationWithId
  onStyleChanged: OnStyleChangedCallback
  onChangeMetadataProperty(...args: any[]): void
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({
  mapStyle,
  onStyleChanged,
  onChangeMetadataProperty,
}) => {
  const { t } = useTranslation()
  const fsa = useMemo(() => fieldSpecAdditional(t), [t])
  const changeStyleProperty = useCallback(
    (property: keyof StyleSpecification | "owner", value: any) => {
      const changedStyle = { ...mapStyle }
      if (value === undefined) {
        delete (changedStyle as any)[property]
      } else {
        ;(changedStyle as any)[property] = value
      }
      onStyleChanged(changedStyle)
    },
    [mapStyle, onStyleChanged],
  )

  const metadata = mapStyle.metadata || ({} as any)

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={t("Style Settings")} />
      <StyleEditorPanelContent>
        <FieldString
          label={t("Name")}
          fieldSpec={latest.$root.name}
          data-wd-key="modal:settings.name"
          value={mapStyle.name}
          onChange={(value: any) => changeStyleProperty("name", value)}
        />
        <FieldString
          label={t("Owner")}
          fieldSpec={{
            doc: t("Owner ID of the style. Used by Mapbox or future style APIs."),
          }}
          data-wd-key="modal:settings.owner"
          value={(mapStyle as any).owner}
          onChange={(value: any) => changeStyleProperty("owner", value)}
        />
        <FieldString
          label={fsa.maputnik.maptiler_access_token.label}
          fieldSpec={fsa.maputnik.maptiler_access_token}
          data-wd-key="modal:settings.maputnik:openmaptiles_access_token"
          value={metadata["maputnik:openmaptiles_access_token"]}
          onChange={(value: any) =>
            onChangeMetadataProperty("maputnik:openmaptiles_access_token", value)
          }
        />
        {(["thunderforest", "stadia", "locationiq"] as const).map((provider) => {
          const key = `${provider}_access_token` as const
          const metadataKey = `maputnik:${key}`
          return (
            <FieldString
              key={key}
              label={fsa.maputnik[key].label}
              fieldSpec={fsa.maputnik[key]}
              value={metadata[metadataKey]}
              onChange={(value) => onChangeMetadataProperty(metadataKey, value)}
            />
          )
        })}

        <FieldArray
          label={t("Center")}
          fieldSpec={latest.$root.center as any}
          length={2}
          type="number"
          value={mapStyle.center || []}
          default={[0, 0]}
          itemLabels={[t("Longitude"), t("Latitude")]}
          onChange={(value: any) => changeStyleProperty("center", value)}
        />

        <FieldNumber
          label={t("Zoom")}
          fieldSpec={latest.$root.zoom as any}
          value={mapStyle.zoom}
          default={0}
          onChange={(value: any) => changeStyleProperty("zoom", value)}
        />

        <FieldNumber
          label={t("Bearing")}
          fieldSpec={latest.$root.bearing as any}
          value={mapStyle.bearing}
          default={latest.$root.bearing.default}
          onChange={(value: any) => changeStyleProperty("bearing", value)}
        />

        <FieldNumber
          label={t("Pitch")}
          fieldSpec={latest.$root.pitch as any}
          value={mapStyle.pitch}
          default={latest.$root.pitch.default}
          onChange={(value: any) => changeStyleProperty("pitch", value)}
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
        {["centerAltitude", "roll"].map((key) => (
          <FieldNumber
            key={key}
            label={key}
            fieldSpec={(latest.$root as any)[key]}
            value={(mapStyle as any)[key]}
            onChange={(value) => changeStyleProperty(key as keyof StyleSpecification, value)}
          />
        ))}
        {["light", "sky", "terrain", "transition"].map((key) => (
          <Block key={key} label={key} wideMode>
            <div className="flex flex-col gap-2">
              {(mapStyle as any)[key] !== undefined ? (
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
                  <SpecObjectEditor
                    exclude={key === "terrain" ? ["source"] : []}
                    value={(mapStyle as any)[key]}
                    spec={(latest as any)[key]}
                    onChange={(value) =>
                      changeStyleProperty(key as keyof StyleSpecification, value)
                    }
                  />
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
                  {t("Configure {{name}}", { name: key })}
                </Button>
              )}
              {key === "terrain" &&
                !Object.values(mapStyle.sources).some((source) => source.type === "raster-dem") && (
                  <p>{t("Add a raster DEM source to configure terrain.")}</p>
                )}
            </div>
          </Block>
        ))}
        <Block
          label={`font-faces · ${t("JSON editor")}`}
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
          <InputJson
            lintType="json"
            spec={latest.$root["font-faces"]}
            propertyKey="font-faces"
            value={mapStyle["font-faces"] ?? {}}
            onChange={(value) => changeStyleProperty("font-faces", value)}
          />
        </Block>

        <SpecObjectEditor
          spec={{ metadata: latest.$root.metadata }}
          value={{ metadata: mapStyle.metadata }}
          onChange={(next) => changeStyleProperty("metadata", next.metadata)}
        />
      </StyleEditorPanelContent>
      <GlobalStatePanel mapStyle={mapStyle} onStyleChanged={onStyleChanged} />
    </StyleEditorPanelRoot>
  )
}

export default SettingsPanel
