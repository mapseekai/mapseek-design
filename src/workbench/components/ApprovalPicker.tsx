import { IconChevronDown, IconShield, IconShieldCheck, IconShieldOff } from "@tabler/icons-react"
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
  ask: { label: "请求批准", icon: IconShield, detail: "修改样式、发送要素属性或地图截图前询问。" },
  assisted: { label: "帮我批准", icon: IconShieldCheck, detail: "自动批准图层绘制和布局调整，其他敏感操作仍会询问。" },
  full: { label: "完全访问权限", icon: IconShieldOff, detail: "允许修改草稿、发送要素属性和地图截图，不再逐次询问。" },
}

export function ApprovalPicker({ session, disabled }: { session: CartographySession; disabled: boolean }) {
  const mode = useStore(session, s => s.approval)
  const { label, icon: Icon } = modes[mode]
  const confirm = useConfirm()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        render={
          <Button variant={mode === "full" ? "destructive-ghost" : "ghost"} size="sm-compact" aria-label={"授权方式：" + label} title={label}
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
            title: "开启完全访问权限？",
            description: "本次对话中，AI 可直接修改地图草稿（包括删除图层），并向当前模型发送要素属性和地图截图。仅对可信服务开启。",
            confirmText: "开启完全访问权限",
            cancelText: "取消",
          }))) return
          session.setState({ approval: key })
        }}>
          {(["ask", "assisted", "full"] as const).map(key => {
            const { label, detail, icon: OptionIcon } = modes[key]
            return (
              <DropdownMenuRadioItem key={key} value={key} variant={key === "full" ? "destructive" : "default"} closeOnClick>
                <OptionIcon />
                <span className="grid flex-1 gap-1 whitespace-normal">
                  <span>{label}</span>
                  <span className={key === "full" ? "text-body-sm" : "text-body-sm text-muted-foreground"}>{detail}</span>
                </span>
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
