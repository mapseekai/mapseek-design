import { useId, useMemo } from "react"
import { Input } from "../ui/components/input"
import { extractLayerFieldMetadata } from "../hooks/use-layer-field-metadata"
import SourceFilter from "./SourceFilter"
import { IconChevronDown, IconX, IconId, IconLayersIntersect, IconRoute, IconAdjustmentsHorizontal, IconDatabase } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import type { StyleFieldSpec } from "../../style-spec-types"
import { InputNumber, InputString } from "../ui/blocks/form-inputs"
import { Switch } from "../ui/components/switch"
import FieldDocLabel from "./FieldDocLabel"
import SpecObjectEditor from "./SpecObjectEditor"

function ClusterDiagram() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 54" className="hidden w-28 shrink-0 text-primary sm:block">
      {[0, 72].map((x) => (
        <g key={x} transform={`translate(${x},3)`}>
          <rect width="48" height="48" fill="currentColor" opacity=".09" />
          <path d="M0 20L48 32M16 0L6 48M39 0L28 48" stroke="var(--background)" strokeWidth="3" />
        </g>
      ))}
      {[[14,17],[25,12],[33,23],[19,27],[28,37],[10,35]].map(([x,y]) => (
        <circle key={x} cx={x} cy={y} r="3.4" fill="currentColor" stroke="var(--background)" />
      ))}
      <path d="M54 27H66M61 22L66 27L61 32" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="96" cy="27" r="17" fill="currentColor" opacity=".17" />
      <circle cx="96" cy="27" r="12" fill="currentColor" />
      <text x="96" y="31" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--primary-foreground)">6</text>
    </svg>
  )
}

type Props = {
  value: Record<string, unknown>
  onInvalid?(invalid: boolean): void
  schema: Record<string, StyleFieldSpec>
  onChange(value: Record<string, unknown>): void
}

