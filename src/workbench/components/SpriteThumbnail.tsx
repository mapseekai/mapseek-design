import { IconPhoto } from "@tabler/icons-react"
import type { SpritePreview } from "../lib/metadata"

export default function SpriteThumbnail({ preview }: { preview?: SpritePreview }) {
  return preview ? (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox={`${preview.x} ${preview.y} ${preview.width} ${preview.height}`}
      className="shrink-0 overflow-hidden"
    >
      <image href={preview.image} />
    </svg>
  ) : (
    <IconPhoto aria-hidden="true" size={24} />
  )
}
