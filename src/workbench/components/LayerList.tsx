import React from "react"
import { LayerWindow, type LayerRow, type ListPosition } from "./LayerWindow"
import { Button } from "../ui/components/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/components/input-group"
import { Tag } from "../ui/components/tag"
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip"
import { IconFolder, IconGripVertical, IconFolderPlus, IconStackPlus, IconFold, IconArrowsVertical, IconSearch, IconX } from "@tabler/icons-react"
import { DragDropProvider, DragOverlay, PointerSensor } from "@dnd-kit/react"
import { AutoScroller, PointerActivationConstraints } from "@dnd-kit/dom"
import { useLayerDrag, type Drop } from "./use-layer-drag"

import { LayerFolder, FolderName } from "./LayerFolder"
import { dropBesideFolder, dropLayer, fileIntoFolder, layerStack, readFolders, serializeStack, toggleFolder, type Entry, type Folder } from "../lib/layer-folders"
import { isLayerHidden } from "../lib/layer-visibility"
import LayerListItem from "./LayerListItem"
import IconLayer from "./IconLayer"

import { lazyModal } from "./lazy-panel"

const ModalAdd = lazyModal(() => import("./modals/ModalAdd"))

import type { LayerSpecification, SourceSpecification } from "maplibre-gl"
import { friendlyGroupName, friendlyLayerName, layerTypeLabelKey } from "../lib/layer-names"
import { type WithTranslation, useTranslation, withTranslation } from "react-i18next"
import { type MappedError, type OnMoveLayerCallback } from "../lib/definitions"

