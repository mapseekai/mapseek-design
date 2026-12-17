import { useId, useState, type ComponentType } from "react"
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
  IconZoomIn,
  IconZoomOut,
  type IconProps,
} from "@tabler/icons-react"
import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"
import type { StyleSpecRoot } from "../../../style-spec-types"
import type { MappedLayerErrors } from "../../lib/definitions"
import labelFromFieldName from "../../lib/label-from-field-name"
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
  onShowLayer?(): void
  onLayerPreview?(index: number, layer?: LayerSpecification): void
  onChangeProperty(
    group: keyof LayerSpecification | null,
    property: string,
    newValue: unknown,
  ): void
}

const DETAIL_ICONS: Record<string, ComponentType<IconProps>> = {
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

export function LayerAppearanceEditor({
  layer,
  layerIndex,
  groups,
  spec,
  sourceType,
  errors,
  onShowLayer,
  onLayerPreview,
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
  const outsideZoom = useEditorUiStore(({ mapView: { zoom } }) =>
    isZoomConfigured && (zoom < minZoom || zoom >= maxZoom) ? Math.floor(zoom * 100) / 100 : null,
  )
  const zoomIn = outsideZoom !== null && outsideZoom < minZoom
  const ZoomIcon = zoomIn ? IconZoomIn : IconZoomOut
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
  const previewProperty = (field: string, value?: number) => {
    const group = getGroupName(spec, layer.type, field)
    onLayerPreview?.(layerIndex, value === undefined ? undefined : changeProperty(layer, group, field, value))
  }

  const commonGroup = groups.find((group) => group.id === "common")
  const commonFields = commonGroup?.fields.filter(isFieldShown) ?? []
  const sections = groups
    .filter((group) => group.id !== "common")
    .flatMap((group): LayerEditorGroupSection[] => {
      const fields = group.fields.filter(isFieldShown)
      if (fields.length === 0) return []

      const configuredCount = group.fields.filter(isConfigured).length
      const errorCount = group.fields.filter(hasError).length

      return [{
        id: group.id,
        dataWdKey: group.title,
        icon: DETAIL_ICONS[group.id] ?? IconAdjustments,
        title: (
          <>
            <span className="truncate">{group.title}</span>{" "}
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
          <LayerEditorProperties
            layer={layer}
            groupFields={fields}
            spec={spec}
            errors={errors}
            onChangeProperty={onChangeProperty}
          />
        ),
      }]
    })
  const configuredCount =
    groups.flatMap((group) => group.fields).filter(isConfigured).length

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
      {onShowLayer ? (
        <output className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-md bg-muted px-2.5 py-1.5 text-body-sm">
          {t("Layer hidden")}
          <Button size="xs" variant="outline" onClick={onShowLayer}>
            {t("Show layer")}
          </Button>
        </output>
      ) : outsideZoom !== null && (
        <output className="mx-4 mb-2 flex items-start gap-2 rounded-md bg-selection-bg px-2.5 py-1.5 text-foreground">
          <ZoomIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span className="flex flex-col gap-0.5">
            <strong className="text-body-md-strong text-primary">
              {zoomIn ? t("Zoom in to see this layer") : t("Zoom out to see this layer")}
            </strong>
            <span className="text-body-sm text-muted-foreground tabular-nums" aria-live="off">
              {t("Current zoom")} <b>{outsideZoom}</b> · {t("Visible range")} {minZoom} ≤ z &lt; {maxZoom}
            </span>
          </span>
        </output>
      )}
      {commonFields.length > 0 && (
        <section aria-labelledby={commonTitleId} className="px-4 pb-3">
          <LayerEditorProperties
            layer={layer}
            groupFields={commonFields}
            spec={spec}
            errors={errors}
            isCommon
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
