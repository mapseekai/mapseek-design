import { useState, type ReactNode } from "react"
import { IconAdjustmentsHorizontal, IconX, type Icon } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../../ui/components/button"
import { Popover, PopoverContent, PickerTrigger } from "../../ui/components/popover"
import { Tabs, TabsContent } from "../../ui/components/tabs"

type LayerDataPopoverProps = {
  icon: Icon
  label: string
  title: string
  summary: ReactNode
  tabs?: {
    value: string
    onValueChange(value: string): void
    list: ReactNode
  }
  children: ReactNode
  footer?: ReactNode
  onOpen?(): void
}

export function LayerDataPopover({
  icon: RowIcon, label, title, summary, tabs, children, footer, onOpen,
}: LayerDataPopoverProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const header = (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3">
      <strong className="me-auto min-w-0 truncate text-body-md font-semibold">{title}</strong>
      {tabs?.list}
      <Button size="icon-xs" variant="subtle" aria-label={t("Close")} onClick={() => setOpen(false)}>
        <IconX size={14} />
      </Button>
    </div>
  )
  return (
    <Popover open={open} onOpenChange={next => {
      if (next) onOpen?.()
      setOpen(next)
    }}>
      <PickerTrigger variant="row">
        <RowIcon size={14} stroke={1.75} className="shrink-0 text-muted-foreground" />
        <span className="shrink-0">{label}</span>
        <span title={typeof summary === "string" ? summary : undefined} className="ms-auto truncate text-body-sm text-muted-foreground">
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
        {tabs ? (
          <Tabs variant="flush" className="min-h-0" value={tabs.value} onValueChange={tabs.onValueChange}>
            {header}
            <TabsContent value={tabs.value} className="min-h-0 overflow-auto overscroll-contain">
              {children}
            </TabsContent>
          </Tabs>
        ) : (
          <>
            {header}
            <div className="min-h-0 overflow-auto overscroll-contain">{children}</div>
          </>
        )}
        {footer}
      </PopoverContent>
    </Popover>
  )
}
