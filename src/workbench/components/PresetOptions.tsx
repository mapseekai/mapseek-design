import { IconPalette } from "@tabler/icons-react"
import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  lineStyles, validDashes, type AreaPreset, type LinePreset, type LineStroke, type PointPreset, type TextPreset,
} from "../lib/style-preset"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { InputLineChoice } from "../../InputLineChoice"
import "../../line-choice.css"
import { Block } from "../ui/blocks/layout"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group"
import { Alert } from "../ui/components/alert"
import { Input } from "../ui/components/input"
import { Label } from "../ui/components/label"
import { Switch } from "../ui/components/switch"
import { ToggleGroup, ToggleGroupItem } from "../ui/components/toggle-group"
import { LineDasharrayRows } from "./InputLineDasharray"
import InputFont from "./InputFont"
import InputSprite from "./InputSprite"
import { Measure, PresetColor, StrokeFields } from "./PresetFields"
import { LineSample, lineLabels } from "./PresetSwatch"

type Area = AreaPreset & { type: "fill" }
type Settings = PointPreset | LinePreset | Area | TextPreset
type Change = (patch: Partial<Settings>) => void
export type Drafts = { point: PointPreset; line: LinePreset; fill: Area; text: TextPreset }

export function defaultDrafts(): Drafts {
  const stroke = { strokeColor: "#3881AA", strokeWidth: 1.5, strokeOpacity: 1 }
  const path = { ...stroke, lineStyle: "solid" as const, lineJoin: "round" as const, lineCap: "butt" as const, offset: 0, blur: 0 }
  return {
    point: { type: "point", ...stroke, fillColor: "#B1DDF4", fillOpacity: 1, radius: 6, blur: 0 },
    line: { type: "line", ...path, strokeWidth: 3 },
    fill: { type: "fill", ...path, fillColor: "#B1DDF4", fillOpacity: 1 },
    text: {
      type: "text", textColor: "#234A62", textSize: 16, textOpacity: 1, haloColor: "#FFFFFF", haloWidth: 1,
      haloBlur: 0, letterSpacing: 0, lineHeight: 1.2, textRotate: 0,
    },
  }
}

function Opacity({ label, value, change }: { label: string; value?: number; change(value: number): void }) {
  return <Measure label={label} value={Number(((value ?? 1) * 100).toFixed(2))} max={100} step={1} unit="%"
    change={percent => change(percent / 100)} />
}

function Option({ label, active, toggle, children }: {
  label: string; active: boolean; toggle(value: boolean): void; children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label spacing="wide" className="min-h-7 justify-between">
        {label}<Switch size="sm" checked={active} onCheckedChange={toggle} />
      </Label>
      {active && children}
    </div>
  )
}

function DashInput({ value, update }: { value?: number[]; update: Change }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value?.join(", ") ?? "")
  return (
    <div className="min-w-0">
      <Block wideMode label={t("Dash and gap lengths in line widths")}
        error={validDashes(value) ? undefined : { message: t("Enter nonnegative dash and gap pairs with at least one positive length.") }}>
        <Input controlSize="sm" font="mono" aria-label={t("Custom dash")} placeholder="4, 2, 1, 2" value={text}
          onChange={event => {
            const raw = event.target.value
            setText(raw)
            update({ dashArray: raw.trim().split(/[，,\s]+/).map(n => n ? Number(n) : NaN) })
          }} />
      </Block>
      {value && value.length >= 2 && value.length % 2 === 0 && value.every(n => Number.isFinite(n) && n >= 0) &&
        <LineDasharrayRows value={value} paired aligned={false} onChange={dashArray => {
          setText(dashArray.join(", "))
          update({ dashArray })
        }} />}
    </div>
  )
}

const defaultDash = [4, 2, 1, 2]

