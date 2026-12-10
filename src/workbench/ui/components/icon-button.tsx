import * as React from "react"
import { cn } from "../lib/utils"

export type IconButtonSize = "xs" | "sm" | "md" | "default" | "lg" | "xl"

type IconButtonProps = React.ComponentProps<"button"> & {
  size?: IconButtonSize
  label?: string
  danger?: boolean
}

function IconButton({
  className,
  size = "md",
  danger,
  label,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      data-slot="icon-button"
      aria-label={label}
      className={cn(
        "grid place-items-center border border-transparent transition-colors",
        "cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20",
        {
          xs: "size-6 [&>svg]:size-3",
          sm: "size-7 [&>svg]:size-3.5",
          md: "size-8 [&>svg]:size-3.5",
          default: "size-8 [&>svg]:size-3.5",
          lg: "size-9 [&>svg]:size-4",
          xl: "size-10 [&>svg]:size-5",
        }[size],
        danger
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}

export { IconButton }
