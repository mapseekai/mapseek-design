import type { SourceSpecification } from "maplibre-gl"
import type * as ReactTypes from "react"
import type { EditorMode } from "../../lib/source-editor-mode"
import React from "react"
import type { StyleFieldSpec, StyleSpecRoot } from "../../../style-spec-types"
import { Button } from "../../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../../ui/components/dialog"
import latest from "../../../style-spec"
import { type WithTranslation, withTranslation } from "react-i18next"
import { type TFunction } from "i18next"

import SpecObjectEditor from "../SpecObjectEditor"
import Block from "../Block"
import FieldUrl from "../FieldUrl"
import FieldNumber from "../FieldNumber"
import FieldSelect from "../FieldSelect"
import FieldDynamicArray from "../FieldDynamicArray"
import FieldArray from "../FieldArray"
import FieldJson from "../FieldJson"
import { lazyPanel } from "../lazy-panel"

const GeoJsonSettings = lazyPanel(
  () => import("../GeoJsonSettings"),
  "Loading advanced settings…",
  "Could not open advanced settings.",
)

const DEFAULT_COORDINATE: [number, number] = [0, 0]
const EMPTY_URLS: string[] = []

type SourceFieldsView = {
  type: string
  url?: string
  tiles?: string[]
  minzoom?: number
  maxzoom?: number
  scheme?: "xyz" | "tms"
  tileSize?: number
  encoding?: string
  coordinates?: [number, number][]
  urls?: string[]
  data?: unknown
  cluster?: boolean
} & Record<string, unknown>

type TileJSONSourceEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
  children?: React.ReactNode
} & WithTranslation

class TileJSONSourceEditor extends React.Component<TileJSONSourceEditorProps> {
  render() {
    const t = this.props.t
    return (
      <div>
        <FieldUrl
          label={t("TileJSON URL")}
          fieldSpec={latest.source_vector.url}
          value={this.props.source.url ?? ""}
          onChange={(url: string) =>
            this.props.onChange({
              ...this.props.source,
              url: url,
            } as SourceSpecification)
          }
        />
        {this.props.children}
      </div>
    )
  }
}

type TileURLSourceEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
  children?: React.ReactNode
} & WithTranslation

class TileURLSourceEditor extends React.Component<TileURLSourceEditorProps> {
  changeTileUrls(tiles: string[]) {
    this.props.onChange({
      ...this.props.source,
      tiles,
    } as SourceSpecification)
  }

  renderTileUrls() {
    const tiles = this.props.source.tiles || []
    return (
      <FieldDynamicArray
        label={this.props.t("Tile URL")}
        fieldSpec={latest.source_vector.tiles}
        type="url"
        value={tiles}
        onChange={this.changeTileUrls.bind(this)}
      />
    )
  }

  render() {
    const t = this.props.t
    return (
      <div>
        {this.renderTileUrls()}
        <FieldSelect
          label={t("Scheme Type")}
          fieldSpec={latest.source_vector.scheme}
          options={[
            ["xyz", "XYZ"],
            ["tms", "TMS"],
          ]}
          onChange={(scheme) =>
            this.props.onChange({
              ...this.props.source,
              scheme,
            } as SourceSpecification)
          }
          value={this.props.source.scheme ?? latest.source_vector.scheme.default}
          data-wd-key="modal:sources.add.scheme_type"
        />
        <FieldNumber
          label={t("Min Zoom")}
          fieldSpec={latest.source_vector.minzoom}
          value={this.props.source.minzoom || 0}
          onChange={(minzoom) =>
            this.props.onChange({
              ...this.props.source,
              minzoom: minzoom,
            } as SourceSpecification)
          }
        />
        <FieldNumber
          label={t("Max Zoom")}
          fieldSpec={latest.source_vector.maxzoom}
          value={this.props.source.maxzoom ?? 22}
          onChange={(maxzoom) =>
            this.props.onChange({
              ...this.props.source,
              maxzoom: maxzoom,
            } as SourceSpecification)
          }
        />
        {this.props.children}
      </div>
    )
  }
}

const createCornerLabels: (t: TFunction) => { label: string; key: string }[] = (t) => [
  { label: t("Coord top left"), key: "top left" },
  { label: t("Coord top right"), key: "top right" },
  { label: t("Coord bottom right"), key: "bottom right" },
  { label: t("Coord bottom left"), key: "bottom left" },
]

type ImageSourceEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
} & WithTranslation