function LineChoices({ value, update }: { value: LineStroke; update: Change }) {
  const { t } = useTranslation()
  const kind = value.lineStyle ?? "solid"
  function choose(lineStyle: NonNullable<LineStroke["lineStyle"]>) {
    if (lineStyle === kind) return
    update({
      lineStyle, dashArray: lineStyle === "custom" ? [...defaultDash] : undefined,
      gapWidth: lineStyle === "double" ? 3 : undefined, centerColor: undefined, gradientColor: undefined,
    })
  }
  return (
    <>
      <Block wideMode label={t("Stroke pattern")}>
        <ToggleGroup size="tile" aria-label={t("Stroke pattern")} value={[kind]}
          className="grid w-full grid-cols-3 sm:grid-cols-7"
          onValueChange={([next]) => {
            const selected = lineStyles.find(item => item === next)
            if (selected) choose(selected)
          }}>
          {lineStyles.map(item => (
            <ToggleGroupItem key={item} value={item} type="button" title={t(lineLabels[item])}
              className={item === "custom" ? "col-span-3 min-w-0 sm:col-span-1" : "min-w-0"}>
              <LineSample kind={item} dashArray={value.dashArray ?? defaultDash} />
              <span className="max-w-full truncate">{t(lineLabels[item])}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Block>
      {kind === "custom" && <DashInput value={value.dashArray} update={update} />}
      {kind === "double" && <Measure label={t("Line gap width")} value={value.gapWidth ?? 3} min={0.5}
        change={gapWidth => update({ gapWidth })} />}
    </>
  )
}

function TextBasic({ value, update }: { value: TextPreset; update: Change }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-1 xs:grid-cols-2 sm:grid-cols-3">
      <PresetColor label={t("Text color")} color={value.textColor} onChange={textColor => update({ textColor })} />
      <Measure label={t("Text size")} value={value.textSize} min={1} step={1} change={textSize => update({ textSize })} />
      <Opacity label={t("Text opacity")} value={value.textOpacity} change={textOpacity => update({ textOpacity })} />
      <Block wideMode label={t("Text font")}>
        <InputFont name="text-font" value={value.textFont} onChange={fonts => update({ textFont: fonts.length ? fonts : undefined })} />
      </Block>
      <PresetColor label={t("Text halo color")} color={value.haloColor ?? "#FFFFFF"}
        onChange={haloColor => update({ haloColor })} />
      <Measure label={t("Text halo width")} value={value.haloWidth ?? 0} change={haloWidth => update({ haloWidth })} />
    </div>
  )
}

function TextAdvanced({ value, update }: { value: TextPreset; update: Change }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-1 xs:grid-cols-2">
      <Measure label={t("Text letter spacing")} unit="em" value={value.letterSpacing ?? 0} step={0.05} min={-5}
        change={letterSpacing => update({ letterSpacing })} />
      <Measure label={t("Text line height")} unit="em" value={value.lineHeight ?? 1.2} min={0.1} step={0.1}
        change={lineHeight => update({ lineHeight })} />
      <Measure label={t("Text rotate")} unit="°" value={value.textRotate ?? 0} min={-360} max={360} step={1}
        change={textRotate => update({ textRotate })} />
      <Measure label={t("Text halo blur")} value={value.haloBlur ?? 0} change={haloBlur => update({ haloBlur })} />
    </div>
  )
}

function PathOptions({ value, update }: { value: Area | LinePreset; update: Change }) {
  const { t } = useTranslation()
  const sprites = useEditorUiStore(state => state.spriteSources)
  const rounded = value.lineStyle === "dot" || value.lineStyle === "dash-dot"
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-x-3 gap-y-1 xs:grid-cols-2 sm:grid-cols-3">
        {value.type === "line" && (
          <Block wideMode label={t("Line cap")}>
            <fieldset disabled={rounded} className="min-w-0 disabled:opacity-50">
              <InputLineChoice kind="line-cap" aria-label={t("Line cap")}
                value={rounded ? "round" : value.lineCap ?? "butt"}
                translate={key => t(key === "Butt" ? "Flat cap" : key === "Round" ? "Round cap" : "Square cap")}
                onChange={lineCap => {
                  if (lineCap === "round" || lineCap === "butt" || lineCap === "square") update({ lineCap })
                }} />
            </fieldset>
          </Block>
        )}
        <Block wideMode label={t("Line join")}>
          <InputLineChoice kind="line-join" aria-label={t("Line join")} value={value.lineJoin ?? "round"}
            translate={key => t(key === "Bevel" ? "Bevel join" : key === "Round" ? "Round join" : "Miter join")}
            onChange={lineJoin => {
              if (lineJoin === "round" || lineJoin === "bevel" || lineJoin === "miter") update({ lineJoin })
            }} />
        </Block>
        <Measure label={t("Line offset")} value={value.offset ?? 0} min={-1000} change={offset => update({ offset })} />
        <Measure label={t("Line blur")} value={value.blur ?? 0} change={blur => update({ blur })} />
        {value.type === "fill" && (
          <Block wideMode label={t("Fill pattern")}>
            <InputSprite aria-label={t("Fill pattern")} names={sprites.flatMap(s => s.icons)}
              value={value.fillPattern} onChange={id => update({ fillPattern: id?.trim() || undefined })} />
          </Block>
        )}
      </div>
      {value.type === "fill" && value.fillPattern && (
        <Alert layout="inline">{t("The pattern replaces the fill color and needs a matching sprite on this map.")}</Alert>
      )}
      <Option label={t("Scale width from zoom 10 to 18")} active={value.widthAtZoom18 !== undefined}
        toggle={on => update({ widthAtZoom18: on ? value.strokeWidth * 2 : undefined })}>
        <Measure label={t("Width at zoom 18")} value={value.widthAtZoom18 ?? 0} change={widthAtZoom18 => update({ widthAtZoom18 })} />
      </Option>
      {value.type === "line" && <>
        {value.lineStyle === "double" && (
          <Option label={t("Fill the gap")} active={value.centerColor !== undefined}
            toggle={on => update({ centerColor: on ? "#FFFFFF" : undefined })}>
            <PresetColor label={t("Center color")} color={value.centerColor ?? ""}
              onChange={centerColor => update({ centerColor })} />
          </Option>
        )}
        {(value.lineStyle ?? "solid") === "solid" && (
          <Option label={t("Gradient for GeoJSON lines")} active={value.gradientColor !== undefined}
            toggle={on => update({ gradientColor: on ? "#21AD84" : undefined })}>
            <PresetColor label={t("End color")} color={value.gradientColor ?? ""}
              onChange={gradientColor => update({ gradientColor })} />
          </Option>
        )}
        <Option label={t("Direction arrows")} active={value.arrowSpacing !== undefined}
          toggle={on => update({ arrowSpacing: on ? 120 : undefined })}>
          <Measure label={t("Arrow spacing")} value={value.arrowSpacing ?? 120} min={1} step={10}
            change={arrowSpacing => update({ arrowSpacing })} />
        </Option>
      </>}
    </div>
  )
}

