import type * as React from "react"
import { usePortalTheme } from "./theme-provider"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"

import { cn } from "../lib/utils"

type TooltipSide = "top" | "bottom" | "left" | "right"

type TooltipProps = Omit<TooltipPrimitive.Root.Props, "children"> & {
  content?: React.ReactNode
  side?: TooltipSide
  delay?: TooltipPrimitive.Provider.Props["delay"]
  disabled?: boolean
  className?: string
  popupClassName?: string
  children?: React.ReactNode
}

function TooltipProvider({ delay = 0, ...props }: TooltipPrimitive.Provider.Props) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delay={delay} {...props} />
}

function Tooltip({
  content,
  side = "top",
  delay,
  disabled = false,
  className,
  popupClassName,
  children,
  ...props
}: TooltipProps) {
  if (disabled) return <>{children}</>

  if (content === undefined) {
    return (
      <TooltipPrimitive.Root data-slot="tooltip" {...props}>
        {children}
      </TooltipPrimitive.Root>
    )
  }

  const tooltip = (
    <TooltipPrimitive.Root data-slot="tooltip" {...props}>
      <TooltipTrigger render={<span className={cn("inline-flex", className)} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} className={popupClassName}>
        {content}
      </TooltipContent>
    </TooltipPrimitive.Root>
  )

  if (delay === undefined) return tooltip

  return <TooltipPrimitive.Provider delay={delay}>{tooltip}</TooltipPrimitive.Provider>
}

function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">) {
  return (
    <TooltipPrimitive.Portal className={usePortalTheme()}>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="isolate z-50"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "z-50 inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1.5 rounded-md bg-foreground px-3 py-1.5 text-body-md text-background data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none",
            className,
          )}
          {...props}
        >
          {children}
          <TooltipPrimitive.Arrow
            data-slot="tooltip-arrow"
            className="relative z-50 block h-1.5 w-3 overflow-clip before:absolute before:bottom-0 before:left-1/2 before:size-tooltip-tip before:-translate-x-1/2 before:translate-y-1/2 before:rotate-45 before:bg-foreground data-[side=top]:-bottom-1.5 data-[side=top]:rotate-180 data-[side=bottom]:-top-1.5 data-[side=left]:-right-2.25 data-[side=left]:rotate-90 data-[side=right]:-left-2.25 data-[side=right]:-rotate-90"
          />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
