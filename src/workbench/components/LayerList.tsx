import React, { type JSX } from "react"
import { Button } from "../ui/components/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/components/input-group"
import { IconFolderPlus, IconPlus, IconSearch, IconX } from "@tabler/icons-react"
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"

import { LayerFolder, FolderName } from "./LayerFolder"
import { layerStack, moveInto, readFolders, serializeStack, toggleFolder, type Entry, type Folder } from "../lib/layer-folders"
import { isLayerHidden } from "../lib/layer-visibility"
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
  selectedLayerIndex: number
  metadata?: unknown
  onLayersChange(layers: LayerSpecification[], folders?: Folder[]): unknown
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
  metadata,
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

  const selectedItemRef = React.useRef<HTMLLIElement | null>(null)
  const scrollContainerRef = React.useRef<HTMLElement | null>(null)

  const toggleModal = (modalName: string) => {
    setModalOpen((prev) => ({ ...prev, [modalName]: !prev[modalName as keyof typeof prev] }))
  }

  const [editing, setEditing] = React.useState<string | null>(null)
  const folders = React.useMemo(() => readFolders(metadata), [metadata])
  const names = React.useMemo(() => folders.map(f => f.name), [folders])
  const stack = React.useMemo(() => layerStack(layers, folders), [layers, folders])
  const saveStack = (next: Entry[]) => {
    const result = serializeStack(next)
    onLayersChange(result.layers, result.folders)
  }

  // The style paints bottom to top. Display the top layer first, retaining style indices.
  const rows = React.useMemo(() => {
    let styleIndex = layers.length
    const result: { name?: string; position: number; indices: number[] }[] = []
    for (let position = stack.length - 1; position >= 0; position--) {
      const entry = stack[position]
      const indices = entry.layers.map(() => --styleIndex)
      const last = result.at(-1)
      // Retain prefix-based grouping for styles without explicit folders.
      if (!folders.length && last && layerPrefix(layers[last.indices[0]].id) === layerPrefix(layers[indices[0]].id)) {
        last.indices.push(...indices)
      } else result.push({ name: entry.name, position, indices })
    }
    return result
  }, [layers, folders, stack])
  const closeName = (name?: string) => {
    if (name && name !== editing) {
      const next = stack.slice()
      if (!editing) next.push({ name, layers: [] })
      else {
        const i = next.findIndex(e => e.name === editing)
        if (i < 0) return setEditing(null)
        next[i] = { ...next[i], name }
      }
      saveStack(next)
      setCollapsedGroups(prev => ({ ...prev, [name]: false }))
    }
    setEditing(null)
  }
  const toggleLayers = () => {
    const collapsed: Record<string, boolean> = {}
    for (const row of rows) collapsed[row.name ?? row.position] = areAllGroupsExpanded
    setCollapsedGroups(collapsed)
    setAreAllGroupsExpanded(!areAllGroupsExpanded)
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
  const visibleIds: string[] = []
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

  const fileLayer = React.useCallback((index: number, name?: string) => {
    const next = layerStack(layers, folders)
    moveInto(next, layers[index], name ? next.find(e => e.name === name) : undefined)
    const result = serializeStack(next)
    onLayersChange(result.layers, result.folders)
    if (name) setCollapsedGroups(prev => ({ ...prev, [name]: false }))
  }, [layers, folders, onLayersChange])

  const renderItem = (currentIdx: number, folder?: string) => {
    const layer = layers[currentIdx]
    visibleIds.push(layer.id)
    const hasError = errorLayerIndices.has(currentIdx)
    return (
      <LayerListItem
        hasError={hasError}
        key={`layer-${layer.id}-${currentIdx}`}
        id={`layers-list-${currentIdx}`}
        folders={names}
        folder={folder}
        indent={!!folder && !filtering}
        onFile={fileLayer}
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
  if (editing === "") listItems.push(<FolderName key="create" names={names} onClose={closeName} />)
  for (const { name, position, indices } of rows) {
    const entry = stack[position]
    const key = name ?? String(position)
    const collapsed = Object.hasOwn(collapsedGroups, key) ? collapsedGroups[key] : !name
    const toggle = () => setCollapsedGroups(prev => ({ ...prev, [key]: !collapsed }))
    if (!filtering && name) {
      const hidden = !!indices.length && entry.layers.every(l => isLayerHidden(l.layout?.visibility))
      listItems.push(editing === name
        ? <FolderName key={`edit-${name}`} name={name} names={names} onClose={closeName} />
        : <LayerFolder key={`folder-${name}`} name={name} count={indices.length} position={position}
            total={stack.length} collapsed={collapsed} hidden={hidden} onCollapse={toggle}
            onRename={() => setEditing(name)}
            onMove={direction => {
              const next = stack.slice()
              next.splice(position, 1)
              next.splice(position + direction, 0, entry)
              saveStack(next)
            }}
            onVisibility={() => {
              const next = stack.slice()
              next[position] = toggleFolder(entry)
              saveStack(next)
            }}
            onUngroup={() => {
              const next = stack.slice()
              const members = hidden && entry.restore ? toggleFolder(entry).layers : entry.layers
              next.splice(position, 1, ...members.map(layer => ({ layers: [layer] })))
              saveStack(next)
            }}
          />)
    } else if (!filtering && indices.length > 1) {
      const prefix = layerPrefix(layers[indices[0]].id)
      listItems.push(<LayerListGroup key={`prefix-${position}`} data-wd-key={`${prefix}-${position}`}
        aria-controls={indices.map(i => `layers-list-${i}`).join(" ")}
        title={friendlyGroupName(prefix)} count={indices.length} isActive={!collapsed} onActiveToggle={toggle} />)
    }
    for (const i of indices) {
      const layer = layers[i]
      if (filtering) {
        if (activeType && layer.type !== activeType) continue
        const source = "source" in layer ? layer.source : ""
        const sourceLayer = "source-layer" in layer ? layer["source-layer"] ?? "" : ""
        if (![name, layer.id, friendlyLayerName(layer), layer.type, t(layerTypeLabelKey(layer.type)),
          source, sourceLayer, friendlyGroupName(sourceLayer)].some(term => term?.toLowerCase().includes(needle))) continue
      } else if (collapsed && (name || (indices.length > 1 && i !== selectedLayerIndex))) continue
      listItems.push(renderItem(i, name))
    }
  }

  return (
    <aside
      className="flex h-full min-h-0 flex-col"
      data-wd-key="layer-list"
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
          {!filtering && !folders.length && rows.some(row => row.indices.length > 1) && (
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
          <Button type="button" variant="ghost-primary" size="icon-xs" title="新建分组" aria-label="新建分组"
            onClick={() => {
              setTypeFilter(null)
              setFilter("")
              setEditing("")
              if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
            }}>
            <IconFolderPlus />
          </Button>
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
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t("Search layers")}
            aria-label={t("Search layers")}
          />
          {filter && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton size="icon-xs" aria-label={t("Clear search")} onClick={() => setFilter("")}>
                <IconX />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
        {layerTypes.length > 1 && (
          <fieldset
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
          </fieldset>
        )}
      </div>
      <nav aria-label={t("Layers list")} ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto">
        <SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
          <ul className="m-0 flex flex-col gap-px p-0 pt-2 pb-6">{listItems}</ul>
        </SortableContext>
        {filtering && listItems.length === 0 && (
          <div className="flex flex-col items-center gap-2 p-4 text-center">
            <p>{t("No layers match the current filter")}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFilter("")
                setTypeFilter(null)
              }}
            >
              {t("Clear filters")}
            </Button>
          </div>
        )}
      </nav>
    </aside>
  )
}

const LayerListContainer = withTranslation()(React.memo(LayerListContainerInternal))

type LayerListProps = LayerListContainerProps & {
  onMoveLayer: OnMoveLayerCallback
}

const LayerList: React.FC<LayerListProps> = React.memo((props) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const { layers, metadata, onLayersChange, onMoveLayer } = props
  const handleDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over) return

      const oldIndex = layers.findIndex((layer) => layer.id === active.id)
      if (oldIndex !== -1 && typeof over.id === "number") {
        const stack = layerStack(layers, readFolders(metadata))
        const target = stack[-over.id - 1]
        if (!target?.name) return
        moveInto(stack, layers[oldIndex], target)
        const next = serializeStack(stack)
        onLayersChange(next.layers, next.folders)
        return
      }
      const newIndex = layers.findIndex((layer) => layer.id === over.id)

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        onMoveLayer({ oldIndex, newIndex })
      }
    },
    [layers, metadata, onMoveLayer, onLayersChange],
  )

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <LayerListContainer {...props} />
    </DndContext>
  )
})

export default LayerList
