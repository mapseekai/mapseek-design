import { IconAdjustments } from "@tabler/icons-react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../components/accordion"
import type { LayerEditorGroupProps } from "./types"

export function LayerEditorGroup({ sections, defaultOpenIds }: LayerEditorGroupProps) {
  return (
    <Accordion
      multiple
      defaultValue={defaultOpenIds ?? sections.map((section) => section.id)}
    >
      {sections.map((section) => {
        const Icon = section.icon ?? IconAdjustments
        return (
          <AccordionItem
            bordered={false}
            key={section.id}
            value={section.id}
            className="not-last:mb-1.5"
          >
            <div className="rounded-md border border-border bg-card">
              <AccordionTrigger
                variant="panel"
                data-wd-key={
                  section.dataWdKey ? `layer-editor-group:${section.dataWdKey}` : undefined
                }
                className="min-h-9"
              >
                <Icon size={15} stroke={1.65} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 items-center gap-1.5 leading-5 text-foreground">
                  {section.title}
                </span>
              </AccordionTrigger>
              <AccordionContent padding="none">
                <div className="border-t border-border">{section.children}</div>
              </AccordionContent>
            </div>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
