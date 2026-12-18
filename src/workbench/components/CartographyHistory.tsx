import { useState } from "react"
import { IconArrowLeft, IconTrash, IconMessages } from "@tabler/icons-react"
import { useConfirm } from "../ui/components/confirm-dialog"
import { Button } from "../ui/components/button"
import { deleteChat, readChats, type ChatRecord } from "../lib/cartography-history"
import type { ModelProfile } from "../lib/store/cartography-session"

export function CartographyHistory({
  profile,
  map,
  active,
  onSelect,
  onBack,
  onDelete,
}: {
  profile?: ModelProfile
  map: string
  active?: string
  onSelect: (chat: ChatRecord) => void
  onBack: () => void
  onDelete: () => void
}) {
  const confirm = useConfirm()
  const [chats, setChats] = useState(() => {
    try {
      return profile ? readChats(profile.id, map) : []
    } catch {
      return null
    }
  })
  const [error, setError] = useState("")
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-body-sm">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon-sm" aria-label="返回对话" onClick={onBack}>
          <IconArrowLeft />
        </Button>
        <span className="text-body-md-strong">历史对话</span>
        <span className="ms-auto truncate text-muted-foreground">{profile?.name}</span>
      </div>
      <p className="text-muted-foreground">
        当前地图和模型的对话保存在本机。继续对话不会恢复旧地图或图片附件。
      </p>
      {(!chats || error) && (
        <p role="alert" className="text-destructive">
          {error || "无法读取本地对话"}
        </p>
      )}
      {chats?.length === 0 && (
        <div className="my-auto flex flex-col items-center gap-2 text-muted-foreground">
          <IconMessages />
          暂无历史对话
        </div>
      )}
      <div className="divide-y divide-border">
        {chats?.map((chat) => {
          const title = chat.messages.find((m) => m.role === "user")?.content.split("\n")[0] || "地图对话"
          return (
            <div key={chat.id} className="flex items-center gap-1 py-1">
              <Button
                variant={chat.id === active ? "highlight" : "ghost"}
                size="item"
                className="min-w-0 flex-1 justify-start text-start"
                onClick={() => onSelect(chat)}
              >
                <span className="grid min-w-0 gap-1">
                  <span className="truncate" title={title}>
                    {title}
                  </span>
                  <span className="truncate text-body-sm text-muted-foreground">
                    {new Date(chat.updated).toLocaleString("zh-CN", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}{" "}
                    · {chat.messages.filter((m) => m.role === "user").length} 轮
                    {chat.id === active ? " · 当前" : ""}
                  </span>
                </span>
              </Button>
              <Button
                size="icon-sm"
                variant="destructive-ghost"
                aria-label={"删除对话 " + title}
                onClick={async () => {
                  if (
                    profile &&
                    (await confirm({
                      title: "删除这条对话？",
                      description: "对话记录将从本机删除，地图样式保持不变。",
                      confirmText: "删除",
                      cancelText: "取消",
                    }))
                  ) {
                    try {
                      deleteChat(profile.id, map, chat.id)
                      setChats((list) => list?.filter((c) => c.id !== chat.id) ?? null)
                      if (chat.id === active) onDelete()
                    } catch {
                      setError("无法删除本地对话")
                    }
                  }
                }}
              >
                <IconTrash />
              </Button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
