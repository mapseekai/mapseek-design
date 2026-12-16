import type { ReactNode } from "react"
import { cn } from "../lib/utils"

type ChoiceProps = {
  name: string
  value: string
  checked: boolean
  onChange(): void
  children: ReactNode
  title?: string
  size?: "sm" | "default" | "lg"
  icon?: boolean
}

/** Keep native radio navigation while styling the whole segment. */
export function Choice({ children, title, size = "sm", icon, ...input }: ChoiceProps) {
  return (
    <label
      title={title}
      data-slot="choice"
      className={cn(
        "relative z-0 -ml-px flex min-w-0 flex-1 cursor-pointer items-center justify-center border border-input transition-colors first:ml-0 hover:bg-muted/60 hover:text-foreground has-focus-visible:z-20 has-focus-visible:ring-3 has-focus-visible:ring-ring",
        size === "lg" ? "h-9" : size === "default" ? "h-8" : "h-7",
        icon ? "px-0.5 first:rounded-s-md last:rounded-e-md" : "px-3 text-body-sm-medium whitespace-nowrap",
        input.checked
          ? "z-10 border-primary/50 bg-selection-bg text-primary hover:bg-selection-bg"
          : "bg-card text-muted-foreground",
      )}
    >
      <input type="radio" className="sr-only" aria-label={title} {...input} />
      {children}
    </label>
  )
}
