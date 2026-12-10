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
import { IconButton } from "../ui/components/icon-button"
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
    polygon_geojson: "1",
    addressdetails: "1",
    limit: "5",
  }).toString()

  const response = await fetch(request, { signal })
  if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`)
  const geojson = (await response.json()) as NominatimResponse

  return (geojson.features ?? []).map(normalizeFeature)
}

export function MapSearchControl({ map, placeholder, className }: MapSearchControlProps) {
  const { t } = useTranslation()
  const [retry, setRetry] = React.useState(0)
  const [searched, setSearched] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [expanded, setExpanded] = React.useState(false)
  const [results, setResults] = React.useState<NominatimFeature[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(false)
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    setSearched(false)
    const trimmedQuery = query.trim()

    if (trimmedQuery.length < 2) {
      setResults([])
      setLoading(false)
      setError(false)
      return
    }

    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setLoading(true)
      setError(false)

      searchPlaces(trimmedQuery, controller.signal)
        .then((nextResults) => {
          if (controller.signal.aborted) return
          setSearched(true)
          setResults(nextResults)
          setOpen(true)
        })
        .catch((searchError: unknown) => {
          if ((searchError as DOMException).name === "AbortError") return
          console.error(`Failed to search places with error: ${searchError}`)
          setResults([])
          setError(true)
          setOpen(true)
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, 300)

    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [query, retry])

  const clearSearch = () => {
    setQuery("")
    setResults([])
    setError(false)
    setOpen(false)
  }

  const selectResult = (feature: NominatimFeature) => {
    if (!map) return

    const center = getFeatureCenter(feature)
    setQuery(getFeatureLabel(feature))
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
  if (!expanded && !query) {
    return (
      <div className={cn("absolute top-3 left-3 z-10", className)} data-wd-key="map:search-control">
        <span className="inline-flex rounded-md bg-card shadow-map-float">
          <IconButton
            size="md"
            aria-label={placeholder}
            title={placeholder}
            onClick={() => setExpanded(true)}
          >
            <IconSearch size={14} stroke={1.75} />
          </IconButton>
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn("absolute top-3 left-3 z-10 w-[min(280px,calc(100%-5rem))]", className)}
      data-wd-key="map:search-control"
      onBlur={(event) => {
        if (!query && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setExpanded(false)
          setOpen(false)
        }
      }}
    >
      <div className="bg-card">
        <InputGroup>
          <InputGroupAddon>
            {loading ? (
              <IconLoader2 className="animate-spin" size={14} stroke={1.75} />
            ) : (
              <IconSearch size={14} stroke={1.75} />
            )}
          </InputGroupAddon>
          <InputGroupInput
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
            }}
            onFocus={() => {
              if (results.length > 0 || error || (searched && !loading)) setOpen(true)
            }}
            placeholder={placeholder}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                clearSearch()
                setExpanded(false)
              }
            }}
            type="text"
            aria-label={placeholder}
            aria-expanded={showResults}
          />
          {query && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                variant="destructive"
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
        <div className="mt-1 border border-border bg-popover text-popover-foreground">
          {error ? (
            <div role="alert" className="flex flex-col gap-2 p-3">
              <p>{t("Search failed. Check your connection and retry.")}</p>
              <Button size="sm" variant="outline" onClick={() => setRetry((value) => value + 1)}>
                {t("Retry")}
              </Button>
            </div>
          ) : (
            <ul className="max-h-64 overflow-auto py-1">
              {results.length === 0 && (
                <li role="status" className="p-3">
                  {t("No results found.")}
                </li>
              )}
              {results.map((feature, index) => (
                <li key={`${t(getFeatureLabel(feature))}-${index}`}>
                  <button
                    type="button"
                    className="block w-full px-3 py-2 text-left text-body-md-medium leading-4 text-foreground transition-colors hover:bg-accent/50 focus:bg-muted focus:outline-none"
                    onClick={() => selectResult(feature)}
                  >
                    {t(getFeatureLabel(feature))}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