export default function GeoJsonSettings({ value, schema, onChange, onInvalid }: Props) {
  const { t } = useTranslation()
  const fieldList = useId()
  const fields = useMemo(() => extractLayerFieldMetadata(undefined, { type: "geojson", data: value.data })
    .map(({ name }) => [name, name]), [value.data])
  function change(key: string, next: unknown) {
    const result = { ...value, [key]: next }
    if (next === undefined) delete result[key]
    onChange(result)
  }

  function number(key: string, label: string, fallback?: number) {
    const spec = schema[key]
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <FieldDocLabel label={label} fieldSpec={{ doc: spec.doc }} />
        <InputNumber
          aria-label={key}
          value={value[key] as number | undefined}
          default={fallback ?? (spec.default as number | undefined)}
          min={spec.minimum ?? (key === "clusterMinPoints" ? 2 : 0)}
          max={spec.maximum}
          onChange={(next) => change(key, next)}
        />
      </div>
    )
  }

  function toggle(key: string, label: string, hint: string, Icon: typeof IconId) {
    return (
      <div className="flex items-center gap-3 py-2">
        <Icon size={17} stroke={1.7} className="shrink-0 text-muted-foreground" />
        <div className="flex-1">
          <span className="text-body-md">{label}</span>
          <p className="mt-0.5 text-body-sm text-muted-foreground">{hint}</p>
        </div>
        <Switch aria-label={label} checked={value[key] === true} onCheckedChange={(next) => change(key, next)} />
      </div>
    )
  }

  function complex(key: string, label: string, Icon: typeof IconId) {
    return (
      <details className="group min-w-0 border border-border">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-body-md hover:bg-muted/50 group-open:bg-muted/50">
          <Icon size={16} stroke={1.7} className="text-muted-foreground" />
          {label}
          <span className="ms-auto text-body-sm text-muted-foreground">
            {value[key] === undefined ? t("Not configured") : t("Configured")}
          </span>
          <IconChevronDown size={14} className="group-open:rotate-180" />
        </summary>
        <div className="border-t border-border p-3">
          <SpecObjectEditor
            value={value}
            spec={{ type: schema.type, [key]: schema[key] }}
            exclude={["type"]}
            onChange={onChange}
          />
          {value[key] !== undefined && (
            <button type="button" className="mt-2 text-body-sm text-primary hover:underline" onClick={() => change(key, undefined)}>
              {t("Reset")}
            </button>
          )}
        </div>
      </details>
    )
  }

  const heading = "mb-3 flex items-center gap-2 text-body-md font-semibold"
  return (
    <div className="flex flex-col gap-4">
      <section className="border border-border">
        <div className="flex items-center gap-4 bg-primary/5 px-4 py-3">
          <ClusterDiagram />
          <div className="flex-1">
            <h3 className="text-body-md font-semibold">{t("Point clustering")}</h3>
            <p className="mt-1 text-body-sm leading-5 text-muted-foreground">
              {t("Cluster nearby points. This affects all layers using this source.")}
            </p>
          </div>
          <Switch aria-label={t("Point clustering")} checked={value.cluster === true} onCheckedChange={(next) => change("cluster", next)} />
        </div>
        {value.cluster === true && (
          <div className="space-y-3 border-t border-border p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {number("clusterRadius", t("Cluster radius"))}
              {number("clusterMaxZoom", t("Maximum cluster zoom"), Math.max(0, Number(value.maxzoom ?? schema.maxzoom.default) - 1))}
              {number("clusterMinPoints", t("Minimum cluster points"), 2)}
            </div>
            {complex("clusterProperties", t("Cluster properties"), IconLayersIntersect)}
          </div>
        )}
      </section>
      <section>
        <h3 className={heading}><IconAdjustmentsHorizontal size={17} className="text-primary" />{t("Rendering and performance")}</h3>
        <div className="mb-1 grid gap-3 sm:grid-cols-3">
          {number("maxzoom", t("Maximum zoom"))}
          {number("buffer", t("Tile buffer"))}
          {number("tolerance", t("Simplification tolerance"))}
        </div>
        {toggle("lineMetrics", t("Line distance metrics"), t("Enable distance calculations for line gradients."), IconRoute)}
      </section>
      <section className="border-t border-border pt-4">
        <h3 className={heading}><IconDatabase size={17} className="text-primary" />{t("Feature settings")}</h3>
        {toggle("generateId", t("Generate feature IDs"), t("Use each feature’s position in the list as its ID, replacing existing IDs."), IconId)}
        <div className="mt-1 space-y-2">
          {value.promoteId !== undefined && typeof value.promoteId !== "string" ?
            complex("promoteId", t("Feature ID property"), IconId) : (
            <div className="flex items-center gap-3 pb-2">
              <IconId size={17} stroke={1.7} className="text-muted-foreground" />
              <label htmlFor={fieldList + "-input"} className="flex-1 text-body-md">{t("Feature ID property")}</label>
              <div className="flex w-1/2 items-center gap-1">
                <Input id={fieldList + "-input"} list={fieldList} value={value.promoteId ?? ""}
                  placeholder={t("Select or enter a field name")}
                  onChange={event => change("promoteId", event.target.value || undefined)} />
                <datalist id={fieldList}>
                  {fields.map(([name]) => <option key={name} value={name}>{name}</option>)}
                </datalist>
                {value.promoteId && <button type="button" aria-label={t("Reset")} className="p-1 text-muted-foreground hover:text-primary"
                  onClick={() => change("promoteId", undefined)}><IconX size={15} /></button>}
              </div>
            </div>
          )}
          <SourceFilter value={value.filter} fields={fields} onChange={next => change("filter", next)} onInvalid={onInvalid} />
        </div>
      </section>
      <div className="flex items-center gap-3 border-t border-border pt-4">
        <FieldDocLabel label={t("Attribution")} fieldSpec={{ doc: schema.attribution.doc }} />
        <div className="min-w-0 flex-1">
          <InputString aria-label="attribution" value={value.attribution as string | undefined} default={t("Optional")} onChange={(next) => change("attribution", next)} />
        </div>
      </div>
    </div>
  )
}
