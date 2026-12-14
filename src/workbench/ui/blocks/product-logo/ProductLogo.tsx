import type { CSSProperties } from "react"
import { cn } from "../../lib/utils"

export type ProductLogoProps = {
  src: string
  alt?: string
  size?: number
  height?: CSSProperties["height"]
  width?: CSSProperties["width"]
  showText?: boolean
  label?: string
  className?: string
  imageClassName?: string
  textClassName?: string
}

export function ProductLogo({
  src,
  alt,
  size = 22,
  height,
  width,
  showText = true,
  label,
  className,
  imageClassName,
  textClassName,
}: ProductLogoProps) {
  const displayLabel = label ?? alt
  const resolvedWidth = typeof width === "number" ? `${width}px` : (width ?? "auto")
  const resolvedHeight = typeof height === "number" ? `${height}px` : (height ?? `${size}px`)

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img
        src={src}
        alt={alt ?? ""}
        style={
          {
            "--logo-w": resolvedWidth,
            "--logo-h": resolvedHeight,
          } as React.CSSProperties
        }
        className={cn("h-(--logo-h) w-(--logo-w) shrink-0 object-contain", imageClassName)}
      />
      {showText && displayLabel && (
        <span
          className={cn("text-body-md-strong tracking-display whitespace-nowrap", textClassName)}
        >
          {displayLabel}
        </span>
      )}
    </span>
  )
}
