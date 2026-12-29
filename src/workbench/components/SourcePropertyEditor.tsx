import { useRef } from "react"
import { IconPlus, IconTrash } from "@tabler/icons-react"
import { InputEnum, InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { useTranslation } from "react-i18next"
import { useEditorUiApi } from "../lib/store/editor-ui-store"
import Block from "./Block"
import InputJson from "./InputJson"
import InputSelect from "./InputSelect"

/** Structured source maps, preserving arbitrary custom reduce/map expressions. */
export default function SourcePropertyEditor({
  name,
  value,
  onChange,
  validate,
}: {
  name: "promoteId" | "clusterProperties"
  value: unknown
  onChange(value: unknown): void
  validate(value: unknown): string[]
}) {
  const { t } = useTranslation()
  const uiStore = useEditorUiApi()
  const mapping = value !== null && typeof value === "object" && !Array.isArray(value)
  const single = useRef<string | undefined>(undefined)
  const perLayer = useRef<Record<string, unknown>>({})
  if (name === "promoteId") {
    const fields = mapping ? value as Record<string, unknown> : {}
    const rows = Object.entries(fields)
    const grid = "grid grid-cols-property-row items-center gap-2"
    return (
      <div className="flex flex-col gap-2">
        <InputEnum aria-label={t("Feature ID property")} value={mapping ? "layers" : "single"}
          options={[["single", t("Use one ID property")], ["layers", t("Configure per source layer")]]}
          onChange={mode => {
            if (mode === "single" && mapping) {
              perLayer.current = fields
              onChange(single.current ?? rows[0]?.[1] ?? "id")
            } else if (mode === "layers" && !mapping) {
              single.current = typeof value === "string" ? value : undefined
              onChange(perLayer.current)
            }
          }} />
        {!mapping ? (
          <InputString aria-label={t("ID property")} default="id"
            value={typeof value === "string" ? value : ""}
            onChange={next => onChange(next ?? "")} />
        ) : (
          <>
            {!!rows.length && <div className={grid + " text-body-sm text-muted-foreground"}>
              <span>{t("Source Layer")}</span><span>{t("ID property")}</span>
            </div>}
            {rows.map(([key, item]) => (
              <div key={key} className={grid}>
                <InputString aria-label={t("Source Layer")} value={key} onChange={next => {
                  if (!next?.trim() || (key !== next && Object.hasOwn(fields, next))) {
                    uiStore.getState().setInfos([t("Names must be non-empty and unique.")])
                    return
                  }
                  onChange(Object.fromEntries(rows.map(([k, v]) => [key === k ? next : k, v])))
                }} />
                <InputString aria-label={t("ID property")} value={typeof item === "string" ? item : ""}
                  onChange={next => onChange({ ...fields, [key]: next ?? "" })} />
                <Button variant="ghost" size="icon-sm" aria-label={t("Remove property")} title={t("Remove property")}
                  onClick={() => onChange(Object.fromEntries(rows.filter(([k]) => k !== key)))}>
                  <IconTrash className="size-4" />
                </Button>
              </div>
            ))}
            <Button size="sm" variant="outline" className="self-start" onClick={() => {
              let key = "layer"
              for (let i = 2; Object.hasOwn(fields, key); i++) key = "layer" + i
              onChange({ ...fields, [key]: single.current ?? "id" })
            }}><IconPlus className="size-4" />{t("Add mapping")}</Button>
          </>
        )}
      </div>
    )
  }
  if (!mapping) return null
  const record = value as Record<string, unknown>
  const entries = Object.entries(record)
  const rename = (old: string, next: string | undefined) => {
    if (!next || (next !== old && Object.hasOwn(record, next))) {
      uiStore.getState().setInfos([t("Names must be non-empty and unique.")])
      return
    }
    onChange(Object.fromEntries(entries.map(([key, item]) => [key === old ? next : key, item])))
  }
  return (
    <div className="flex flex-col gap-3">
      {entries.map(([key, item]) => (
        <div key={key} className="flex flex-col gap-2 border-b border-border pb-2">
          <InputString
            aria-label={t("Cluster property")}
            value={key}
            onChange={(next) => rename(key, next)}
          />
          {Array.isArray(item) && item.length === 2 ? (
            <>
              <Block label={t("Reduce operator")} wideMode>
                {typeof item[0] === "string" &&
                ["+", "*", "min", "max", "all", "any"].includes(item[0]) ? (
                  <div className="flex flex-col gap-2">
                    <InputSelect
                      aria-label={t("Reduce operator")}
                      value={item[0]}
                      options={["+", "*", "min", "max", "all", "any"]}
                      onChange={(next) => onChange({ ...record, [key]: [next, item[1]] })}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onChange({
                          ...record,
                          [key]: [[item[0], ["accumulated"], ["get", key]], item[1]],
                        })
                      }
                    >
                      {t("Custom reduce expression")}
                    </Button>
                  </div>
                ) : (
                  <InputJson
                    lintType="json"
                    bufferPath={["clusterProperties", key, "reduce"]}
                    value={item[0]}
                    validateValue={(next) => validate({ ...record, [key]: [next, item[1]] })}
                    onChange={(next) => onChange({ ...record, [key]: [next, item[1]] })}
                  />
                )}
              </Block>
              <Block label={t("Map expression")} wideMode>
                <InputJson
                  lintType="json"
                  bufferPath={["clusterProperties", key, "map"]}
                  value={item[1]}
                  validateValue={(next) => validate({ ...record, [key]: [item[0], next] })}
                  onChange={(next) => onChange({ ...record, [key]: [item[0], next] })}
                />
              </Block>
            </>
          ) : (
            <InputJson
              lintType="json"
              bufferPath={["clusterProperties", key, "value"]}
              value={item}
              validateValue={(next) => validate({ ...record, [key]: next })}
              onChange={(next) => onChange({ ...record, [key]: next })}
            />
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onChange(Object.fromEntries(entries.filter(([entry]) => entry !== key)))}
          >
            {t("Remove property")}
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          let key = "sum"
          while (Object.hasOwn(record, key)) key += "1"
          onChange({ ...record, [key]: ["+", 1] })
        }}
      >
        {t("Add property")}
      </Button>
    </div>
  )
}
