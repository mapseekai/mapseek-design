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
          <AccordionItem key={section.id} value={section.id}>
            <AccordionTrigger
              data-wd-key={
                section.dataWdKey ? `layer-editor-group:${section.dataWdKey}` : undefined
              }
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <Icon size={15} stroke={1.65} className="shrink-0" aria-hidden="true" />
                {section.title}
              </span>
            </AccordionTrigger>
            <AccordionContent>{section.children}</AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
