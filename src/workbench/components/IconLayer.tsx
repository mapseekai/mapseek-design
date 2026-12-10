import React from "react"
import type { CSSProperties } from "react"
import {
  IconBackground,
  IconPolygon,
  IconLine,
  IconMapPin,
  IconCircle,
  IconCube,
  IconPhoto,
  IconMountain,
  IconFlame,
  IconExclamationCircle,
} from "@tabler/icons-react"
import { cn } from "../lib/utils"

type IconLayerProps = {
  type: string
  style?: CSSProperties
  className?: string
}

const IconLayer: React.FC<IconLayerProps> = ({ type, style, className }) => {
  const iconProps = {
    style,
    className: cn("h-4 w-4 shrink-0", className),
  }

  switch (type) {
    case "background":
      return <IconBackground stroke={1.75} {...iconProps} />
    case "fill":
      return <IconPolygon stroke={1.75} {...iconProps} />
    case "line":
      return <IconLine stroke={1.75} {...iconProps} />
    case "symbol":
      return <IconMapPin stroke={1.75} {...iconProps} />
    case "circle":
      return <IconCircle stroke={1.75} {...iconProps} />
    case "fill-extrusion":
      return <IconCube stroke={1.75} {...iconProps} />
    case "raster":
      return <IconPhoto stroke={1.75} {...iconProps} />
    case "hillshade":
    case "color-relief":
      return <IconMountain stroke={1.75} {...iconProps} />
    case "heatmap":
      return <IconFlame stroke={1.75} {...iconProps} />
    default:
      return <IconExclamationCircle stroke={1.75} {...iconProps} />
  }
}

export default IconLayer