class ImageSourceEditor extends React.Component<ImageSourceEditorProps> {
  render() {
    const t = this.props.t
    const changeCoord = (idx: number, val: [number, number]) => {
      const coordinates = (
        this.props.source.coordinates ?? [
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
        ]
      ).slice(0)
      coordinates[idx] = val

      this.props.onChange({
        ...this.props.source,
        coordinates,
      } as SourceSpecification)
    }

    return (
      <div>
        <FieldUrl
          label={t("Image URL")}
          fieldSpec={latest.source_image.url}
          value={this.props.source.url ?? ""}
          onChange={(url: string) =>
            this.props.onChange({
              ...this.props.source,
              url,
            } as SourceSpecification)
          }
        />
        {createCornerLabels(t).map(({ label, key }, idx) => {
          return (
            <FieldArray
              label={label}
              key={key}
              length={2}
              type="number"
              value={this.props.source.coordinates?.[idx]}
              default={DEFAULT_COORDINATE}
              onChange={(val: [number, number]) => changeCoord(idx, val)}
            />
          )
        })}
      </div>
    )
  }
}

type VideoSourceEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
} & WithTranslation

class VideoSourceEditor extends React.Component<VideoSourceEditorProps> {
  render() {
    const t = this.props.t
    const changeCoord = (idx: number, val: [number, number]) => {
      const coordinates = (
        this.props.source.coordinates ?? [
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
          DEFAULT_COORDINATE,
        ]
      ).slice(0)
      coordinates[idx] = val

      this.props.onChange({
        ...this.props.source,
        coordinates,
      } as SourceSpecification)
    }

    const changeUrls = (urls: string[]) => {
      this.props.onChange({
        ...this.props.source,
        urls,
      } as SourceSpecification)
    }

    return (
      <div>
        <FieldDynamicArray
          label={t("Video URL")}
          fieldSpec={latest.source_video.urls}
          type="string"
          value={this.props.source.urls ?? []}
          default={EMPTY_URLS}
          onChange={changeUrls}
        />
        {createCornerLabels(t).map(({ label, key }, idx) => {
          return (
            <FieldArray
              label={label}
              key={key}
              length={2}
              type="number"
              value={this.props.source.coordinates?.[idx]}
              default={DEFAULT_COORDINATE}
              onChange={(val: [number, number]) => changeCoord(idx, val)}
            />
          )
        })}
      </div>
    )
  }
}

type GeoJSONSourceUrlEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
} & WithTranslation

class GeoJSONSourceUrlEditor extends React.Component<GeoJSONSourceUrlEditorProps> {
  render() {
    const t = this.props.t
    return (
      <FieldUrl
        label={t("GeoJSON URL")}
        fieldSpec={latest.source_geojson.data}
        value={typeof this.props.source.data === "string" ? this.props.source.data : ""}
        onChange={(data: string) =>
          this.props.onChange({
            ...this.props.source,
            data: data,
          } as SourceSpecification)
        }
      />
    )
  }
}

type GeoJSONSourceFieldJsonEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
} & WithTranslation

class GeoJSONSourceFieldJsonEditor extends React.Component<GeoJSONSourceFieldJsonEditorProps> {
  render() {
    const t = this.props.t
    return (
      <div>
        <Block label={t("GeoJSON")} fieldSpec={latest.source_geojson.data} wideMode>
          <FieldJson
            bufferPath={["data"]}
            value={this.props.source.data}
            lintType="json"
            onChange={(data: unknown) => {
              this.props.onChange({
                ...this.props.source,
                data,
              } as SourceSpecification)
            }}
          />
        </Block>
      </div>
    )
  }
}

type PMTilesSourceEditorProps = {
  source: SourceFieldsView
  onChange(source: SourceSpecification): unknown
  children?: React.ReactNode
} & WithTranslation

class PMTilesSourceEditor extends React.Component<PMTilesSourceEditorProps> {
  render() {
    const t = this.props.t
    return (
      <div>
        <FieldUrl
          label={t("PMTiles URL")}
          fieldSpec={latest.source_vector.url}
          value={this.props.source.url ?? ""}
          data-wd-key="modal:sources.add.source_url"
          onChange={(url: string) =>
            this.props.onChange({
              ...this.props.source,
              url: url.startsWith("pmtiles://") ? url : `pmtiles://${url}`,
            } as SourceSpecification)
          }
        />
        {this.props.children}
      </div>
    )
  }
}

export function SourceAdvancedSettings({ value, onChange, onInvalid }: {
  onInvalid?(invalid: boolean): void
  value: Record<string, unknown>
  onChange(value: Record<string, unknown>): void
}) {
  const key = `source_${String(value.type).replace(/-/g, "_")}`
  const schema = ((latest as StyleSpecRoot)[key] ?? {}) as Record<string, StyleFieldSpec>
  if (value.type === "geojson") {
    return <GeoJsonSettings onInvalid={onInvalid} value={value} schema={schema} onChange={onChange} />
  }
  return <SpecObjectEditor value={value} spec={schema} exclude={["type"]} onChange={onChange} />
}

