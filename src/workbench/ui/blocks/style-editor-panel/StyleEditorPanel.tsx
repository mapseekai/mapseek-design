import { IconChevronRight } from "@tabler/icons-react"
import { cn } from "../../lib/utils"
import { ScrollContainer } from "../layout"
import type {
  StyleEditorPanelCardProps,
  StyleEditorPanelContentProps,
  StyleEditorPanelEmptyProps,
  StyleEditorPanelHeaderProps,
  StyleEditorPanelRootProps,
  StyleEditorPanelSectionProps,
} from "./types"

export function StyleEditorPanelRoot({
  children,
  className,
  dataWdKey,
}: StyleEditorPanelRootProps) {
  return (
    <div
      className={cn("flex h-full min-h-0 flex-col bg-card text-card-foreground", className)}
      data-wd-key={dataWdKey}
    >
      {children}
    </div>
  )
}

export function StyleEditorPanelHeader({ title, actions, className }: StyleEditorPanelHeaderProps) {
  return (
    <header
      className={cn(
        "bg-card flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-3",
        className,
      )}
    >
      <h2 className="text-card-foreground m-0 min-w-0 flex-1 truncate pr-2 text-body-md leading-none font-semibold">
        {title}
      </h2>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export function StyleEditorPanelContent({
  children,
  className,
  scrollClassName,
}: StyleEditorPanelContentProps) {
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <ScrollContainer className={scrollClassName}>
        <div className={cn("flex flex-col gap-4 p-4", className)}>{children}</div>
      </ScrollContainer>
    </div>
  )
}

export function StyleEditorPanelSection({
  title,
  children,
  className,
}: StyleEditorPanelSectionProps) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      {title ? (
        <h2 className="m-0 border-b border-border pb-1 text-body-md-strong tracking-wider text-muted-foreground uppercase">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  )
}

export function StyleEditorPanelCard({
  title,
  subtitle,
  meta,
  action,
  children,
  className,
  open,
  onOpenChange,
}: StyleEditorPanelCardProps) {
  const collapsible = onOpenChange !== undefined
  const expanded = !collapsible || open !== false
  const heading = (
    <>
      <p className="m-0 truncate text-body-md leading-tight font-semibold">{title}</p>
      {subtitle ? (
        <p className="m-0 mt-0.5 truncate font-mono text-body-sm leading-tight text-muted-foreground">
          {subtitle}
        </p>
      ) : null}
    </>
  )
  return (
    <section className={cn("overflow-hidden rounded-md border border-border bg-card", className)}>
      <header
        className={cn(
          "flex items-center justify-between gap-2 bg-muted/45 px-3 py-2",
          children && expanded && "border-b border-border",
        )}
      >
        {collapsible ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onOpenChange(!expanded)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <IconChevronRight
              size={14}
              stroke={1.75}
              className={cn(
                "shrink-0 text-muted-foreground transition-transform",
                expanded && "rotate-90",
              )}
            />
            <span className="min-w-0 flex-1">{heading}</span>
          </button>
        ) : (
          <div className="min-w-0 flex-1">{heading}</div>
        )}
        {meta ? <div className="shrink-0">{meta}</div> : null}
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      {children && expanded ? <div className="p-3">{children}</div> : null}
    </section>
  )
}

export function StyleEditorPanelEmpty({ children, className }: StyleEditorPanelEmptyProps) {
  return (
    <p className={cn("m-0 text-body-md text-muted-foreground italic", className)}>{children}</p>
  )
}
