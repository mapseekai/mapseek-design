import type { LayerSpecification } from "maplibre-gl"

/**
 * 常见矢量瓦片图层 id 片段（OpenMapTiles / Mapbox Streets 等）的中文名。
 * 仅用于在图层树中给出可读名称，样式 id 本身保持不变。
 */
const TOKENS: Record<string, string> = {
  background: "背景",
  water: "水体",
  waterway: "河流",
  ocean: "海洋",
  lake: "湖泊",
  river: "河流",
  landuse: "土地利用",
  landcover: "地表覆盖",
  park: "公园",
  building: "建筑",
  buildings: "建筑",
  road: "道路",
  roads: "道路",
  transportation: "交通",
  highway: "公路",
  motorway: "高速公路",
  trunk: "国道",
  primary: "主干道",
  secondary: "次干道",
  tertiary: "支路",
  minor: "小路",
  street: "街道",
  path: "步道",
  service: "服务道路",
  track: "小径",
  rail: "铁路",
  railway: "铁路",
  bridge: "桥梁",
  tunnel: "隧道",
  ferry: "轮渡",
  aeroway: "机场设施",
  aerodrome: "机场",
  runway: "跑道",
  taxiway: "滑行道",
  boundary: "行政边界",
  admin: "行政区",
  country: "国家",
  state: "省级",
  city: "城市",
  town: "城镇",
  village: "村庄",
  place: "地名",
  poi: "兴趣点",
  housenumber: "门牌号",
  mountain: "山",
  peak: "山峰",
  residential: "居住区",
  commercial: "商业区",
  industrial: "工业区",
  retail: "零售区",
  cemetery: "墓地",
  hospital: "医院",
  school: "学校",
  university: "大学",
  stadium: "体育场",
  pitch: "运动场",
  wood: "林地",
  forest: "森林",
  grass: "草地",
  farmland: "农田",
  wetland: "湿地",
  sand: "沙地",
  ice: "冰川",
  glacier: "冰川",
  hillshade: "山体阴影",
  contour: "等高线",
  label: "注记",
  labels: "注记",
  name: "名称",
  line: "线",
  fill: "面",
  outline: "轮廓",
  casing: "描边",
  shield: "路牌",
  icon: "图标",
  symbol: "符号",
  point: "点",
  area: "面",
  major: "主要",
  other: "其他",
  shadow: "阴影",
  pattern: "纹理",
  satellite: "影像",
  raster: "栅格",
  dem: "高程",
}

function translate(id: string): string | null {
  const parts = id
    .toLowerCase()
    .split(/[_\-:.\s]+/)
    .filter(Boolean)
  if (parts.length === 0) return null
  const translated = parts.map((part) => TOKENS[part])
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
