import type { ImageSourceSpecification, SourceSpecification } from "maplibre-gl"
import { describe, expect, it } from "vitest"
import { getSourceEditorMode, type EditorMode } from "./source-editor-mode"

const coordinates: ImageSourceSpecification["coordinates"] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
const cases: { source: SourceSpecification; mode: EditorMode }[] = [
  { source: { type: "raster", tiles: ["tiles/{z}/{x}/{y}.png"] }, mode: "tile_raster" },
  { source: { type: "raster", url: "raster.json" }, mode: "tilejson_raster" },
  { source: { type: "raster-dem", tiles: ["dem/{z}/{x}/{y}.png"] }, mode: "tilexyz_raster-dem" },
  { source: { type: "raster-dem", url: "dem.json" }, mode: "tilejson_raster-dem" },
  { source: { type: "vector", tiles: ["tiles/{z}/{x}/{y}.pbf"] }, mode: "tile_vector" },
  { source: { type: "vector", url: "pmtiles://archive.pmtiles" }, mode: "pmtiles_vector" },
  { source: { type: "vector", url: "vector.json" }, mode: "tilejson_vector" },
  { source: { type: "geojson", data: "features.geojson" }, mode: "geojson_url" },
  {
    source: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    mode: "geojson_json",
  },
  { source: { type: "image", url: "image.png", coordinates }, mode: "image" },
  { source: { type: "video", urls: ["video.mp4"], coordinates }, mode: "video" },
]

describe("getSourceEditorMode", () => {
  it.each(cases)("selects $mode for $source", ({ source, mode }) => {
    expect(getSourceEditorMode(source)).toBe(mode)
  })

  it("gives explicit tiles precedence over a PMTiles URL, including an empty tiles array", () => {
    expect(
      getSourceEditorMode({ type: "vector", tiles: [], url: "pmtiles://archive.pmtiles" }),
    ).toBe("tile_vector")
  })

  it("leaves unsupported source types without an editor", () => {
    const source = {
      type: "canvas",
      canvas: "canvas",
      coordinates,
    } as unknown as SourceSpecification
    expect(getSourceEditorMode(source)).toBeNull()
  })
})
