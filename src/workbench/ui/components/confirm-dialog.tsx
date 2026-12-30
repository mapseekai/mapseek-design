import * as React from "react"
import { useTranslation } from "react-i18next"
import { IconAlertTriangle, IconTrash } from "@tabler/icons-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog"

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
  const { t } = useTranslation()
  const destructive = variant === "destructive"
  return (
    <AlertDialog
      open={open}
      onOpenChange={(value) => {
        if (!pending) onOpenChange(value)
      }}
    >
      <AlertDialogContent data-slot="confirm-dialog-content">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            {destructive && (
              <IconAlertTriangle size={16} stroke={1.8} className="shrink-0 text-destructive" aria-hidden="true" />
            )}
            <span>{title}</span>
          </AlertDialogTitle>
          {description && (
            <AlertDialogDescription render={<div />}>{description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="sm" disabled={pending}>
            {cancelText ?? t("Cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            size="sm"
            disabled={pending}
            onClick={onConfirm}
          >
            {destructive && <IconTrash data-icon="inline-start" stroke={1.8} aria-hidden="true" />}
            {confirmText ?? (destructive ? t("Delete") : t("Confirm"))}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
