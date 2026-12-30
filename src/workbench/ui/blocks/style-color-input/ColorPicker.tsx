"use client"

import Color from "color"
import { IconColorPicker } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import {
  type ComponentProps,
  createContext,
  type HTMLAttributes,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Button } from "../../components/button"
import { Input } from "../../components/input"
import { Select } from "../../components/select"
import { cn } from "../../lib/utils"

type ColorChannels = {
  hue: number
  saturation: number
  lightness: number
  alpha: number
}

type ColorPickerState = ColorChannels & { mode: string }

type ColorPickerContextValue = ColorPickerState & {
  updateColor: (channels: Partial<ColorChannels>) => void
  setMode: (mode: string) => void
}

const ColorPickerContext = createContext<ColorPickerContextValue | undefined>(undefined)

export const useColorPicker = () => {
  const context = useContext(ColorPickerContext)

  if (!context) {
    throw new Error("useColorPicker must be used within a ColorPickerProvider")
  }

  return context
}

type ColorInput = Parameters<typeof Color>[0]

function tryParseColor(input: ColorInput | undefined) {
  if (input === undefined || input === "") return null
  try {
    return Color(input)
  } catch {
    // Tolerate partial or invalid color strings while typing.
    return null
  }
}

function parseColorSafe(input: ColorInput | undefined, fallback: ColorInput = "#000000") {
  return tryParseColor(input) ?? tryParseColor(fallback) ?? Color("#000000")
}

function getColorChannels(color: ReturnType<typeof Color>): ColorChannels {
  const [hue, saturation, lightness] = color.hsl().array()
  return {
    hue: Number.isFinite(hue) ? hue : 0,
    saturation: Number.isFinite(saturation) ? saturation : 0,
    lightness: Number.isFinite(lightness) ? lightness : 0,
    alpha: color.alpha() * 100,
  }
}

function getColorOutput({ hue, saturation, lightness, alpha, mode }: ColorPickerState) {
  const opacity = alpha / 100
  const color = Color.hsl(hue, saturation, lightness).alpha(opacity)
  const [red, green, blue] = color.rgb().array()
  const rgba: [number, number, number, number] = [red, green, blue, opacity]

  if (mode === "hex" && opacity === 1) return { rgba, formatted: color.hex() }
  if (mode === "hsl") {
    const [h, s, l] = color.hsl().array().map(Math.round)
    return { rgba, formatted: `hsla(${h}, ${s}%, ${l}%, ${opacity})` }
  }
  const rgb = [red, green, blue].map(Math.round).join(", ")
  return { rgba, formatted: `rgba(${rgb}, ${opacity})` }
}

export type ColorPickerProps = Omit<HTMLAttributes<HTMLDivElement>, "onChange"> & {
  value?: Parameters<typeof Color>[0]
  defaultValue?: Parameters<typeof Color>[0]
  onChange?: (value: Parameters<typeof Color.rgb>[0], formatted?: string) => void
}

export const ColorPicker = ({
  value,
  defaultValue = "#000000",
  onChange,
  className,
  ...props
}: ColorPickerProps) => {
  const [picker, setPicker] = useState<ColorPickerState>(() => ({
    ...getColorChannels(parseColorSafe(value ?? defaultValue, defaultValue)),
    mode: "hex",
  }))
  const currentPickerRef = useRef(picker)
  const lastEmittedRef = useRef<string>(undefined)
  const onChangeRef = useRef(onChange)

  useLayoutEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useLayoutEffect(() => {
    const echoed = value === lastEmittedRef.current
    lastEmittedRef.current = undefined
    if (echoed) return
    const color = tryParseColor(value)
    if (!color) return
    const next = { ...currentPickerRef.current, ...getColorChannels(color) }
    currentPickerRef.current = next
    setPicker(next)
  }, [value])

  const updatePicker = useCallback((changes: Partial<ColorPickerState>) => {
    const previous = currentPickerRef.current
    const next = { ...previous, ...changes }
    currentPickerRef.current = next
    setPicker(next)

    const notify = onChangeRef.current
    if (!notify) return
    const { rgba, formatted } = getColorOutput(next)
    if (next.mode === previous.mode && formatted === getColorOutput(previous).formatted) return
    lastEmittedRef.current = formatted
    notify(rgba, formatted)
  }, [])

  const contextValue = useMemo(
    () => ({
      ...picker,
      updateColor: updatePicker,
      setMode: (mode: string) => updatePicker({ mode }),
    }),
    [picker, updatePicker],
  )

  return (
    <ColorPickerContext.Provider value={contextValue}>
      <div className={cn("flex size-full flex-col gap-4", className)} {...props} />
    </ColorPickerContext.Provider>
  )
}

