import React, { type PropsWithChildren } from "react"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../ui/components/dialog"

export type ModalProps = PropsWithChildren & {
  "data-wd-key"?: string
  isOpen: boolean
  title: string
  description?: React.ReactNode
  hideClose?: boolean
  onOpenToggle(): void
  underlayClickExits?: boolean
  layout?: "default" | "gallery"
  className?: string
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  title,
  description,
  hideClose = false,
  layout = "default",
  onOpenToggle,
  underlayClickExits = true,
  className,
  children,
  "data-wd-key": dataWdKey,
}) => {
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      onOpenToggle()
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={handleOpenChange}
      // Base-ui equivalent of Radix's onPointerDownOutside preventDefault —
      // ModalLoading passes underlayClickExits={false} to keep the dialog
      // pinned during long operations.
      disablePointerDismissal={!underlayClickExits}
    >
      <DialogContent
        hideClose={hideClose}
        width="42rem"
        layout={layout}
        className={className}
        data-wd-key={dataWdKey}
      >
        <DialogHeader layout={layout}>
          <DialogTitle layout={layout} data-wd-key={dataWdKey ? `${dataWdKey}.title` : undefined}>
            {title}
          </DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>
            {description ?? title}
          </DialogDescription>
        </DialogHeader>
        <DialogBody padding={layout}>
          <div
            className="flex flex-col"
            data-wd-key={dataWdKey ? `${dataWdKey}.content` : undefined}
          >
            {children}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

export default Modal
