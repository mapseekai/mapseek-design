import { preloadJsonEditor } from "./InputJson"
import type { FC } from "react"
import { useTranslation } from "react-i18next"
import {
  IconBraces,
  IconDatabase,
  IconIcons,
  IconPalette,
  IconSettings,
  IconStack2,
  IconTypography,
} from "@tabler/icons-react"
import { type AppSideView, useEditorUiStore } from "../lib/store/editor-ui-store"
import { Button } from "../ui/components/button"
import { Tooltip } from "../ui/components/tooltip"

type IconRailProps = {
  onPreload?: (view: AppSideView) => void
  onViewChange: (view: AppSideView) => void
}

const AppIconRail: FC<IconRailProps> = ({ onViewChange, onPreload }) => {
  const { t } = useTranslation()
  const activeView = useEditorUiStore((state) => state.activeSideView)
  function preload(view: AppSideView) {
    if (view === "codeEditor") preloadJsonEditor()
    else onPreload?.(view)
  }
  const items: [AppSideView, typeof IconStack2, string][] = [
    ["layers", IconStack2, t("Layers")],
    ["sources", IconDatabase, t("Data Sources")],
    ["fonts", IconTypography, t("Fonts")],
    ["icons", IconIcons, t("Icons")],
    ["styles", IconPalette, t("Styles")],
    ["codeEditor", IconBraces, t("Code")],
    ["settings", IconSettings, t("Settings")],
  ]
  return (
    <nav
      aria-label={t("Editor panels")}
      className="relative z-10 flex h-full w-14 shrink-0 flex-col gap-1 overflow-y-auto border-e border-border bg-background px-1.5 py-2"
    >
      {items.map(([view, Icon, label]) => (
        <Tooltip key={view} content={label} side="right">
          <Button
            onPointerEnter={() => preload(view)}
            onFocus={() => preload(view)}
            type="button"
            variant="navigation"
            aria-pressed={activeView === view}
            size="rail"
            className="max-sm:h-10"
            onClick={() => onViewChange(view)}
          >
            <Icon aria-hidden="true" stroke={1.75} className="size-4.5" />
            <span className="max-w-full shrink-0 truncate text-body-xs leading-tight font-medium">
              {label}
            </span>
          </Button>
        </Tooltip>
      ))}
    </nav>
  )
}

export default AppIconRail
