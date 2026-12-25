import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { IconX } from "@tabler/icons-react"
import type * as React from "react"

import { cn } from "../lib/utils"
import { Button } from "./button"
import { usePortalOwner, usePortalTheme } from "./theme-provider"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return (
    <DialogPrimitive.Portal
      data-workbench-dialog={usePortalOwner()}
      className={usePortalTheme()}
      data-slot="dialog-portal"
      {...props}
    />
  )
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  )
}

const DialogBackdrop = DialogOverlay

type DialogLayout = { layout?: "default" | "gallery" }

type DialogContentProps = DialogLayout & Omit<DialogPrimitive.Popup.Props, "title"> & {
  variant?: "default" | "flush" | "panel"
  width?: number | string
  title?: React.ReactNode
  description?: React.ReactNode
  closeLabel?: React.ReactNode
  hideClose?: boolean
  showCloseButton?: boolean
}

function DialogContent({
  variant = "default",
  className,
  width,
  layout,
  title,
  description,
  closeLabel = "Close",
  hideClose,
  children,
  showCloseButton = !hideClose,
  ...props
}: DialogContentProps) {
  const classes = (extra?: string) =>
    cn(
      "max-h-dialog-viewport max-w-viewport-gutter fixed top-1/2 start-1/2 z-50 flex flex-col overflow-y-auto has-[>[data-slot=dialog-body]]:overflow-hidden w-full -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 rounded-lg bg-popover text-body-md/relaxed text-popover-foreground shadow-(--elevation-modal) border border-border duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none",
      !title && !layout && variant === "default" && "gap-4 p-4 has-data-[slot=dialog-body]:gap-0 has-data-[slot=dialog-body]:p-0",
      variant === "panel" && "bg-background",
      layout === "gallery" && "max-sm:max-h-dialog-mobile sm:w-dialog-gallery",
      width && "sm:max-w-none w-(--dialog-w)",
      extra,
    )
  return (
    <DialogPortal
      style={
        width
          ? ({ "--dialog-w": typeof width === "number" ? `${width}px` : width } as React.CSSProperties)
          : undefined
      }
    >
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        data-layout={title ? "legacy" : "compound"}
        className={
          typeof className === "function"
            ? (state) => classes(className(state))
            : classes(className)
        }
        {...props}
      >
        {title && (
          <DialogHeader className={cn("border-b border-border px-4 pe-12", variant === "panel" ? "py-4" : "py-3")}>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className={cn("absolute end-2.5", title ? "top-2" : "top-3")} size="icon-sm" />}
          >
            <IconX aria-hidden="true" />
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogBody({ className, padding, ...props }: React.ComponentProps<"div"> & { padding?: "none" | "default" | "gallery" }) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        "min-h-0 overflow-y-auto",
        padding !== "none" && "p-4",
        padding === "gallery" && "pt-0 sm:px-6 sm:pb-6",
        className,
      )}
      {...props}
    />
  )
}

function DialogHeader({
  className,
  layout,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & DialogLayout & { variant?: "default" | "padded" }) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex shrink-0 flex-col gap-1 text-start",
        layout && "border-b border-border p-4 pe-14",
        layout === "gallery" && "border-0 ps-6 pt-5",
        variant === "padded" && "px-6 py-4",
        className,
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  closeLabel = "Close",
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
  closeLabel?: string
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        "in-data-[layout=legacy]:border-t in-data-[layout=legacy]:border-border in-data-[layout=legacy]:bg-muted/40 in-data-[layout=legacy]:px-4 in-data-[layout=legacy]:py-2",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>{closeLabel}</DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  layout,
  size = "default",
  ...props
}: DialogPrimitive.Title.Props & DialogLayout & { size?: "default" | "lg" }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "break-words font-heading",
        layout === "gallery" ? "text-headline-lg" : "text-headline-md",
        size === "lg" && "text-headline-lg",
        className,
      )}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-body-md/relaxed text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogBackdrop,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