function BasicOptions({ value, update }: { value: Settings; update: Change }) {
  const { t } = useTranslation()
  if (value.type === "text") return <TextBasic value={value} update={update} />
  const line = value.type === "line"
  return (
    <>
      <div className="grid grid-cols-1 gap-x-3 gap-y-1 xs:grid-cols-2 sm:grid-cols-3">
        {!line && <PresetColor label={t("Fill color")} color={value.fillColor} onChange={fillColor => update({ fillColor })} />}
        <StrokeFields line={line} stroke={value} onChange={update} />
        {value.type === "point" && <Measure label={t("Circle radius")} value={value.radius} min={0.5} change={radius => update({ radius })} />}
        {!line && <Opacity label={t("Fill opacity")} value={value.fillOpacity} change={fillOpacity => update({ fillOpacity })} />}
        <Opacity label={line ? t("Line opacity") : t("Border opacity")} value={value.strokeOpacity}
          change={strokeOpacity => update({ strokeOpacity })} />
      </div>
      {value.type !== "point" && <LineChoices value={value} update={update} />}
    </>
  )
}

function AdvancedOptions({ value, update }: { value: Settings; update: Change }) {
  const { t } = useTranslation()
  if (value.type === "text") return <TextAdvanced value={value} update={update} />
  if (value.type !== "point") return <PathOptions value={value} update={update} />
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-1 xs:grid-cols-2 sm:grid-cols-3">
      <Measure label={t("Circle blur")} value={value.blur ?? 0} step={0.05} unit=""
        change={blur => update({ blur })} />
      <Measure label={t("Horizontal offset")} value={value.offsetX ?? 0} min={-1000}
        change={offsetX => update({ offsetX })} />
      <Measure label={t("Vertical offset")} value={value.offsetY ?? 0} min={-1000}
        change={offsetY => update({ offsetY })} />
    </div>
  )
}

export function PresetOptions(props: { value: Settings; update: Change }) {
  const { t } = useTranslation()
  return (
    <LayerEditorGroup defaultOpenIds={["basic"]} sections={[
      { id: "basic", title: t("Basic style"), icon: IconPalette, children: <BasicOptions {...props} /> },
      { id: "advanced", title: t("Advanced style"), children: <AdvancedOptions {...props} /> },
    ]} />
  )
}
