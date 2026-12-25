import type * as React from "react"

export type StyleFunctionStopsTableColumn = {
  id: string
  label: React.ReactNode
  className?: string
  colSpan?: number
}

export type StyleFunctionStopsTableProps = {
  label: string
  columns: StyleFunctionStopsTableColumn[]
  children: React.ReactNode
  className?: string
}
