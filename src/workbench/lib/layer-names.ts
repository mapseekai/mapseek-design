import type { LayerSpecification } from "maplibre-gl"
import i18n from "../i18n"

/**
 * 常见矢量瓦片图层 id 片段（OpenMapTiles / Mapbox Streets 等）的可读名称键。
 * 仅用于在图层树中给出可读名称，样式 id 本身保持不变。
 */
const TOKENS: Record<string, string> = {
  background: "Background",
  water: "Water",
  waterway: "Waterway",
  ocean: "Ocean",
  lake: "Lake",
  river: "River",
  landuse: "Land use",
  landcover: "Land cover",
  park: "Park",
  building: "Building",
  buildings: "Building",
  road: "Road",
  roads: "Road",
  transportation: "Traffic",
  highway: "Highway",
  motorway: "Motorway",
  trunk: "Trunk road",
  primary: "Primary road",
  secondary: "Secondary road",
  tertiary: "Tertiary road",
  minor: "Minor road",
  street: "Street",
  path: "Path",
  service: "Service road",
  track: "Track",
  rail: "Railway",
  railway: "Railway",
  bridge: "Bridge",
  tunnel: "Tunnel",
  ferry: "Ferry",
  aeroway: "Aeroway",
  aerodrome: "Airport",
  runway: "Runway",
  taxiway: "Taxiway",
  boundary: "Admin boundary",
  admin: "Admin area",
  country: "Country",
  state: "State / Province",
  city: "City",
  town: "Town",
  village: "Village",
  place: "Place name",
  poi: "POI",
  housenumber: "House number",
  mountain: "Mountain",
  peak: "Peak",
  residential: "Residential",
  commercial: "Commercial",
  industrial: "Industrial",
  retail: "Retail",
  cemetery: "Cemetery",
  hospital: "Hospital",
  school: "School",
  university: "University",
  stadium: "Stadium",
  pitch: "Sports pitch",
  wood: "Woodland",
  forest: "Forest",
  grass: "Grass",
  farmland: "Farmland",
  wetland: "Wetland",
  sand: "Sand",
  ice: "Ice",
  glacier: "Glacier",
  hillshade: "Hillshade",
  contour: "Contour",
  label: "Label",
  labels: "Label",
  name: "Name",
  line: "Line",
  fill: "Area",
  outline: "Outline",
  casing: "Casing",
  shield: "Shield",
  icon: "Icon",
  symbol: "Symbol",
  point: "Point",
  area: "Area",
  major: "Major",
  other: "Other",
  shadow: "Shadow",
  pattern: "Texture",
  satellite: "Imagery",
  raster: "Raster",
  dem: "DEM",
}

function translate(id: string): string | null {
  const parts = id
    .toLowerCase()
    .split(/[_\-:.\s]+/)
    .filter(Boolean)
  if (parts.length === 0) return null
  const translated = parts.map((part) => (TOKENS[part] ? i18n.t(TOKENS[part]) : undefined))
  // 第一个片段必须能翻译，否则宁可不翻，避免出现半中半英的名字
  if (!translated[0]) return null
  const known = translated.filter((x): x is string => Boolean(x))
  return [...new Set(known)].join(" · ")
}

/** 图层的可读名称：优先 metadata 中的名称，其次按 id 片段翻译；无法得出时返回 null。 */
export function friendlyLayerName(layer: Pick<LayerSpecification, "id"> & { metadata?: unknown }) {
  const metadata = (layer.metadata ?? {}) as Record<string, unknown>
  for (const key of ["name", "mapseek:name", "title"]) {
    const value = metadata[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return translate(layer.id)
}

/** 图层分组前缀的可读名称。 */
export function friendlyGroupName(prefix: string) {
  return translate(prefix) ?? prefix
}

export function layerTypeLabelKey(type: string) {
  return type
    .split(/[-_\s]+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
}
