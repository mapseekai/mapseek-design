import { cn } from "../../lib/utils"
import type {
  StyleFilterEditorActionsProps,
  StyleFilterEditorInlineErrorProps,
  StyleFilterEditorRowProps,
  StyleFilterEditorSingleProps,
} from "./types"

export function StyleFilterEditorRow({ children, action, className }: StyleFilterEditorRowProps) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function StyleFilterEditorSingle({
  property,
  operator,
  value,
  className,
}: StyleFilterEditorSingleProps) {
  return (
    <div className={cn("grid-cols-filter-single grid w-full min-w-0 items-center gap-1.5", className)}>
      <div className="min-w-0">{property}</div>
      <div className="min-w-0">{operator}</div>
      {value ? <div className="min-w-0">{value}</div> : null}
    </div>
  )
}

export function StyleFilterEditorActions({ children, className }: StyleFilterEditorActionsProps) {
  return <div className={cn("mt-2 flex justify-end gap-2", className)}>{children}</div>
}

export function StyleFilterEditorInlineError({
  children,
  className,
}: StyleFilterEditorInlineErrorProps) {
  return (
    <div className={cn("mt-1 text-body-md-medium text-destructive", className)}>{children}</div>
  )
}
