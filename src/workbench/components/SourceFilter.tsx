import { useCallback, useState } from "react"
import { IconFilter } from "@tabler/icons-react"
import { validateFilterExpression } from "../lib/filter-rows"
import { useTranslation } from "react-i18next"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../ui/components/accordion"
import { Button } from "../ui/components/button"
import { Tabs, TabsContent } from "../ui/components/tabs"
import { FilterViewTabs, useFilterSummary } from "./FilterControls"
import FilterBuilder from "./FilterBuilder"
import InputJson from "./InputJson"
import { FilterFieldOptions } from "./SingleFilterEditor"

export default function SourceFilter({ value, fields, onChange, onInvalid }: {
  value: unknown
  fields: string[][]
  onChange(next: unknown): void
  onInvalid?(invalid: boolean): void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [json, setJson] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const summary = useFilterSummary(value)
  const view = json ? "json" : "visual"
  const updateValidity = useCallback((next: boolean) => {
    setInvalid(next)
    onInvalid?.(next)
  }, [onInvalid])
  return (
    <div className="rounded-lg border border-border bg-card px-3">
      <Accordion value={open ? ["filter"] : []} onValueChange={(next) => setOpen(next.length > 0)}>
        <AccordionItem value="filter">
          <Tabs variant="flush" value={view} onValueChange={(next) => setJson(next === "json")}>
            <div className="flex flex-wrap items-center gap-x-3">
              <div className="min-w-0 flex-auto">
                <AccordionTrigger>
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <IconFilter size={16} stroke={1.7} aria-hidden="true" />
                    <span>{t("Feature filter")}</span>
                    {!open && <span className="ms-auto me-2 truncate text-body-sm text-muted-foreground">{summary}</span>}
                  </span>
                </AccordionTrigger>
              </div>
              {open && <FilterViewTabs invalid={invalid} />}
            </div>
            <AccordionContent keepMounted={invalid}>
              <div className="border-t border-border pt-3">
                <TabsContent value="visual">
                  <FilterFieldOptions.Provider value={fields}>
                    <FilterBuilder source value={value} onChange={onChange} />
                  </FilterFieldOptions.Provider>
                </TabsContent>
                <TabsContent value="json">
                  <div className="h-48">
                    <InputJson bufferPath={["filter"]} hideTitle withScroll lintType="expression" propertyKey="filter" value={value ?? ["all"]}
                      validateValue={validateFilterExpression} onInvalidChange={updateValidity} onChange={onChange} />
                  </div>
                </TabsContent>
                {(value !== undefined || invalid) && (
                  <div className="mt-3 flex justify-end border-t border-border pt-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => {
                      updateValidity(false)
                      setJson(false)
                      onChange(undefined)
                    }}>
                      {t("Clear filters")}
                    </Button>
                  </div>
                )}
              </div>
            </AccordionContent>
          </Tabs>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
