import type { StyleSpecification } from "maplibre-gl"
import ResourceDialog from "./ResourceDialog"

type Sprite = StyleSpecification["sprite"]

export function spriteEntries(value: Sprite) {
  return Array.isArray(value) ? value : value ? [{ id: "default", url: value }] : []
}

export default function SpriteEditor({
  value,
  onChange,
}: {
  value: Sprite
  onChange(value: Sprite): void
}) {
  const sprites = spriteEntries(value)
  if (!sprites.length) return null
  const ids = sprites.map(({ id }) => id)
  return (
    <div className="flex flex-col gap-2">
      {sprites.map((sprite, index) => (
        <ResourceDialog
          key={index}
          kind="sprite"
          initial={sprite}
          existingIds={ids}
          onSave={(url, id) => {
            if (!Array.isArray(value) && id === "default") onChange(url)
            else onChange(sprites.map((entry, i) => i === index ? { ...entry, id, url } : entry))
          }}
          onRemove={() => {
            const remaining = sprites.filter((_, i) => i !== index)
            onChange(remaining.length ? remaining : undefined)
          }}
        />
      ))}
    </div>
  )
}
