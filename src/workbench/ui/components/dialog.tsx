import * as React from "react"
import { usePortalOwner, usePortalTheme } from "./theme-provider"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "../lib/utils"
import { Button } from "./button"
import { IconX } from "@tabler/icons-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-workbench-dialog={usePortalOwner()} className={usePortalTheme()} data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  )
}

const DialogBackdrop = DialogOverlay

type DialogLayout = { layout?: "default" | "gallery" }

type DialogContentProps = DialogLayout & Omit<DialogPrimitive.Popup.Props, "title"> & {
  width?: number | string
  title?: React.ReactNode
  description?: React.ReactNode
  hideClose?: boolean
  showCloseButton?: boolean
}

function DialogContent({
  className,
  width,
  layout,
  title,
  description,
  hideClose,
  children,
  showCloseButton = !hideClose,
  style: _style,
  ...props
}: DialogContentProps) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "max-h-dialog-viewport max-w-viewport-gutter fixed top-1/2 start-1/2 z-50 flex flex-col overflow-y-auto has-data-[slot=dialog-body]:overflow-hidden w-full -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 rounded-md border border-border bg-popover text-body-md/relaxed text-popover-foreground shadow-lg duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          layout === "gallery" && "max-sm:max-h-dialog-mobile sm:w-dialog-gallery",
          width && "sm:max-w-none w-(--dialog-w)",
          className,
        )}
        style={
          width
            ? ({ "--dialog-w": typeof width === "number" ? `${width}px` : width } as React.CSSProperties)
            : undefined
        }
        {...props}
      >
        {title && (
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={<Button variant="ghost" className="absolute top-3 end-3" size="icon-sm" />}
          >
            <IconX />
            <span className="sr-only">Close</span>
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

function DialogHeader({ className, layout, ...props }: React.ComponentProps<"div"> & DialogLayout) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex shrink-0 flex-col gap-1 border-b border-border p-4 pe-14 text-start",
        layout === "gallery" && "border-0 ps-6 pt-5",
        className,
      )}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 border-t border-border p-4 sm:flex-row sm:justify-end [[data-slot=dialog-header]+&]:border-t-0",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>Close</DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, layout, ...props }: DialogPrimitive.Title.Props & DialogLayout) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("break-words", layout === "gallery" ? "text-headline-dialog" : "text-headline-md", className)}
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
