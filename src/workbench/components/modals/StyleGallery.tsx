import { useState } from "react"
import { IconArrowUpRight, IconChevronLeft, IconChevronRight, IconMap, IconPlus } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import publicStyles from "../../config/styles.json"
import { Button } from "../../ui/components/button"
import { ButtonGroup } from "../../ui/components/button-group"
import { Tag } from "../../ui/components/tag"

// Keep the existing gallery thumbnails available when their external hosts are slow.
const thumbnails = import.meta.glob<string>("../../config/style-previews/*.{jpg,png}", {
  eager: true, query: "?url", import: "default",
})
const previewById = new Map(Object.entries(thumbnails).map(([path, url]) =>
  [path.slice(path.lastIndexOf("/") + 1).split(".")[0], url] as const
))

function Thumbnail({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <IconMap className="text-muted-foreground" size={30} stroke={1.4} />
  ) : (
    <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
  )
}

function SampleMap() {
  return (
    <svg viewBox="0 0 240 110" preserveAspectRatio="xMidYMid slice" className="size-full" aria-hidden>
      <defs>
        <pattern id="sample-streets" width="48" height="32" patternTransform="rotate(16)" patternUnits="userSpaceOnUse">
          <rect width="48" height="32" className="fill-map-land" />
          <path d="M0 0H48V32H0Z" fill="none" className="stroke-map-road" strokeWidth="4" />
          <path d="M5 5h15v20H5zM24 5h18v8H24zM24 17h18v8H24z" className="fill-map-building" />
        </pattern>
      </defs>
      <rect width="240" height="110" fill="url(#sample-streets)" />
      <path d="M170 -20C162 60 93 54 84 135" fill="none" className="stroke-map-bank" strokeWidth="66" />
      <path d="M170 -20C162 60 93 54 84 135" fill="none" className="stroke-map-water" strokeWidth="40" />
      <path d="M-5 12L250 45M0 70L250 104" className="stroke-map-road" strokeWidth="5" />
      <path d="M24 120L69 51Q72 46 83 45L181 29L215 -6" fill="none" className="stroke-map-route" strokeWidth="3" />
      {[ [45,88], [81,45], [181,29] ].map(([x,y]) => (
        <circle key={x} cx={x} cy={y} r="4" className="fill-map-road stroke-map-route" strokeWidth="2" />
      ))}
    </svg>
  )
}

const pageSize = 6

export default function StyleGallery({ onSample, onSelect }: {
  onSample?: () => void
  onSelect: (url: string) => void
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const items = publicStyles.map(({ id, title, url, thumbnail }) => ({
    id,
    title: id === "0-empty-style" ? t("Empty Style") : title,
    preview: id === "0-empty-style" ? (
      <span className="grid size-full place-items-center bg-dot-grid">
        <IconPlus className="size-9 rounded-md border border-border bg-popover p-2 text-primary" />
      </span>
    ) : <Thumbnail src={previewById.get(id) ?? thumbnail} />,
    open: () => { void onSelect(url) },
  }))
  if (onSample) {
    items.unshift({ id: "sample", title: t("Neighborhood sample"), preview: <SampleMap />, open: onSample })
  }
  const pages = Math.ceil(items.length / pageSize)
  const current = Math.min(page, pages - 1)
  return (
    <section className="border-t border-border pt-4">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-body-lg/relaxed font-semibold">{t("Style library")}</h3>
        <Tag color="gray" size="sm" numeric>{items.length}</Tag>
        <span aria-live="polite" className="ms-auto me-1 text-body-xs text-muted-foreground tabular-nums">
          {current + 1} / {pages}
        </span>
        <ButtonGroup>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            className="rtl:rotate-180"
            aria-label={t("Previous page")}
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            <IconChevronLeft size={15} />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            className="rtl:rotate-180"
            aria-label={t("Next page")}
            disabled={current + 1 === pages}
            onClick={() => setPage(current + 1)}
          >
            <IconChevronRight size={15} />
          </Button>
        </ButtonGroup>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.slice(current * pageSize, (current + 1) * pageSize).map(item => (
          <Button key={item.id} type="button" onClick={item.open}
            aria-label={item.id === "sample" ? t("Open sample") : item.title}
            variant="card" size="content" className="group min-w-0 flex-col items-stretch overflow-hidden">
            <span className="grid aspect-map-preview grid-cols-1 grid-rows-1 place-items-center overflow-hidden border-b border-border bg-muted">
              {item.preview}
            </span>
            <span className="flex h-9 items-center gap-1 px-3 text-body-md-medium/relaxed group-hover:text-primary">
              <span className="truncate">{item.title}</span>
              <IconArrowUpRight aria-hidden size={15} className="ms-auto shrink-0 text-muted-foreground group-hover:text-primary" />
            </span>
          </Button>
        ))}
      </div>
    </section>
  )
}
