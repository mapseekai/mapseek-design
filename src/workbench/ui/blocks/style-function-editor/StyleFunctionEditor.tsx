import type * as React from "react"

import { Button, type buttonVariants } from "../../components/button"
import { cn } from "../../lib/utils"
import type { StyleFunctionStopsTableProps } from "./types"

type ButtonVariant = NonNullable<Parameters<typeof buttonVariants>[0]>["variant"]

export function StyleFunctionStopsTable({
  caption,
  columns,
  children,
  className,
}: StyleFunctionStopsTableProps) {
  return (
    <div className={cn("mt-6", className)}>
      <table data-slot="style-function-stops-table" className="w-full table-fixed border-collapse">
        <caption className="mb-2 text-left text-body-md-strong tracking-wider text-muted-foreground uppercase">
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-border text-body-sm text-muted-foreground uppercase">
            {columns.map((column) => (
              <th
                key={column.id}
                className={cn("pb-1 text-left font-semibold", column.className)}
                colSpan={column.colSpan}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/30">{children}</tbody>
      </table>
    </div>
  )
}

export function StyleFunctionIconButton({
  className,
  variant = "ghost",
  children,
  ...props
}: React.ComponentProps<typeof Button> & { variant?: ButtonVariant }) {
  return (
    <Button type="button" variant={variant} size="icon-sm" className={className} {...props}>
      {children}
    </Button>
  )
}
