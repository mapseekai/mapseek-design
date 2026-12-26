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

type NominatimFeature = {
  bbox?: [number | string, number | string, number | string, number | string]
  center?: [number, number]
  geometry?: {
    coordinates?: unknown
    type?: string
  }
  place_name?: string
  properties?: {
    display_name?: string
  }
  text?: string
}

type NominatimResponse = {
  features?: NominatimFeature[]
}

type MapSearchControlProps = {
  map: Map | null
  placeholder: string
  className?: string
}

function getFeatureLabel(feature: NominatimFeature) {
  return feature.place_name ?? feature.properties?.display_name ?? feature.text ?? "Unnamed result"
}

function getFeatureBbox(feature: NominatimFeature): [number, number, number, number] | null {
  if (!feature.bbox) return null

  const bbox = feature.bbox.map(Number)
  if (bbox.some((value) => Number.isNaN(value))) return null

  return bbox as [number, number, number, number]
}

function getFeatureCenter(feature: NominatimFeature): [number, number] | null {
  if (feature.center) return feature.center
  const coordinates = feature.geometry?.coordinates

  if (
    Array.isArray(coordinates) &&
    typeof coordinates[0] === "number" &&
    typeof coordinates[1] === "number"
  ) {
    return [coordinates[0], coordinates[1]]
  }

  const bbox = getFeatureBbox(feature)
  if (bbox) {
    const [west, south, east, north] = bbox
    return [west + (east - west) / 2, south + (north - south) / 2]
  }

  return null
}

function normalizeFeature(feature: NominatimFeature): NominatimFeature {
  const center = getFeatureCenter(feature)

  return {
    ...feature,
    center: center ?? undefined,
    place_name: getFeatureLabel(feature),
    text: getFeatureLabel(feature),
  }
}

async function searchPlaces(query: string, signal: AbortSignal) {
  const request = new URL("https://nominatim.openstreetmap.org/search")
  request.search = new URLSearchParams({
    q: query,
    format: "geojson",
    limit: "5",
  }).toString()

  const response = await fetch(request, { signal })
  if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`)
  const geojson = (await response.json()) as NominatimResponse

  return (geojson.features ?? []).map(normalizeFeature)
}

export function MapSearchControl({ map, placeholder, className }: MapSearchControlProps) {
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
  const [results, setResults] = React.useState<NominatimFeature[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  const currentQuery = React.useRef<string | null>(null)
  const activeSearchRef = React.useRef<{ controller: AbortController; timeout: number }>(null)

  const cancelSearch = React.useCallback(() => {
    const active = activeSearchRef.current
    if (!active) return
    window.clearTimeout(active.timeout)
    active.controller.abort()
    activeSearchRef.current = null
  }, [])

  React.useEffect(() => cancelSearch, [cancelSearch])

  const requestSearch = (text: string) => {
    const searchQuery = text.trim()
    if (currentQuery.current === searchQuery) return
    currentQuery.current = searchQuery
    cancelSearch()
    setSearched(false)
    setLoading(false)
    setError(false)

    setResults([])
    if (searchQuery.length < 2) return

    const controller = new AbortController()
    const timeout = window.setTimeout(async () => {
      setLoading(true)
      try {
        const nextResults = await searchPlaces(searchQuery, controller.signal)
        if (controller.signal.aborted) return
        setSearched(true)
        setResults(nextResults)
        setOpen(true)
      } catch (searchError) {
        if (controller.signal.aborted) return
        currentQuery.current = null
        console.error(`Failed to search places with error: ${searchError}`)
        setResults([])
        setError(true)
        setOpen(true)
      } finally {
        if (!controller.signal.aborted) {
          activeSearchRef.current = null
          setLoading(false)
        }
      }
    }, 300)
    activeSearchRef.current = { controller, timeout }
  }

  const clearSearch = () => {
    requestSearch("")
    setInputText("")
    setOpen(false)
  }

  const selectResult = (feature: NominatimFeature) => {
    if (!map) return

    const center = getFeatureCenter(feature)
    cancelSearch()
    setLoading(false)
    setInputText(getFeatureLabel(feature))
    setOpen(false)

    const bbox = getFeatureBbox(feature)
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

  const showResults = open && (results.length > 0 || error || (searched && !loading))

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
            {loading ? (
              <IconLoader2 className="animate-spin" size={14} stroke={1.75} />
            ) : (
              <IconSearch size={14} stroke={1.75} />
            )}
          </InputGroupAddon>
          <InputGroupInput
            value={inputText}
            onChange={(event) => {
              setInputText(event.target.value)
              requestSearch(event.target.value)
              setOpen(true)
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
              <p>{t("Search failed. Check your connection and retry.")}</p>
              <Button size="sm" variant="outline" onClick={() => requestSearch(inputText)}>
                {t("Retry")}
              </Button>
            </div>
          ) : (
            <ul className="max-h-64 overflow-auto p-1">
              {results.length === 0 && (
                <li aria-live="polite" className="p-3">
                  {t("No results found.")}
                </li>
              )}
              {results.map((feature, index) => (
                <li key={`${getFeatureLabel(feature)}-${index}`}>
                  <Button
                    type="button" variant="ghost" size="item"
                    className="w-full justify-start"
                    onClick={() => selectResult(feature)}
                  >
                    {getFeatureLabel(feature)}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
