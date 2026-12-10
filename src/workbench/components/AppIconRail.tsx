import type { FC, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { IconStack2, IconBraces, IconDatabase, IconSettings } from "@tabler/icons-react"
import { Button } from "../ui/components/button"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

type IconRailProps = {
  onViewChange: (view: "layers" | "settings" | "sources" | "codeEditor") => void
}

const IconRailItem: FC<{
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
}> = ({ active, onClick, icon, label }) => (
  <Button
    type="button"
    variant="navigation"
    aria-pressed={active}
    size="rail"
    className="relative"
    onClick={onClick}
    title={label}
  >
    {icon}
    <span className="text-body-sm leading-none font-medium">{label}</span>
  </Button>
)

const AppIconRail: FC<IconRailProps> = ({ onViewChange }) => {
  const { t } = useTranslation()
  const activeView = useEditorUiStore((state) => state.activeSideView)
  return (
    <div className="relative z-10 flex h-full w-16 shrink-0 flex-col items-center border-r border-border bg-card py-2">
      <div className="flex w-full flex-col gap-2 px-2">
        <IconRailItem
          active={activeView === "layers"}
          onClick={() => onViewChange("layers")}
          icon={<IconStack2 stroke={1.75} size={20} />}
          label={t("Layers")}
        />
        <IconRailItem
          active={activeView === "sources"}
          onClick={() => onViewChange("sources")}
          icon={<IconDatabase stroke={1.75} size={20} />}
          label={t("Data Sources")}
        />
        <IconRailItem
          active={activeView === "codeEditor"}
          onClick={() => onViewChange("codeEditor")}
          icon={<IconBraces stroke={1.75} size={20} />}
          label={t("Code")}
        />
        <IconRailItem
          active={activeView === "settings"}
          onClick={() => onViewChange("settings")}
          icon={<IconSettings stroke={1.75} size={20} />}
          label={t("Settings")}
        />
      </div>
    </div>
  )
}

export default AppIconRail
