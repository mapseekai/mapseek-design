import type * as React from "react"

export type LayerStyleEditorAction = {
  id: string
  label: React.ReactNode
  onSelect: () => void
  disabled?: boolean
  variant?: "default" | "destructive"
  dataWdKey?: string
}

export interface LayerStyleEditorTab {
  id: string
  label: React.ReactNode
  content: React.ReactNode
  preload?: () => void
  keepMounted?: boolean
}

export type LayerStyleEditorProps = {
  title: React.ReactNode
  subtitle?: React.ReactNode
  /** Leading glyph in the header. */
  icon?: React.ReactNode
  /** Extra always-visible header buttons, rendered before the overflow menu. */
  headerActions?: React.ReactNode
  tabs: LayerStyleEditorTab[]
  ariaLabel?: string
  dataWdKey?: string
  defaultTabId?: string
  scrollResetKey?: string
  actions?: LayerStyleEditorAction[]
  actionMenuLabel?: string
  actionMenuDataWdKey?: string
  closeLabel?: string
  backLabel?: string
  onClose?: () => void
  className?: string
  headerClassName?: string
  scrollClassName?: string
  footerClassName?: string
}
