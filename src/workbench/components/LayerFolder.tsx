import type { ListPosition } from "./LayerWindow"
import { folderIcon, FolderIcons } from "./FolderIcons"
import React from "react"
import { useTranslation } from "react-i18next"
import { useDraggable } from "@dnd-kit/react"
import { IconGripVertical, IconChevronDown, IconChevronRight, IconFolder, IconFolderOpen, IconDots, IconEye, IconEyeOff, IconArrowUp, IconArrowDown, IconPencil, IconTrash, IconFolderMinus } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Dialog, DialogContent, DialogBody, DialogFooter } from "../ui/components/dialog"
import { DropdownMenuSeparator, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/components/dropdown-menu"
import { cn } from "../lib/utils"

export function FolderName({ name = "", names, onClose, ...aria }: ListPosition & {
  name?: string
  names: string[]
  onClose: (name?: string) => void
}) {
  const { t } = useTranslation()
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
        <Input ref={input} controlSize="sm" aria-label={t("Group name")} placeholder={t("Enter group name")} value={value}
          onFocus={e => e.target.select()} onChange={e => setValue(e.target.value)}
          onKeyDown={e => { if (e.key === "Escape") onClose() }}
          className="min-w-0 flex-1" />
        <Button type="submit" size="xs" disabled={!trimmed || duplicate}>{t("OK")}</Button>
        <Button type="button" size="xs" variant="ghost" onClick={() => onClose()}>{t("Cancel")}</Button>
      </form>
      {duplicate && <span className="text-body-sm text-destructive">{t("Group name already exists")}</span>}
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
  const { t } = useTranslation()
  const id = -position - 1
  const drag = useDraggable({ id, data: { name, count } })
  const Chevron = collapsed ? IconChevronRight : IconChevronDown
  const [choosing, setChoosing] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const selected = folderIcon(icon)
  const Folder = selected?.[2] ?? (collapsed ? IconFolder : IconFolderOpen)
  const Eye = hidden ? IconEyeOff : IconEye
  const [deletePrefix, deleteSuffix] = t('Are you sure you want to delete folder "{{name}}"?', { name: "\0" }).split("\0")
  return (
    <li {...aria} data-group-name={name} data-position={position} className={cn("mx-1.5 rounded-md border border-transparent px-1 text-body-md hover:bg-accent/50",
      drag.isDragSource && "opacity-50")}>
      <div className="flex h-8 items-center">
        <button type="button" ref={drag.ref}
          title={t("Drag to reorder group")} aria-label={t("Drag to reorder group {{name}}", { name })}
          className="flex h-full w-4 shrink-0 touch-none cursor-grab items-center text-muted-foreground hover:text-primary active:cursor-grabbing">
          <IconGripVertical className="size-3.5" />
        </button>
        <Button variant="plain" size="inline" type="button" data-wd-key={`layer-list-group:${name}`} aria-expanded={!collapsed} title={name} onClick={onCollapse}
          className="min-w-0 flex-1 justify-start">
          <Chevron className="size-3 shrink-0" />
          <Folder aria-label={selected ? t(selected[1]) : undefined} className="size-4 shrink-0 text-primary" />
          <span className="truncate font-medium">{name}</span>
          <span className="text-body-sm text-muted-foreground">{count}</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="icon-xs" variant="ghost" aria-label={t("More group actions")} />}>
            <IconDots />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setChoosing(true)}><IconFolder />{t("Change icon")}</DropdownMenuItem>
            <DropdownMenuItem onClick={onRename}><IconPencil />{t("Rename")}</DropdownMenuItem>
            <DropdownMenuItem disabled={position === total - 1} onClick={() => onMove(1)}><IconArrowUp />{t("Move group up")}</DropdownMenuItem>
            <DropdownMenuItem disabled={position === 0} onClick={() => onMove(-1)}><IconArrowDown />{t("Move group down")}</DropdownMenuItem>
            <DropdownMenuItem onClick={onUngroup}><IconFolderMinus />{t("Ungroup")}</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
              <IconTrash />{t("Delete folder")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon-xs" variant="subtle" disabled={!count} title={hidden ? t("Show group") : t("Hide group")}
          aria-label={hidden ? t("Show group") : t("Hide group")} onClick={onVisibility}><Eye /></Button>
      </div>
      {deleting && (
        <Dialog open onOpenChange={setDeleting}>
          <DialogContent title={t("Delete folder?")} width={420}>
            <DialogBody className="break-words">
              {deleteSuffix !== undefined ? (
                <>{deletePrefix}<strong className="break-all">{name}</strong>{deleteSuffix}</>
              ) : (
                t('Are you sure you want to delete folder "{{name}}"?', { name })
              )}
              {count > 0 && (
                <p className="mt-2 text-destructive">{t("All {{count}} layers inside it will also be deleted.", { count })}</p>
              )}
            </DialogBody>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(false)}>{t("Cancel")}</Button>
              <Button variant="destructive-solid" onClick={() => {
                setDeleting(false)
                onDelete()
              }}>{t("Confirm delete")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {choosing && <FolderIcons name={name} value={icon} onClose={() => setChoosing(false)}
        onChoose={id => {
          setChoosing(false)
          if (id !== icon) onIcon(id)
        }} />}
      {!collapsed && !count && <div className="pb-2 text-center text-body-sm text-muted-foreground">{t("Drag layers here")}</div>}
    </li>
  )
}
