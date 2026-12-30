import { IconChevronDown, IconShield, IconShieldCheck, IconShieldOff } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { useStore } from "zustand"
import type { CartographySession } from "../lib/store/cartography-session"
import { Button } from "../ui/components/button"
import { useConfirm } from "../ui/components/confirm-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"

const modes = {
  ask: { label: "Ask for approval", icon: IconShield, detail: "Ask before editing styles, sending feature properties, or taking map screenshots." },
  assisted: { label: "Assisted approval", icon: IconShieldCheck, detail: "Automatically approve layer paint and layout edits; still ask for other sensitive actions." },
  full: { label: "Full access", icon: IconShieldOff, detail: "Allow editing the draft, sending feature properties, and capturing screenshots without asking each time." },
}

export function ApprovalPicker({ session, disabled }: { session: CartographySession; disabled: boolean }) {
  const { t } = useTranslation()
  const mode = useStore(session, s => s.approval)
  const { label: labelKey, icon: Icon } = modes[mode]
  const label = t(labelKey)
  const confirm = useConfirm()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button variant={mode === "full" ? "destructive-ghost" : "ghost"} size="sm-compact" aria-label={t("Approval mode: {{mode}}", { mode: label })} title={label}
            />
        }
      >
        <Icon />
        <span className="hidden @lg:inline">{label}</span>
        <IconChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-72">
        <DropdownMenuRadioGroup value={mode} onValueChange={async key => {
          if (key !== "ask" && key !== "assisted" && key !== "full") return
          if (key === "full" && !(await confirm({
            title: t("Enable full access?"),
            description: t("During this conversation, AI can directly modify the map draft (including deleting layers) and send feature properties and screenshots to the current model. Enable only for trusted services."),
            confirmText: t("Enable full access"),
            cancelText: t("Cancel"),
          }))) return
          session.setState({ approval: key })
        }}>
          {(["ask", "assisted", "full"] as const).map(key => {
            const { label: optionLabel, detail, icon: OptionIcon } = modes[key]
            return (
              <DropdownMenuRadioItem key={key} value={key} variant={key === "full" ? "destructive" : "default"} closeOnClick>
                <OptionIcon />
                <span className="grid flex-1 gap-1 whitespace-normal">
                  <span>{t(optionLabel)}</span>
                  <span className={key === "full" ? "text-body-sm" : "text-body-sm text-muted-foreground"}>{t(detail)}</span>
                </span>
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
