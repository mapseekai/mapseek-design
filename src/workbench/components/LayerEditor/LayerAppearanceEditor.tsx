import { useId, useState, type ComponentType, type CSSProperties } from "react"
import {
  IconAdjustments,
  IconAlertCircle,
  IconBrush,
  IconEye,
  IconLayout,
  IconMapPin,
  IconSearch,
  IconTypography,
  IconX,
  IconZoom,
  type IconProps,
} from "@tabler/icons-react"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"
import type { StyleSpecRoot } from "../../../style-spec-types"
import type { MappedLayerErrors } from "../../lib/definitions"
import labelFromFieldName from "../../lib/label-from-field-name"
import { useSliderDraft } from "../../hooks/use-slider-draft"
import { changeProperty } from "../../lib/layer"
import { useEditorUiStore } from "../../lib/store/editor-ui-store"
import { LayerEditorGroup, type LayerEditorGroupSection } from "../../ui/blocks/layer-editor-group"
import { Button } from "../../ui/components/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../../ui/components/input-group"
import { Slider } from "../../ui/components/slider"
import { findPropertyOrTransitionError } from "../FieldFunction"
import { getFieldSpec, getGroupName } from "../PropertyGroup"
import LayerEditorProperties from "./LayerEditorProperties"

export interface LayerPropertyGroup {
  id: string
  title: string
  fields: string[]
}

interface LayerAppearanceEditorProps {
  layer: LayerSpecification
  layerIndex: number
  groups: LayerPropertyGroup[]
  spec: StyleSpecRoot
  sourceType?: SourceSpecification["type"]
  errors: MappedLayerErrors
  palette?: string[]
  onShowLayer?(): void
  onLayerPreview?(index: number, layer?: LayerSpecification): void
  onLayerChanged(index: number, layer: LayerSpecification): void
  onChangeProperty(
    group: keyof LayerSpecification | null,
    property: string,
    newValue: unknown,
  ): void
}

const DETAIL_ICONS: Record<string, ComponentType<IconProps>> = {
  visibility: IconZoom,
  patterns: IconBrush,
  "stroke-detail": IconBrush,
  layout: IconLayout,
  geometry: IconLayout,
  effects: IconEye,
  text: IconTypography,
  icon: IconMapPin,
  position: IconMapPin,
  placement: IconLayout,
}
const MAX_ZOOM = 24

interface VisibilityZoomProps {
  minZoom: number
  maxZoom: number
  errors: MappedLayerErrors
  onChange(min: number, max: number): void
  onPreview(range?: readonly number[]): void
}

function VisibilityZoom({ minZoom, maxZoom, errors, onChange, onPreview }: VisibilityZoomProps) {
  const slider = useSliderDraft<readonly number[]>(onPreview, (next) => onChange(next[0], next[1]))
  const { t } = useTranslation()
  const labelId = useId()
  const zoom = useEditorUiStore((state) => state.mapView.zoom)
  const markerPosition = Math.min(100, Math.max(0, (zoom / MAX_ZOOM) * 100))
  const hasValidRange = minZoom >= 0 && maxZoom <= MAX_ZOOM && minZoom <= maxZoom

  return (
    <div className="flex flex-col gap-2 px-3 pt-3 pb-2">
      <div className="flex items-center justify-between gap-2 text-body-sm text-muted-foreground">
        <span id={labelId}>{t("Visibility zoom")}</span>
        <span className="tabular-nums">{t("Current zoom")} {zoom.toFixed(1)}</span>
      </div>
      {hasValidRange && (
        <div className="relative mx-1.5 py-1">
          <Slider
            aria-labelledby={labelId}
            thumbAlignment="center"
            min={0}
            max={MAX_ZOOM}
            step={0.1}
            value={slider.draft ?? [minZoom, maxZoom]}
            onValueChange={(next) => {
              if (typeof next !== "number" && next.length === 2) slider.onValueChange(next)
            }}
            onValueCommitted={(next, details) => {
              if (typeof next !== "number" && next.length === 2) slider.onValueCommitted(next, details)
            }}
          />
          <span
            aria-hidden="true"
            className="left-(--zoom-marker-left) pointer-events-none absolute top-1/2 h-2 w-px -translate-y-1/2 bg-foreground/60"
            style={{ "--zoom-marker-left": `${markerPosition}%` } as CSSProperties}
          />
        </div>
      )}
      {errors.minzoom && (
        <p role="alert" className="text-body-sm text-destructive">{errors.minzoom.message}</p>
      )}
      {errors.maxzoom && (
        <p role="alert" className="text-body-sm text-destructive">{errors.maxzoom.message}</p>
      )}
    </div>
  )
}

