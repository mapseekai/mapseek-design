import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-border text-body-md-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        outline:
          "border-border bg-background text-foreground hover:bg-accent/50 aria-expanded:bg-accent/50 aria-expanded:text-foreground",
        dashed:
          "border-dashed border-border bg-background text-muted-foreground hover:border-border-strong hover:bg-accent/50 hover:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent/50 aria-expanded:bg-accent/50 aria-expanded:text-secondary-foreground",
        subtle:
          "text-muted-foreground hover:bg-accent/50 hover:text-foreground aria-expanded:bg-accent/50 aria-expanded:text-foreground",
        navigation: "border-0 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
        ghost:
          "hover:bg-accent/50 hover:text-foreground aria-expanded:bg-accent/50 aria-expanded:text-foreground",
        highlight: "bg-selection-bg text-primary hover:bg-accent/50 hover:text-foreground",
        "subtle-primary": "text-muted-foreground hover:bg-selection-bg hover:text-primary",
        "ghost-primary":
          "text-primary hover:bg-accent/50 hover:text-foreground aria-expanded:bg-accent/50 aria-expanded:text-foreground",
        destructive:
          "border-destructive/10 bg-destructive/10 text-destructive hover:border-destructive/20 hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        "destructive-solid":
          "border-destructive bg-destructive text-destructive-foreground hover:border-destructive-hover hover:bg-destructive-hover focus-visible:ring-destructive/30",
        "destructive-ghost":
          "border-0 text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
        "link-neutral":
          "border-0 text-foreground underline-offset-4 hover:text-primary hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        xs: "h-6 gap-1 rounded-md px-2 text-body-md has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-md px-2.5 has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        "sm-compact":
          "h-7 gap-1 rounded-md px-2 has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        "lg-wide": "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        rail: "h-12 w-full flex-col gap-1 px-1 py-2",
        inline: "h-auto gap-1.5 p-0",
        tile: "h-auto flex-col gap-2 p-2",
        item: "h-auto gap-3 p-2 whitespace-normal",
        icon: "size-8",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 rounded-md",
        "icon-lg": "size-9",
        "icon-xl": "size-10 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(
        buttonVariants({ variant, size }),
        "aria-pressed:bg-selection-bg aria-pressed:text-primary aria-pressed:hover:bg-selection-bg aria-pressed:hover:text-primary aria-checked:bg-selection-bg aria-checked:text-primary aria-checked:hover:bg-selection-bg aria-checked:hover:text-primary data-[active=true]:bg-selection-bg data-[active=true]:text-primary data-[active=true]:hover:bg-selection-bg data-[active=true]:hover:text-primary",
        className,
      )}
      {...props}
    />
  )
}

export { Button, buttonVariants }
