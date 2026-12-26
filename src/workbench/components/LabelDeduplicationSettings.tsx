import { useTranslation } from "react-i18next"
import type { LayerSpecification } from "maplibre-gl"
import { Switch } from "../ui/components/switch"
import InputSelect from "./InputSelect"
import { useLayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import { LABEL_DEDUP_KEY, labelDeduplication } from "../lib/label-deduplication"

export default function LabelDeduplicationSettings({
  layer,
  onChange,
}: {
  layer: LayerSpecification
  onChange(group: keyof LayerSpecification | null, property: string, value: unknown): void
}) {
  const { t } = useTranslation()
  const fields = useLayerFieldMetadata(layer).map(({ name }) => name)
  const config = labelDeduplication(layer)
  const update = (enabled: boolean, field: string | undefined) =>
    onChange(null, "metadata", {
      ...(typeof layer.metadata === "object" && layer.metadata !== null
        ? (layer.metadata as Record<string, unknown>)
        : undefined),
      [LABEL_DEDUP_KEY]: { enabled, field },
    })
  return (
    <section className="mb-2 flex flex-col gap-2 border-b border-border pb-2">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span>{t("Deduplicate polygon labels")}</span>
        <Switch
          aria-label={t("Deduplicate polygon labels")}
          checked={!!config}
          onCheckedChange={(enabled) => update(enabled, config?.field)}
        />
      </div>
      {config && (
        <>
          <InputSelect
            aria-label={t("Unique feature identifier")}
            value={config.field ?? ""}
            options={[
              ["", t("Feature ID")],
              ...[...new Set([...fields, ...(config.field ? [config.field] : [])])].map(
                (name): [string, string] => [name, name],
              ),
            ]}
            onChange={(field) => update(true, field || undefined)}
          />
          <p className="text-body-sm text-muted-foreground">
            {t(
              "One label per identifier in loaded tiles. Missing identifiers are skipped. Positions approximate the polygon interior and remain stable while loaded.",
            )}
          </p>
          <p className="text-body-sm text-muted-foreground">
            {t(
              "This setting applies in Muse; standard style exports require the same deduplication logic in the viewer.",
            )}
          </p>
        </>
      )}
    </section>
  )
}
