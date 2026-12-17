import { useState, type ReactNode } from "react"
import { IconAdjustmentsHorizontal, IconX, type Icon } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { Popover, PopoverContent, PickerTrigger } from "../../ui/components/popover"

type LayerDataPopoverProps = {
  icon: Icon
  label: string
  title: string
  summary: string
  actions?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

export function LayerDataPopover({
  icon: RowIcon, label, title, summary, actions, children, footer,
}: LayerDataPopoverProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PickerTrigger variant="row">
        <RowIcon size={14} stroke={1.75} className="shrink-0 text-muted-foreground" />
        <span className="shrink-0">{label}</span>
        <span title={summary} className="ms-auto truncate text-body-sm text-muted-foreground">
          {summary}
        </span>
        <IconAdjustmentsHorizontal size={15} stroke={1.75} className="shrink-0 text-primary" />
      </PickerTrigger>
      <PopoverContent
        side="right"
        sideOffset={28}
        align="start"
        collisionAvoidance={{ side: "shift", align: "shift" }}
        padding="none"
        className="max-h-popover-styling w-popover-styling overflow-hidden"
        aria-label={title}
      >
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
          <strong className="me-auto text-body-md font-semibold">{title}</strong>
          {actions}
          <Button size="icon-xs" variant="subtle" aria-label={t("Close")} onClick={() => setOpen(false)}>
            <IconX size={14} />
          </Button>
        </div>
        <div className="min-h-0 overflow-auto overscroll-contain">
          {children}
        </div>
        {footer}
      </PopoverContent>
    </Popover>
  )
}
