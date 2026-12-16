import { useState } from "react"
import { IconPlus, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Switch } from "../ui/components/switch"
import InputSelect from "./InputSelect"

const defaults = { String: "", Number: 0, Boolean: false, Array: [], Object: {}, Null: null }
type Node = { type: keyof typeof defaults; text: string; children: { key: string; node: Node }[] }

function read(value: unknown): Node {
  const type = value === null ? "Null" : Array.isArray(value) ? "Array" :
    typeof value === "object" ? "Object" : typeof value === "number" ? "Number" :
      typeof value === "boolean" ? "Boolean" : "String"
  const children = type === "Array" || type === "Object"
    ? Object.entries(value as object).map(([key, child]) => ({ key, node: read(child) })) : []
  return { type, text: String(type === "Object" || type === "Array" ? "" : value ?? ""), children }
}

function serialize({ type, text, children }: Node): unknown {
  switch (type) {
    case "String": return text
    case "Number": return Number(text)
    case "Boolean": return text === "true"
    case "Null": return null
    case "Array": return children.map(child => serialize(child.node))
    case "Object": return Object.fromEntries(children.map(child => [child.key, serialize(child.node)]))
    default: throw new Error(`Unsupported variable type: ${type satisfies never}`)
  }
}

function errorFor({ type, text, children }: Node): string {
  if (type === "Number" && (!text.trim() || !Number.isFinite(Number(text)))) return "Enter a valid number."
  if (type === "Object" && new Set(children.map(child => child.key)).size !== children.length) return "Duplicate property name."
  for (const child of children) {
    const error = errorFor(child.node)
    if (error) return error
  }
  return ""
}

function ValueRow({ node, change }: { node: Node; change(next: Node): void }) {
  const { t } = useTranslation()
  const { type, text, children } = node
  const collection = type === "Array" || type === "Object"
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-28">
          <InputSelect aria-label={t("Value type")} value={type}
            options={Object.keys(defaults).map(key => [key, t(key)] as [string, string])}
            onChange={key => { if (type !== key) change(read(defaults[key as keyof typeof defaults])) }} />
        </div>
        {type === "Boolean" ? (
          <label className="flex items-center gap-2 text-body-sm">
            <Switch aria-label={t("Value")} checked={text === "true"} onCheckedChange={checked => change({ ...node, text: String(checked) })} />
            {text}
          </label>
        ) : collection ? (
          <Button variant="outline" size="sm" onClick={() => {
            let index = children.length + 1
            while (children.some(c => c.key === "key" + index)) index++
            change({ ...node, children: [...children, { key: "key" + index, node: read("") }] })
          }}><IconPlus size={14} />{type === "Array" ? t("Add item") : t("Add property")}</Button>
        ) : type === "Null" ? <code>null</code> : (
          <Input className="min-w-24 flex-1" controlSize="sm" aria-label={t("Value")}
            type={type === "Number" ? "number" : "text"} step="any" value={text}
            onChange={e => change({ ...node, text: e.target.value })} />
        )}
      </div>
      {children.map((child, i) => {
        const update = (next: typeof child) => change({ ...node, children: children.map((c, k) => k === i ? next : c) })
        return <div key={i} className="flex flex-wrap items-start gap-2 border-s-2 border-border ps-2">
          {type === "Object" ? <Input className="w-28" controlSize="sm" aria-label={t("Key")} value={child.key}
            onChange={e => update({ ...child, key: e.target.value })} /> :
            <span className="w-6 text-center text-body-sm leading-7 text-muted-foreground">{i + 1}</span>}
          <ValueRow node={child.node} change={next => update({ ...child, node: next })} />
          <Button variant="ghost" size="icon-sm" aria-label={t("Remove")} onClick={() => change({ ...node, children: children.filter((_, k) => i !== k) })}>
            <IconTrash size={14} />
          </Button>
        </div>
      })}
    </div>
  )
}

export function VariableValueEditor({ value, onChange }: {
  value: unknown
  onChange(value: unknown, error: string): void
}) {
  const { t } = useTranslation()
  const [root, setRoot] = useState(() => read(value))
  return <ValueRow node={root} change={next => {
    setRoot(next)
    const error = errorFor(next)
    onChange(serialize(next), error ? t(error) : "")
  }} />
}