export type ColorPickerSelectionProps = HTMLAttributes<HTMLDivElement>

export const ColorPickerSelection = memo(({ className, ...props }: ColorPickerSelectionProps) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const { hue, saturation, lightness, updateColor } = useColorPicker()

  const positionX = Math.max(0, Math.min(1, saturation / 100))
  const topLightnessForDisplay = positionX < 0.01 ? 100 : 50 + 50 * (1 - positionX)
  const positionY =
    topLightnessForDisplay > 0
      ? Math.max(0, Math.min(1, 1 - lightness / topLightnessForDisplay))
      : 1

  const backgroundGradient = useMemo(() => {
    return `linear-gradient(0deg, rgba(0,0,0,1), rgba(0,0,0,0)),
            linear-gradient(90deg, rgba(255,255,255,1), rgba(255,255,255,0)),
            hsl(${hue}, 100%, 50%)`
  }, [hue])

  const updateFromPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (!containerRef.current) return

      const rect = containerRef.current.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height))
      const topLightness = x < 0.01 ? 100 : 50 + 50 * (1 - x)
      updateColor({ saturation: x * 100, lightness: topLightness * (1 - y) })
    },
    [updateColor],
  )

  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      updateFromPoint(event.clientX, event.clientY)
    },
    [updateFromPoint],
  )

  useEffect(() => {
    const handlePointerUp = (e: PointerEvent) => {
      setIsDragging(false)
      if (containerRef.current) {
        try {
          containerRef.current.releasePointerCapture?.(e.pointerId)
        } catch {
          // Ignore if pointer capture was already released.
        }
      }
    }

    if (isDragging) {
      // Force crosshair cursor on body during drag to prevent flickering
      const originalCursor = document.body.style.cursor
      document.body.style.cursor = "crosshair"

      window.addEventListener("pointermove", handlePointerMove)
      window.addEventListener("pointerup", handlePointerUp)
      window.addEventListener("pointercancel", handlePointerUp)

      return () => {
        document.body.style.cursor = originalCursor
        window.removeEventListener("pointermove", handlePointerMove)
        window.removeEventListener("pointerup", handlePointerUp)
        window.removeEventListener("pointercancel", handlePointerUp)
      }
    }
  }, [isDragging, handlePointerMove])

  const { t } = useTranslation()
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t("Color saturation and lightness")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(saturation)}
      aria-valuetext={t("Saturation {{saturation}}%, lightness {{lightness}}%", {
        saturation: Math.round(saturation),
        lightness: Math.round(lightness),
      })}
      className={cn("bg-dynamic relative size-full cursor-crosshair touch-none rounded-md select-none focus-visible:ring-(length:--focus-ring-width) focus-visible:ring-ring/20 focus-visible:outline-none", className)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 10 : 1
        switch (event.key) {
          case "ArrowLeft":
            updateColor({ saturation: Math.max(0, saturation - step) })
            break
          case "ArrowRight":
            updateColor({ saturation: Math.min(100, saturation + step) })
            break
          case "ArrowUp":
            updateColor({ lightness: Math.min(topLightnessForDisplay, lightness + step) })
            break
          case "ArrowDown":
            updateColor({ lightness: Math.max(0, lightness - step) })
            break
          default:
            return
        }
        event.preventDefault()
        event.stopPropagation()
      }}
      onPointerDown={(e) => {
        e.preventDefault()
        setIsDragging(true)
        e.currentTarget.setPointerCapture?.(e.pointerId)
        updateFromPoint(e.clientX, e.clientY)
      }}
      ref={containerRef}
      style={{ "--bg-dynamic": backgroundGradient } as React.CSSProperties}
      {...props}
    >
      <div
        className="top-(--picker-y) left-(--picker-x) pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary outline-2 -outline-offset-3 outline-white"
        style={
          {
            "--picker-x": `${positionX * 100}%`,
            "--picker-y": `${positionY * 100}%`,
          } as React.CSSProperties
        }
      />
    </div>
  )
})

