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
    <li className="mt-2 mb-1">
      <div
        className={cn(
          "bg-card focus-within:border-primary mx-1 flex cursor-pointer flex-row items-center rounded-none border border-transparent px-3 py-2 text-body-md-strong text-foreground/80 transition-colors select-none hover:bg-accent/50",
          isActive && "text-foreground",
        )}
        data-wd-key={"layer-list-group:" + wdKey}
        onClick={() => onActiveToggle(!isActive)}
      >
        <span className="mr-1.5 inline-flex items-center text-muted-foreground" aria-hidden="true">
          <IconFolder stroke={1.75} className="h-4 w-4" />
        </span>
        <button
          className="focus-visible:outline-primary cursor-pointer border-0 bg-transparent p-0 text-left align-middle focus-visible:rounded-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-controls={ariaControls}
          aria-expanded={isActive}
        >
          {title}
        </button>
        {count != null && (
          <span className="ml-1.5 text-body-sm font-normal tabular-nums text-muted-foreground">
            {count}
          </span>
        )}
        <div className="flex-1" />
        <Collapser style={{ height: 16, width: 16 }} isCollapsed={isActive} />
      </div>
    </li>
  )
}

export default LayerListGroup
