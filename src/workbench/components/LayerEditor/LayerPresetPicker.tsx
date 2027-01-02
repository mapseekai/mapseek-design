import { IconCheck, IconChevronDown, IconLinkOff, IconPalette } from "@tabler/icons-react"
import type { FillLayerSpecification, LayerSpecification } from "maplibre-gl"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { applyPreset, detachPreset, fillStroke, isPresetColor, presetId, readPresets, setFillStroke, acceptsPreset } from "../../lib/style-library"
import { useEditorUiApi } from "../../lib/store/editor-ui-store"
import { Block } from "../../ui/blocks/layout"
import { Button } from "../../ui/components/button"
import { Input } from "../../ui/components/input"
import { PickerTrigger, Popover, PopoverContent } from "../../ui/components/popover"
import { Tooltip } from "../../ui/components/tooltip"
import { StrokeFields } from "../PresetFields"
import { PresetSwatch, sizeLabel } from "../PresetSwatch"
import { presetTypeForLayer } from "../../lib/style-preset"

type Props = {
  layer: LayerSpecification
  metadata: unknown
  sourceType?: string
  onChange(layer: LayerSpecification): void
}

function StrokePicker({ layer, onChange }: { layer: FillLayerSpecification; onChange: Props["onChange"] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const stroke = fillStroke(layer)
  const [draft, setDraft] = useState(stroke)
  if (!stroke) return null
  return (
    <Block inline label={t("Border")}>
      <Popover open={open} onOpenChange={next => {
        if (next) setDraft(stroke)
        setOpen(next)
      }}>
        <PickerTrigger variant="field" aria-label={t("Edit border")}>
          <PresetSwatch type="line" preset={stroke} size="sm" />
          <span className="min-w-0 flex-1 truncate text-start font-mono">{stroke.strokeColor}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{stroke.strokeWidth} px</span>
          <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </PickerTrigger>
        {draft && (
          <PopoverContent align="end">
            <StrokeFields stroke={draft} onChange={setDraft} />
            {presetId(layer) && <p className="text-body-sm text-muted-foreground">{t("Changing the border unlinks this style.")}</p>}
            <div className="flex items-center justify-between gap-2">
              <Button size="sm" variant="ghost" onClick={() => { onChange(setFillStroke(layer)); setOpen(false) }}>
                {t("Use native outline")}
              </Button>
              <Button size="sm" disabled={!isPresetColor(draft.strokeColor)} onClick={() => {
                if (draft.strokeWidth !== stroke.strokeWidth || draft.strokeColor !== stroke.strokeColor)
                  onChange(setFillStroke(layer, draft))
                setOpen(false)
              }}>{t("Save")}</Button>
            </div>
          </PopoverContent>
        )}
      </Popover>
    </Block>
  )
}

export function LayerPresetPicker({ metadata, layer, sourceType, onChange }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const ui = useEditorUiApi()
  const type = presetTypeForLayer(layer.type)
  if (!type || (layer.type === "symbol" && !layer.layout?.["text-field"])) return null
  const all = readPresets(metadata)
  const current = all.find(p => p.id === presetId(layer))
  const presets = all.filter(p => acceptsPreset(layer, p) &&
    !(p.type === "line" && p.gradientColor && sourceType !== "geojson"))
  const empty = {
    line: "Add a line style first.", fill: "Add an area style first.",
    point: "Add a point style first.", text: "Add a text style first.",
  }
  const matches = presets.filter(p => [p.name, p.library].some(v => v?.toLowerCase().includes(search.trim().toLowerCase())))
  const unlink = t("Unlink style")

  return (
    <div className="border-b border-border bg-card px-4 py-1">
      <Block inline label={t("Style library")}>
        <div className="flex min-w-0 items-center gap-2">
          <Popover open={open} onOpenChange={next => { setOpen(next); setSearch("") }}>
            <PickerTrigger variant="field" aria-label={t("Choose a style")}>
              {current ? <PresetSwatch type={type} preset={current} size="sm" /> : <IconPalette className="size-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0 flex-1 truncate text-start">{current?.name ?? t("Choose a style")}</span>
              <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            </PickerTrigger>
            <PopoverContent align="end" aria-label={t("Style library")}>
              {presets.length > 0 && (
                <>
                  <Input controlSize="sm" type="search" aria-label={t("Search styles")} placeholder={t("Search styles")}
                    value={search} onChange={event => setSearch(event.target.value)} />
                  <p className="text-body-sm text-muted-foreground">
                    {t("Edits to a preset update its linked layers.")}
                  </p>
                </>
              )}
              <div className="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
                {matches.map(preset => (
                  <Button key={preset.id} type="button" variant="menu" size="menu" motion="none" selected={preset === current}
                    aria-pressed={preset === current} onClick={() => { onChange(applyPreset(layer, preset)); setOpen(false) }}>
                    <PresetSwatch type={type} preset={preset} />
                    <span className="min-w-0 flex-1 truncate text-start">{preset.name}</span>
                    <span className="text-body-sm tabular-nums text-muted-foreground">{sizeLabel(preset)}</span>
                    <span className="flex size-4 shrink-0 items-center justify-center text-primary">
                      {preset === current && <IconCheck aria-hidden />}
                    </span>
                  </Button>
                ))}
                {!matches.length && (
                  <p className="py-2 text-center text-body-sm text-muted-foreground">
                    {presets.length ? t("No matching styles.") : t(empty[type])}
                  </p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => {
                setOpen(false)
                ui.getState().setActiveSideView("styles")
              }}>
                <IconPalette aria-hidden />{t("Open style library")}
              </Button>
            </PopoverContent>
          </Popover>
          {current && (
            <Tooltip content={unlink}>
              <Button size="icon-sm" variant="ghost" aria-label={unlink} onClick={() => onChange(detachPreset(layer))}>
                <IconLinkOff aria-hidden />
              </Button>
            </Tooltip>
          )}
        </div>
      </Block>
      {layer.type === "fill" && <StrokePicker layer={layer} onChange={onChange} />}
    </div>
  )
}
