import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import {
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import { Input } from "../ui/components/input"
import FieldUrl from "./FieldUrl"
import type { SourcesPanelProps } from "./SourcesPanel"

function collectLayerFonts(layers: SourcesPanelProps["mapStyle"]["layers"]) {
  const names = new Set<string>()
  for (const layer of layers) {
    if (layer.type !== "symbol") continue
    const value = layer.layout?.["text-font"]
    if (!Array.isArray(value)) continue
    const stack = value[0] === "literal" ? value[1] : value
    if (!Array.isArray(stack) || isExpression(stack)) continue
    for (const name of stack) {
      if (typeof name === "string" && name.trim()) names.add(name)
    }
  }
  return names
}

export default function FontsPanel({ mapStyle, onStyleChanged }: SourcesPanelProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState("")
  const fontNames = useEditorUiStore((state) => state.fontNames)
  const glyphNames = useEditorUiStore((state) => state.spec.$root.glyphs?.values)
  const fonts = Object.entries(fontNames)
  if (!fonts.length && Array.isArray(glyphNames)) {
    for (const name of glyphNames) {
      if (typeof name === "string") fonts.push([name, name])
    }
  }
  const hasCatalog = fonts.length > 0
  if (!hasCatalog) {
    for (const name of collectLayerFonts(mapStyle.layers)) fonts.push([name, name])
  }
  const showingLayerFonts = !hasCatalog && fonts.length > 0
  const query = search.trim().toLowerCase()
  const matchingFonts = fonts
    .filter(([id, name]) => name.toLowerCase().includes(query) || id.toLowerCase().includes(query))
    .sort(([, first], [, second]) => first.localeCompare(second))

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader title={t("Fonts")} />
      <StyleEditorPanelContent>
        <StyleEditorPanelSection className="gap-1">
          <FieldUrl
            wideMode
            label={t("Glyphs URL")}
            value={mapStyle.glyphs ?? ""}
            onChange={(glyphs) => onStyleChanged({ ...mapStyle, glyphs })}
          />
          <p className="text-body-sm text-muted-foreground">
            {t("Use a glyph URL template with {fontstack} and {range}.")}
          </p>
        </StyleEditorPanelSection>
        <StyleEditorPanelSection title={t(showingLayerFonts ? "Fonts used by layers" : "Available fonts")}>
          {showingLayerFonts && (
            <p className="text-body-sm text-muted-foreground">
              {t("These names come from the style. Font availability is unknown.")}
            </p>
          )}
          {fonts.length > 0 && (
            <Input
              type="search"
              aria-label={t("Search fonts")}
              placeholder={t("Search fonts")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          {matchingFonts.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-border border-y border-border p-0">
              {matchingFonts.map(([id, name]) => (
                <li key={id} className="px-2 py-1.5">
                  <span className="block text-body-sm font-medium wrap-anywhere">{name}</span>
                  {name !== id && (
                    <span className="block text-body-sm text-muted-foreground wrap-anywhere">
                      {id}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <StyleEditorPanelEmpty>
              {t(fonts.length ? "No matching fonts." : "No fonts available.")}
            </StyleEditorPanelEmpty>
          )}
        </StyleEditorPanelSection>
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}
