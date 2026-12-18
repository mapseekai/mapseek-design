import type { ListPosition } from "./LayerWindow"
import { folderIcon, FolderIcons } from "./FolderIcons"
import React from "react"
import { useDraggable } from "@dnd-kit/react"
import { IconGripVertical, IconChevronDown, IconChevronRight, IconFolder, IconFolderOpen, IconDots, IconEye, IconEyeOff, IconArrowUp, IconArrowDown, IconPencil, IconTrash, IconFolderMinus } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Dialog, DialogContent, DialogBody, DialogFooter } from "../ui/components/dialog"
import { DropdownMenuSeparator, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/components/dropdown-menu"
import { cn } from "../lib/utils"

export function FolderName({ name = "", names, onClose, ...aria }: ListPosition & {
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
    <li {...aria} className="mx-2 py-1">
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

export function LayerFolder({ icon, onIcon, name, count, collapsed, hidden, position, total, onCollapse, onVisibility, onRename, onMove, onUngroup, onDelete, ...aria }: ListPosition & {
  name: string
  icon?: string
  onIcon(icon?: string): void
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
  onDelete(): void
}) {
  const id = -position - 1
  const drag = useDraggable({ id, data: { name, count } })
  const Chevron = collapsed ? IconChevronRight : IconChevronDown
  const [choosing, setChoosing] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const selected = folderIcon(icon)
  const Folder = selected?.[2] ?? (collapsed ? IconFolder : IconFolderOpen)
  const Eye = hidden ? IconEyeOff : IconEye
  return (
    <li {...aria} data-group-name={name} data-position={position} className={cn("mx-1.5 border border-transparent bg-muted/50 px-1 text-body-md",
      drag.isDragSource && "opacity-50")}>
      <div className="flex h-8 items-center">
        <button type="button" ref={drag.ref}
          title="拖动分组排序" aria-label={`拖动分组排序 ${name}`}
          className="flex h-full w-4 shrink-0 touch-none cursor-grab items-center text-muted-foreground hover:text-primary active:cursor-grabbing">
          <IconGripVertical className="size-3.5" />
        </button>
        <button type="button" data-wd-key={`layer-list-group:${name}`} aria-expanded={!collapsed} title={name} onClick={onCollapse}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-left">
          <Chevron className="size-3 shrink-0" />
          <Folder aria-label={selected?.[1]} className="size-4 shrink-0 text-primary" />
          <span className="truncate font-medium">{name}</span>
          <span className="text-body-sm text-muted-foreground">{count}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label="更多分组操作" />}>
            <IconDots />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setChoosing(true)}><IconFolder />更换图标</DropdownMenuItem>
            <DropdownMenuItem onClick={onRename}><IconPencil />重命名</DropdownMenuItem>
            <DropdownMenuItem disabled={position === total - 1} onClick={() => onMove(1)}><IconArrowUp />上移分组</DropdownMenuItem>
            <DropdownMenuItem disabled={position === 0} onClick={() => onMove(-1)}><IconArrowDown />下移分组</DropdownMenuItem>
            <DropdownMenuItem onClick={onUngroup}><IconFolderMinus />解散分组</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
              <IconTrash />删除文件夹
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon-xs" variant="subtle" disabled={!count} title={hidden ? "显示分组" : "隐藏分组"}
          aria-label={hidden ? "显示分组" : "隐藏分组"} onClick={onVisibility}><Eye /></Button>
      </div>
      {deleting && (
        <Dialog open onOpenChange={setDeleting}>
          <DialogContent title="删除文件夹？" width={420}>
            <DialogBody className="break-words">
              确定删除文件夹「<strong className="break-all">{name}</strong>」吗？
              {count > 0 && (
                <p className="mt-2 text-destructive">其中的 {count} 个图层也会全部删除。</p>
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(false)}>取消</Button>
              <Button variant="destructive-solid" onClick={() => {
                setDeleting(false)
                onDelete()
              }}>确认删除</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {choosing && <FolderIcons name={name} value={icon} onClose={() => setChoosing(false)}
        onChoose={id => {
          setChoosing(false)
          if (id !== icon) onIcon(id)
        }} />}
      {!collapsed && !count && <div className="pb-2 text-center text-body-sm text-muted-foreground">拖动图层到此处</div>}
    </li>
  )
}
