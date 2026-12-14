import type { StyleSpecification } from "maplibre-gl"
import { useTranslation } from "react-i18next"
import FieldUrl from "./FieldUrl"
import FieldString from "./FieldString"
import { Button } from "../ui/components/button"

export default function SpriteEditor({
  value,
  onChange,
}: {
  value: StyleSpecification["sprite"]
  onChange(value: StyleSpecification["sprite"]): void
}) {
  const { t } = useTranslation()
  if (!Array.isArray(value))
    return (
      <div className="flex flex-col gap-2">
        <FieldUrl
          wideMode
          label={t("Sprite URL")}
          value={value ?? ""}
          onChange={(url) => onChange(url || undefined)}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange(value ? [{ id: "default", url: value }] : [])}
        >
          {t("Use multiple sprites")}
        </Button>
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      {value.map((sprite, index) => (
        <div key={index} className="flex flex-col gap-2">
          <FieldString
            label={t("Sprite ID")}
            value={sprite.id}
            onChange={(id) =>
              onChange(value.map((entry, i) => (i === index ? { ...entry, id: id ?? "" } : entry)))
            }
          />
          <FieldUrl
            wideMode
            label={t("Sprite URL")}
            value={sprite.url}
            onChange={(url) =>
              onChange(
                value.map((entry, i) => (i === index ? { ...entry, url: url ?? "" } : entry)),
              )
            }
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
          >
            {t("Remove sprite")}
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          let id = "default"
          for (let i = 1; value.some((entry) => entry.id === id); i++) id = `sprite${i}`
          onChange([...value, { id, url: "" }])
        }}
      >
        {t("Add sprite")}
      </Button>
    </div>
  )
}
