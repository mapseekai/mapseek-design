import * as React from "react"
import { IconArrowLeft, IconDotsVertical, IconX } from "@tabler/icons-react"

import { Button } from "../../components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/tabs"
import { cn } from "../../lib/utils"
import type { LayerStyleEditorProps } from "./types"

const EMPTY_ACTIONS: NonNullable<LayerStyleEditorProps["actions"]> = []

export function LayerStyleEditor({
  title,
  subtitle,
  icon,
  headerActions,
  tabs,
  ariaLabel,
  dataWdKey,
  defaultTabId = tabs[0]?.id,
  scrollResetKey,
  actions = EMPTY_ACTIONS,
  actionMenuLabel = "Layer options",
  actionMenuDataWdKey,
  closeLabel = "Close",
  backLabel,
  onClose,
  className,
  headerClassName,
  scrollClassName,
  footerClassName,
}: LayerStyleEditorProps) {
  const [activeTab, setActiveTab] = React.useState(defaultTabId)
  const currentTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : defaultTabId
  const scrollRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [currentTab, scrollResetKey])

  return (
    <section
      data-slot="layer-style-editor"
      data-wd-key={dataWdKey}
      aria-label={ariaLabel}
      className={cn("flex size-full flex-col bg-card text-card-foreground", className)}
    >
      <header
        data-slot="layer-style-editor-header"
        data-wd-key={dataWdKey ? `${dataWdKey}.header` : undefined}
        className={cn(
          "flex min-h-14 shrink-0 items-center gap-2 bg-card px-3 py-2",
          headerClassName,
        )}
      >
        {onClose && backLabel && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={onClose}
            aria-label={backLabel}
            title={backLabel}
          >
            <IconArrowLeft size={16} stroke={1.75} />
          </Button>
        )}
        {icon ? (
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-md border border-primary/10 bg-primary/8 text-primary", onClose && backLabel && "hidden lg:grid")} aria-hidden="true">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0 grow">
          <h2 title={typeof title === "string" ? title : undefined} className="m-0! truncate text-start text-body-lg leading-tight font-semibold">
            {title}
          </h2>
          {subtitle ? (
            <p className="m-0 mt-1 flex items-center gap-1.5 text-body-sm leading-tight text-muted-foreground">
              {subtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-0.5">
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
              <DropdownMenuContent align="end" className="min-w-35">
                <DropdownMenuGroup>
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
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {onClose ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              className={backLabel ? "hidden lg:inline-flex" : undefined}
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
        className="flex min-h-0 grow flex-col overflow-hidden"
      >
        <div
          data-slot="layer-style-editor-tabs"
          className={cn("shrink-0 border-b border-border bg-card px-3 pb-1", footerClassName)}
        >
          <TabsList
            variant="line"
            className="grid-cols-dynamic grid h-8 w-full"
            style={
              { "--grid-cols": `repeat(${tabs.length}, minmax(0, 1fr))` } as React.CSSProperties
            }
          >
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} onPointerEnter={tab.preload} onFocus={tab.preload} className="h-7">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <div
          ref={scrollRef}
          data-slot="layer-style-editor-scroll"
          className={cn("scrollbar-gutter-stable min-h-0 flex-1 overflow-y-auto", scrollClassName)}
        >
          {tabs.map((tab) => (
            <TabsContent key={tab.id} value={tab.id} keepMounted={tab.keepMounted} className="mt-0 h-full">
              {tab.content}
            </TabsContent>
          ))}
        </div>
      </Tabs>
    </section>
  )
}
