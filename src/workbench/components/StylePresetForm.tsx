import { IconLine, IconPolygon, IconCircle, IconTypography } from "@tabler/icons-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import {
  isStylePreset, portablePreset, type SavedPreset,
} from "../lib/style-library"
import { Block } from "../ui/blocks/layout"
import { Alert } from "../ui/components/alert"
import { Button } from "../ui/components/button"
import { DialogBody, DialogClose, DialogFooter } from "../ui/components/dialog"
import { Input } from "../ui/components/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/components/tabs"
import { PresetSwatch, typeLabels } from "./PresetSwatch"
import { defaultDrafts, PresetOptions } from "./PresetOptions"
import { presetTypes, type PresetType } from "../lib/style-preset"

const icons = { point: IconCircle, line: IconLine, fill: IconPolygon, text: IconTypography }
const examples = { point: "e.g. Tram stop", line: "e.g. Main road", fill: "e.g. Park boundary", text: "e.g. District label" }
export type Usage = Record<PresetType, number>

export default function StylePresetForm({ defaultType, initial, presets, usage, save, active, incompatibleGradients = 0 }: {
  defaultType: PresetType
  initial?: SavedPreset
  presets: SavedPreset[]
  usage?: Usage
  save(value: SavedPreset): void
  active: boolean
  incompatibleGradients?: number
}) {
  const { t } = useTranslation()
  const [type, setType] = useState<PresetType>(() => {
    if (!initial) return defaultType
    if (initial.type) return initial.type
    return presetTypes.find(k => usage?.[k]) ?? "fill"
  })
  const [name, setName] = useState(initial?.name ?? "")
  const [drafts, setDrafts] = useState(() => {
    const drafts = defaultDrafts()
    if (initial) {
      const { name: _name, ...fields } = portablePreset(initial)
      // A partial imported style should not acquire new overrides when renamed.
      const base = initial.type ? {} : drafts[type]
      return { ...drafts, [type]: { ...base, ...fields, type } }
    }
    return drafts
  })
  const value = drafts[type]
  const draft = { ...value, name: name.trim() }
  const conflict = presets.some(p => p.id !== initial?.id && p.name === draft.name)
  const valid = isStylePreset(draft) && !conflict
  const blocked = value.type === "line" && value.gradientColor ? incompatibleGradients : 0
  const updated = (usage?.[type] ?? 0) - blocked
  const unlinked = usage ? Object.values(usage).reduce((sum, count) => sum + count, 0) - updated : 0
  return (
    <form className="flex min-h-0 flex-col" onSubmit={event => {
      event.preventDefault()
      if (valid && active) save({
        ...portablePreset(draft), id: initial?.id ?? crypto.randomUUID(), ...(initial?.library && { library: initial.library }),
      })
    }}>
      <DialogBody>
        <div className="flex flex-col gap-3">
          <Tabs value={type} onValueChange={next => {
            const selected = presetTypes.find(key => key === next)
            if (selected) setType(selected)
          }}>
            <TabsList variant="primary" className="grid w-full grid-cols-4" aria-label={t("Style type")}>
              {presetTypes.map(key => {
                const Icon = icons[key]
                const label = t(typeLabels[key])
                return (
                  <TabsTrigger key={key} value={key} className="min-w-0" title={label}>
                    <Icon className="hidden xs:block" aria-hidden />
                    <span className="truncate">{label}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
            {presetTypes.map(key => (
              <TabsContent key={key} value={key}>
                {key === type && (
                  <div className="flex flex-col gap-3">
                    <Block wideMode label={t("Style name")} error={conflict ? { message: t("This style name is already in use.") } : undefined}>
                      <Input placeholder={t(examples[type])} autoComplete="off" value={name} onChange={event => setName(event.target.value)} />
                    </Block>
                    <PresetSwatch preset={draft} size="lg" />
                    <PresetOptions value={value} update={patch => setDrafts(prev => ({
                      ...prev, [type]: { ...prev[type], ...patch },
                    }))} />
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
          {updated > 0 && <Alert layout="inline">{t("Saving updates {{total}} linked layers.", { total: updated })}</Alert>}
          {unlinked > 0 && <Alert layout="inline" role="alert" variant="warning">
            {t("Saving unlinks {{total}} incompatible layers and keeps their appearance.", { total: unlinked })}
          </Alert>}
        </div>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>{t("Cancel")}</DialogClose>
        <Button type="submit" disabled={!valid}>{t("Save")}</Button>
      </DialogFooter>
    </form>
  )
}
