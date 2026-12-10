import * as React from "react"
import { IconAlertTriangle } from "@tabler/icons-react"
import { Button } from "./button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog"

export interface ConfirmOptions {
  title: React.ReactNode
  description?: React.ReactNode
  confirmText?: string
  cancelText?: string
  variant?: "default" | "destructive"
}

type PendingConfirm = {
  options: ConfirmOptions
  resolve: (value: boolean) => void
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = React.createContext<ConfirmFn | null>(null)

function ConfirmProvider({
  children,
  labels,
}: {
  children: React.ReactNode
  labels?: { confirm: string; cancel: string; delete: string }
}) {
  const [pending, setPending] = React.useState<PendingConfirm | null>(null)
  const pendingRef = React.useRef<PendingConfirm | null>(null)

  React.useEffect(
    () => () => {
      const current = pendingRef.current
      pendingRef.current = null
      current?.resolve(false)
    },
    [],
  )

  const confirm = React.useCallback<ConfirmFn>((options) => {
    // Concurrency guard: if another confirm is still open, resolve it false
    // first so the previous awaiter does not leak.
    const prev = pendingRef.current
    if (prev) {
      prev.resolve(false)
    }
    return new Promise<boolean>((resolve) => {
      const next = { options, resolve }
      pendingRef.current = next
      setPending(next)
    })
  }, [])

  const close = React.useCallback((value: boolean) => {
    const current = pendingRef.current
    if (!current) return
    pendingRef.current = null
    setPending(null)
    current.resolve(value)
  }, [])

  const options = pending?.options
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {options && (
        <ConfirmDialog
          {...options}
          confirmText={
            options.confirmText ??
            (options.variant === "destructive" ? labels?.delete : labels?.confirm)
          }
          cancelText={options.cancelText ?? labels?.cancel}
          open
          onOpenChange={(open) => {
            if (!open) close(false)
          }}
          onConfirm={() => close(true)}
        />
      )}
    </ConfirmContext.Provider>
  )
}

type ConfirmDialogProps = ConfirmOptions & {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending?: boolean
}

// Controlled confirmations and useConfirm share the same standard dialog layout.
function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  pending = false,
  title,
  description,
  confirmText,
  cancelText,
  variant = "default",
}: ConfirmDialogProps) {
  const destructive = variant === "destructive"
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!pending) onOpenChange(value)
      }}
    >
      <DialogContent width={420} hideClose={pending}>
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2">
            {destructive && (
              <IconAlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
            )}
            <span>{title}</span>
          </DialogTitle>
        </DialogHeader>
        {description && (
          <DialogBody>
            <DialogDescription render={<div />}>{description}</DialogDescription>
          </DialogBody>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            {cancelText ?? "取消"}
          </Button>
          <Button
            variant={destructive ? "destructive-solid" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {confirmText ?? (destructive ? "删除" : "确认")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function useConfirm(): ConfirmFn {
  const ctx = React.useContext(ConfirmContext)
  if (!ctx) {
    throw new Error("useConfirm must be used within <ConfirmProvider>")
  }
  return ctx
}

export { ConfirmDialog, ConfirmProvider, useConfirm }
