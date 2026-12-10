import React, { type PropsWithChildren } from "react"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../ui/components/dialog"

export type ModalProps = PropsWithChildren & {
  "data-wd-key"?: string
  isOpen: boolean
  title: string
  onOpenToggle(): void
  underlayClickExits?: boolean
  className?: string
}

const Modal: React.FC<ModalProps> = ({
  isOpen,
  title,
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
      <DialogContent hideClose width="42rem" className={className} data-wd-key={dataWdKey}>
        <DialogHeader>
          <DialogTitle data-wd-key={dataWdKey ? `${dataWdKey}.title` : undefined}>
            {title}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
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
