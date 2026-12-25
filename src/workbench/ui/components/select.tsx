"use client"

import { Select as SelectPrimitive } from "@base-ui/react/select"
import { IconCheck, IconChevronDown, IconChevronUp, IconSelector } from "@tabler/icons-react"
import * as React from "react"

import { useFieldAccessibility } from "../lib/field-accessibility"
import { cn } from "../lib/utils"
import { usePortalTheme } from "./theme-provider"

function SelectRoot<Value, Multiple extends boolean | undefined = false>({
  modal = false,
  ...props
}: SelectPrimitive.Root.Props<Value, Multiple>) {
  return <SelectPrimitive.Root modal={modal} {...props} />
}

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("flex scroll-my-1 flex-col gap-0.5", className)}
      {...props}
    />
  )
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 text-start", className)}
      {...props}
    />
  )
}

function SelectTrigger({
  className,
  size = "default",
  width = "fixed",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "xs" | "sm" | "default" | "lg"
  width?: "fixed" | "content"
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      data-width={width}
      className={cn(
        "flex min-w-0 items-center justify-between gap-1.5 rounded-md border border-input bg-input-surface pe-2 ps-2.5 text-body-md-medium text-foreground whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring/20 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-(length:--focus-ring-width) aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-placeholder:text-muted-foreground data-[size=xs]:h-6 data-[size=sm]:h-7 data-[size=default]:h-8 data-[size=lg]:h-9 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5",
        (size === "sm" || size === "xs") && "text-body-sm-medium",
        width === "content" ? "w-fit" : "w-full",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="pointer-events-none shrink-0 text-muted-foreground">
        <IconSelector size={16} stroke={1.5} aria-hidden="true" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  const classes = (extra?: string) =>
    cn(
      "shadow-(--elevation-popup)",
      "relative max-h-(--available-height) w-max min-w-select max-w-(--available-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground border border-border outline-none duration-100 data-[align-trigger=true]:animate-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none",
      extra,
    )
  return (
    <SelectPrimitive.Portal className={usePortalTheme()}>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          data-align-trigger={alignItemWithTrigger}
          className={
            typeof className === "function"
              ? (state) => classes(className(state))
              : classes(className)
          }
          {...props}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.List className="flex flex-col gap-0.5">{children}</SelectPrimitive.List>
          <SelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn("px-2 py-1.5 text-label-md uppercase text-muted-foreground", className)}
      {...props}
    />
  )
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex h-(--anchor-height) w-full cursor-default items-center gap-2 rounded-sm pe-8 ps-2 text-body-md outline-hidden select-none data-highlighted:bg-accent/50 data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 gap-2 whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute end-2 flex size-4 items-center justify-center text-primary" />
        }
      >
        <IconCheck size={16} stroke={1.5} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function SelectSeparator({ className, ...props }: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 h-px bg-border", className)}
      {...props}
    />
  )
}

function SelectScrollUpButton({ className, ...props }: SelectPrimitive.ScrollUpArrow.Props) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        "sticky top-0 z-10 flex w-full items-center justify-center bg-popover py-1",
        className,
      )}
      {...props}
    >
      <IconChevronUp size={16} stroke={1.5} />
    </SelectPrimitive.ScrollUpArrow>
  )
}

function SelectScrollDownButton({ className, ...props }: SelectPrimitive.ScrollDownArrow.Props) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        "sticky bottom-0 z-10 flex w-full items-center justify-center bg-popover py-1",
        className,
      )}
      {...props}
    >
      <IconChevronDown size={16} stroke={1.5} />
    </SelectPrimitive.ScrollDownArrow>
  )
}

interface SelectProps {
  size?: "xs" | "sm" | "default" | "lg" | null
  width?: "fixed" | "content"
  id?: string
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  popupClassName?: string
  placeholder?: React.ReactNode
  disabled?: boolean
  // className + HTML pass-through props forwarded to the <button> trigger.
  className?: string
  style?: React.CSSProperties
  title?: string
  "aria-label"?: string
  "aria-invalid"?: boolean | "true" | "false"
  "data-wd-key"?: string
  children: React.ReactNode
}

interface SelectItemProps {
  value: string
  disabled?: boolean
  className?: string
  children: React.ReactNode
}

// Resolve shorthand labels before Base UI mounts the list, including grouped items.
function collectItems(
  children: React.ReactNode,
  acc: Record<string, React.ReactNode>,
): Record<string, React.ReactNode> {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<{ value?: unknown; children?: React.ReactNode }>(child)) return
    const { value, children: nested } = child.props
    if (child.type === SelectItem && typeof value === "string") {
      acc[value] = nested
      return
    }
    if (nested !== undefined && nested !== null) collectItems(nested, acc)
  })
  return acc
}

function WorkbenchSelect({
  id,
  value,
  defaultValue,
  onValueChange,
  popupClassName,
  placeholder,
  disabled,
  className,
  size,
  width,
  style,
  title,
  children,
  ...rest
}: SelectProps) {
  const accessibility = useFieldAccessibility({ ...rest, id })
  const items = React.useMemo(() => collectItems(children, Object.create(null)), [children])

  return (
    <SelectRoot
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next)
      }}
      disabled={disabled}
      items={items}
    >
      <SelectTrigger
        {...accessibility}
        size={size ?? "default"}
        width={width}
        className={className}
        style={style}
        title={title}
        aria-label={rest["aria-label"]}
        data-wd-key={rest["data-wd-key"]}
      >
        <SelectValue className="min-w-0 truncate">
          {(current) => {
            const key = String(current ?? "")
            return key in items ? items[key] : placeholder ?? ""
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className={popupClassName}>
        <SelectGroup>{children}</SelectGroup>
      </SelectContent>
    </SelectRoot>
  )
}

const WorkbenchSelectItem: React.FC<SelectItemProps> = SelectItem

/** Existing string-valued shorthand and the generic compound root share their parts. */
const Select = Object.assign(WorkbenchSelect, { Item: WorkbenchSelectItem, Root: SelectRoot })

export {
  Select,
  SelectRoot,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
