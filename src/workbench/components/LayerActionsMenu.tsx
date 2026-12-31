import { IconArrowDown, IconArrowUp, IconCopy, IconDots, IconEye, IconEyeOff, IconFolder, IconFolderMinus, IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import type { OnMoveLayerCallback } from "../lib/definitions"
import { Button } from "../ui/components/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuSub, DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "../ui/components/dropdown-menu"

export type LayerMenuOptions = {
  folders?: string[]
  folder?: string
  onFile?: (index: number, name?: string) => void
  isFirstLayer?: boolean
  isLastLayer?: boolean
  onMoveLayer?: OnMoveLayerCallback
}

type MenuProps = LayerMenuOptions & {
  layerIndex: number
  rowId?: string
  hidden: boolean
  onLayerCopy(index: number): unknown
  onLayerDestroy(index: number): unknown
  onLayerVisibilityToggle(index: number): unknown
}

export function LayerActionsMenu(props: MenuProps) {
  const { rowId } = props
  const { t } = useTranslation()
  const label = t("More layer actions")
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={
        <Button type="button" variant="ghost" size={rowId !== undefined ? "icon-xs" : "icon-sm"}
          aria-label={label} title={label} data-wd-key={rowId !== undefined ? "layer-list-item:" + rowId + ":more" : "skip-target-layer-editor"} />
      }>
        <IconDots size={16} stroke={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-33">
        <LayerMenuItems {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Only enumerate folders and translate menu actions once the portal mounts.
function LayerMenuItems({
  layerIndex, rowId, hidden, folders, folder, onFile, onMoveLayer,
  isFirstLayer, isLastLayer, onLayerCopy, onLayerDestroy, onLayerVisibilityToggle,
}: MenuProps) {
  const { t } = useTranslation()
  const row = rowId !== undefined
  const key = (suffix: string, editorKey: string) => row ? "layer-list-item:" + rowId + ":" + suffix : editorKey
  const Visibility = hidden ? IconEye : IconEyeOff
  return (
    <DropdownMenuGroup>
      <DropdownMenuItem data-wd-key={key("copy", "menu-duplicate-layer")} onClick={() => onLayerCopy(layerIndex)}>
        <IconCopy />{t("Duplicate layer")}
      </DropdownMenuItem>
      <DropdownMenuItem data-wd-key={key("visibility", "menu-hide-layer")} onClick={() => onLayerVisibilityToggle(layerIndex)}>
        <Visibility />{hidden ? t("Show layer") : t("Hide layer")}
      </DropdownMenuItem>
      {onMoveLayer && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isLastLayer} data-wd-key={key("up", "menu-move-layer-up")}
          onClick={() => onMoveLayer({ oldIndex: layerIndex, newIndex: layerIndex + 1 })}>
          <IconArrowUp />{t("Move layer up")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isFirstLayer} data-wd-key={key("down", "menu-move-layer-down")}
          onClick={() => onMoveLayer({ oldIndex: layerIndex, newIndex: layerIndex - 1 })}>
          <IconArrowDown />{t("Move layer down")}
        </DropdownMenuItem>
      </>}
      {onFile && folders?.some(name => name !== folder) && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger><IconFolder />{t("Move to group")}</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
            {folders.filter(name => name !== folder).map(name => (
              <DropdownMenuItem key={name} onClick={() => onFile(layerIndex, name)}>
                <span className="max-w-48 truncate">{name}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}
      {onFile && folder && (
        <DropdownMenuItem onClick={() => onFile(layerIndex)}>
          <IconFolderMinus />{t("Remove from group")}
        </DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" data-wd-key={key("delete", "menu-delete-layer")} onClick={() => onLayerDestroy(layerIndex)}>
        <IconTrash />{t("Delete layer")}
      </DropdownMenuItem>
    </DropdownMenuGroup>
  )
}