type ModalSourcesTypeEditorInternalProps = {
  basicOnly?: boolean
  mode: EditorMode
  source: SourceSpecification | SourceFieldsView
  onChange(source: SourceSpecification): unknown
} & WithTranslation

class ModalSourcesTypeEditorInternal extends React.Component<ModalSourcesTypeEditorInternalProps> {
  state = { draft: null as Record<string, unknown> | null }

  renderMain() {
    const t = this.props.t
    const sourceView = this.props.source as SourceFieldsView
    const commonProps = {
      source: sourceView,
      onChange: this.props.onChange,
      t: this.props.t,
      i18n: this.props.i18n,
      tReady: this.props.tReady,
    }
    switch (this.props.mode) {
      case "geojson_url":
        return <GeoJSONSourceUrlEditor {...commonProps} />
      case "geojson_json":
        return <GeoJSONSourceFieldJsonEditor {...commonProps} />
      case "tilejson_vector":
        return <TileJSONSourceEditor {...commonProps} />
      case "tile_vector":
        return <TileURLSourceEditor {...commonProps} />
      case "tilejson_raster":
        return <TileJSONSourceEditor {...commonProps} />
      case "tile_raster":
        return (
          <TileURLSourceEditor {...commonProps}>
            <FieldNumber
              label={t("Tile Size")}
              fieldSpec={latest.source_raster.tileSize}
              onChange={(tileSize) =>
                this.props.onChange({
                  ...sourceView,
                  tileSize: tileSize,
                } as SourceSpecification)
              }
              value={sourceView.tileSize || latest.source_raster.tileSize.default}
              data-wd-key="modal:sources.add.tile_size"
            />
          </TileURLSourceEditor>
        )
      case "tilejson_raster-dem":
        return <TileJSONSourceEditor {...commonProps} />
      case "tilexyz_raster-dem":
        return (
          <TileURLSourceEditor {...commonProps}>
            <FieldNumber
              label={t("Tile Size")}
              fieldSpec={latest.source_raster_dem.tileSize}
              onChange={(tileSize) =>
                this.props.onChange({
                  ...sourceView,
                  tileSize: tileSize,
                } as SourceSpecification)
              }
              value={sourceView.tileSize || latest.source_raster_dem.tileSize.default}
              data-wd-key="modal:sources.add.tile_size"
            />
            <FieldSelect
              label={t("Encoding")}
              fieldSpec={latest.source_raster_dem.encoding}
              options={Object.keys(latest.source_raster_dem.encoding.values)}
              onChange={(encoding) =>
                this.props.onChange({
                  ...sourceView,
                  encoding: encoding,
                } as SourceSpecification)
              }
              value={sourceView.encoding || latest.source_raster_dem.encoding.default}
            />
          </TileURLSourceEditor>
        )
      case "pmtiles_vector":
        return <PMTilesSourceEditor {...commonProps} />
      case "image":
        return <ImageSourceEditor {...commonProps} />
      case "video":
        return <VideoSourceEditor {...commonProps} />
      default:
        return null
    }
  }
  render() {
    const { source, onChange, t } = this.props
    if (this.props.basicOnly) return this.renderMain()
    return (
      <div className="flex flex-col gap-3">
        {this.renderMain()}
        <Button
          variant="outline"
          size="sm"
          onClick={() => this.setState({ draft: structuredClone(source) })}
        >
          {t("Advanced settings")}
        </Button>
        <Dialog
          open={this.state.draft !== null}
          onOpenChange={(open) => {
            if (!open) this.setState({ draft: null })
          }}
        >
          <DialogContent
            title={t("Advanced settings")}
            width="48rem"
            className="overflow-hidden"
          >
            <DialogBody className="min-h-0 overflow-y-auto">
              {this.state.draft && (
                <SourceAdvancedSettings
                  value={this.state.draft}
                  onChange={(draft) => this.setState({ draft })}
                />
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => this.setState({ draft: null })}>
                {t("Cancel")}
              </Button>
              <Button
                onClick={() => {
                  if (this.state.draft) onChange(this.state.draft as SourceSpecification)
                  this.setState({ draft: null })
                }}
              >
                {t("Confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }
}

const ModalSourcesTypeEditor: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof ModalSourcesTypeEditorInternal>, keyof WithTranslation>> = withTranslation()(ModalSourcesTypeEditorInternal)
export default ModalSourcesTypeEditor
