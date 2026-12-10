import type * as ReactTypes from "react"
import logoUrl from "../assets/mapseek-mark.png?url"
import {
  IconCircleCheck,
  IconCircleX,
  IconClick,
  IconCloudUpload,
  IconDeviceFloppy,
  IconPointFilled,
  IconRefresh,
} from "@tabler/icons-react"
import { ProductLogo } from "../ui/blocks/product-logo/index"
import { Badge } from "../ui/components/badge"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { Tooltip } from "../ui/components/tooltip"
import type { FC, ReactNode } from "react"
//@ts-ignore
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

type AppToolbarInternalProps = {
  mapStyle: StyleSpecificationWithId
  onStyleNameChange?: (name: string) => void
  saveDisabled?: boolean
  saveStatus?: SaveStatus
  saveTime?: string
  inspectModeEnabled?: boolean
  onStyleChanged?: (style: StyleSpecificationWithId) => void
  onStyleOpen?: (style: StyleSpecificationWithId) => void
  sources?: object
  children?: ReactNode
  onToggleModal?: (modal: ModalTypes) => void
  setMapState?(mapState: MapState): unknown
  onSetMapState?(mapState: MapState): unknown
  mapState?: MapState
  renderer?: string
  onSave?(): Promise<void>
  onExport?(): void
} & WithTranslation

export const AppToolbarInternal: FC<AppToolbarInternalProps> = ({
  t,
  mapStyle,
  onStyleNameChange,
  saveStatus = "idle",
  saveDisabled = false,
  saveTime = "",
  inspectModeEnabled = false,
  setMapState,
  renderer,
  onSave,
  onExport,
  onToggleModal,
  children,
}) => {
  const handleSave = async () => {
    if (onSave) {
      await onSave()
    }
  }

  const currentName = mapStyle.name ?? ""
  const statusLabel =
    saveStatus === "saving"
      ? t("Saving")
      : saveStatus === "success"
        ? t("Saved")
        : saveStatus === "error"
          ? t("Save failed")
          : t("Unsaved")

  return (
    <nav className="fixed top-0 left-0 z-30 h-12 w-full border-b border-border bg-background text-foreground">
      <div className="flex h-full items-center justify-between gap-1 px-2 sm:gap-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
          <Button size="sm" variant="outline" onClick={() => onToggleModal?.("open")}>
            {t("Open Style")}
          </Button>
          <div className="hidden xl:block">
            <ProductLogo src={logoUrl} alt="" label="Mapseek Design" size={28} />
          </div>
          <div className="hidden h-5 w-px bg-border xl:block" />
          <Input
            controlSize="sm"
            className="min-w-0 max-w-48 flex-1"
            value={currentName}
            onChange={(event) => onStyleNameChange?.(event.target.value)}
            placeholder={t("Style Name")}
            aria-label={t("Style Name")}
          />
          <div className="ml-2 hidden items-center gap-2 lg:flex text-body-sm text-muted-foreground">
            {saveStatus === "saving" ? (
              <Badge variant="secondary">
                <IconRefresh size={11} stroke={1.75} className="animate-spin" />
                {statusLabel}
              </Badge>
            ) : saveStatus === "success" ? (
              <Badge variant="default">
                <IconCircleCheck size={11} stroke={1.75} />
                {statusLabel}
              </Badge>
            ) : saveStatus === "error" ? (
              <Badge variant="destructive">
                <IconCircleX size={11} stroke={1.75} />
                {statusLabel}
              </Badge>
            ) : (
              <Badge variant="secondary">
                <IconPointFilled size={11} />
                {statusLabel}
              </Badge>
            )}
            {saveTime && <span className="tabular-nums">{saveTime}</span>}
          </div>
        </div>

        {children}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {renderer === "mlgljs" && setMapState && (
            <Tooltip content={t("Inspect features")} side="bottom" asChild>
              <Button
                size="sm"
                variant={inspectModeEnabled ? "secondary" : "outline"}
                aria-label={t("Inspect features")}
                aria-pressed={inspectModeEnabled}
                onClick={() => setMapState(inspectModeEnabled ? "map" : "inspect")}
              >
                <IconClick size={14} stroke={1.75} />
                <span className="hidden sm:inline">{t("Inspect features")}</span>
              </Button>
            </Tooltip>
          )}
          <Button
            size="sm"
            aria-label={t("Save")}
            onClick={handleSave}
            disabled={saveStatus === "saving" || saveDisabled}
          >
            <IconDeviceFloppy data-icon="inline-start" size={14} stroke={1.75} />
            <span className="hidden sm:inline">{t("Save")}</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-label={t("Export")}
            onClick={onExport}
            disabled={!onExport}
          >
            <IconCloudUpload data-icon="inline-start" size={14} stroke={1.75} />
            <span className="hidden sm:inline">{t("Export")}</span>
          </Button>
        </div>
      </div>
    </nav>
  )
}

const AppToolbar: ReactTypes.ComponentType<
  Omit<ReactTypes.ComponentProps<typeof AppToolbarInternal>, keyof WithTranslation>
> = withTranslation()(AppToolbarInternal)
export default AppToolbar
