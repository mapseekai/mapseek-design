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
        "bg-card flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4",
        className,
      )}
    >
      <h2 className="text-card-foreground m-0! min-w-0 flex-1 truncate pe-2 text-start text-body-md leading-none font-semibold">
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
  icon,
  subtitle,
  meta,
  action,
  children,
  className,
  open,
  onOpenChange,
  onOpenDialog,
}: StyleEditorPanelCardProps) {
  const collapsible = onOpenChange !== undefined
  const expanded = !collapsible || open !== false
  const heading = (
    <>
      {icon && (
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-none bg-primary/8 text-primary">
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body-md font-semibold" title={typeof title === "string" ? title : undefined}>
          {title}
        </span>
        {subtitle && (
          <span className="truncate text-body-sm text-muted-foreground" title={typeof subtitle === "string" ? subtitle : undefined}>
            {subtitle}
          </span>
        )}
      </span>
    </>
  )
  return (
    <section className={cn(
      "overflow-hidden rounded-none border border-border bg-card transition-colors",
      (collapsible || onOpenDialog) && "hover:border-primary/40 focus-within:border-primary/50",
      collapsible && expanded && "border-primary/40",
      className,
    )}>
      <header className={cn(
        "flex items-center gap-2",
        onOpenDialog ? "pe-2" : "px-3",
        children && expanded && "border-b border-border bg-muted/30",
      )}>
        {collapsible || onOpenDialog ? (
          <button
            type="button"
            aria-haspopup={onOpenDialog ? "dialog" : undefined}
            aria-expanded={collapsible ? expanded : undefined}
            onClick={onOpenDialog ?? (() => onOpenChange?.(!expanded))}
            className={cn(
              "flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-2.5 text-start outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
              onOpenDialog && "ps-3",
            )}
          >
            {heading}
            {meta && <span className="shrink-0">{meta}</span>}
            {collapsible && (
              <IconChevronRight
                size={15}
                stroke={1.75}
                className={cn("shrink-0 text-muted-foreground transition-transform", expanded && "rotate-90")}
              />
            )}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5 py-2">
            {heading}
            {meta}
          </div>
        )}
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children && expanded ? <div className="p-3">{children}</div> : null}
    </section>
  )
}

export function StyleEditorPanelEmpty({ icon, hint, children, className }: StyleEditorPanelEmptyProps) {
  return (
    <output  className={cn("flex flex-col items-center gap-1.5 px-4 text-center", icon ? "pt-20" : "py-6", className)}>
      {icon && (
        <span aria-hidden="true" className="mb-3 flex size-14 items-center justify-center rounded-none border border-primary/10 bg-primary/5 text-primary">
          {icon}
        </span>
      )}
      <p className="m-0 text-body-md font-semibold text-foreground">{children}</p>
      {hint && <p className="m-0 max-w-60 text-body-sm leading-relaxed text-muted-foreground">{hint}</p>}
    </output>
  )
}
