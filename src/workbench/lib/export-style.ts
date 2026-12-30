import type { Map as MapLibreMap } from "maplibre-gl"

export function safeFileName(name: unknown) {
  return (typeof name === "string" && name ? name : "style").replace(/[^\p{L}\p{N}_-]/gu, "_")
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Read the canvas on the next rendered frame without requiring preserveDrawingBuffer. */
export function captureMap(map: MapLibreMap): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const onRemove = () => {
      map.off("render", onRender)
      reject(new Error("Map was removed"))
    }
    const onRender = () => {
      map.off("remove", onRemove)
      try {
        map.getCanvas().toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty"))))
      } catch (error) {
        reject(error)
      }
    }
    map.once("remove", onRemove)
    map.once("render", onRender)
    map.triggerRepaint()
  })
}

export async function exportMapPng(map: MapLibreMap, styleName: unknown) {
  const image = await captureMap(map)
  saveBlob(image, `${safeFileName(styleName)}.png`)
}
