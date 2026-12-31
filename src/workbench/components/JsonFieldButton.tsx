import { useState } from "react"
import { IconBraces } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../ui/components/dialog"
import InputJson, { type InputJsonProps } from "./InputJson"

export default function JsonFieldButton({ label, value, onChange, compact, ...props }: InputJsonProps & { label: string; compact?: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<unknown>()
  const [invalid, setInvalid] = useState(false)
  const summary = Array.isArray(value)
    ? t("{{count}} items", { count: value.length })
    : value !== null && typeof value === "object"
      ? Object.keys(value).slice(0, 3).join(", ")
      : JSON.stringify(value)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" title={compact ? label + " · JSON" : label}
        variant={compact ? "ghost" : "field"}
        size={compact ? "xs" : "sm-compact"}
        className={compact ? undefined : "w-full min-w-0 justify-start"}
        onClick={() => {
          setDraft(value)
          setInvalid(false)
          setOpen(true)
        }}>
        <IconBraces data-icon="inline-start" className="text-primary" />
        <span className="truncate text-body-sm">{compact ? "JSON" : summary || t("Edit JSON")}</span>
      </Button>
      {open && (
        <DialogContent width="42rem" title={label + " · JSON"}>
          <DialogBody>
            <div className="h-json-field">
              <InputJson {...props} withScroll hideTitle value={draft} onChange={setDraft} onInvalidChange={setInvalid} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
            <Button disabled={invalid || draft === undefined} onClick={() => {
              onChange(draft as object)
              setOpen(false)
            }}>{t("Apply")}</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
