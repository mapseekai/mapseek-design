import type * as React from "react"

export type StyleEditorPanelRootProps = {
  children: React.ReactNode
  className?: string
  dataWdKey?: string
}

export type StyleEditorPanelHeaderProps = {
  title: React.ReactNode
  actions?: React.ReactNode
  className?: string
}

export type StyleEditorPanelContentProps = {
  children: React.ReactNode
  className?: string
  scrollClassName?: string
}

export type StyleEditorPanelSectionProps = {
  title?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export type StyleEditorPanelCardProps = {
  title: React.ReactNode
  icon?: React.ReactNode
  subtitle?: React.ReactNode
  meta?: React.ReactNode
  action?: React.ReactNode
  children?: React.ReactNode
  className?: string
  onOpenDialog?: () => void
  /** 传入后卡片可折叠：折叠时只显示标题行。 */
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export type StyleEditorPanelEmptyProps = {
  icon?: React.ReactNode
  hint?: React.ReactNode
  children: React.ReactNode
  className?: string
}
