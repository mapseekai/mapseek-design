import { cn } from "../lib/utils"
import { IconFolder } from "@tabler/icons-react"
import { Collapser } from "../ui/blocks/layout/index"
import React from "react"

type LayerListGroupProps = {
  title: string
  count?: number
  "data-wd-key"?: string
  isActive: boolean
  onActiveToggle(...args: unknown[]): unknown
  "aria-controls"?: string
}

const LayerListGroup: React.FC<LayerListGroupProps> = (props) => {
  const {
    title,
    count,
    "data-wd-key": wdKey,
    isActive,
    onActiveToggle,
    "aria-controls": ariaControls,
  } = props

  return (
    <li className="mt-1 flex">
      <button type="button" aria-expanded={isActive} aria-controls={ariaControls}
        className={cn(
          "grow bg-card focus-visible:border-primary mx-1.5 flex cursor-pointer flex-row items-center rounded-md border border-transparent px-2 py-1.5 text-body-md-strong text-foreground/80 transition-colors select-none hover:bg-accent/50",
          isActive && "text-foreground",
        )}
        data-wd-key={"layer-list-group:" + wdKey}
        onClick={() => onActiveToggle(!isActive)}
      >
        <span className="mr-1.5 inline-flex items-center text-muted-foreground" aria-hidden="true">
          <IconFolder stroke={1.75} className="size-4" />
        </span>
        <span
          className="focus-visible:outline-primary min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left align-middle focus-visible:rounded-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {title}
        </span>
        {count !== undefined && count !== null && (
          <span className="ml-1.5 text-body-sm font-normal tabular-nums text-muted-foreground">
            {count}
          </span>
        )}
        <span className="flex-1" />
        <Collapser className="size-4" isCollapsed={isActive} />
      </button>
    </li>
  )
}

export default LayerListGroup
