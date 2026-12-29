import { useSyncExternalStore } from "react"
import { useTranslation } from "react-i18next"
import type { StorageSession } from "../lib/workbench-storage"
import { Button } from "../ui/components/button"

const labels = {
  idle: "Ready to sync",
  loading: "Loading changes",
  pending: "Syncing changes",
  synced: "Changes synced",
  failed: "Sync failed",
  conflict: "Conflicting changes",
  disabled: "Sync unavailable",
}

export function StorageIndicator({ storage }: { storage: StorageSession }) {
  const { t } = useTranslation()
  const { phase, requiresReopen } = useSyncExternalStore(storage.subscribe, storage.getSnapshot, storage.getSnapshot)
  return (
    <div className="flex shrink-0 items-center gap-1 text-body-sm text-muted-foreground">
      <span role="status">{storage.label} · {t(requiresReopen ? "Draft conflict. Copy your work and reopen the document." : labels[phase])}</span>
      {!requiresReopen && (phase === "conflict" || phase === "failed") && (
        <Button variant="outline" size="sm" onClick={() => void storage.retry().catch(() => {})}>
          {phase === "conflict" ? t("Refresh records") : t("Retry sync")}
        </Button>
      )}
    </div>
  )
}
