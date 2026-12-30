import { BufferTarget } from "./WorkbenchBuffers"
import React, { useCallback, useMemo, useState } from "react"
import latest from "../../style-spec"
import type { StyleSpecification } from "maplibre-gl"
import {
  IconAdjustmentsHorizontal,
  IconBraces,
  IconClock,
  IconCloud,
  IconCompass,
  IconCurrentLocation,
  IconKey,
  IconMountain,
  IconSun,
  IconX,
  type Icon,
} from "@tabler/icons-react"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group"
import { useTranslation } from "react-i18next"

import SpecObjectEditor from "./SpecObjectEditor"
import FieldFunction from "./FieldFunction"
import { Button } from "../ui/components/button"
import { PickerTrigger, Popover, PopoverContent } from "../ui/components/popover"
import { Tag } from "../ui/components/tag"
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
  onUseCurrentView?(): void
  onChangeMetadataProperty(property: string, value: unknown): void
}

type EffectSettingKey = "light" | "sky" | "terrain" | "transition"

type EffectSettingPopoverProps = {
  label: string
  icon: Icon
  configured: boolean
  disabled?: boolean
  hint?: string
  onReset(): void
  children: React.ReactNode
}

function EffectSettingPopover({
  label,
  icon: RowIcon,
  configured,
  disabled,
  hint,
  onReset,
  children,
}: EffectSettingPopoverProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <div className="flex flex-col gap-1.5">
      <Popover open={open && !disabled} onOpenChange={(next) => { if (!disabled) setOpen(next) }}>
        <PickerTrigger variant="row" disabled={disabled}>
          <RowIcon size={14} stroke={1.75} className="shrink-0 text-muted-foreground" />
          <span className="shrink-0">{label}</span>
          {configured ? (
            <Tag color="green" size="sm" className="ms-auto">
              {t("Configured")}
            </Tag>
          ) : (
            <span className="ms-auto truncate text-body-sm text-muted-foreground">
              {t("Not configured")}
            </span>
          )}
          <IconAdjustmentsHorizontal size={15} stroke={1.75} className="shrink-0 text-primary" />
        </PickerTrigger>
        <PopoverContent
          side="right"
          sideOffset={28}
          align="start"
          collisionAvoidance={{ side: "shift", align: "shift" }}
          padding="none"
          className="max-h-popover-styling w-popover-styling overflow-hidden"
          aria-label={label}
        >
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
            <strong className="me-auto min-w-0 truncate text-body-md font-semibold">{label}</strong>
            {configured && (
              <Button
                type="button"
                size="xs"
                variant="ghost"
                onClick={onReset}
              >
                {t("Reset")}
              </Button>
            )}
            <Button
              type="button"
              size="icon-xs"
              variant="subtle"
              aria-label={t("Close")}
              onClick={() => setOpen(false)}
            >
              <IconX size={14} />
            </Button>
          </div>
          <div className="min-h-0 overflow-auto overscroll-contain p-3">
            {open && !disabled ? children : null}
          </div>
        </PopoverContent>
      </Popover>
      {hint && <p className="m-0 text-body-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({
  mapStyle,
  onStyleChanged,
  onUseCurrentView,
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

  const demSourceIds = useMemo(
    () => Object.keys(mapStyle.sources).filter((id) => mapStyle.sources[id].type === "raster-dem"),
    [mapStyle.sources],
  )
  const effectItems: Array<{ key: EffectSettingKey; label: string; icon: Icon }> = [
    { key: "light", label: t("Lighting"), icon: IconSun },
    { key: "sky", label: t("Sky"), icon: IconCloud },
    { key: "terrain", label: t("Terrain"), icon: IconMountain },
    { key: "transition", label: t("Style transitions"), icon: IconClock },
  ]

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader className="px-3" title={t("Style Settings")} />
      <StyleEditorPanelContent className="gap-2 p-3">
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
                  {effectItems.map(({ key, label, icon }) => {
                    const isTerrain = key === "terrain"
                    const noDemSource = isTerrain && demSourceIds.length === 0
                    const currentValue =
                      typeof styleRecord[key] === "object" && styleRecord[key] !== null
                        ? (styleRecord[key] as Record<string, unknown>)
                        : undefined
                    return (
                      <EffectSettingPopover
                        key={key}
                        label={label}
                        icon={icon}
                        configured={styleRecord[key] !== undefined}
                        disabled={noDemSource}
                        hint={noDemSource ? t("Add a raster DEM source to configure terrain.") : undefined}
                        onReset={() => changeStyleProperty(key, undefined)}
                      >
                        <div className="flex flex-col gap-3">
                          {isTerrain && (
                            <FieldSelect
                              label={t("Terrain source")}
                              options={demSourceIds.map((id) => [id, id] as [string, string])}
                              value={mapStyle.terrain?.source ?? ""}
                              onChange={(source) =>
                                changeStyleProperty("terrain", { ...mapStyle.terrain, source })
                              }
                            />
                          )}
                          <BufferTarget value={["settings", key]}>
                            <SpecObjectEditor
                              exclude={isTerrain ? ["source"] : []}
                              value={currentValue}
                              spec={specRecord[key] as Record<string, StyleFieldSpec>}
                              onChange={(next) => {
                                if (isTerrain) {
                                  changeStyleProperty("terrain", {
                                    ...next,
                                    source: mapStyle.terrain?.source ?? demSourceIds[0] ?? "",
                                  })
                                } else {
                                  changeStyleProperty(key, next)
                                }
                              }}
                            />
                          </BufferTarget>
                        </div>
                      </EffectSettingPopover>
                    )
                  })}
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
