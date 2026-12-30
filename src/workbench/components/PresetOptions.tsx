import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  lineStyles, validDashes, type AreaPreset, type LinePreset, type LineStroke, type PointPreset, type TextPreset,
} from "../lib/style-preset"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import { InputNumber } from "../ui/components/input-number"
import { Select } from "../ui/components/select"
import { Switch } from "../ui/components/switch"
import { DisclosureSection } from "./DisclosureSection"
import InputFont from "./InputFont"
import InputSprite from "./InputSprite"
import { PresetColor, StrokeFields } from "./PresetFields"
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-1.5"><span className="text-body-sm-medium">{label}</span>{children}</div>
}

function Measure({ label, value, change, min = 0, max, step = 0.5, unit = "px" }: {
  label: string; value: number; change(value: number): void
  min?: number; max?: number; step?: number; unit?: string
}) {
  return (
    <Field label={label}>
      <InputNumber controlSize="sm" aria-label={label} min={min} max={max} step={step} unit={unit}
        value={value} onValueChange={next => change(next ?? min)} />
    </Field>
  )
}

function Opacity({ label, value, change }: { label: string; value?: number; change(value: number): void }) {
  return <Measure label={label} value={Number(((value ?? 1) * 100).toFixed(2))} max={100} step={5} unit="%"
    change={percent => change(percent / 100)} />
}

function Option({ label, active, toggle, children }: {
  label: string; active: boolean; toggle(value: boolean): void; children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center justify-between gap-3 text-body-sm-medium">
        {label}<Switch size="sm" checked={active} onCheckedChange={toggle} />
      </label>
      {active && children}
    </div>
  )
}

function DashInput({ value, update }: { value?: number[]; update: Change }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value?.join(", ") ?? "")
  return (
    <Field label={t("Dash and gap lengths in line widths")}>
      <Input aria-label={t("Custom dash")} aria-invalid={!validDashes(value)} placeholder="4, 2, 1, 2" value={text}
        onChange={event => {
          const raw = event.target.value
          setText(raw)
          update({ dashArray: raw.trim().split(/[，,\s]+/).map(n => n ? Number(n) : NaN) })
        }} />
      {!validDashes(value) && <span className="text-body-sm text-destructive" role="alert">
        {t("Enter nonnegative dash and gap pairs with at least one positive length.")}
      </span>}
    </Field>
  )
}

function LineChoices({ value, update }: { value: LineStroke; update: Change }) {
  const { t } = useTranslation()
  const kind = value.lineStyle ?? "solid"
  function choose(lineStyle: NonNullable<LineStroke["lineStyle"]>) {
    if (lineStyle === kind) return
    update({
      lineStyle, dashArray: lineStyle === "custom" ? [4, 2, 1, 2] : undefined,
      gapWidth: lineStyle === "double" ? 3 : undefined, centerColor: undefined, gradientColor: undefined,
    })
  }
  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={t("Stroke pattern")}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm-medium">{t("Stroke pattern")}</span>
        <Button size="sm" variant="ghost" type="button" selected={kind === "custom"} aria-pressed={kind === "custom"}
          onClick={() => choose("custom")}>{t("Custom dash")}</Button>
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {lineStyles.filter(item => item !== "custom").map(item => (
          <Button key={item} variant="card" size="tile" className="min-w-0" type="button"
            selected={kind === item} aria-pressed={kind === item} onClick={() => choose(item)}>
            <LineSample kind={item} />
            <span className="max-w-full truncate text-body-sm" title={t(lineLabels[item])}>{t(lineLabels[item])}</span>
          </Button>
        ))}
      </div>
      {kind === "custom" && <DashInput value={value.dashArray} update={update} />}
      {kind === "double" && <Measure label={t("Line gap width")} value={value.gapWidth ?? 3} min={0.5}
        change={gapWidth => update({ gapWidth })} />}
    </div>
  )
}

