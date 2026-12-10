import type * as React from "react"
import type { LayerEditorGroupSection } from "../layer-editor-group"

export type LayerStyleEditorAction = {
  id: string
  label: React.ReactNode
  onSelect: () => void
  disabled?: boolean
  variant?: "default" | "destructive"
  dataWdKey?: string
}

export type LayerStyleEditorTab = {
  id: string
  label: React.ReactNode
  sections: LayerEditorGroupSection[]
  content?: React.ReactNode
  renderContent?: () => React.ReactNode
  keepMounted?: boolean
  defaultOpenIds?: string[]
  groupKey?: React.Key
  contentClassName?: string
  /** Pinned above the scrolling sections while this tab is active (e.g. property search). */
  toolbar?: React.ReactNode
}

export type LayerStyleEditorProps = {
  title: React.ReactNode
  /** Secondary mono line under the title (type, source, zoom range). */
  subtitle?: React.ReactNode
  /** Leading glyph in the header. */
  icon?: React.ReactNode
  /** Extra always-visible header buttons, rendered before the overflow menu. */
  headerActions?: React.ReactNode
  tabs: LayerStyleEditorTab[]
  ariaLabel?: string
  dataWdKey?: string
  defaultTabId?: string
  actions?: LayerStyleEditorAction[]
  actionMenuLabel?: string
  actionMenuDataWdKey?: string
  closeLabel?: string
  onClose?: () => void
  className?: string
  headerClassName?: string
  scrollClassName?: string
  footerClassName?: string
}
