import { useState } from "react"
import { IconBraces, IconTypography, IconVariable } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Dialog, DialogBody, DialogContent, DialogFooter } from "../ui/components/dialog"
import { FilterModeSwitch } from "./FilterControls"
import { FontDefinitionsEditor } from "./FontDefinitionsEditor"
import { VariableValueEditor } from "./VariableValueEditor"
import { validateSpecValue } from "../../spec-validation"
import InputJson, { type InputJsonProps } from "./InputJson"

export default function JsonFieldButton({ label, value, onChange, visual, compact, ...props }: InputJsonProps & { label: string; compact?: boolean; visual?: "fonts" | "variable" }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<unknown>()
  const [invalid, setInvalid] = useState(false)
  const [json, setJson] = useState(false)
  const [error, setError] = useState("")
  const Icon = visual === "fonts" ? IconTypography : visual ? IconVariable : IconBraces
  const Editor = visual === "fonts" ? FontDefinitionsEditor : VariableValueEditor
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
        onClick={() => { setDraft(value)
          setInvalid(false)
          setError("")
          setJson(!visual || (visual === "fonts" && validateSpecValue(value, props.spec, props.propertyKey).length > 0))
          setOpen(true) }}>
        <Icon data-icon="inline-start" className="text-primary" />
        <span className="truncate text-body-sm">{compact ? "JSON" : summary || (visual === "fonts" ? t("Add font") : t("Edit JSON"))}</span>
      </Button>
      {open && (
        <DialogContent width="42rem" title={visual ? (
          <div className="flex items-center justify-between gap-2 pe-8">
            <span className="truncate">{label}</span>
            <FilterModeSwitch json={json} onChange={setJson} visualDisabled={invalid} jsonDisabled={!!error} />
          </div>
        ) : label + " · JSON"}>
          <DialogBody>
            {json ? <div className="h-json-field">
              <InputJson {...props} withScroll hideTitle value={draft} onChange={setDraft} onInvalidChange={setInvalid} />
            </div> : (
              <Editor value={draft} onChange={(next, message) => { setDraft(next); setError(message) }} />
            )}
            {error && <p role="alert" className="mt-2 text-body-sm text-destructive">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
            <Button disabled={invalid || !!error || draft === undefined} onClick={() => {
              onChange(draft as object)
              setOpen(false)
            }}>{t("Apply")}</Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