function TextFields({ value, update }: { value: TextPreset; update: Change }) {
  const { t } = useTranslation()
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <PresetColor label={t("Text color")} color={value.textColor} onChange={textColor => update({ textColor })} />
        <Measure label={t("Text size")} value={value.textSize} min={1} step={1} change={textSize => update({ textSize })} />
        <Opacity label={t("Text opacity")} value={value.textOpacity} change={textOpacity => update({ textOpacity })} />
        <Field label={t("Text font")}>
          <InputFont name="text-font" value={value.textFont} onChange={fonts => update({ textFont: fonts.length ? fonts : undefined })} />
        </Field>
        <PresetColor label={t("Text halo color")} color={value.haloColor ?? "#FFFFFF"}
          onChange={haloColor => update({ haloColor })} />
        <Measure label={t("Text halo width")} value={value.haloWidth ?? 0} change={haloWidth => update({ haloWidth })} />
      </div>
      <DisclosureSection title={t("Advanced style")}>
        <div className="grid grid-cols-2 gap-3">
          <Measure label={t("Text letter spacing")} unit="em" value={value.letterSpacing ?? 0} step={0.05} min={-5}
            change={letterSpacing => update({ letterSpacing })} />
          <Measure label={t("Text line height")} unit="em" value={value.lineHeight ?? 1.2} min={0.1} step={0.1}
            change={lineHeight => update({ lineHeight })} />
          <Measure label={t("Text rotate")} unit="°" value={value.textRotate ?? 0} min={-360} max={360} step={1}
            change={textRotate => update({ textRotate })} />
          <Measure label={t("Text halo blur")} value={value.haloBlur ?? 0} change={haloBlur => update({ haloBlur })} />
        </div>
      </DisclosureSection>
    </>
  )
}

function PathOptions({ value, update }: { value: Area | LinePreset; update: Change }) {
  const { t } = useTranslation()
  const sprites = useEditorUiStore(state => state.spriteSources)
  const rounded = value.lineStyle === "dot" || value.lineStyle === "dash-dot"
  return (
    <DisclosureSection title={t("Advanced style")}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {value.type === "line" && (
          <Field label={t("Line cap")}>
            <Select size="sm" aria-label={t("Line cap")} disabled={rounded} value={rounded ? "round" : value.lineCap ?? "butt"}
              onValueChange={cap => { if (cap === "round" || cap === "butt" || cap === "square") update({ lineCap: cap }) }}>
              <Select.Item value="butt">{t("Flat cap")}</Select.Item>
              <Select.Item value="round">{t("Round cap")}</Select.Item>
              <Select.Item value="square">{t("Square cap")}</Select.Item>
            </Select>
          </Field>
        )}
        <Field label={t("Line join")}>
          <Select size="sm" aria-label={t("Line join")} value={value.lineJoin ?? "round"}
            onValueChange={join => { if (join === "round" || join === "bevel" || join === "miter") update({ lineJoin: join }) }}>
            <Select.Item value="round">{t("Round join")}</Select.Item>
            <Select.Item value="miter">{t("Miter join")}</Select.Item>
            <Select.Item value="bevel">{t("Bevel join")}</Select.Item>
          </Select>
        </Field>
        <Measure label={t("Line offset")} value={value.offset ?? 0} min={-1000} change={offset => update({ offset })} />
        <Measure label={t("Line blur")} value={value.blur ?? 0} change={blur => update({ blur })} />
        {value.type === "fill" && (
          <Field label={t("Fill pattern")}>
            <InputSprite aria-label={t("Fill pattern")} names={sprites.flatMap(s => s.icons)}
              value={value.fillPattern} onChange={id => update({ fillPattern: id?.trim() || undefined })} />
          </Field>
        )}
      </div>
      {value.type === "fill" && value.fillPattern && (
        <p className="text-body-sm text-muted-foreground">{t("The pattern replaces the fill color and needs a matching sprite on this map.")}</p>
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
    </DisclosureSection>
  )
}

export function PresetOptions({ value, update }: { value: Settings; update: Change }) {
  const { t } = useTranslation()
  const line = value.type === "line"
  return (
    <>
      <h3 className="text-body-md font-semibold">{t("Basic style")}</h3>
      {value.type === "text" ? <TextFields value={value} update={update} /> : <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {!line && <PresetColor label={t("Fill color")} color={value.fillColor} onChange={fillColor => update({ fillColor })} />}
          <StrokeFields line={line} stroke={value} onChange={update} />
          {value.type === "point" && <Measure label={t("Circle radius")} value={value.radius} min={0.5} change={radius => update({ radius })} />}
          {!line && <Opacity label={t("Fill opacity")} value={value.fillOpacity} change={fillOpacity => update({ fillOpacity })} />}
          <Opacity label={line ? t("Line opacity") : t("Border opacity")} value={value.strokeOpacity}
            change={strokeOpacity => update({ strokeOpacity })} />
        </div>
        {value.type === "point" ? (
          <DisclosureSection title={t("Advanced style")}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Measure label={t("Circle blur")} value={value.blur ?? 0} step={0.05} unit=""
                change={blur => update({ blur })} />
              <Measure label={t("Horizontal offset")} value={value.offsetX ?? 0} min={-1000}
                change={offsetX => update({ offsetX })} />
              <Measure label={t("Vertical offset")} value={value.offsetY ?? 0} min={-1000}
                change={offsetY => update({ offsetY })} />
            </div>
          </DisclosureSection>
        ) : <>
          <LineChoices value={value} update={update} />
          <PathOptions value={value} update={update} />
        </>}
      </>}
    </>
  )
}
