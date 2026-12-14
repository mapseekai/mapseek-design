import { InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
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
  const mapping = value !== null && typeof value === "object" && !Array.isArray(value)
  if (name === "promoteId" && !mapping)
    return (
      <div className="flex flex-col gap-2">
        <InputString
          aria-label={t("ID property")}
          value={typeof value === "string" ? value : ""}
          onChange={(next) => onChange(next ?? "")}
        />
        <Button size="sm" variant="outline" onClick={() => onChange({})}>
          {t("Configure per source layer")}
        </Button>
      </div>
    )
  if (!mapping) return null
  const record = value as Record<string, unknown>
  const entries = Object.entries(record)
  const rename = (old: string, next: string | undefined) => {
    if (!next || (next !== old && Object.hasOwn(record, next))) {
      useEditorUiStore.getState().setInfos([t("Names must be non-empty and unique.")])
      return
    }
    onChange(Object.fromEntries(entries.map(([key, item]) => [key === old ? next : key, item])))
  }
  return (
    <div className="flex flex-col gap-3">
      {entries.map(([key, item]) => (
        <div key={key} className="flex flex-col gap-2 border-b border-border pb-2">
          <InputString
            aria-label={t(name === "promoteId" ? "Source Layer" : "Cluster property")}
            value={key}
            onChange={(next) => rename(key, next)}
          />
          {name === "promoteId" ? (
            <InputString
              aria-label={t("ID property")}
              value={typeof item === "string" ? item : ""}
              onChange={(next) => onChange({ ...record, [key]: next ?? "" })}
            />
          ) : Array.isArray(item) && item.length === 2 ? (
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
                    value={item[0]}
                    validateValue={(next) => validate({ ...record, [key]: [next, item[1]] })}
                    onChange={(next) => onChange({ ...record, [key]: [next, item[1]] })}
                  />
                )}
              </Block>
              <Block label={t("Map expression")} wideMode>
                <InputJson
                  lintType="json"
                  value={item[1]}
                  validateValue={(next) => validate({ ...record, [key]: [item[0], next] })}
                  onChange={(next) => onChange({ ...record, [key]: [item[0], next] })}
                />
              </Block>
            </>
          ) : (
            <InputJson
              lintType="json"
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
          let key = name === "promoteId" ? "layer" : "sum"
          while (Object.hasOwn(record, key)) key += "1"
          onChange({ ...record, [key]: name === "promoteId" ? "id" : ["+", 1] })
        }}
      >
        {t("Add property")}
      </Button>
      {name === "promoteId" && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange(Object.values(record)[0] ?? "id")}
        >
          {t("Use one ID property")}
        </Button>
      )}
    </div>
  )
}
