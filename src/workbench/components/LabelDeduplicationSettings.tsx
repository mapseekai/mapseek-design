import { useTranslation } from "react-i18next"
import type { LayerSpecification } from "maplibre-gl"
import { Switch } from "../ui/components/switch"
import InputSelect from "./InputSelect"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { LABEL_DEDUP_KEY, labelDeduplication } from "../lib/label-deduplication"

export default function LabelDeduplicationSettings({
  layer,
  onChange,
}: {
  layer: LayerSpecification
  onChange(group: keyof LayerSpecification | null, property: string, value: any): void
}) {
  const { t } = useTranslation()
  const sourceId = "source" in layer ? layer.source : ""
  const sourceLayer = "source-layer" in layer ? layer["source-layer"] : ""
  const source = useEditorUiStore((state) => state.sources[sourceId])
  const properties = useEditorUiStore(
    (state) => state.vectorLayers[JSON.stringify([sourceId, sourceLayer])],
  )
  const fields = [
    ...new Set([...(source?.fields?.[sourceLayer ?? ""] ?? []), ...Object.keys(properties ?? {})]),
  ].sort()
  const config = labelDeduplication(layer)
  const update = (enabled: boolean, field = config?.field) =>
    onChange(null, "metadata", { ...(layer.metadata ?? {}), [LABEL_DEDUP_KEY]: { enabled, field } })
  return (
    <section className="mb-4 space-y-3 border-b border-border pb-4">
      <div className="flex items-center justify-between gap-2">
        <span>{t("Deduplicate polygon labels")}</span>
        <Switch
          aria-label={t("Deduplicate polygon labels")}
          checked={!!config}
          onCheckedChange={(enabled) => update(enabled)}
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
