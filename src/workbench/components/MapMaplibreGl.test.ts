import { expect, test } from "vitest"
import mapSource from "./MapMaplibreGl.tsx?raw"
test("uses the shared Mapseek search control instead of the legacy geocoder", () => {
  expect(mapSource).toContain('import { MapSearchControl } from "./MapSearchControl"')
  expect(mapSource).toContain("<MapSearchControl")
  expect(mapSource).not.toContain("@maplibre/maplibre-gl-geocoder")
  expect(mapSource).not.toContain("maplibre-gl-geocoder.css")
})
test("uses shared map chrome instead of legacy MapLibre controls", () => {
  expect(mapSource).toContain('import { MapControls } from "../ui/blocks/map-controls/index"')
  expect(mapSource).toContain(
    'import { MapCoordinateStatus } from "../ui/blocks/map-coordinate-status/index"',
  )
  expect(mapSource).toContain('className="@container relative size-full"')
  expect(mapSource).toContain('className="absolute right-14 bottom-9 z-10 @sm:bottom-4"')
  expect(mapSource).toContain('className="absolute right-3 bottom-3 z-10"')
  expect(mapSource).not.toContain("useMapControl")
})
test("updates coordinate status from map cursor movement", () => {
  expect(mapSource).toContain("const [cursorView, setCursorView]")
  expect(mapSource).toContain('map.on("mousemove", handleMouseMove)')
  expect(mapSource).toContain('map.on("mouseout", handleMouseOut)')
  expect(mapSource).toContain('map.on("zoom", handleZoom)')
  expect(mapSource).toContain("const coordinateView = cursorView ?? mapView")
  expect(mapSource).toContain("zoom={coordinateView?.zoom ?? null}")
})
