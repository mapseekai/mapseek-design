import * as React from "react"
import { IconDotsVertical, IconX } from "@tabler/icons-react"

import { LayerEditorGroup } from "../layer-editor-group"
import { Button } from "../../components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/tabs"
import { cn } from "../../lib/utils"
import type { LayerStyleEditorProps } from "./types"

export function LayerStyleEditor({
  title,
  subtitle,
  icon,
  headerActions,
  tabs,
  ariaLabel,
  dataWdKey,
  defaultTabId = tabs[0]?.id,
  actions = [],
  actionMenuLabel = "Layer options",
  actionMenuDataWdKey,
  closeLabel = "Close",
  onClose,
  className,
  headerClassName,
  scrollClassName,
  footerClassName,
}: LayerStyleEditorProps) {
  const [activeTab, setActiveTab] = React.useState(defaultTabId)
  const currentTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : defaultTabId

  return (
    <section
      data-slot="layer-style-editor"
      data-wd-key={dataWdKey}
      role={ariaLabel ? "main" : undefined}
      aria-label={ariaLabel}
      className={cn("flex h-full w-full flex-col bg-card text-card-foreground", className)}
    >
      <header
        data-slot="layer-style-editor-header"
        data-wd-key={dataWdKey ? `${dataWdKey}.header` : undefined}
        className={cn(
          "z-20 flex min-h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-3 py-2",
          headerClassName,
        )}
      >
        {icon ? (
          <span className="grid size-8 shrink-0 place-items-center border border-border bg-muted text-muted-foreground">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 grow">
          <h2 className="m-0 truncate font-sans text-body-md leading-tight font-semibold">
            {title}
          </h2>
          {subtitle ? (
            <p className="m-0 mt-0.5 truncate text-body-sm leading-tight text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {headerActions}
          {actions.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={actionMenuLabel}
                    title={actionMenuLabel}
                    data-wd-key={actionMenuDataWdKey}
                  />
                }
              >
                <IconDotsVertical size={16} stroke={1.75} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[140px]">
                {actions.map((action) => (
                  <DropdownMenuItem
                    key={action.id}
                    disabled={action.disabled}
                    variant={action.variant}
                    data-wd-key={action.dataWdKey}
                    onClick={(event) => {
                      event.stopPropagation()
                      action.onSelect()
                    }}
                  >
                    {action.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label={closeLabel}
              title={closeLabel}
            >
              <IconX size={16} stroke={1.75} />
            </Button>
          ) : null}
        </div>
      </header>

      <Tabs
        value={currentTab}
        onValueChange={(next) => {
          if (typeof next === "string") setActiveTab(next)
        }}
        spacing="none"
        className="flex grow flex-col overflow-hidden"
      >
        <div
          data-slot="layer-style-editor-tabs"
          className={cn("shrink-0 border-b border-border bg-card px-3 py-2", footerClassName)}
        >
          <TabsList
            className="grid h-8 w-full"
            style={{
              gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`,
            }}
          >
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} className={"h-7"}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {tabs.map((tab) =>
          tab.toolbar ? (
            <TabsContent
              key={`${tab.id}-toolbar`}
              value={tab.id}
              className="mt-0 flex-none shrink-0"
            >
              <div className="border-b border-border bg-card px-3 py-2.5">{tab.toolbar}</div>
            </TabsContent>
          ) : null,
        )}
        <div
          className={cn("min-h-0 flex-1 overflow-y-auto", scrollClassName)}
          style={{ scrollbarGutter: "stable" }}
        >
          {tabs.map((tab) => {
            const isMounted = Boolean(tab.keepMounted) || tab.id === currentTab
            return (
              <TabsContent
                key={tab.id}
                value={tab.id}
                keepMounted={tab.keepMounted}
                className={cn("mt-0 h-full", tab.contentClassName)}
              >
                {isMounted
                  ? (tab.content ??
                      tab.renderContent?.() ?? (
                        <LayerEditorGroup
                          key={tab.groupKey ?? tab.id}
                          sections={tab.sections}
                          defaultOpenIds={tab.defaultOpenIds}
                        />
                      ))
                  : null}
              </TabsContent>
            )
          })}
        </div>
      </Tabs>
    </section>
  )
}
