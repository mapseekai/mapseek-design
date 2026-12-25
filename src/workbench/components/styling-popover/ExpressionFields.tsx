import { useMemo } from "react"
import { IconBraces } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { InputAutocomplete } from "../../ui/blocks/form-inputs/index"
import type { LayerFieldMetadata } from "../../hooks/use-layer-field-metadata"

type Reference = { path: number[]; name: string; variable?: string; priority?: number }

// Only follow expression arguments. Literal arrays and match labels are data, even
// when they look like ["get", "field"]. Never replace strings by global search.
function references(value: unknown) {
  const fields: Reference[] = []
  function visit(node: unknown, path: number[], variable?: string, priority?: number) {
    if (!Array.isArray(node) || node[0] === "literal") return
    const op = node[0]
    if ((op === "get" || op === "has") && node.length === 2 && typeof node[1] === "string") {
      fields.push({ path: [...path, 1], name: node[1], variable, priority })
      return
    }
    for (let i = 1; i < node.length; i++) {
      if (op === "match" && i % 2 === 0 && i < node.length - 1) continue
      const binding = op === "let" && i % 2 === 0 && typeof node[i - 1] === "string"
      visit(node[i], [...path, i], binding ? node[i - 1] : variable, op === "coalesce" ? i : undefined)
    }
  }
  visit(value, [])
  return fields
}

function replaceField(node: unknown, path: number[], name: string): unknown {
  if (!path.length) return name
  if (!Array.isArray(node)) return node
  const next = node.slice()
  next[path[0]] = replaceField(node[path[0]], path.slice(1), name)
  return next
}

export function ExpressionFields({ value, layerFields, onChange }: {
  value: unknown
  layerFields: LayerFieldMetadata[]
  onChange(next: unknown): void
}) {
  const { t } = useTranslation()
  const fields = useMemo(() => references(value), [value])
  const options = useMemo(() => layerFields.map(({ name }) => [name, name]), [layerFields])
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="rounded-md border border-primary/20 bg-selection-bg p-3">
        <div className="flex items-center gap-2 font-semibold text-primary">
          <IconBraces size={17} aria-hidden />
          {t("Custom expression")}
          {Array.isArray(value) && <code className="ms-auto text-body-sm">{String(value[0])}</code>}
        </div>
        <p className="mt-1 text-body-sm text-foreground">
          {fields.length ? t("Edit field references here. All other logic stays in JSON.")
            : t("This expression is preserved. Edit its logic in JSON.")}
        </p>
      </div>
      {fields.length > 0 && (
        <div className="flex flex-col gap-2">
          <strong className="text-body-sm">{t("Referenced fields")} · {fields.length}</strong>
          {fields.map(({ name, path, variable, priority }, index) => (
            <div key={path.join(".")} className="flex flex-col gap-1">
              {variable && variable !== fields[index - 1]?.variable && (
                <code className="truncate text-body-sm text-muted-foreground" title={variable}>{variable}</code>
              )}
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-body-sm text-muted-foreground">
                  {priority ? t("Priority") + " " + priority : "#" + (index + 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <InputAutocomplete
                    aria-label={t("Referenced fields") + " " + (index + 1)}
                    emptyText={t("No results found.")}
                    value={name}
                    options={options}
                    onChange={next => {
                      if (next && next !== name) onChange(replaceField(value, path, next))
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
