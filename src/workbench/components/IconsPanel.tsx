import { IconIcons } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import {
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import SpriteSourceSelect from "./SpriteSourceSelect"
import { Input } from "../ui/components/input"
import ResourceDialog from "./ResourceDialog"
import type { SourcesPanelProps } from "./SourcesPanel"
import SpriteEditor, { spriteEntries } from "./SpriteEditor"
import SpriteThumbnail from "./SpriteThumbnail"

export default function IconsPanel({ mapStyle, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const sprites = spriteEntries(mapStyle.sprite)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const sources = useEditorUiStore(state => state.spriteSources)
  const selected = sprites.some(sprite => sprite.id === sourceId) ? sourceId : null
  const icons = sources.find(source => source.id === selected)?.icons
  const previews = useEditorUiStore((state) => state.spritePreviews)
  const spriteNames = useEditorUiStore((state) => state.spec.$root.sprite?.values)
  const index = useMemo(() => {
    const names = new Set(Object.keys(previews))
    if (Array.isArray(spriteNames)) {
      for (const name of spriteNames) {
        if (typeof name === "string") names.add(name)
      }
    }
    return [...names]
      .sort((first, second) => first.localeCompare(second))
      .map((name) => ({ name, searchableName: name.toLowerCase() }))
  }, [previews, spriteNames])
  const query = search.trim().toLowerCase()
  const matches = useMemo(() => {
    const allowed = selected === null ? null : new Set(icons)
    return index.filter(({ name, searchableName }) =>
      (!allowed || allowed.has(name)) && searchableName.includes(query))
  }, [index, selected, icons, query])

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader
        title={t("Icons")}
        actions={
          <ResourceDialog
            kind="sprite"
            existingIds={sprites.map(({ id }) => id)}
            onSave={(url, id) => {
              const single = !mapStyle.sprite && id === "default"
              onStyleChanged({ ...mapStyle, sprite: single ? url : [...sprites, { id, url }] })
            }}
          />
        }
      />
      <StyleEditorPanelContent>
        <SpriteEditor
          value={mapStyle.sprite}
          onChange={(sprite) => onStyleChanged({ ...mapStyle, sprite })}
        />
        {!index.length && !mapStyle.sprite?.length ? (
          <StyleEditorPanelEmpty
            icon={<IconIcons size={28} stroke={1.5} />}
            hint={t("Add a sprite sheet to browse icons for map symbols.")}
          >
            {t("No icons available.")}
          </StyleEditorPanelEmpty>
        ) : sprites.length || index.length ? (
          <StyleEditorPanelSection title={t("Available icons")}>
            <div className="flex min-w-0 flex-col gap-2">
              <Input
                type="search"
                className="w-full min-w-0"
                controlSize="sm"
                aria-label={t("Search icons")}
                placeholder={t("Search icons")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <SpriteSourceSelect sources={sprites} selected={selected} onSelect={setSourceId} />
            </div>
            {matches.length > 0 ? (
              <ul className="m-0 grid list-none grid-cols-icons gap-1.5 p-0">
                {matches.map(({ name }) => (
                  <li key={name} title={name}
                    className="icon-list-item flex min-w-0 flex-col items-center justify-center gap-1 border border-border bg-card px-1 py-2 hover:border-primary hover:bg-accent/50">
                    <span className="flex size-6 items-center justify-center">
                      <SpriteThumbnail preview={previews[name]} />
                    </span>
                    <span className="w-full truncate text-center text-body-sm">
                      {selected && selected !== "default" ? name.slice(selected.length + 1) : name}
                    </span>
                  </li>
                ))}
              </ul>
            ) : index.length > 0 ? (
              <StyleEditorPanelEmpty>{t("No matching icons.")}</StyleEditorPanelEmpty>
            ) : null}
          </StyleEditorPanelSection>
        ) : null}
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}
