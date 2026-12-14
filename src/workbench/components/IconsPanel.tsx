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
import { Button } from "../ui/components/button"
import { Input } from "../ui/components/input"
import type { SourcesPanelProps } from "./SourcesPanel"
import SpriteEditor from "./SpriteEditor"
import SpriteThumbnail from "./SpriteThumbnail"

const ICON_BATCH_SIZE = 48

export default function IconsPanel({ mapStyle, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const [visibleCount, setVisibleCount] = useState(ICON_BATCH_SIZE)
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
      <StyleEditorPanelHeader title={t("Icons")} />
      <StyleEditorPanelContent>
        <StyleEditorPanelSection>
          <SpriteEditor
            value={mapStyle.sprite}
            onChange={(sprite) => onStyleChanged({ ...mapStyle, sprite })}
          />
          <p className="text-body-sm text-muted-foreground">
            {t("Enter the sprite URL without .json or .png.")}
          </p>
        </StyleEditorPanelSection>
        <StyleEditorPanelSection title={t("Available icons")}>
          {index.length > 0 && (
            <Input
              type="search"
              aria-label={t("Search icons")}
              placeholder={t("Search icons")}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setVisibleCount(ICON_BATCH_SIZE)
              }}
            />
          )}
          {matches.length > 0 ? (
            <>
              <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0">
                {matches.slice(0, visibleCount).map(({ name }) => (
                  <li
                    key={name}
                    className="flex min-w-0 items-center gap-2 border border-border bg-muted/30 p-2"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground">
                      <SpriteThumbnail preview={previews[name]} />
                    </span>
                    <span className="min-w-0 text-body-sm wrap-anywhere">{name}</span>
                  </li>
                ))}
              </ul>
              {matches.length > visibleCount && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVisibleCount((count) => count + ICON_BATCH_SIZE)}
                >
                  {t("Show more icons")}
                </Button>
              )}
            </>
          ) : (
            <StyleEditorPanelEmpty>
              {t(index.length ? "No matching icons." : "No icons available.")}
            </StyleEditorPanelEmpty>
          )}
        </StyleEditorPanelSection>
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}
