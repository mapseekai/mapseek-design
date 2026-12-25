import { IconCheck, IconPhoto } from "@tabler/icons-react"
import { useEffect, useRef } from "react"
import { cn } from "../ui/lib/utils"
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
      className={cn("sprite-preview shrink-0 rounded-sm object-contain", compact ? "size-5" : "size-6")} />
  ) : (
    <IconPhoto aria-hidden="true" size={compact ? 20 : 24} />
  )
}

export function SpriteTileContent({ name, source, preview, selected }: {
  name: string
  source?: string | null
  preview?: SpritePreview
  selected?: boolean
}) {
  const label = source && source !== "default" ? name.slice(source.length + 1) : name
  const separator = source ? -1 : label.indexOf(":")
  const localName = label.slice(separator + 1)
  // Keep numbered variants distinguishable even when their common prefix is clipped.
  const suffix = localName.match(/[-_]\d+$/)?.[0] ?? ""
  return (
    <span className="flex w-full min-w-0 flex-col items-center gap-1">
      <SpriteThumbnail preview={preview} />
      {selected && <IconCheck aria-hidden className="absolute end-1 top-1 size-3 text-primary" />}
      {separator > 0 ? (
        <span className="w-full text-center text-body-sm">
          <span className="block truncate text-muted-foreground">{label.slice(0, separator + 1)}</span>
          <span className="flex justify-center">
            <span className="truncate">{localName.slice(0, localName.length - suffix.length)}</span>
            {suffix && <span className="shrink-0 tabular-nums">{suffix}</span>}
          </span>
        </span>
      ) : (
        <span className="line-clamp-2 h-9 w-full text-center text-body-sm wrap-anywhere whitespace-normal">
          {label}
        </span>
      )}
    </span>
  )
}
