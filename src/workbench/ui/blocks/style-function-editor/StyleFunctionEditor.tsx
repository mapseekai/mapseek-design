import type * as React from "react"

import { Button, type buttonVariants } from "../../components/button"
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/table"
import { cn } from "../../lib/utils"
import type { StyleFunctionStopsTableProps } from "./types"

type ButtonVariant = NonNullable<Parameters<typeof buttonVariants>[0]>["variant"]

export function StyleFunctionStopsTable({
  label,
  columns,
  children,
  className,
}: StyleFunctionStopsTableProps) {
  return (
    <div className={cn("mt-6", className)}>
      <Table data-slot="style-function-stops-table" aria-label={label} size="sm" className="table-fixed">
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.id} className={column.className} colSpan={column.colSpan}>
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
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