export function LayerAppearanceEditor({
  layer,
  layerIndex,
  groups,
  spec,
  sourceType,
  errors,
  palette,
  onShowLayer,
  onLayerPreview,
  onLayerChanged,
  onChangeProperty,
}: LayerAppearanceEditorProps) {
  const { t } = useTranslation()
  const commonTitleId = useId()
  const [query, setQuery] = useState("")
  const [onlyConfigured, setOnlyConfigured] = useState(false)
  const needle = query.trim().toLowerCase()
  const isFiltering = needle !== "" || onlyConfigured
  const paint = (layer.paint ?? {}) as Record<string, unknown>
  const layout = (layer.layout ?? {}) as Record<string, unknown>
  const minZoom = layer.minzoom ?? 0
  const maxZoom = layer.maxzoom ?? MAX_ZOOM
  const isZoomConfigured = layer.minzoom !== undefined || layer.maxzoom !== undefined
  const outsideRange = useEditorUiStore(({ mapView }) =>
    isZoomConfigured && (mapView.zoom < minZoom || mapView.zoom >= maxZoom),
  )
  const zoomErrorCount = Number(Boolean(errors.minzoom)) + Number(Boolean(errors.maxzoom))
  const matchesSearch = (labels: readonly string[]) =>
    !needle || labels.some((label) => label.toLowerCase().includes(needle))
  const isConfigured = (field: string) =>
    paint[field] !== undefined ||
    layout[field] !== undefined ||
    paint[`${field}-transition`] !== undefined
  const hasError = (field: string) =>
    Boolean(findPropertyOrTransitionError(errors, `${getGroupName(spec, layer.type, field)}.${field}`))
  const isFieldShown = (field: string) => {
    if (onlyConfigured && !isConfigured(field)) return false
    if (
      field === "line-gradient" &&
      !isFiltering &&
      sourceType !== "geojson" &&
      !isConfigured(field) &&
      !hasError(field)
    ) {
      return false
    }
    const labels = [field, t(labelFromFieldName(field))]
    if (needle && getFieldSpec(spec, layer.type, field).transition) {
      labels.push(`${field}-transition`, t("Transitions"))
    }
    return matchesSearch(labels)
  }
  const showZoom =
    (!onlyConfigured || isZoomConfigured) &&
    matchesSearch(["minzoom", "maxzoom", t("Visibility zoom"), t("Min Zoom"), t("Max Zoom")])
  const withVisibilityZoom = (nextMin: number, nextMax: number) => {
    let updated = layer
    if (nextMin !== minZoom) {
      updated = changeProperty(updated, null, "minzoom", nextMin === 0 ? undefined : nextMin)
    }
    if (nextMax !== maxZoom) {
      updated = changeProperty(updated, null, "maxzoom", nextMax === MAX_ZOOM ? undefined : nextMax)
    }
    return updated
  }
  const previewProperty = (field: string, value?: number) => {
    const group = getGroupName(spec, layer.type, field)
    onLayerPreview?.(layerIndex, value === undefined ? undefined : changeProperty(layer, group, field, value))
  }

  const commonGroup = groups.find((group) => group.id === "common")
  const commonFields = commonGroup?.fields.filter(isFieldShown) ?? []
  const mainColorField = commonGroup?.fields.find(
    (field) => getFieldSpec(spec, layer.type, field).type === "color",
  )
  const sections = groups
    .filter((group) => group.id !== "common")
    .flatMap((group): LayerEditorGroupSection[] => {
      const fields = group.fields.filter(isFieldShown)
      const isVisibilityGroup = group.id === "visibility"
      const showZoomControl = isVisibilityGroup && showZoom
      if (fields.length === 0 && !showZoomControl) return []

      const configuredCount =
        group.fields.filter(isConfigured).length + Number(isVisibilityGroup && isZoomConfigured)
      const errorCount =
        group.fields.filter(hasError).length + (isVisibilityGroup ? zoomErrorCount : 0)

      return [{
        id: group.id,
        dataWdKey: group.title,
        icon: DETAIL_ICONS[group.id] ?? IconAdjustments,
        title: (
          <>
            <span className="truncate">{group.title}</span>{" "}
            {isVisibilityGroup && (
              <span className="shrink-0 font-normal tabular-nums text-muted-foreground">
                {minZoom}–{maxZoom}
              </span>
            )}
            {" "}{configuredCount > 0 && (
              <span
                className="shrink-0 rounded-sm bg-primary/10 px-1.5 font-normal tabular-nums text-primary"
                title={t("Configured properties")}
                aria-label={t("{{count}} configured properties", { count: configuredCount })}
              >
                {configuredCount}
              </span>
            )}
            {" "}{errorCount > 0 && (
              <span className="flex shrink-0 items-center gap-0.5 font-normal text-destructive">
                <IconAlertCircle size={14} stroke={1.75} aria-hidden="true" />
                <span aria-hidden="true">{errorCount}</span>
                <span className="sr-only">{t("{{count}} style errors", { count: errorCount })}</span>
              </span>
            )}
          </>
        ),
        children: (
          <>
            {showZoomControl && (
              <VisibilityZoom
                minZoom={minZoom}
                maxZoom={maxZoom}
                errors={errors}
                onPreview={(range) => onLayerPreview?.(
                  layerIndex,
                  range && withVisibilityZoom(range[0], range[1]),
                )}
                onChange={(min, max) => {
                  const updated = withVisibilityZoom(min, max)
                  if (updated !== layer) onLayerChanged(layerIndex, updated)
                }}
              />
            )}
            {fields.length > 0 && (
              <LayerEditorProperties
                layer={layer}
                groupFields={fields}
                spec={spec}
                errors={errors}
                palette={palette}
                onChangeProperty={onChangeProperty}
              />
            )}
          </>
        ),
      }]
    })
  const configuredCount =
    groups.flatMap((group) => group.fields).filter(isConfigured).length + Number(isZoomConfigured)

  return (
    <>
      <div className="sticky top-0 z-10 flex items-center gap-1.5 bg-card px-4 pt-2.5 pb-1.5">
        <h3 id={commonTitleId} className="m-0 shrink-0 text-body-md font-semibold max-xs:sr-only">
          {isFiltering ? t("Filter results") : commonGroup?.title}
        </h3>
        <InputGroup controlSize="sm" className="min-w-0 flex-1">
          <InputGroupAddon>
            <IconSearch size={14} stroke={1.75} aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search properties")}
            aria-label={t("Search properties")}
          />
          {query && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label={t("Clear search")}
                title={t("Clear search")}
                onClick={() => setQuery("")}
              >
                <IconX size={14} stroke={1.75} />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        <Button
          type="button"
          size="sm"
          variant={onlyConfigured ? "secondary" : "outline"}
          aria-pressed={onlyConfigured}
          disabled={!onlyConfigured && configuredCount === 0}
          title={t("Show only configured properties")}
          onClick={() => setOnlyConfigured((value) => !value)}
        >
          {t("Configured")}{" "}
          <span className="font-normal tabular-nums text-muted-foreground">
            {configuredCount}
          </span>
        </Button>
      </div>
      {(onShowLayer || outsideRange) && (
        <div role="status" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-md bg-muted px-2.5 py-1.5 text-body-sm">
          {onShowLayer ? (
            <>
              {t("Layer hidden")}
              <Button size="xs" variant="outline" onClick={onShowLayer}>
                {t("Show layer")}
              </Button>
            </>
          ) : (
            <span>{t("Outside visible zoom range")} {minZoom}–{maxZoom} · {t("Zoom in or out to see this layer.")}</span>
          )}
        </div>
      )}
      {commonFields.length > 0 && (
        <section aria-labelledby={commonTitleId} className="px-4 pb-3">
          <LayerEditorProperties
            layer={layer}
            groupFields={commonFields}
            spec={spec}
            errors={errors}
            palette={palette}
            isCommon
            mainColorField={mainColorField}
            onPreview={previewProperty}
            onChangeProperty={onChangeProperty}
          />
        </section>
      )}
      {!isFiltering && sections.length > 0 && (
        <h3 className="m-0 border-t border-border px-4 pt-3 pb-2 text-body-md font-semibold">
          {t("Style details")}
        </h3>
      )}
      {sections.length > 0 && (
        <div className="px-4 pb-4">
          <LayerEditorGroup
            key={JSON.stringify([needle, onlyConfigured])}
            defaultOpenIds={isFiltering ? sections.map((section) => section.id) : []}
            sections={sections}
          />
        </div>
      )}
      {sections.length === 0 && commonFields.length === 0 && (
        <p className="p-5 text-center text-body-sm text-muted-foreground">
          {onlyConfigured && !needle
            ? t("No configured properties")
            : t("No properties match “{{query}}”", { query })}
        </p>
      )}
    </>
  )
}
