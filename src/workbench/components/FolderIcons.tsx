import {
  IconAnchor, IconBolt, IconBox, IconBuilding, IconBuildingBridge, IconBuildingCommunity,
  IconBuildingFactory, IconBuildingHospital, IconBus, IconCompass, IconFlag, IconFolder,
  IconGridDots, IconLayersIntersect, IconLeaf, IconLine, IconMap2, IconMapPin, IconMapPins,
  IconMountain, IconParking, IconPlane, IconPoint, IconPolygon, IconRipple, IconRoad,
  IconRoute, IconSatellite, IconSchool, IconShoppingCart, IconTextSize, IconTrain,
  IconTrees, IconWorld, IconCheck, IconRestore,
} from "@tabler/icons-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Dialog, DialogContent, DialogBody, DialogTitle } from "../ui/components/dialog"
import { Button } from "../ui/components/button"
import { cn } from "../lib/utils"

const categories = [
  ["Base geography", [
    ["map", "Basemap", IconMap2], ["boundary", "Admin divisions", IconFlag], ["world", "National border", IconWorld],
    ["place", "Place name", IconTextSize], ["building", "Building", IconBuilding], ["settlement", "Settlement", IconBuildingCommunity],
  ]],
  ["Natural environment", [
    ["water", "Water system", IconRipple], ["terrain", "Terrain", IconMountain], ["forest", "Woodland", IconTrees],
    ["vegetation", "Vegetation", IconLeaf], ["landuse", "Land use", IconLayersIntersect], ["imagery", "Satellite imagery", IconSatellite],
  ]],
  ["Transportation", [
    ["road", "Road", IconRoad], ["rail", "Railway", IconTrain], ["bus", "Bus", IconBus],
    ["bridge", "Bridge", IconBuildingBridge], ["airport", "Airport", IconPlane], ["port", "Port", IconAnchor],
    ["parking", "Parking", IconParking], ["route", "Route", IconRoute],
  ]],
  ["Facilities & services", [
    ["poi", "POI", IconMapPin], ["industry", "Industry", IconBuildingFactory], ["power", "Power", IconBolt],
    ["medical", "Medical", IconBuildingHospital], ["education", "Education", IconSchool], ["commerce", "Commerce", IconShoppingCart],
  ]],
  ["Spatial data", [
    ["point", "Point", IconPoint], ["line", "Line", IconLine], ["polygon", "Area", IconPolygon],
    ["grid", "Grid", IconGridDots], ["model", "3D model", IconBox], ["survey", "Survey", IconCompass],
    ["cluster", "Point clustering", IconMapPins],
  ]],
] as const

type IconEntry = (typeof categories)[number][1][number]
const allIcons = categories.flatMap<IconEntry>(([, items]) => items)
const filters = [["All icons", allIcons], ...categories] as const

export function folderIcon(id?: string) {
  return allIcons.find(([key]) => key === id)
}

export function FolderIcons({ name, value, onChoose, onClose }: {
  name: string
  value?: string
  onChoose(id?: string): void
  onClose(): void
}) {
  const { t } = useTranslation()
  const [category, setCategory] = useState(0)
  const selected = folderIcon(value)
  const CurrentIcon = selected?.[2] ?? IconFolder
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent width="min(42rem, calc(100vw - 2rem))">
        <div className="flex min-w-0 shrink-0 items-center gap-3 border-b border-border py-3 pl-4 pr-12">
          <DialogTitle className="shrink-0">{t("Change group icon")}</DialogTitle>
          <span className="flex min-w-0 items-center gap-1.5 border-l border-border pl-3 text-body-md text-muted-foreground">
            <CurrentIcon className="size-4 shrink-0 text-primary" stroke={1.75} aria-hidden />
            <span className="truncate" title={name}>{name}</span>
          </span>
          <Button size="sm" variant="subtle" className="ml-auto"
            disabled={!value} onClick={() => onChoose()}>
            <IconRestore />{t("Reset to default")}
          </Button>
        </div>
        <DialogBody padding="none" className="sm:flex">
          <fieldset aria-label={t("Icon categories")}
            className="grid shrink-0 grid-cols-3 gap-1 border-b border-border bg-muted/50 p-2 sm:flex sm:w-33 sm:flex-col sm:border-r sm:border-b-0 sm:py-4">
            {filters.map(([label, icons], index) => (
              <Button key={label} type="button" aria-pressed={category === index}
                onClick={() => setCategory(index)}
                variant="ghost" size="lg" tone="muted" selected={category === index} className="min-w-0 sm:justify-between">
                {t(label)}
                <span aria-hidden className="text-body-xs tabular-nums opacity-80">{icons.length}</span>
              </Button>
            ))}
          </fieldset>
          <fieldset key={category} aria-label={t(filters[category][0])}
            className="grid min-w-0 flex-1 grid-cols-icons-sm content-start gap-1 overflow-y-auto p-3 sm:h-88 sm:grid-cols-7">
            {filters[category][1].map(([id, text, Icon]) => (
              <Button key={id} type="button" aria-pressed={value === id} onClick={() => onChoose(id)}
                variant="card" size="tile" selected={value === id} className="relative min-w-0">
                <Icon className={cn("size-5.5", value !== id && "text-foreground")} stroke={1.65} aria-hidden />
                {t(text)}
                {value === id && <IconCheck className="absolute top-1 right-1 size-3" stroke={2.5} aria-hidden />}
              </Button>
            ))}
          </fieldset>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
