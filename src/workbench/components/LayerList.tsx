import React, { type JSX } from "react"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { IconSearch } from "@tabler/icons-react"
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
import ModalAdd from "./modals/ModalAdd"
import IconLayer from "./IconLayer"

import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { layerPrefix } from "../lib/layer"
import { friendlyGroupName, friendlyLayerName } from "../lib/layer-names"
import { type WithTranslation, withTranslation } from "react-i18next"
import { type MappedError, type OnMoveLayerCallback } from "../lib/definitions"

type LayerListContainerProps = {
  layers: LayerSpecification[]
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
  const [filter, setFilter] = React.useState("")
  const [typeFilter, setTypeFilter] = React.useState<string | null>(null)
  const [modalOpen, setModalOpen] = React.useState({ add: false })

  const selectedItemRef = React.useRef<any>(null)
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
    setCollapsedGroups((prev) => ({
      ...prev,
      [lookupKey]: !isCollapsed(groupPrefix, idx),
    }))
  }

  React.useEffect(() => {
    const selectedItemNode = selectedItemRef.current
    if (selectedItemNode && selectedItemNode.node) {
      const target = selectedItemNode.node
      const options = {
        root: scrollContainerRef.current,
        threshold: 1.0,
      }
      const observer = new IntersectionObserver((entries) => {
        observer.unobserve(target)
        if (entries.length > 0 && entries[0].intersectionRatio < 1) {
          target.scrollIntoView()
        }
      }, options)

      observer.observe(target)
    }
  }, [selectedLayerIndex])

  const listItems: JSX.Element[] = []
  let globalIdx = 0
  const needle = filter.trim().toLowerCase()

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
        className={hasError ? "text-destructive" : undefined}
        key={layer.key}
        id={layer.key}
        layerId={layer.id}
        layerName={friendlyLayerName(layer)}
        layerIndex={currentIdx}
        layerType={layer.type}
        visibility={(layer.layout as any)?.visibility}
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
  const activeType = typeFilter && layerTypes.includes(typeFilter as any) ? typeFilter : null
  const filtering = needle.length > 0 || activeType !== null
  if (filtering) {
    groupedLayers.flat().forEach((layer, index) => {
      const source = "source-layer" in layer ? String(layer["source-layer"] ?? "") : ""
      const haystack =
        `${layer.id} ${friendlyLayerName(layer) ?? ""} ${layer.type} ${source}`.toLowerCase()
      if (haystack.includes(needle) && (!activeType || layer.type === activeType))
        listItems.push(renderItem(layer, index))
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
          isActive={
            !isCollapsed(groupPrefix, firstIdxInGroup) || firstIdxInGroup === selectedLayerIndex
          }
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
      className="h-full overflow-y-auto overflow-x-hidden flex flex-col"
      data-wd-key="layer-list"
      role="complementary"
      aria-label={t("Layers list")}
      ref={scrollContainerRef}
    >
      <ModalAdd
        layers={layers}
        sources={sources}
        isOpen={modalOpen.add}
        onOpenToggle={() => toggleModal("add")}
        onLayersChange={onLayersChange}
      />
      <header
        className="sticky top-0 z-20 flex h-10 flex-none flex-row items-center justify-between border-b border-border bg-card px-3"
        data-wd-key="layer-list.header"
      >
        <span className="text-body-md-strong leading-none text-card-foreground">{t("Layers")}</span>
        <div className="grow" />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            id="skip-target-layer-list"
            data-wd-key="skip-target-layer-list"
            onClick={toggleLayers}
          >
            {areAllGroupsExpanded ? t("Collapse") : t("Expand")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => toggleModal("add")}
            data-wd-key="layer-list:add-layer"
          >
            {t("Add Layer")}
          </Button>
        </div>
      </header>
      <div className="sticky top-10 z-10 border-b border-border bg-card px-3 py-2">
        <div className="relative">
          <IconSearch
            size={14}
            stroke={1.75}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            controlSize="sm"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t("Search layers")}
            aria-label={t("Search layers")}
            adornment="start"
          />
        </div>
        {layerTypes.length > 1 && (
          <div
            role="group"
            aria-label={t("Filter by layer type")}
            className="mt-2 flex flex-wrap items-center gap-1"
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
                aria-label={type}
                title={type}
                onClick={() => setTypeFilter(activeType === type ? null : type)}
              >
                <IconLayer type={type} />
              </Button>
            ))}
          </div>
        )}
      </div>
      <div role="navigation" aria-label={t("Layers list")} className="flex min-h-0 flex-1 flex-col">
        <ul className="m-0 space-y-px overflow-x-hidden p-0 pt-2 pb-6">{listItems}</ul>
        {filtering && listItems.length === 0 && (
          <p className="p-6 text-center text-body-sm text-muted-foreground">
            {t("No layers match the current filter")}
          </p>
        )}
      </div>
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