type LayerListContainerProps = {
  onLayerFile(index: number, name?: string): void
  onMoveLayer: OnMoveLayerCallback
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

function LayerSearch({ onSearch }: { onSearch: (needle: string) => void }) {
  const { t } = useTranslation()
  const [filter, setFilter] = React.useState("")
  const change = (value: string) => {
    setFilter(value)
    React.startTransition(() => onSearch(value.trim().toLowerCase()))
  }
  return (
    <InputGroup controlSize="sm">
      <InputGroupAddon>
        <IconSearch size={14} stroke={1.75} aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        value={filter}
        onChange={(event) => change(event.target.value)}
        placeholder={t("Search layers")}
        aria-label={t("Search layers")}
      />
      {filter && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label={t("Clear search")} onClick={() => change("")}>
            <IconX />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

// List of collapsible layer editors
const LayerListContainerInternal: React.FC<LayerListContainerInternalProps> = ({
  layers,
  onLayerFile,
  onMoveLayer,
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
  const [needle, setNeedle] = React.useState("")
  const [searchReset, resetSearch] = React.useReducer(n => n + 1, 0)
  const clearSearch = () => {
    setNeedle("")
    resetSearch()
  }
  const [typeFilter, setTypeFilter] = React.useState<string | null>(null)
  const [modalOpen, setModalOpen] = React.useState({ add: false })

  const selectedItemRef = React.useRef<HTMLLIElement | null>(null)
  const scrollContainerRef = React.useRef<HTMLElement | null>(null)

  const toggleModal = (modalName: string) => {
    setModalOpen((prev) => ({ ...prev, [modalName]: !prev[modalName as keyof typeof prev] }))
  }

  const [editing, setEditing] = React.useState<string | null>(null)
  const folders = React.useMemo(() => readFolders(metadata, layers), [metadata, layers])
  // Paint edits replace layers and inferred folders, but not the menu choices.
  const [names, setNames] = React.useState(() => folders.map(f => f.name))
  if (names.length !== folders.length || folders.some((folder, i) => folder.name !== names[i])) {
    setNames(folders.map(f => f.name))
  }
  const stack = React.useMemo(() => layerStack(layers, folders), [layers, folders])
  const selectedId = layers[selectedLayerIndex]?.id
  const selectedFolder = folders.find(f => f.ids.includes(selectedId))?.name
  const [previous, setPrevious] = React.useState({ selectedId, selectedFolder })
  if (selectedFolder !== previous.selectedFolder || selectedId !== previous.selectedId) {
    setPrevious({ selectedId, selectedFolder })
    if (selectedFolder && collapsedGroups[selectedFolder] === true) {
      setCollapsedGroups({ ...collapsedGroups, [selectedFolder]: false })
    }
  }
  const saveStack = (next: Entry[], moved?: Entry) => {
    const result = serializeStack(next, layers, moved)
    onLayersChange(result.layers, result.folders)
  }

  // Layer selection always uses actual paint indices, including interleaved groups.
  const rows = React.useMemo(() => {
    const index = new Map(layers.map((layer, i) => [layer, i]))
    return stack.map(({ name, layers: members }, position) => ({
      name, position, indices: members.map(layer => index.get(layer)).filter(i => i !== undefined).reverse(),
    })).reverse()
  }, [layers, stack])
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
      setCollapsedGroups(prev => ({ ...prev, [name]: editing ? prev[editing] === true : false }))
    }
    setEditing(null)
  }
  const groupNames = rows.flatMap(row => row.name ?? [])
  const areAllGroupsExpanded = groupNames.every(name => collapsedGroups[name] !== true)
  const toggleLayers = () => {
    setCollapsedGroups(Object.fromEntries(groupNames.map(name => [name, areAllGroupsExpanded])))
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

  const listItems: LayerRow[] = []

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
    onLayerFile(index, name)
    if (name) setCollapsedGroups(prev => ({ ...prev, [name]: false }))
  }, [onLayerFile])

  const renderItem = (aria: ListPosition, currentIdx: number, position: number, folder?: string, grouped = false) => {
    const layer = layers[currentIdx]
    const hasError = errorLayerIndices.has(currentIdx)
    return (
      <LayerListItem
        {...aria}
        hasError={hasError}
        key={`layer-${layer.id}`}
        id={`layers-list-${currentIdx}`}
        onMoveLayer={onMoveLayer}
        isFirstLayer={currentIdx === 0}
        isLastLayer={currentIdx === layers.length - 1}
        folders={names}
        folder={folder}
        indent={grouped && !filtering}
        onFile={fileLayer}
        layerId={layer.id}
        paint={layer.paint}
        layerIndex={currentIdx}
        position={position}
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
  const searching = needle.length > 0
  const terms = React.useMemo(() => {
    if (!searching) return null
    return layers.map(layer => {
      const source = "source" in layer ? layer.source : ""
      const sourceLayer = "source-layer" in layer ? layer["source-layer"] ?? "" : ""
      return [layer.id, friendlyLayerName(layer), layer.type, t(layerTypeLabelKey(layer.type)),
        source, sourceLayer, friendlyGroupName(sourceLayer)].map(term => term?.toLowerCase() ?? "")
    })
  }, [layers, searching, t])
  if (editing === "") listItems.push({ id: 0, pinned: true, render: aria => <FolderName {...aria} key="create" names={names} onClose={closeName} /> })
  for (const { name, position, indices } of rows) {
    const entry = stack[position]
    const key = name ?? ""
    const collapsed = !!key && collapsedGroups[key] === true
    const toggle = () => setCollapsedGroups(prev => ({ ...prev, [key]: !collapsed }))
    if (!filtering && name) {
      const hidden = !!indices.length && entry.layers.every(l => isLayerHidden(l.layout?.visibility))
      listItems.push({
        id: -position - 1,
        pinned: editing === name,
        folder: { last: listItems.length + (collapsed ? 0 : indices.length), empty: !collapsed && !indices.length },
        render: aria => editing === name
        ? <FolderName {...aria} key={`edit-${name}`} name={name} names={names} onClose={closeName} />
        : <LayerFolder {...aria} key={`folder-${name}`} name={name} count={indices.length} position={position}
            total={stack.length} collapsed={collapsed} hidden={hidden} onCollapse={toggle}
            icon={entry.icon}
            onIcon={icon => {
              const next = stack.slice()
              next[position] = { ...entry, icon }
              saveStack(next)
            }}
            onRename={() => setEditing(name)}
            onMove={direction => {
              const next = stack.slice()
              next.splice(position, 1)
              next.splice(position + direction, 0, entry)
              saveStack(next, entry)
            }}
            onVisibility={() => {
              const next = stack.slice()
              next[position] = toggleFolder(entry)
              saveStack(next)
            }}
            onDelete={() => {
              // Remove in a single revision, preserving paint order across interleaved folders.
              const removed = new Set(entry.layers)
              const remaining = layers.filter(layer => !removed.has(layer))
              const next = stack.filter(item => item !== entry)
              onLayersChange(remaining, serializeStack(next).folders)
              setCollapsedGroups(prev => ({ ...prev, [name]: false }))
            }}
            onUngroup={() => {
              const next = stack.slice()
              const members = hidden && entry.restore ? toggleFolder(entry).layers : entry.layers
              next.splice(position, 1, ...members.map(layer => ({ layers: [layer] })))
              saveStack(next)
            }}
          />,
      })
    }
    const folderMatches = searching && name?.toLowerCase().includes(needle)
    for (const i of indices) {
      const layer = layers[i]
      if (filtering) {
        if (activeType && layer.type !== activeType) continue
        if (terms && !folderMatches && !terms[i].some(term => term.includes(needle))) continue
      } else if (collapsed) continue
      listItems.push({
        id: layer.id,
        pinned: i === selectedLayerIndex,
        render: aria => renderItem(aria, i, position, name, !!key),
      })
    }
  }

  return (
    <aside
      className="flex h-full min-h-0 flex-col"
      data-wd-key="layer-list"
      aria-label={t("Layers list")}
    >
      {modalOpen.add && (
        <ModalAdd
          layers={layers}
          sources={sources}
          isOpen={modalOpen.add}
          onOpenToggle={() => toggleModal("add")}
          onLayersChange={onLayersChange}
        />
      )}
      <header
        className="flex h-10 shrink-0 items-center justify-between bg-card px-3"
        data-wd-key="layer-list.header"
      >
        <span className="shrink-0 whitespace-nowrap text-body-md-strong leading-none text-card-foreground">{t("Layers")}</span>
        <Tag color="gray" size="sm" numeric className="ms-1.5">
          {filtering ? `${listItems.length} / ` : ""}{layers.length}
        </Tag>
        <div className="grow" />
        <div className="flex items-center gap-1">
          {!filtering && groupNames.length > 0 && (
            <Tooltip content={areAllGroupsExpanded ? t("Collapse") : t("Expand")}>
              <Button
                type="button"
                variant="subtle"
                size="icon-sm"
                aria-label={areAllGroupsExpanded ? t("Collapse") : t("Expand")}
                id="skip-target-layer-list"
                data-wd-key="skip-target-layer-list"
                onClick={toggleLayers}
              >
                {areAllGroupsExpanded ? <IconFold className="size-4" /> : <IconArrowsVertical className="size-4" />}
              </Button>
            </Tooltip>
          )}
          <Tooltip content={t("New group")}>
            <Button type="button" variant="ghost-primary" size="icon-sm" aria-label={t("New group")}
              onClick={() => {
                setTypeFilter(null)
                clearSearch()
                setEditing("")
                if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
              }}>
              <IconFolderPlus className="size-4" />
            </Button>
          </Tooltip>
          <Tooltip content={t("Add Layer")}>
            <Button
              type="button"
              variant="highlight"
              size="icon-sm"
              aria-label={t("Add Layer")}
              onClick={() => toggleModal("add")}
              data-wd-key="layer-list:add-layer"
            >
              <IconStackPlus className="size-4.5" stroke={1.9} aria-hidden />
            </Button>
          </Tooltip>
        </div>
      </header>
      <div className="shrink-0 border-b border-border bg-card px-3 pb-2">
        <LayerSearch key={searchReset} onSearch={setNeedle} />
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
            {layerTypes.map((type) => {
              const label = t(layerTypeLabelKey(type))
              const selected = activeType === type
              return (
                <Tooltip key={type}>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        size="icon-xs"
                        variant={selected ? "secondary" : "ghost"}
                        aria-pressed={selected}
                        aria-label={label}
                        onClick={() => setTypeFilter(selected ? null : type)}
                      >
                        <IconLayer type={type} />
                      </Button>
                    }
                  />
                  <TooltipContent>{label}</TooltipContent>
                </Tooltip>
              )
            })}
          </fieldset>
        )}
      </div>
      <nav aria-label={t("Layers list")} ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto">
        <LayerWindow rows={listItems} />
        {filtering && listItems.length === 0 && (
          <div className="flex flex-col items-center gap-2 p-4 text-center">
            <p>{t("No layers match the current filter")}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                clearSearch()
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

type LayerListProps = LayerListContainerProps

const sensors = [PointerSensor.configure({
  activationConstraints: [new PointerActivationConstraints.Distance({ value: 5 })],
})]
const scroll = AutoScroller.configure({ threshold: { x: 0, y: 0.1 }, acceleration: 12 })

const LayerList: React.FC<LayerListProps> = React.memo((props) => {
  const { layers, metadata, onLayersChange } = props
  const commit = ({ source, target, above, edge }: Drop) => {
    const folders = readFolders(metadata, layers)
    // Negative IDs represent folders, strings are layer IDs.
    if (typeof source === "number") {
      const stack = layerStack(layers, folders)
      const from = -source - 1
      const to = typeof target === "number" ? -target - 1
        : stack.findIndex(entry => entry.layers.some(layer => layer.id === target))
      if (!stack[to] || to === from || !stack[from]?.name) return
      const [folder] = stack.splice(from, 1)
      stack.splice(to, 0, folder)
      const next = serializeStack(stack, layers, folder)
      onLayersChange(next.layers, next.folders)
      return
    }
    const oldIndex = layers.findIndex(layer => layer.id === source)
    if (oldIndex < 0) return
    if (typeof target === "number") {
      const folder = layerStack(layers, folders)[-target - 1]
      if (!folder?.name) return
      const next = edge === "inside"
        ? fileIntoFolder(layers, folders, oldIndex, folder.name)
        : dropBesideFolder(layers, folders, oldIndex, -target - 1, above)
      if (next) onLayersChange(next.layers, next.folders)
      return
    }
    const next = dropLayer(layers, folders, oldIndex, layers.findIndex(layer => layer.id === target), above)
    if (next) onLayersChange(next.layers, next.folders)
  }
  const events = useLayerDrag(commit)
  return (
    <DragDropProvider sensors={sensors} plugins={defaults => [...defaults.filter(plugin => plugin !== AutoScroller), scroll]} {...events}>
      <LayerListContainer {...props} />
      <DragOverlay dropAnimation={null} className="pointer-events-none">
        {source => (
          <div className="flex h-8 w-max max-w-60 -translate-y-full items-center gap-2 rounded-md border border-primary/50 bg-popover px-2 text-body-sm text-primary shadow-map-float">
            {typeof source.id === "number" ? <IconFolder className="size-4 shrink-0" /> : <IconGripVertical className="size-4 shrink-0" />}
            <span className="truncate">{String(source.data.name ?? source.id)}</span>
            {typeof source.id === "number" && <span className="text-muted-foreground">{String(source.data.count)}</span>}
          </div>
        )}
      </DragOverlay>
    </DragDropProvider>
  )
})

export default LayerList
