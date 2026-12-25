import { useState, type ReactNode } from "react"
import { IconChevronRight } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/components/collapsible"
import { cn } from "../ui/lib/utils"

type DisclosureSectionProps = {
  title: ReactNode
  icon?: ReactNode
  meta?: ReactNode
  defaultOpen?: boolean
  lazy?: boolean
  className?: string
  contentClassName?: string
  children: ReactNode
}

export function DisclosureSection({
  title,
  icon,
  meta,
  defaultOpen = false,
  lazy = false,
  className,
  contentClassName,
  children,
}: DisclosureSectionProps) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className={cn("min-w-0 rounded-md border border-border bg-card", className)}>
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="group/disclosure w-full justify-between"
            />
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            {icon}
            <span className="truncate">{title}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {meta}
            <IconChevronRight
              size={14}
              stroke={1.75}
              aria-hidden="true"
              className="text-muted-foreground transition-transform group-data-[panel-open]/disclosure:rotate-90"
            />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {(!lazy || open) && (
            <div className={cn("flex flex-col gap-2.5 border-t border-border p-3", contentClassName)}>
              {children}
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}
