import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type * as React from "react"

import { cn } from "../lib/utils"
import { usePortalTheme } from "./theme-provider"

function Popover({ ...props }: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

const triggerVariants = {
  field:
    "flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 border border-input bg-input-surface px-2 text-body-sm text-foreground transition-colors outline-none hover:border-border-strong hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring/20 aria-expanded:border-border-strong aria-expanded:bg-accent/50 has-data-[slot=preset-swatch]:ps-1",
  row: "flex h-10 w-full cursor-pointer items-center gap-2 border border-border bg-card px-3 text-body-md hover:bg-muted data-open:border-primary data-open:bg-selection-bg disabled:pointer-events-none disabled:opacity-50",
}

function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

export function PickerTrigger({ variant, ...props }: Omit<PopoverPrimitive.Trigger.Props, "className"> & {
  variant: keyof typeof triggerVariants
}) {
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      className={cn("rounded-md", triggerVariants[variant])}
      {...props}
    />
  )
}

function PopoverContent({
  variant = "default",
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  positionMethod,
  collisionAvoidance,
  padding,
  surface,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "positionMethod" | "collisionAvoidance"
  > & {
    variant?: "default" | "flush" | "bare" | "compact"
    padding?: "default" | "none" | "comfortable"
    surface?: "default" | "panel"
  }) {
  const classes = (extra?: string) =>
    cn(
      "shadow-(--elevation-popup)",
      "z-50 flex w-72 origin-(--transform-origin) flex-col gap-2.5 rounded-lg bg-popover p-3 text-body-md text-popover-foreground border border-border outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-start-2 data-[side=inline-start]:slide-in-from-end-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none",
      variant === "flush" && "gap-0 p-0",
      variant === "bare" && "gap-0 border-0 p-0 shadow-none",
      variant === "compact" && "gap-0 p-3",
      padding === "none" && "gap-0 p-0",
      padding === "comfortable" && "p-4",
      surface === "panel" && "rounded-none font-sans shadow-map-float",
      extra,
    )
  return (
    <PopoverPrimitive.Portal className={usePortalTheme()}>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        positionMethod={positionMethod}
        collisionAvoidance={collisionAvoidance}
        className="isolate z-50"
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={
            typeof className === "function"
              ? (state) => classes(className(state))
              : classes(className)
          }
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-1 text-body-md", className)}
      {...props}
    />
  )
}

function PopoverTitle({
  truncate = false,
  className,
  ...props
}: PopoverPrimitive.Title.Props & { truncate?: boolean }) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("text-headline-sm", truncate && "truncate", className)}
      {...props}
    />
  )
}

function PopoverDescription({
  numeric = false,
  className,
  ...props
}: PopoverPrimitive.Description.Props & { numeric?: boolean }) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn(
        "text-body-md/relaxed text-muted-foreground",
        numeric && "tabular-nums",
        className,
      )}
      {...props}
    />
  )
}

export { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger }
