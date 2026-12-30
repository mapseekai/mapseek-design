import { useTranslation } from "react-i18next"
import capitalize from "lodash.capitalize"
import { v8, type LayerSpecification } from "@maplibre/maplibre-gl-style-spec"
import { InputLineChoice } from "../../InputLineChoice"
import {
  canScopeMapStyleControl, getMapStyleControls, isMapStyleEditValue,
  type MapStyleControl, type MapStyleEditChangeValue, type MapStyleEditScope,
} from "../../style-edit"
import { pickedStyleValue, type PickedFeature } from "../lib/map-design-picking"
import labelFromFieldName from "../lib/label-from-field-name"
import { getNumberStep, getNumberUnit } from "../lib/number-step"
import { LayerEditorGroup } from "../ui/blocks/layer-editor-group"
import { NumberRangeInput } from "../ui/blocks/number-range-input"
import { StyleColorInput } from "../ui/blocks/style-color-input"
import { InputNumber } from "../ui/components/input-number"
import { Select } from "../ui/components/select"
import { Switch } from "../ui/components/switch"
import Block from "./Block"
import InputLineDasharray from "./InputLineDasharray"
import { DETAIL_ICONS, getLayerPropertyGroups } from "./LayerEditor/property-groups"

type Props = {
  layer: LayerSpecification
  rendered: PickedFeature["layer"]
  scope: MapStyleEditScope
  disabled: boolean
  changes: Record<string, MapStyleEditChangeValue>
  onChange(property: string, value: MapStyleEditChangeValue): void
}

export function PickedStyleFields({ layer, rendered, scope, disabled, changes, onChange }: Props) {
  const { t } = useTranslation()
  const controls = new Map<string, MapStyleControl>()
  for (const control of getMapStyleControls(layer.type)) {
    if (scope !== "layer" && !canScopeMapStyleControl(layer, control)) continue
    if (layer.type === "symbol") {
      if (control.property.startsWith("text-") && !layer.layout?.["text-field"]) continue
      if (control.property.startsWith("icon-") && !layer.layout?.["icon-image"]) continue
    }
    controls.set(control.property, control)
  }

  const groups = getLayerPropertyGroups(layer.type, t).flatMap(group => {
    const fields = group.fields.flatMap(property => {
      const control = controls.get(property)
      if (!control) return []
      const original = pickedStyleValue(layer, rendered, control)
      const value = changes[property] ?? (isMapStyleEditValue(control, original) ? original : undefined)
      const spec = v8[`${control.section}_${layer.type}` as keyof typeof v8] as Record<string, object>
      return (
        <Block key={property} label={t(labelFromFieldName(property))} fieldSpec={spec[property]} actionPosition="after">
          <FixedValue control={control} value={value} disabled={disabled} update={next => onChange(property, next)} />
        </Block>
      )
    })
    return fields.length ? [{ ...group, fields }] : []
  })
  const common = groups.find(group => group.id === "common")
  const sections = groups.filter(group => group !== common).map(({ id, title, fields }) => ({
    id, title, icon: DETAIL_ICONS[id], children: <div className="p-2">{fields}</div>,
  }))
  return (
    <div className="border-t border-border text-body-md">
      {common && (
        <section aria-label={common.title} className="py-2">
          <h3 className="m-0 pb-1 text-body-md font-semibold">{common.title}</h3>
          {common.fields}
        </section>
      )}
      {sections.length > 0 && (
        <>
          <h3 className="m-0 border-t border-border pt-3 pb-2 text-body-md font-semibold">{t("Style details")}</h3>
          <LayerEditorGroup defaultOpenIds={[]} sections={sections} />
        </>
      )}
      {!groups.length && <p className="pt-2 text-body-sm text-muted-foreground">{t("No adjustable fixed styles in the current scope.")}</p>}
    </div>
  )
}

function FixedValue({ control, value, disabled, update }: {
  control: MapStyleControl
  value?: MapStyleEditChangeValue
  disabled: boolean
  update(value: MapStyleEditChangeValue): void
}) {
  const { t } = useTranslation()
  const { property, kind, min, max } = control
  const props = { "aria-label": property, disabled }
  if (kind === "color") return (
    <StyleColorInput {...props} swatchLabel={t("{{property}} color picker", { property })} value={String(value ?? "")}
      inputPlaceholder="—" onTextChange={update} />
  )
  if (kind === "boolean") return <Switch {...props} checked={value === true} onCheckedChange={update} />
  if (property === "line-cap" || property === "line-join") return (
    <fieldset disabled={disabled} className="min-w-0">
      <InputLineChoice kind={property} aria-label={property} value={value} translate={key => t(key)} onChange={update} />
    </fieldset>
  )
  if (kind === "enum") return (
    <Select {...props} value={String(value ?? "")} onValueChange={update}>
      {control.options?.map(option => <Select.Item key={option} value={option}>{t(capitalize(option))}</Select.Item>)}
    </Select>
  )
  if (property === "line-dasharray") {
    // A scoped patch needs an explicit solid dash pattern instead of deleting the layer property.
    const pattern = Array.isArray(value) && !(value.length === 2 && value[1] === 0) ? value : undefined
    return (
      <fieldset disabled={disabled} className="min-w-0">
        <InputLineDasharray aria-label={property} value={pattern} inlineRows="custom" onChange={next => update(next ?? [1, 0])} />
      </fieldset>
    )
  }
  if (kind === "array") return (
    <div className="flex gap-2">
      {["X", "Y"].map((axis, i) => (
        <InputNumber key={axis} controlSize="sm" disabled={disabled} aria-label={`${property} ${axis}`} step="any"
          value={Array.isArray(value) && Number.isFinite(value[i]) ? value[i] : null}
          onValueChange={number => {
            const next = Array.isArray(value) ? [...value] : [0, 0]
            next[i] = number ?? Number.NaN
            update(next)
          }} />
      ))}
    </div>
  )
  if (min !== undefined && max !== undefined) return (
    <NumberRangeInput {...props} value={typeof value === "number" ? value : undefined} min={min} max={max}
      step={getNumberStep({ minimum: min, maximum: max, units: control.units }, property)}
      unit={getNumberUnit({ units: control.units })}
      onChange={next => update(next ?? "")} />
  )
  return <InputNumber {...props} controlSize="sm" allowOutOfRange min={min} max={max}
    step={getNumberStep({ minimum: min, maximum: max, units: control.units }, property)}
    unit={getNumberUnit({ units: control.units })}
    placeholder="—"
    value={typeof value === "number" ? value : null} onValueChange={next => update(next ?? "")} />
}
