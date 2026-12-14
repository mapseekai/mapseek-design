import React, { type JSX } from "react"
import { Button } from "../ui/components/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/components/input-group"
import { IconPlus, IconSearch, IconX } from "@tabler/icons-react"
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"

import LayerListGroup from "./LayerListGroup"
import LayerListItem from "./LayerListItem"
import IconLayer from "./IconLayer"

const ModalAdd = React.lazy(() => import("./modals/ModalAdd"))

import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { layerPrefix } from "../lib/layer"
import { friendlyGroupName, friendlyLayerName, layerTypeLabelKey } from "../lib/layer-names"
import { type WithTranslation, withTranslation } from "react-i18next"
import { type MappedError, type OnMoveLayerCallback } from "../lib/definitions"

type LayerListContainerProps = {
  layers: LayerSpecification[]
  styleColors?: string[]
  selectedLayerIndex: number
  onLayersChange(layers: LayerSpecification[]): unknown
  onLayerSelect(index: number): void
  onLayerDestroy?(...args: unknown[]): unknown
  onLayerCopy(...args: unknown[]): unknown
  onLayerVisibilityToggle(...args: unknown[]): unknown
  sources: Record<string, SourceSpecification & { layers: string[] }>
  errors: MappedError[]
}
type LayerListContainerInternalProps = LayerListContainerProps & WithTranslation

