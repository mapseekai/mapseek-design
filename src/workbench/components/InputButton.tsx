import React from "react"
import { cn } from "../lib/utils"
import { Button } from "../ui/components/button"

export type InputButtonProps = {
  "data-wd-key"?: string
  "aria-label"?: string
  onClick?(...args: unknown[]): unknown
  style?: React.CSSProperties
  className?: string
  children?: React.ReactNode
  disabled?: boolean
  type?: "button" | "submit" | "reset"
  id?: string
  title?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  size?: React.ComponentProps<typeof Button>["size"]
}

const InputButton = React.forwardRef<HTMLButtonElement, InputButtonProps>(
  (
    {
      id,
      title,
      type = "button",
      onClick,
      disabled,
      "aria-label": ariaLabel,
      className,
      "data-wd-key": dataWdKey,
      style,
      children,
      variant = "ghost",
      size = "sm",
    },
    ref,
  ) => {
    return (
      <Button
        ref={ref}
        id={id}
        title={title}
        type={type}
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn("w-auto", className)}
        size={size}
        data-wd-key={dataWdKey}
        style={style}
        variant={variant === "ghost" ? "subtle" : variant}
      >
        {children}
      </Button>
    )
  },
)

InputButton.displayName = "InputButton"

export default InputButton
