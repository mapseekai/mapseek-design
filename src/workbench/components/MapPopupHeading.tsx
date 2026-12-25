import { IconDatabase } from "@tabler/icons-react"

export default function MapPopupHeading({ title, count = 1 }: { title: string; count?: number }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-border bg-muted/50 py-2 ps-3 pe-9 font-semibold">
      <IconDatabase size={15} stroke={1.75} className="shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 truncate" title={title}>{title}</span>
      {count > 1 && <span className="shrink-0 rounded-sm bg-selection-bg px-1.5 text-primary">× {count}</span>}
    </div>
  )
}