// List of collapsible layer editors
const LayerListContainerInternal: React.FC<LayerListContainerInternalProps> = ({
  layers,
  styleColors,
  selectedLayerIndex,
  onLayersChange,
  onLayerSelect,
  onLayerDestroy,
  onLayerCopy,
  onLayerVisibilityToggle,
  sources,
  errors,
  t,
}) => {
  const [collapsedGroups, setCollapsedGroups] = React.useState<Record<string, boolean>>({})
  const [areAllGroupsExpanded, setAreAllGroupsExpanded] = React.useState(false)
  const [filter, setFilter] = React.useState<{ text: string; color?: boolean }>({ text: "" })
  const [typeFilter, setTypeFilter] = React.useState<string | null>(null)
  const [modalOpen, setModalOpen] = React.useState({ add: false })

  const selectedItemRef = React.useRef<HTMLLIElement | null>(null)
  const scrollContainerRef = React.useRef<HTMLElement | null>(null)

  const toggleModal = (modalName: string) => {
    setModalOpen((prev) => ({ ...prev, [modalName]: !prev[modalName as keyof typeof prev] }))
  }

  const groupedLayers = React.useMemo(() => {
    const groups: (LayerSpecification & { key: string })[][] = []
    const layerIdCount = new Map()

    for (let i = 0; i < layers.length; i++) {
      const origLayer = layers[i]
      const previousLayer = layers[i - 1]
      layerIdCount.set(origLayer.id, (layerIdCount.get(origLayer.id) || 0) + 1)
      const layer = {
        ...origLayer,
        key: `layers-list-${origLayer.id}-${layerIdCount.get(origLayer.id)}`,
      }
      if (previousLayer && layerPrefix(previousLayer.id) === layerPrefix(layer.id)) {
        groups[groups.length - 1].push(layer)
      } else {
        groups.push([layer])
      }
    }
    return groups
  }, [layers])

  const toggleLayers = () => {
    let idx = 0
    const newGroups: Record<string, boolean> = {}

    groupedLayers.forEach((layersGrp) => {
      const groupPrefix = layerPrefix(layersGrp[0].id)
      const lookupKey = [groupPrefix, idx].join("-")
      if (layersGrp.length > 1) {
        newGroups[lookupKey] = areAllGroupsExpanded
      }
      idx += layersGrp.length
    })

    setCollapsedGroups(newGroups)
    setAreAllGroupsExpanded(!areAllGroupsExpanded)
  }

  const isCollapsed = (groupPrefix: string, idx: number) => {
    const collapsed = collapsedGroups[[groupPrefix, idx].join("-")]
    return collapsed === undefined ? true : collapsed
  }

  const toggleLayerGroup = (groupPrefix: string, idx: number) => {
    const lookupKey = [groupPrefix, idx].join("-")
    setCollapsedGroups((prev) => {
      const wasCollapsed = prev[lookupKey] ?? true
      return {
        ...prev,
        [lookupKey]: !wasCollapsed,
      }
    })
  }

  React.useEffect(() => {
    const target = selectedItemRef.current
    if (!target || typeof IntersectionObserver === "undefined") {
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        observer.unobserve(target)
        if (entries.length > 0 && entries[0].intersectionRatio < 1) {
          target.scrollIntoView({ block: "nearest" })
        }
      },
      {
        root: scrollContainerRef.current,
        threshold: 1.0,
      },
    )

    observer.observe(target)
    return () => {
      observer.disconnect()
    }
  }, [selectedLayerIndex])

  const listItems: JSX.Element[] = []
  let globalIdx = 0
  const needle = filter.text.trim().toLowerCase()

  const errorLayerIndices = React.useMemo(() => {
    const set = new Set<number>()
    for (const error of errors) {
      if (error.parsed && error.parsed.type === "layer") {
        set.add(error.parsed.data.index)
      }
    }
    return set
  }, [errors])

  const renderItem = (layer: LayerSpecification & { key: string }, currentIdx: number) => {
    const hasError = errorLayerIndices.has(currentIdx)
    return (
      <LayerListItem
        hasError={hasError}
        key={layer.key}
        id={layer.key}
        layerId={layer.id}
        paint={layer.paint}
        layerName={friendlyLayerName(layer)}
        layerIndex={currentIdx}
        layerType={layer.type}
        visibility={layer.layout?.visibility}
        isSelected={currentIdx === selectedLayerIndex}
        onLayerSelect={onLayerSelect}
        onLayerDestroy={onLayerDestroy}
        onLayerCopy={onLayerCopy}
        onLayerVisibilityToggle={onLayerVisibilityToggle}
        ref={currentIdx === selectedLayerIndex ? selectedItemRef : undefined}
      />
    )
  }

  // While filtering, show a flat list of matching layers (groups are irrelevant).
  const layerTypes = React.useMemo(() => [...new Set(layers.map((layer) => layer.type))], [layers])
  const activeType =
    typeFilter && layerTypes.some((layerType) => layerType === typeFilter) ? typeFilter : null
  const filtering = needle.length > 0 || activeType !== null
  if (filtering) {
    groupedLayers.flat().forEach((layer, index) => {
      if (activeType && layer.type !== activeType) return
      const source = "source" in layer ? layer.source : ""
      const sourceLayer = "source-layer" in layer ? layer["source-layer"] ?? "" : ""
      const matches = filter.color
        ? Object.entries(layer.paint ?? {}).some(([key, value]) =>
            key.endsWith("-color") && typeof value === "string" && value.toLowerCase() === needle,
          )
        : [
            layer.id,
            friendlyLayerName(layer),
            layer.type,
            t(layerTypeLabelKey(layer.type)),
            source,
            sourceLayer,
            friendlyGroupName(sourceLayer),
          ].some((term) => term?.toLowerCase().includes(needle))
      if (matches) listItems.push(renderItem(layer, index))
    })
  }

  ;(filtering ? [] : groupedLayers).forEach((layersGrp) => {
    const groupPrefix = layerPrefix(layersGrp[0].id)
    const firstIdxInGroup = globalIdx

    if (layersGrp.length > 1) {
      listItems.push(
        <LayerListGroup
          data-wd-key={[groupPrefix, firstIdxInGroup].join("-")}
          aria-controls={layersGrp.map((l) => l.key).join(" ")}
          key={`group-${groupPrefix}-${firstIdxInGroup}`}
          title={friendlyGroupName(groupPrefix)}
          count={layersGrp.length}
          isActive={!isCollapsed(groupPrefix, firstIdxInGroup)}
          onActiveToggle={() => toggleLayerGroup(groupPrefix, firstIdxInGroup)}
        />,
      )
    }

    layersGrp.forEach((layer, _idxInGroup) => {
      const currentIdx = globalIdx
      // Use conditional rendering instead of CSS hiding to prevent DOM bloat
      const shouldRender =
        layersGrp.length === 1 || // Always render single layers
        !isCollapsed(groupPrefix, firstIdxInGroup) || // Render if group is expanded
        currentIdx === selectedLayerIndex // Always render selected layer

      if (shouldRender) {
        listItems.push(renderItem(layer, currentIdx))
      }
      globalIdx++
    })
  })

  return (
    <section
      className="flex h-full min-h-0 flex-col"
      data-wd-key="layer-list"
      role="complementary"
      aria-label={t("Layers list")}
    >
      {modalOpen.add && (
        <React.Suspense fallback={null}>
          <ModalAdd
            layers={layers}
            sources={sources}
            isOpen={modalOpen.add}
            onOpenToggle={() => toggleModal("add")}
            onLayersChange={onLayersChange}
          />
        </React.Suspense>
      )}
      <header
        className="flex h-10 shrink-0 items-center justify-between bg-card px-3"
        data-wd-key="layer-list.header"
      >
        <span className="text-body-md-strong leading-none text-card-foreground">{t("Layers")}</span>
        <span className="ml-2 text-body-sm tabular-nums text-muted-foreground">
          {filtering ? `${listItems.length} / ` : ""}{layers.length}
        </span>
        <div className="grow" />
        <div className="flex items-center gap-1">
          {!filtering && groupedLayers.some((group) => group.length > 1) && (
            <Button
              type="button"
              variant="subtle"
              size="xs"
              id="skip-target-layer-list"
              data-wd-key="skip-target-layer-list"
              onClick={toggleLayers}
            >
              {areAllGroupsExpanded ? t("Collapse") : t("Expand")}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost-primary"
            size="xs"
            onClick={() => toggleModal("add")}
            data-wd-key="layer-list:add-layer"
          >
            <IconPlus stroke={2} />
            {t("Add Layer")}
          </Button>
        </div>
      </header>
      <div className="shrink-0 border-b border-border bg-card px-3 pb-2">
        <InputGroup controlSize="sm">
          <InputGroupAddon>
            <IconSearch size={14} stroke={1.75} aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            value={filter.text}
            onChange={(event) => setFilter({ text: event.target.value })}
            placeholder={t("Search layers")}
            aria-label={t("Search layers")}
          />
          {filter.text && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label={t("Clear search")} onClick={() => setFilter({ text: "" })}>
                <IconX />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        {layerTypes.length > 1 && (
          <div
            role="group"
            aria-label={t("Filter by layer type")}
            className="mt-2 flex flex-wrap items-center gap-0.5 xl:gap-1"
          >
            <Button
              type="button"
              size="xs"
              variant={activeType === null ? "secondary" : "ghost"}
              aria-pressed={activeType === null}
              onClick={() => setTypeFilter(null)}
            >
              {t("All")}
            </Button>
            {layerTypes.map((type) => (
              <Button
                key={type}
                type="button"
                size="icon-xs"
                variant={activeType === type ? "secondary" : "ghost"}
                aria-pressed={activeType === type}
                aria-label={t(layerTypeLabelKey(type))}
                title={t(layerTypeLabelKey(type))}
                onClick={() => setTypeFilter(activeType === type ? null : type)}
              >
                <IconLayer type={type} />
              </Button>
            ))}
          </div>
        )}
      </div>
      <nav aria-label={t("Layers list")} ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto">
        <ul className="m-0 flex flex-col gap-px p-0 pt-2 pb-6">{listItems}</ul>
        {filtering && listItems.length === 0 && (
          <div className="flex flex-col items-center gap-2 p-4 text-center">
            <p>{t("No layers match the current filter")}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFilter({ text: "" })
                setTypeFilter(null)
              }}
            >
              {t("Clear filters")}
            </Button>
          </div>
        )}
      </nav>
      {styleColors && styleColors.length > 0 && (
        <div className="shrink-0 border-t border-border px-3 py-3" role="group" aria-label={t("Filter layers by color")}>
          <div className="mb-2 flex items-center gap-2 text-body-sm font-medium text-muted-foreground">
            {t("Filter layers by color")}
          </div>
          <div className="grid grid-cols-8 gap-1">
            {styleColors.map((color) => {
              const selected = filter.color === true && needle === color.toLowerCase()
              return (
                <button
                  key={color}
                  type="button"
                  className="grid h-6 min-w-0 cursor-pointer place-items-center rounded-sm outline-ring hover:bg-muted focus-visible:outline-2"
                  title={t("Layers using {{color}}", { color })}
                  aria-label={t("Layers using {{color}}", { color })}
                  aria-pressed={selected}
                  onClick={() => {
                    setTypeFilter(null)
                    setFilter(selected ? { text: "" } : { text: color, color: true })
                  }}
                >
                  <span
                    className={selected
                      ? "size-4 rounded-sm border border-foreground/15 bg-(--swatch-color) ring-1 ring-ring ring-offset-1 ring-offset-card"
                      : "size-4 rounded-sm border border-foreground/15 bg-(--swatch-color)"}
                    style={{ "--swatch-color": color } as React.CSSProperties}
                  />
                </button>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

const LayerListContainer = withTranslation()(React.memo(LayerListContainerInternal))

type LayerListProps = LayerListContainerProps & {
  onMoveLayer: OnMoveLayerCallback
}

const LayerList: React.FC<LayerListProps> = React.memo((props) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const handleDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over) return

      const oldIndex = props.layers.findIndex((layer) => layer.id === active.id)
      const newIndex = props.layers.findIndex((layer) => layer.id === over.id)

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        props.onMoveLayer({ oldIndex, newIndex })
      }
    },
    [props.layers, props.onMoveLayer],
  )

  const layerIds = React.useMemo(() => props.layers.map((layer) => layer.id), [props.layers])

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={layerIds} strategy={verticalListSortingStrategy}>
        <LayerListContainer {...props} />
      </SortableContext>
    </DndContext>
  )
})

export default LayerList
