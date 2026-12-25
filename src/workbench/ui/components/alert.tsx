import { cva, type VariantProps } from "class-variance-authority"
import type * as React from "react"

import { cn } from "../lib/utils"

const alertVariants = cva(
  "relative w-full items-start rounded-lg border px-3 py-2 text-body-md [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      layout: {
        default: "grid grid-cols-alert gap-y-0.5 has-[>svg]:gap-x-2",
        inline: "flex gap-2",
      },
      variant: {
        default: "border-info/30 bg-info/10 text-info",
        info: "border-info/30 bg-info/10 text-info",
        success: "border-primary/30 bg-primary/10 text-primary",
        warning: "border-warning/30 bg-warning/10 text-warning",
        primary: "border-primary/30 bg-selection-bg text-primary",
        destructive: "border-destructive/30 bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: {
      layout: "default",
      variant: "default",
    },
  },
)

function Alert({
  className,
  variant,
  layout,
  role,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role={role ?? (variant === "destructive" ? "alert" : "status")}
      className={cn(alertVariants({ variant, layout }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("col-start-2 font-medium leading-none", className)}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("col-start-2 text-body-sm leading-normal", className)}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-action" className={cn("col-start-2 mt-1", className)} {...props} />
}

export { Alert, AlertAction, AlertDescription, AlertTitle }
