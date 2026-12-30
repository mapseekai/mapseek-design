import { StorageIndicator } from "./StorageIndicator"
import { useWorkbenchStorage } from "../lib/workbench-storage"
import type * as ReactTypes from "react"
import logoUrl from "../assets/mapseek-mark.svg?url"
import {
  IconBraces,
  IconCircleCheck,
  IconCircleX,
  IconClick,
  IconDeviceFloppy,
  IconDots,
  IconFolderOpen,
  IconLayoutSidebar,
  IconMaximize,
  IconPhoto,
  IconPointFilled,
  IconRefresh,
} from "@tabler/icons-react"
import { ProductLogo } from "../ui/blocks/product-logo/index"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"
import { cn } from "../ui/lib/utils"
import { Button } from "../ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { Input } from "../ui/components/input"
import { Separator } from "../ui/components/separator"
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/components/tooltip"
import type { FC, ReactNode } from "react"
import { type WithTranslation, withTranslation } from "react-i18next"
import { type StyleSpecificationWithId } from "../lib/definitions"

export type MapState =
  | "map"
  | "inspect"
  | "filter-achromatopsia"
  | "filter-deuteranopia"
  | "filter-protanopia"
  | "filter-tritanopia"
export type ModalTypes =
  | "settings"
  | "sources"
  | "open"
  | "shortcuts"
  | "export"
  | "debug"
  | "globalState"
  | "codeEditor"
export type SaveStatus = "idle" | "saving" | "success" | "error"

export type WorkbenchToolbarMenuItem = {
  id: string
  label: string
  icon?: ReactNode
  disabled?: boolean
  variant?: "default" | "destructive"
  onSelect(): void
}

type AppToolbarInternalProps = {
  mapStyle: StyleSpecificationWithId
  onStyleNameChange?: (name: string) => void
  previewing?: boolean
  onTogglePanels?(): void
  saveDisabled?: boolean
  saveStatus?: SaveStatus
  saveTime?: string
  inspectModeEnabled?: boolean
  onStyleChanged?: (style: StyleSpecificationWithId) => void
  onStyleOpen?: (style: StyleSpecificationWithId) => void
  sources?: object
  primaryAction?: ReactNode
  moreActions?: readonly WorkbenchToolbarMenuItem[]
  children?: ReactNode
  onToggleModal?: (modal: ModalTypes) => void
  setMapState?(mapState: MapState): unknown
  onSetMapState?(mapState: MapState): unknown
  mapState?: MapState
  onSave?(): Promise<void>
  onExportJson?(): void
  onExportPng?(): void
  exportPngDisabled?: boolean
} & WithTranslation