ColorPickerSelection.displayName = "ColorPickerSelection"

export type ColorPickerHueProps = ComponentProps<typeof SliderPrimitive.Root>

export const ColorPickerHue = ({ className, "aria-label": label = "Hue", ...props }: ColorPickerHueProps) => {
  const { hue, updateColor } = useColorPicker()

  return (
    <SliderPrimitive.Root
      className={cn("relative flex h-4 w-full touch-none", className)}
      max={360}
      onValueChange={(value) => {
        const next = Array.isArray(value) ? value[0] : value
        if (typeof next === "number") updateColor({ hue: next })
      }}
      step={1}
      value={hue}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex size-full touch-none items-center">
        <SliderPrimitive.Track className="bg-hue-spectrum relative my-0.5 h-3 w-full grow rounded-sm">
          <SliderPrimitive.Indicator className="absolute h-full" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          getAriaLabel={() => label}
          index={0}
          className="block size-4 rounded-sm border border-primary bg-background shadow-xs transition-colors has-[:focus-visible]:ring-(length:--focus-ring-width) has-[:focus-visible]:ring-ring/20 disabled:pointer-events-none disabled:opacity-50"
        />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export type ColorPickerAlphaProps = ComponentProps<typeof SliderPrimitive.Root>

export const ColorPickerAlpha = ({ className, "aria-label": label = "Opacity", ...props }: ColorPickerAlphaProps) => {
  const { alpha, updateColor } = useColorPicker()

  return (
    <SliderPrimitive.Root
      max={100}
      onValueChange={(value) => {
        const next = Array.isArray(value) ? value[0] : value
        if (typeof next === "number") updateColor({ alpha: next })
      }}
      step={1}
      value={alpha}
      {...props}
    >
      <SliderPrimitive.Control
        className={cn("relative flex h-4 w-full touch-none items-center", className)}
      >
        <SliderPrimitive.Track className="bg-checkerboard dark:bg-checkerboard-dark relative my-0.5 h-3 w-full grow overflow-hidden rounded-sm bg-center bg-repeat-x">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent to-black/50 dark:to-white/50" />
          <SliderPrimitive.Indicator className="absolute h-full bg-transparent" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          getAriaLabel={() => label}
          index={0}
          className="block size-4 rounded-sm border border-primary bg-background shadow-xs transition-colors has-[:focus-visible]:ring-(length:--focus-ring-width) has-[:focus-visible]:ring-ring/20 disabled:pointer-events-none disabled:opacity-50"
        />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export type ColorPickerEyeDropperProps = ComponentProps<typeof Button>

type EyeDropperConstructor = new () => {
  open: () => Promise<{ sRGBHex: string }>
}

export const ColorPickerEyeDropper = ({
  className,
  onClick,
  ...props
}: ColorPickerEyeDropperProps) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const { hue, saturation, lightness, updateColor } = useColorPicker()

  const applyColor = (value: string) => {
    const color = tryParseColor(value)
    if (color) updateColor(getColorChannels(color))
  }

  const handleEyeDropper: ColorPickerEyeDropperProps["onClick"] = async (event) => {
    onClick?.(event)
    if (event.defaultPrevented) return

    const EyeDropper = (
      globalThis as typeof globalThis & {
        EyeDropper?: EyeDropperConstructor
      }
    ).EyeDropper

    if (!EyeDropper) {
      inputRef.current?.click()
      return
    }

    try {
      const eyeDropper = new EyeDropper()
      const result = await eyeDropper.open()
      if (inputRef.current) applyColor(result.sRGBHex)
    } catch (error) {
      console.error("EyeDropper failed:", error)
    }
  }

  const { t } = useTranslation()
  const fallbackColor = Color.hsl(hue, saturation, lightness).hex()

  return (
    <>
      <Button
        aria-label={t("Pick color")}
        className={cn("shrink-0", className)}
        onClick={handleEyeDropper}
        size="icon"
        type="button"
        variant="outline"
        {...props}
      >
        <IconColorPicker size={16} stroke={1.5} />
      </Button>
      <input
        ref={inputRef}
        aria-hidden="true"
        className="sr-only"
        tabIndex={-1}
        type="color"
        value={fallbackColor}
        onChange={(event) => applyColor(event.target.value)}
      />
    </>
  )
}

export type ColorPickerOutputProps = {
  className?: string
}

const formats = ["hex", "rgb", "css", "hsl"]

export const ColorPickerOutput = ({ className }: ColorPickerOutputProps) => {
  const { t } = useTranslation()
  const { mode, setMode } = useColorPicker()

  return (
    <Select
      aria-label={t("Color format")}
      onValueChange={setMode}
      value={mode}
      placeholder={t("Mode")}
      className={cn("h-8 w-20 shrink-0", className)}
    >
      {formats.map((format) => (
        <Select.Item key={format} value={format}>
          {format.toUpperCase()}
        </Select.Item>
      ))}
    </Select>
  )
}

type PercentageInputProps = ComponentProps<typeof Input>

const PercentageInput = ({ className, ...props }: PercentageInputProps) => {
  return (
    <div className="relative shrink-0">
      <Input readOnly type="text" tone="percentage" {...props} className={className} />
      <span className="pointer-events-none absolute top-1/2 end-2 -translate-y-1/2 font-mono text-body-md text-muted-foreground">
        %
      </span>
    </div>
  )
}

export type ColorPickerFormatProps = HTMLAttributes<HTMLDivElement>

export const ColorPickerFormat = ({ className, ...props }: ColorPickerFormatProps) => {
  const { hue, saturation, lightness, alpha, mode } = useColorPicker()
  const color = Color.hsl(hue, saturation, lightness, alpha / 100)

  if (mode === "hex") {
    const hex = color.hex()

    return (
      <div className={cn("flex w-full items-center [&>*:not(:first-child)]:-ms-px", className)} {...props}>
        <Input tone="channel" readOnly type="text" value={hex} />
        <PercentageInput value={alpha} />
      </div>
    )
  }

  if (mode === "rgb") {
    const rgb = color
      .rgb()
      .array()
      .slice(0, 3)
      .map((val) => Math.round(val))

    return (
      <div className={cn("flex w-full items-center [&>*:not(:first-child)]:-ms-px", className)} {...props}>
        {rgb.map((val, index) => (
          <Input
            key={index}
            tone="channel"
            readOnly
            type="text"
            value={val}
          />
        ))}
        <PercentageInput value={alpha} />
      </div>
    )
  }

  if (mode === "css") {
    const rgb = color
      .rgb()
      .array()
      .slice(0, 3)
      .map((val) => Math.round(val))

    return (
      <div className={cn("w-full", className)} {...props}>
        <Input
          tone="channel"
          readOnly
          type="text"
          value={`rgba(${rgb.join(", ")}, ${alpha}%)`}
        />
      </div>
    )
  }

  if (mode === "hsl") {
    const hsl = color
      .hsl()
      .array()
      .slice(0, 3)
      .map((val) => Math.round(val))

    return (
      <div className={cn("flex w-full items-center [&>*:not(:first-child)]:-ms-px", className)} {...props}>
        {hsl.map((val, index) => (
          <Input
            key={index}
            tone="channel"
            readOnly
            type="text"
            value={val}
          />
        ))}
        <PercentageInput value={alpha} />
      </div>
    )
  }

  return null
}
