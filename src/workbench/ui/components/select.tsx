import { useFieldAccessibility } from "../lib/field-accessibility"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { IconCheck, IconChevronDown } from "@tabler/icons-react"
import { cn } from "../lib/utils"
import { cva, type VariantProps } from "class-variance-authority"
import * as React from "react"
import { usePortalTheme } from "./theme-provider"

const selectTriggerVariants = cva(
  "inline-flex w-full cursor-pointer items-center justify-between rounded-md border border-input bg-input-surface text-body-sm text-foreground transition-colors outline-none hover:border-border-strong hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[popup-open]:bg-accent/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      size: {
        sm: "h-7 gap-1.5 px-2",
        default: "h-8 gap-1.5 px-2.5",
        lg: "h-9 gap-1.5 px-3",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
)

type SelectRootProps = VariantProps<typeof selectTriggerVariants> & {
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

type SelectItemProps = {
  value: string
  disabled?: boolean
  className?: string
  children: React.ReactNode
}

function SelectItem({ value, disabled, className, children }: SelectItemProps) {
  return (
    <SelectPrimitive.Item
      value={value}
      disabled={disabled}
      className={cn(
        "relative flex h-8 cursor-pointer items-center gap-1.5 px-2 pr-6 text-body-sm outline-none select-none",
        "data-[highlighted]:bg-accent/50",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-1.5 flex size-3 items-center justify-center text-primary">
        <IconCheck size={10} stroke={2} />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

// Walk children to build an items map { [value]: label } so Select.Value can
// render the matching Item's label in the trigger (base-ui RC 1.0.0 resolves
// the selected label from the Root `items` prop, not from rendered Items).
function collectItems(
  children: React.ReactNode,
  acc: Record<string, React.ReactNode>,
): Record<string, React.ReactNode> {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return
    if (child.type === SelectItem) {
      const { value, children: label } = child.props as SelectItemProps
      acc[value] = label
      return
    }
    const nested = (child.props as { children?: React.ReactNode }).children
    if (nested !== undefined && nested !== null) collectItems(nested, acc)
  })
  return acc
}

function SelectRoot({
  id,
  value,
  defaultValue,
  onValueChange,
  popupClassName,
  placeholder,
  disabled,
  className,
  size,
  style,
  title,
  children,
  ...rest
}: SelectRootProps) {
  const accessibility = useFieldAccessibility({ ...rest, id })
  const items = React.useMemo(() => collectItems(children, {}), [children])

  return (
    <SelectPrimitive.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (onValueChange && typeof next === "string") onValueChange(next)
      }}
      disabled={disabled}
      items={items}
    >
      <SelectPrimitive.Trigger
        {...accessibility}
        className={cn(selectTriggerVariants({ size, className }))}
        style={style}
        title={title}
        aria-label={rest["aria-label"]}
        aria-invalid={rest["aria-invalid"]}
        data-wd-key={rest["data-wd-key"]}
        data-slot="select-trigger"
      >
        <SelectPrimitive.Value className="min-w-0 flex-1 truncate text-left">
          {(current: unknown) => {
            const key = current === undefined || current === null ? "" : String(current)
            if (key in items) return items[key]
            return placeholder ?? ""
          }}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="ml-1 shrink-0 text-muted-foreground">
          <IconChevronDown size={10} stroke={1.5} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal className={usePortalTheme()}>
        <SelectPrimitive.Positioner sideOffset={4} className="isolate z-50 outline-none">
          <SelectPrimitive.Popup
            data-slot="select-content"
            className={cn(
              "min-w-(--anchor-width) max-h-55 overflow-y-auto border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none",
              "transition-opacity duration-100 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0",
              popupClassName,
            )}
          >
            {children}
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}

const Select = Object.assign(SelectRoot, { Item: SelectItem })

export { Select }
