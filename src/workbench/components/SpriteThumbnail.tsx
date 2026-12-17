import { IconPhoto } from "@tabler/icons-react"
import { useEffect, useRef } from "react"
import type { SpritePreview } from "../lib/metadata"

export default function SpriteThumbnail({ preview, compact = false }: { preview?: SpritePreview; compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !preview) return
    const { image, x, y, width, height } = preview
    const atlas = new Image()
    let context: CanvasRenderingContext2D | null = null
    atlas.onload = () => {
      context = canvas.getContext("2d")
      if (!context) return
      // Crop at 1:1 before CSS scaling so adjacent sprites never enter the sampling area.
      context.drawImage(atlas, x, y, width, height, 0, 0, width, height)
    }
    atlas.src = image
    return () => {
      atlas.onload = null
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
