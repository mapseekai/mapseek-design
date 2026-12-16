import { IconIcons } from "@tabler/icons-react"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import {
  StyleEditorPanelCard,
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import { Input } from "../ui/components/input"
import ResourceDialog from "./ResourceDialog"
import type { SourcesPanelProps } from "./SourcesPanel"
import SpriteEditor, { spriteEntries } from "./SpriteEditor"
import SpriteThumbnail from "./SpriteThumbnail"

export default function IconsPanel({ mapStyle, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const sprites = spriteEntries(mapStyle.sprite)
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
  const matches = useMemo(
    () =>
      query ? index.filter(({ searchableName }) => searchableName.includes(query)) : index,
    [index, query],
  )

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
        ) : index.length > 0 ? (
          <StyleEditorPanelSection title={t("Available icons")}>
            <Input
              type="search"
              aria-label={t("Search icons")}
              placeholder={t("Search icons")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {matches.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {matches.map(({ name }) => (
                  <li key={name} className="icon-list-item">
                    <StyleEditorPanelCard title={name} icon={<SpriteThumbnail preview={previews[name]} />} />
                  </li>
                ))}
              </ul>
            ) : (
              <StyleEditorPanelEmpty>
                {t("No matching icons.")}
              </StyleEditorPanelEmpty>
            )}
          </StyleEditorPanelSection>
        ) : null}
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}
