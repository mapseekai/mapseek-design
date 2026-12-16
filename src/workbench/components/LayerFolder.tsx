import React from "react"
import { useDroppable } from "@dnd-kit/core"
import { IconChevronDown, IconChevronRight, IconFolder, IconFolderOpen, IconDots, IconEye, IconEyeOff, IconArrowUp, IconArrowDown, IconPencil, IconFolderMinus } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/components/dropdown-menu"
import { cn } from "../lib/utils"

export function FolderName({ name = "", names, onClose }: {
  name?: string
  names: string[]
  onClose: (name?: string) => void
}) {
  const [value, setValue] = React.useState(name)
  const input = React.useRef<HTMLInputElement>(null)
  React.useLayoutEffect(() => { input.current?.focus() }, [])
  const trimmed = value.trim()
  const duplicate = trimmed !== name && names.includes(trimmed)
  return (
    <li className="mx-2 py-1">
      <form className="flex items-center gap-1" onSubmit={e => {
        e.preventDefault()
        if (trimmed && !duplicate) onClose(trimmed)
      }}>
        <IconFolder className="size-4 shrink-0 text-primary" />
        <input ref={input} aria-label="分组名称" placeholder="输入分组名称" value={value}
          onFocus={e => e.target.select()} onChange={e => setValue(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape") onClose() }}
          className="h-7 min-w-0 flex-1 border border-input px-1 text-body-md focus:border-primary focus:outline-none" />
        <Button type="submit" size="xs" disabled={!trimmed || duplicate}>确定</Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => onClose()}>取消</Button>
      </form>
      {duplicate && <span className="text-body-sm text-destructive">分组名称已存在</span>}
    </li>
  )
}

export function LayerFolder({ name, count, collapsed, hidden, position, total, onCollapse, onVisibility, onRename, onMove, onUngroup }: {
  name: string
  count: number
  collapsed: boolean
  hidden: boolean
  position: number
  total: number
  onCollapse(): void
  onVisibility(): void
  onRename(): void
  onMove(direction: number): void
  onUngroup(): void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: -position - 1 })
  const Chevron = collapsed ? IconChevronRight : IconChevronDown
  const Folder = collapsed ? IconFolder : IconFolderOpen
  const Eye = hidden ? IconEyeOff : IconEye
  return (
    <li ref={setNodeRef} className={cn("mx-1.5 border border-transparent bg-muted/50 px-1 text-body-md",
      isOver && "border-primary bg-selection-bg text-primary")}>
      <div className="flex h-8 items-center">
        <button type="button" aria-expanded={!collapsed} title={name} onClick={onCollapse}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-left">
          <Chevron className="size-3 shrink-0" />
          <Folder className="size-4 shrink-0 text-primary" />
          <span className="truncate font-medium">{name}</span>
          <span className="text-body-sm text-muted-foreground">{count}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label="更多分组操作" />}>
            <IconDots />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onRename}><IconPencil />重命名</DropdownMenuItem>
            <DropdownMenuItem disabled={position === total - 1} onClick={() => onMove(1)}><IconArrowUp />上移分组</DropdownMenuItem>
            <DropdownMenuItem disabled={position === 0} onClick={() => onMove(-1)}><IconArrowDown />下移分组</DropdownMenuItem>
            <DropdownMenuItem onClick={onUngroup}><IconFolderMinus />解散分组</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon-xs" variant="subtle" disabled={!count} title={hidden ? "显示分组" : "隐藏分组"}
          aria-label={hidden ? "显示分组" : "隐藏分组"} onClick={onVisibility}><Eye /></Button>
      </div>
      {!collapsed && !count && <div className="pb-2 text-center text-body-sm text-muted-foreground">拖动图层到此处</div>}
    </li>
  )
}
