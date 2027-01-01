import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import React from "react"
import { IconLoader2, IconSearch, IconX } from "@tabler/icons-react"
import type { Map } from "maplibre-gl"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../ui/components/input-group"
import { cn } from "../ui/lib/utils"

import { useStore } from "zustand"
import { useEditorUiApi } from "../lib/store/editor-ui-store"
import { configured, providers, searchHostPlaces, searchPlaces, type WorkbenchPlaceSearch, type SearchConfig, type Place } from "../lib/place-search"

type MapSearchControlProps = {
  map: Map | null
  placeholder: string
  className?: string
}

export function MapSearchControl({ service, ...props }: MapSearchControlProps & { service?: WorkbenchPlaceSearch }) {
  return service
    ? <SearchSession {...props} service={service} />
    : <LocalSearch {...props} />
}

function LocalSearch(props: MapSearchControlProps) {
  const config = useStore(useEditorUiApi().search)
  return <SearchSession {...props} config={config} />
}

type SearchProps = MapSearchControlProps & (
  | { service: WorkbenchPlaceSearch; config?: never }
  | { config: SearchConfig; service?: never }
)

function SearchSession(props: SearchProps) {
  const config = props.service ?? props.config
  const [previous, setPrevious] = React.useState(config)
  const [revision, setRevision] = React.useState(0)
  if (previous !== config) {
    setPrevious(config)
    setRevision(revision + 1)
  }
  return <PlaceSearch key={revision} {...props} />
}

function PlaceSearch({ map, placeholder, className, config, service }: SearchProps) {
  const missing = config && !configured(config)
  const { t } = useTranslation()
  const [searched, setSearched] = React.useState(false)
  const [inputText, setInputText] = React.useState("")
  const [expanded, setExpanded] = React.useState(false)
  const searchButton = React.useRef<HTMLButtonElement>(null)
  const restoreFocus = React.useRef(false)
  const searchInput = React.useRef<HTMLInputElement>(null)
  React.useLayoutEffect(() => {
    if (expanded) searchInput.current?.focus()
    else if (restoreFocus.current) {
      restoreFocus.current = false
      searchButton.current?.focus()
    }
  }, [expanded])
  const [results, setResults] = React.useState<Place[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const activeSearchRef = React.useRef<AbortController>(null)

  const cancelSearch = React.useCallback(() => {
    const active = activeSearchRef.current
    if (!active) return
    active.abort()
    activeSearchRef.current = null
  }, [])

  React.useEffect(() => cancelSearch, [cancelSearch])

  const reset = () => {
    cancelSearch()
    setSearched(false)
    setLoading(false)
    setError("")
    setResults([])
    setOpen(false)
  }

  const requestSearch = async () => {
    const searchQuery = inputText.trim()
    if (loading || searchQuery.length < 2) return
    reset()
    if (missing) {
      setError("Configure the search provider in Settings → Place search.")
      setOpen(true)
      return
    }
    const controller = new AbortController()
    activeSearchRef.current = controller
    setLoading(true)
    try {
      const nextResults = service
        ? await searchHostPlaces(service, searchQuery, controller.signal)
        : await searchPlaces(config, searchQuery, controller.signal)
      if (controller.signal.aborted) return
      setSearched(true)
      setResults(nextResults)
      setOpen(true)
    } catch (reason) {
      if (controller.signal.aborted) return
      setResults([])
      if (service) setError("Place search failed. Please retry.")
      else if (reason instanceof Error && reason.message === "Rate limited") setError("Wait a second before searching again.")
      else setError("Search failed. Check your connection, key and service permissions.")
      setOpen(true)
    } finally {
      if (!controller.signal.aborted) {
        activeSearchRef.current = null
        setLoading(false)
      }
    }
  }

  const clearSearch = () => {
    reset()
    setInputText("")
  }

  const selectResult = (feature: Place) => {
    if (!map) return

    const center = feature.center
    cancelSearch()
    setLoading(false)
    setInputText(feature.label)
    setOpen(false)

    const bbox = feature.bbox
    if (bbox) {
      const [west, south, east, north] = bbox
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 80, maxZoom: 16, duration: 800 },
      )
      return
    }

    if (center) {
      map.flyTo({ center, zoom: Math.max(map.getZoom(), 14), duration: 800 })
    }
  }

  const sourceLabel = service ? service.attribution : t(providers[config.provider])
  const showResults = open && (!!error || (searched && !loading))

  // 默认收起为图标按钮，避免常驻输入框遮挡地图注记
  if (!expanded && !inputText) {
    return (
      <div className={cn("absolute top-3 left-3 z-10", className)} data-wd-key="map:search-control">
        <span className="inline-flex rounded-md bg-card shadow-map-float">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={placeholder}
            title={placeholder}
            ref={searchButton}
            onClick={() => setExpanded(true)}
          >
            <IconSearch stroke={1.75} />
          </Button>
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn("w-map-search absolute top-3 left-3 z-10", className)}
      data-wd-key="map:search-control"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        event.preventDefault()
        event.stopPropagation()
        restoreFocus.current = true
        clearSearch()
        setExpanded(false)
      }}
      onBlur={(event) => {
        if (!inputText && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false)
          setOpen(false)
        }
      }}
    >
      <div className="rounded-md bg-card shadow-map-float">
        <InputGroup>
          <InputGroupAddon>
            <InputGroupButton aria-label={t("Search")} title={sourceLabel || placeholder} size="icon-xs"
              disabled={loading || inputText.trim().length < 2} onClick={requestSearch}>
              {loading ? (
                <IconLoader2 className="animate-spin" size={14} stroke={1.75} />
              ) : (
                <IconSearch size={14} stroke={1.75} />
              )}
            </InputGroupButton>
          </InputGroupAddon>
          <InputGroupInput
            value={inputText}
            onChange={(event) => {
              setInputText(event.target.value)
              if (event.target.value.trim() !== inputText.trim()) reset()
            }}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault()
                void requestSearch()
              }
            }}
            onFocus={() => {
              if (results.length > 0 || error || (searched && !loading)) setOpen(true)
            }}
            placeholder={placeholder}
            ref={searchInput}
            type="text"
            aria-label={placeholder}
            aria-expanded={showResults}
          />
          {inputText && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                variant="ghost"
                aria-label={t("Clear search")}
                size="icon-xs"
                onClick={clearSearch}
              >
                <IconX size={14} stroke={1.75} />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>
      </div>

      {showResults && (
        <div className="mt-1 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-(--elevation-popup)">
          {error ? (
            <div role="alert" className="flex flex-col gap-2 p-3">
              <p>{t(error)}</p>
              {!missing && <Button size="sm" variant="outline" onClick={requestSearch}>
                {t("Retry")}
              </Button>}
            </div>
          ) : (
            <ul className="max-h-64 overflow-auto p-1">
              {results.length === 0 && (
                <li aria-live="polite" className="p-3">
                  {t("No results found.")}
                </li>
              )}
              {results.map((feature, index) => (
                <li key={`${feature.label}-${index}`}>
                  <Button
                    type="button" variant="ghost" size="item"
                    className="w-full justify-start"
                    onClick={() => selectResult(feature)}
                  >
                    {feature.label}
                  </Button>
                </li>
              ))}
              {sourceLabel && <li className="px-2 py-1 text-body-sm text-muted-foreground">
                {config?.provider === "osm" ? <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
                  : config?.provider === "google" ? "Google Maps" : sourceLabel}
              </li>}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
