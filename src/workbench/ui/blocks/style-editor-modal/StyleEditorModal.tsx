import type * as React from "react"
import { IconX } from "@tabler/icons-react"

import { Alert } from "../../components/alert"
import { Button } from "../../components/button"
import { Kbd } from "../../components/kbd"
import { cn } from "../../lib/utils"
import type {
  StyleEditorModalActionsProps,
  StyleEditorModalAlertProps,
  StyleEditorModalSectionProps,
  StyleEditorModalSourceCardProps,
  StyleEditorModalTileProps,
} from "./types"

export function StyleEditorModalSection({
  title,
  description,
  children,
  className,
}: StyleEditorModalSectionProps) {
  return (
    <section className={cn("flex flex-col gap-4 not-last:mb-8", className)}>
      {title ? (
        <h3 className="m-0 border-b border-border pb-1 text-headline-sm">{title}</h3>
      ) : null}
      {description ? <p className="text-body-md text-muted-foreground">{description}</p> : null}
      {children}
    </section>
  )
}

export function StyleEditorModalAlert({
  children,
  onDismiss,
  dismissLabel = "Dismiss",
  className,
}: StyleEditorModalAlertProps) {
  return (
    <Alert variant="destructive" layout="inline" className={cn("mb-4 items-center", className)}>
      <span className="min-w-0 flex-1 text-body-md">{children}</span>
      {onDismiss ? (
        <Button
          type="button"
          variant="destructive-ghost"
          size="icon-xs"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="shrink-0"
        >
          <IconX size={14} stroke={1.75} />
        </Button>
      ) : null}
    </Alert>
  )
}

export function StyleEditorModalActions({ children, className }: StyleEditorModalActionsProps) {
  return <div className={cn("flex flex-wrap justify-end gap-2 pt-4", className)}>{children}</div>
}

export function StyleEditorModalTile({
  title,
  imageUrl,
  onClick,
  action,
  className,
}: StyleEditorModalTileProps) {
  return (
    <Button variant="card" size="content"
      type="button"
      className={cn(
        "group w-full flex-col overflow-hidden",
        className,
      )}
      aria-label={typeof title === "string" ? title : undefined}
      onClick={onClick}
    >
      <span className="flex w-full items-center border-b border-border px-3 py-2">
        <span className="min-w-0 flex-1 truncate text-body-md-strong">{title}</span>
        {action ? (
          <span className="shrink-0 text-muted-foreground group-hover:text-primary">{action}</span>
        ) : null}
      </span>
      <span
        className={cn(
          "aspect-video w-full bg-muted bg-cover bg-center",
          imageUrl && "bg-image-dynamic",
        )}
        style={
          imageUrl ? ({ "--bg-image-dynamic": `url(${imageUrl})` } as React.CSSProperties) : undefined
        }
      />
    </Button>
  )
}

export function StyleEditorModalSourceCard({
  title,
  action,
  children,
  className,
}: StyleEditorModalSourceCardProps) {
  return (
    <section className={cn("mb-4 overflow-hidden rounded-lg border border-border", className)}>
      <header className="flex items-center border-b border-border bg-muted/50 px-4 py-2">
        <span className="min-w-0 flex-1 truncate font-mono text-body-md">{title}</span>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className="p-4">{children}</div>
    </section>
  )
}

export function StyleEditorModalKbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return <Kbd className={className} {...props} />
}
