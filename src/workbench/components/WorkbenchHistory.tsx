import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec"
import type { StyleSpecificationWithId } from "../lib/definitions"
import { readEditStyle, type EditRevision, type WorkbenchEdit } from "../lib/workbench-edits"
import { type RecordClient, useStorageRefresh } from "../lib/workbench-storage"
import { Button } from "../ui/components/button"

type Props = {
  client: RecordClient<WorkbenchEdit>
  documentId: string
  currentId?: string
  preview?: StyleSpecificationWithId
  busy: boolean
  canRestore: boolean
  onPreview(style?: StyleSpecificationWithId): void
  onRestore(style: StyleSpecificationWithId, revision: EditRevision): Promise<void>
  onError(error: unknown): void
}

const labels = {
  open: "Opened", manual: "Manual edit", ai: "AI Cartography", undo: "Undo", redo: "Redo", restore: "Restore",
} as const

export function WorkbenchHistory({
  client, documentId, currentId, preview, busy, canRestore, onPreview, onRestore, onError,
}: Props) {
  const { t } = useTranslation()
  const refresh = useStorageRefresh()
  const [items, setItems] = useState<EditRevision[]>([])
  const [next, setNext] = useState<string>()
  const [page, setPage] = useState<{ anchor?: string; cursor: string }>()
  const cursor = page?.anchor === currentId ? page?.cursor : undefined
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<EditRevision>()
  useEffect(() => {
    let active = true
    void client.list({ group: "revisions", cursor, limit: 20 }).then(page => {
      if (!active) return
      const revisions = page.items.flatMap(({ value }) =>
        value.kind === "revision" && value.documentId === documentId ? [value] : [])
      setItems(previous => {
        const records = new Map((cursor ? previous : []).map(item => [item.revisionId, item]))
        for (const item of revisions) records.set(item.revisionId, item)
        return [...records.values()]
      })
      setNext(page.next)
    }).catch(() => {
      // The shared storage status offers a retry without replaying any edits.
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [client, refresh, currentId, documentId, cursor])

  function select(revision: EditRevision) {
    try {
      const style = readEditStyle(revision, documentId)
      if (validateStyleMin(style).length) throw new Error(t("Style failed validation"))
      setSelected(revision)
      onPreview(style)
    } catch (error) {
      onError(error)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" aria-busy={loading}>
      <span className="text-body-md-medium">{t("Version history")}</span>
      {items.map(item => (
        <Button key={item.revisionId} variant={item === selected && preview ? "secondary" : "ghost"}
          className="h-auto justify-start" disabled={busy || item.validation === "invalid"}
          onClick={() => item.revisionId === currentId ? onPreview() : select(item)}>
          <span className="flex min-w-0 flex-col items-start gap-1">
            <span className="max-w-full truncate">
              {item.style.name || t("Untitled map")} · {t(labels[item.source])}
              {item.revisionId === currentId && ` · ${t("Current version")}`}
              {item.validation === "invalid" && ` · ${t("Validation failed")}`}
            </span>
            <span className="text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</span>
          </span>
        </Button>
      ))}
      {next && <Button variant="outline" disabled={loading} onClick={() => { setLoading(true); setPage({ anchor: currentId, cursor: next }) }}>{t("Load more versions")}</Button>}
      {preview && selected && (
        <div className="sticky bottom-0 mt-auto flex gap-2 bg-card py-2">
          <Button variant="outline" onClick={() => onPreview()}>{t("Back to current draft")}</Button>
          <Button disabled={busy || !canRestore}
            onClick={() => void onRestore(preview, selected).catch(onError)}>{t("Restore as new draft")}</Button>
        </div>
      )}
    </div>
  )
}