export const AppToolbarInternal: FC<AppToolbarInternalProps> = ({
  t,
  mapStyle,
  onStyleNameChange,
  saveStatus = "idle",
  previewing,
  onTogglePanels,
  saveDisabled = false,
  saveTime = "",
  inspectModeEnabled = false,
  setMapState,
  onSave,
  onExportJson,
  onExportPng,
  exportPngDisabled = false,
  onToggleModal,
  primaryAction,
  moreActions,
  children,
}) => {
  const handleSave = async () => {
    if (onSave) {
      await onSave()
    }
  }

  const uiStore = useEditorUiApi()
  const storage = useWorkbenchStorage()
  const panelsVisible = useEditorUiStore((state) => state.panelsVisible) || !!onTogglePanels
  const previewLabel = t(panelsVisible ? "Show map" : "Show panels")
  const currentName = mapStyle.name ?? ""
  const statusLabel =
    saveStatus === "saving"
      ? t("Saving")
      : saveStatus === "success"
        ? t("Saved")
        : saveStatus === "error"
          ? t("Save failed")
          : t("Unsaved")
  const extraItems = moreActions?.length ? moreActions : undefined

  return (
    <nav className="absolute top-0 left-0 z-30 h-12 w-full border-b border-border bg-card text-foreground">
      <div className="flex h-full items-center justify-between gap-1 overflow-x-auto px-1.5 @min-[40rem]/workbench:gap-3 @min-[40rem]/workbench:px-3">
        <div className="flex min-w-max flex-1 items-center gap-1 @min-[40rem]/workbench:gap-2">
          <div className="hidden shrink-0 items-center gap-3 @min-[48rem]/workbench:flex">
            <ProductLogo src={logoUrl} alt="" label="Mapseek Design" textClassName="hidden @min-[96rem]/workbench:block" size={26} />
            <Separator orientation="vertical" className="h-5" />
          </div>
          <Tooltip content={t("Open Style")} side="bottom">
            <Button
              size="toolbar"
              variant="subtle"
              aria-label={t("Open Style")}
              disabled={previewing}
              onClick={() => onToggleModal?.("open")}
            >
              <IconFolderOpen className="size-4" stroke={1.75} />
              <span className="hidden @min-[80rem]/workbench:inline">{t("Open Style")}</span>
            </Button>
          </Tooltip>
          <Input
            controlSize="sm"
            className="hidden min-w-24 max-w-36 flex-1 @min-[40rem]/workbench:block"
            readOnly={previewing}
            value={currentName}
            onChange={(event) => onStyleNameChange?.(event.target.value)}
            placeholder={t("Style Name")}
            aria-label={t("Style Name")}
          />
          <output
            className={cn(
              "hidden shrink-0 items-center gap-1 text-body-sm whitespace-nowrap text-muted-foreground @min-[64rem]/workbench:flex",
              saveStatus === "error" && "text-destructive",
            )}
          >
            {saveStatus === "saving" ? (
              <IconRefresh size={14} stroke={1.75} className="animate-spin" />
            ) : saveStatus === "success" ? (
              <IconCircleCheck size={14} stroke={1.75} className="text-primary" />
            ) : saveStatus === "error" ? (
              <IconCircleX size={14} stroke={1.75} />
            ) : (
              <IconPointFilled size={11} className="text-warning" />
            )}
            {statusLabel}
            {saveTime && <span className="hidden tabular-nums @min-[96rem]/workbench:inline">{saveTime}</span>}
          </output>
          {storage && <StorageIndicator storage={storage} />}
        </div>
        {children}
        <div className="flex shrink-0 items-center gap-0.5 @min-[40rem]/workbench:gap-1.5">
          <Tooltip content={previewLabel} side="bottom">
            <Button
              size="toolbar"
              variant="ghost"
              aria-label={previewLabel}
              aria-pressed={!panelsVisible}
              onClick={onTogglePanels ?? (() => uiStore.getState().setPanelsVisible(!panelsVisible))}
            >
              {panelsVisible ? <IconMaximize stroke={1.75} /> : <IconLayoutSidebar stroke={1.75} />}
              <span className="hidden @min-[80rem]/workbench:inline">{previewLabel}</span>
            </Button>
          </Tooltip>
          <Separator orientation="vertical" className="mx-1 hidden h-4 @min-[40rem]/workbench:block" />
          {setMapState && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="toolbar"
                    variant={inspectModeEnabled ? "secondary" : "outline"}
                    aria-label={t("Inspect features")}
                    aria-pressed={inspectModeEnabled}
                    onClick={() => setMapState(inspectModeEnabled ? "map" : "inspect")}
                  />
                }
              >
                <IconClick data-icon="inline-start" stroke={1.75} />
                <span className="hidden @min-[80rem]/workbench:inline">{t("Inspect features")}</span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("Inspect features")}</TooltipContent>
            </Tooltip>
          )}
          <Tooltip content={t("Save")} side="bottom">
            <Button
              size="toolbar"
              aria-label={t("Save")}
              onClick={handleSave}
              disabled={saveStatus === "saving" || saveDisabled}
            >
              <IconDeviceFloppy data-icon="inline-start" size={14} stroke={1.75} />
              <span className="hidden @min-[80rem]/workbench:inline">{t("Save")}</span>
            </Button>
          </Tooltip>
          {primaryAction}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  size="toolbar"
                  variant="outline"
                  aria-label={t("More actions")}
                  title={t("More actions")}
                />
              }
            >
              <IconDots size={15} stroke={1.75} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t("Export")}</DropdownMenuLabel>
                <DropdownMenuItem
                  disabled={!onExportJson || previewing}
                  onClick={() => onExportJson?.()}
                >
                  <IconBraces size={14} stroke={1.75} />
                  {t("Style JSON")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!onExportPng || exportPngDisabled || previewing}
                  onClick={() => onExportPng?.()}
                >
                  <IconPhoto size={14} stroke={1.75} />
                  {t("Map image (PNG)")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {extraItems && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    {extraItems.map((item) => (
                      <DropdownMenuItem
                        key={item.id}
                        disabled={item.disabled}
                        variant={item.variant}
                        onClick={item.onSelect}
                      >
                        {item.icon}
                        {item.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </nav>
  )
}

const AppToolbar: ReactTypes.ComponentType<
  Omit<ReactTypes.ComponentProps<typeof AppToolbarInternal>, keyof WithTranslation>
> = withTranslation()(AppToolbarInternal)
export default AppToolbar
