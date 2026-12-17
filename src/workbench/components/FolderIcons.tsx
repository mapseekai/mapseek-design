import {
  IconAnchor, IconBolt, IconBox, IconBuilding, IconBuildingBridge, IconBuildingCommunity,
  IconBuildingFactory, IconBuildingHospital, IconBus, IconCompass, IconFlag, IconFolder,
  IconGridDots, IconLayersIntersect, IconLeaf, IconLine, IconMap2, IconMapPin, IconMapPins,
  IconMountain, IconParking, IconPlane, IconPoint, IconPolygon, IconRipple, IconRoad,
  IconRoute, IconSatellite, IconSchool, IconShoppingCart, IconTextSize, IconTrain,
  IconTrees, IconWorld, IconCheck, IconRestore,
} from "@tabler/icons-react"
import { useState } from "react"
import { Dialog, DialogContent, DialogBody, DialogTitle } from "../ui/components/dialog"
import { Button } from "../ui/components/button"
import { cn } from "../lib/utils"

const categories = [
  ["基础地理", [
    ["map", "底图", IconMap2], ["boundary", "行政区划", IconFlag], ["world", "国界", IconWorld],
    ["place", "地名", IconTextSize], ["building", "建筑", IconBuilding], ["settlement", "居民地", IconBuildingCommunity],
  ]],
  ["自然环境", [
    ["water", "水系", IconRipple], ["terrain", "地形", IconMountain], ["forest", "林地", IconTrees],
    ["vegetation", "植被", IconLeaf], ["landuse", "土地利用", IconLayersIntersect], ["imagery", "遥感影像", IconSatellite],
  ]],
  ["交通运输", [
    ["road", "道路", IconRoad], ["rail", "铁路", IconTrain], ["bus", "公交", IconBus],
    ["bridge", "桥梁", IconBuildingBridge], ["airport", "机场", IconPlane], ["port", "港口", IconAnchor],
    ["parking", "停车场", IconParking], ["route", "路线", IconRoute],
  ]],
  ["设施与服务", [
    ["poi", "兴趣点", IconMapPin], ["industry", "工业", IconBuildingFactory], ["power", "电力", IconBolt],
    ["medical", "医疗", IconBuildingHospital], ["education", "教育", IconSchool], ["commerce", "商业", IconShoppingCart],
  ]],
  ["空间数据", [
    ["point", "点", IconPoint], ["line", "线", IconLine], ["polygon", "面", IconPolygon],
    ["grid", "格网", IconGridDots], ["model", "三维模型", IconBox], ["survey", "测绘", IconCompass],
    ["cluster", "点聚合", IconMapPins],
  ]],
] as const

type IconEntry = (typeof categories)[number][1][number]
const allIcons = categories.flatMap<IconEntry>(([, items]) => items)
const filters = [["全部图标", allIcons], ...categories] as const

export function folderIcon(id?: string) {
  return allIcons.find(([key]) => key === id)
}

export function FolderIcons({ name, value, onChoose, onClose }: {
  name: string
  value?: string
  onChoose(id?: string): void
  onClose(): void
}) {
  const [category, setCategory] = useState(0)
  const selected = folderIcon(value)
  const CurrentIcon = selected?.[2] ?? IconFolder
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent width="min(42rem, calc(100vw - 2rem))">
        <div className="flex min-w-0 shrink-0 items-center gap-3 border-b border-border py-3 pl-4 pr-12">
          <DialogTitle className="shrink-0">更换分组图标</DialogTitle>
          <span className="flex min-w-0 items-center gap-1.5 border-l border-border pl-3 text-body-md text-muted-foreground">
            <CurrentIcon className="size-4 shrink-0 text-primary" stroke={1.75} aria-hidden />
            <span className="truncate" title={name}>{name}</span>
          </span>
          <Button size="sm" variant="subtle" className="ml-auto"
            disabled={!value} onClick={() => onChoose()}>
            <IconRestore />恢复默认
          </Button>
        </div>
        <DialogBody padding="none" className="sm:flex">
          <fieldset aria-label="图标分类"
            className="grid shrink-0 grid-cols-3 gap-1 border-b border-border bg-muted/50 p-2 sm:flex sm:w-33 sm:flex-col sm:border-r sm:border-b-0 sm:py-4">
            {filters.map(([label, icons], index) => (
              <button key={label} type="button" aria-pressed={category === index}
                onClick={() => setCategory(index)}
                className="flex h-9 cursor-pointer items-center justify-center gap-1 px-1 text-body-sm text-muted-foreground hover:bg-accent focus-visible:outline-primary aria-pressed:bg-selection-bg aria-pressed:font-medium aria-pressed:text-primary sm:justify-between sm:px-3">
                {label}
                <span aria-hidden className="text-body-xs tabular-nums opacity-80">{icons.length}</span>
              </button>
            ))}
          </fieldset>
          <fieldset key={category} aria-label={filters[category][0]}
            className="grid min-w-0 flex-1 grid-cols-icons-sm content-start gap-1 overflow-y-auto p-3 sm:h-88 sm:grid-cols-7">
            {filters[category][1].map(([id, text, Icon]) => (
              <button key={id} type="button" aria-pressed={value === id} onClick={() => onChoose(id)}
                className={cn(
                  "relative flex h-15 cursor-pointer flex-col items-center justify-center gap-1.5 border border-transparent text-body-sm text-muted-foreground transition-colors focus-visible:outline-primary",
                  value === id ? "border-primary bg-selection-bg text-primary" : "hover:border-primary/30 hover:bg-accent hover:text-primary",
                )}>
                <Icon className={cn("size-5.5", value !== id && "text-foreground")} stroke={1.65} aria-hidden />
                {text}
                {value === id && <IconCheck className="absolute top-1 right-1 size-3" stroke={2.5} aria-hidden />}
              </button>
            ))}
          </fieldset>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
