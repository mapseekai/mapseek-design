import { useTranslation } from "react-i18next"
import { Select } from "../ui/components/select"

type Props = {
  sources: { id: string }[]
  selected: string | null
  onSelect(id: string | null): void
}

export default function SpriteSourceSelect({ sources, selected, onSelect }: Props) {
  const { t } = useTranslation()
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-body-sm text-muted-foreground">{t("Icon source")}</span>
      <Select
        size="sm"
        className="min-w-0 flex-1"
        aria-label={t("Icon source")}
        disabled={!sources.length}
        value={selected === null ? "all" : "source:" + selected}
        onValueChange={key => onSelect(key === "all" ? null : key.slice("source:".length))}
      >
        <Select.Item value="all">{t("All")}</Select.Item>
        {sources.map(({ id }) => (
          <Select.Item key={id} value={"source:" + id}>
            {id === "default" ? t("Default") : id}
          </Select.Item>
        ))}
      </Select>
    </div>
  )
}
