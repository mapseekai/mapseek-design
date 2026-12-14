import type * as React from "react"
import type { IconProps } from "@tabler/icons-react"

export interface LayerEditorGroupSection {
  id: string
  title: React.ReactNode
  icon?: React.ComponentType<IconProps>
  children: React.ReactNode
  dataWdKey?: string
}

export interface LayerEditorGroupProps {
  sections: LayerEditorGroupSection[]
  defaultOpenIds?: string[]
}
