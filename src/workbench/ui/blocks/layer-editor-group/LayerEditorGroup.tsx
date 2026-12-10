import { useState } from "react"
import { IconFlag } from "@tabler/icons-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../components/accordion"
import { cn } from "../../lib/utils"
import type { LayerEditorGroupProps } from "./types"

export function LayerEditorGroup({
  sections,
  defaultOpenIds,
  headerHeight = 36,
  stickyOffset = 0,
  className,
  itemClassName,
  headerClassName,
  triggerClassName,
  contentClassName,
}: LayerEditorGroupProps) {
  const [initialOpenIds] = useState(
    () => defaultOpenIds ?? sections.map((section) => section.id),
  )

  return (
    <Accordion multiple defaultValue={initialOpenIds} className={className}>
      {sections.map((section, stickyIndex) => {
        const Icon = section.icon ?? IconFlag
        const headerStyle = {
          height: `${headerHeight}px`,
          top: `${stickyOffset + stickyIndex * headerHeight}px`,
          zIndex: sections.length + 20 - stickyIndex,
        }

        return (
          <AccordionItem
            bordered={false}
            key={section.id}
            value={section.id}
            className={cn("contents", itemClassName, section.className)}
          >
            <div
              className={cn(
                "sticky flex items-stretch border-b border-border bg-muted [&>h3]:flex [&>h3]:h-full [&>h3]:w-full",
                headerClassName,
                section.headerClassName,
              )}
              style={headerStyle}
            >
              <AccordionTrigger
                variant="panel"
                data-wd-key={
                  section.dataWdKey ? `layer-editor-group:${section.dataWdKey}` : undefined
                }
                className={cn(
                  "flex h-full w-full items-center text-foreground/85 [&_[data-slot=accordion-trigger-icon]]:ms-auto [&_[data-slot=accordion-trigger-icon]]:self-center",
                  triggerClassName,
                  section.triggerClassName,
                )}
              >
                <span className="flex h-full min-w-0 flex-1 items-center gap-2 leading-5">
                  <Icon size={14} stroke={1.5} className="shrink-0" />
                  <span className="truncate">{section.title}</span>
                </span>
              </AccordionTrigger>
            </div>
            <AccordionContent
              padding="none"
              className={cn(contentClassName, section.contentClassName)}
            >
              {section.children}
            </AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
