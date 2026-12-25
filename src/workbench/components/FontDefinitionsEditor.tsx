import { useState } from "react"
import { IconPlus, IconTrash, IconTypography } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { validateSpecValue } from "../../spec-validation"

type Face = { url: string; "unicode-range"?: string[] }
type Family = { name: string; shorthand: boolean; files: { url: string; ranges: string }[] }

function readFonts(value: unknown): Family[] {
  return Object.entries((value ?? {}) as Record<string, string | Face[]>).map(([name, entry]) => ({
    name,
    shorthand: typeof entry === "string",
    files: typeof entry === "string" ? [{ url: entry, ranges: "" }]
      : entry.map(face => ({ url: face.url, ranges: face["unicode-range"]?.join(", ") ?? "" })),
  }))
}

export function FontDefinitionsEditor({ value, onChange }: {
  value: unknown
  onChange(value: unknown, error: string): void
}) {
  const { t } = useTranslation()
  const [rows, setRows] = useState(() => readFonts(value))
  const emptyFile = { url: "", ranges: "" }
  function update(next: Family[]) {
    setRows(next)
    const names = next.map(row => row.name.trim())
    const fonts = Object.fromEntries(next.map(({ files, shorthand }, i) => [
      names[i],
      shorthand && files.length === 1 && !files[0].ranges.trim() ? files[0].url.trim()
        : files.map(({ url, ranges }) => ({
          url: url.trim(),
          ...(ranges.trim() ? { "unicode-range": ranges.trim().split(/[,，\s]+/).filter(Boolean) } : {}),
        })),
    ]))
    const error = names.includes("") || new Set(names).size !== names.length
      ? t("Font names must be nonempty and unique.")
      : next.some(row => !row.files.length || row.files.some(file => !file.url.trim()))
        ? t("Enter a URL for each font file.")
        : validateSpecValue(fonts, { type: "fontFaces" }, "font-faces")[0]
    onChange(fonts, error ?? "")
  }
  return (
    <div className="space-y-3">
      {!rows.length && <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
        <IconTypography size={28} stroke={1.5} />{t("No custom fonts")}
      </div>}
      {rows.map((row, i) => {
        const patch = (changes: Partial<Family>) => update(rows.map((r, index) => index === i ? { ...r, ...changes } : r))
        return (
          <div key={i} className="overflow-hidden rounded-lg border border-border">
            <div className="flex items-center gap-2 bg-muted/50 px-3 py-2">
              <IconTypography size={16} className="shrink-0 text-primary" />
              <Input controlSize="sm" aria-label={t("Font name")} placeholder={t("Font name")}
                value={row.name} onChange={e => patch({ name: e.target.value })} />
              <Button size="icon-sm" variant="ghost" aria-label={t("Remove font")} onClick={() => update(rows.filter((_, index) => i !== index))}>
                <IconTrash size={15} />
              </Button>
            </div>
            <div className="space-y-2 p-3">
              <div className="grid grid-cols-font-files items-center gap-2 text-body-sm text-muted-foreground">
                <span>{t("Font file URL")}</span><span>{t("Unicode ranges (optional)")}</span><span />
                {row.files.map((file, j) => {
                  const change = (changes: Partial<typeof file>) => patch({ files: row.files.map((f, k) => j === k ? { ...f, ...changes } : f) })
                  return <div key={j} className="col-span-full grid grid-cols-subgrid items-center text-foreground">
                    <Input controlSize="sm" aria-label={t("Font file URL")} placeholder="https://…/font.woff2" value={file.url}
                      onChange={e => change({ url: e.target.value })} />
                    <Input controlSize="sm" aria-label={t("Unicode ranges (optional)")} placeholder="U+0000-00FF" value={file.ranges}
                      onChange={e => change({ ranges: e.target.value })} />
                    <Button variant="ghost" size="icon-sm" aria-label={t("Remove file")} disabled={row.files.length < 2}
                      onClick={() => patch({ files: row.files.filter((_, k) => k !== j) })}><IconTrash size={14} /></Button>
                  </div>
                })}
              </div>
              <Button size="sm" variant="ghost-primary" onClick={() => patch({ files: [...row.files, emptyFile] })}>
                <IconPlus size={14} />{t("Add font file")}
              </Button>
            </div>
          </div>
        )
      })}
      <Button className="w-full" size="sm" variant="dashed"
        onClick={() => update([...rows, { name: "", shorthand: true, files: [emptyFile] }])}>
        <IconPlus size={14} />{t("Add font")}
      </Button>
    </div>
  )
}
