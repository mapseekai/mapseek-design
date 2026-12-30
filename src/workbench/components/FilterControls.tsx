import { useTranslation } from "react-i18next"
import { describeFilter, filterGroup, groupLabels } from "../lib/filter-display"
import { Tooltip } from "../ui/components/tooltip"
import { Tabs, TabsList, TabsTrigger } from "../ui/components/tabs"

export function useFilterSummary(filter: unknown) {
  const { t } = useTranslation()
  const group = filterGroup(filter)
  const details = describeFilter(filter, t)
  const summary = group?.rules.length
    ? t(groupLabels.get(group.mode) ?? group.mode) + " · " + t("{{count}} conditions", { count: group.rules.length })
    : details
  return (
    <Tooltip className="min-w-0 max-w-full" content={<span className="max-h-64 overflow-auto whitespace-pre-line wrap-anywhere">{details}</span>}>
      <span className="truncate">{summary}</span>
    </Tooltip>
  )
}

/** Keeps the layer and source filter editors on the same view controls. */
export function FilterViewTabs({ invalid }: { invalid: boolean }) {
  const { t } = useTranslation()
  return (
    <TabsList aria-label={t("Editor view")}>
      <TabsTrigger
        value="visual"
        disabled={invalid}
        title={invalid ? t("Fix JSON errors before switching to Visual.") : undefined}
      >
        {t("Visual")}
      </TabsTrigger>
      <TabsTrigger value="json">JSON</TabsTrigger>
    </TabsList>
  )
}

export function FilterModeSwitch({ json, onChange, visualDisabled, jsonDisabled }: {
  json: boolean
  onChange(json: boolean): void
  jsonDisabled?: boolean
  visualDisabled: boolean
}) {
  const { t } = useTranslation()
  return (
    <Tabs
      value={json ? "json" : "visual"}
      onValueChange={(next) => {
        if (next === "json" || next === "visual") onChange(next === "json")
      }}
    >
      <TabsList aria-label={t("Editor view")}>
        <TabsTrigger
          value="visual"
          disabled={visualDisabled}
          title={visualDisabled ? t("Fix JSON errors before switching to Visual.") : undefined}
        >
          {t("Visual")}
        </TabsTrigger>
        <TabsTrigger value="json" disabled={jsonDisabled}>
          JSON
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
