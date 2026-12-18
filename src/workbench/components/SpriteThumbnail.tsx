import { IconPhoto } from "@tabler/icons-react"
import { useEffect, useRef } from "react"
import type { SpritePreview } from "../lib/metadata"

type Atlas = { image: HTMLImageElement; ready: boolean; users: number }
const atlases = new Map<string, Atlas>()

function acquireAtlas(src: string) {
  const cached = atlases.get(src)
  if (cached) {
    cached.users++
    return cached
  }
  const image = new Image()
  const atlas = { image, ready: false, users: 1 }
  image.onload = () => { atlas.ready = true }
  image.onerror = () => {
    if (atlases.get(src) === atlas) atlases.delete(src)
  }
  atlases.set(src, atlas)
  image.src = src
  return atlas
}

function releaseAtlas(src: string, atlas: Atlas) {
  if (--atlas.users) return
  // React cleans up old tiles before mounting replacements in the same commit.
  queueMicrotask(() => {
    if (atlas.users) return
    atlas.image.onload = atlas.image.onerror = null
    if (atlases.get(src) === atlas) atlases.delete(src)
  })
}

export default function SpriteThumbnail({ preview, compact = false }: { preview?: SpritePreview; compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !preview) return
    const { image, x, y, width, height } = preview
    const atlas = acquireAtlas(image)
    let context: CanvasRenderingContext2D | null = null
    const draw = () => {
      context = canvas.getContext("2d")
      if (!context) return
      // Crop at 1:1 before CSS scaling so adjacent sprites never enter the sampling area.
      context.drawImage(atlas.image, x, y, width, height, 0, 0, width, height)
    }
    if (atlas.ready) draw()
    else atlas.image.addEventListener("load", draw, { once: true })
    return () => {
      atlas.image.removeEventListener("load", draw)
      releaseAtlas(image, atlas)
      context?.clearRect(0, 0, width, height)
    }
  }, [preview])

  return preview ? (
    <canvas ref={ref} aria-hidden="true" width={preview.width} height={preview.height}
      className={compact ? "size-5 shrink-0 object-contain" : "size-6 shrink-0 object-contain"} />
  ) : (
    <IconPhoto aria-hidden="true" size={compact ? 20 : 24} />
  )
}
