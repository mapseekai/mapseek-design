import { IconTypography } from "@tabler/icons-react"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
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

export default function FontsPanel({ mapStyle, onStyleChanged, project }: SourcesPanelProps) {
  const { t } = useTranslation()
  const saveGlyphs = (glyphs?: string) => onStyleChanged({ ...mapStyle, glyphs })
  const [search, setSearch] = useState("")
  const fontNames = useEditorUiStore((state) => state.fontNames)
  const glyphNames = useEditorUiStore((state) => state.spec.$root.glyphs?.values)
  const catalog = useMemo(() => {
    const catalog = new Map(Object.entries(fontNames))
    if (Array.isArray(glyphNames)) {
      for (const name of glyphNames) {
        if (typeof name === "string" && !catalog.has(name)) catalog.set(name, name)
      }
    }
    return catalog
  }, [fontNames, glyphNames])
  const layers = catalog.size ? null : mapStyle.layers
  const fonts = useMemo(() => {
    const entries = layers
      ? [...collectLayerFonts(layers)].map(name => [name, name] as const)
      : [...catalog]
    return entries
      .sort(([, first], [, second]) => first.localeCompare(second))
      .map(([id, name]) => ({ id, name, lowerId: id.toLowerCase(), lowerName: name.toLowerCase() }))
  }, [catalog, layers])
  const showingLayerFonts = !catalog.size && fonts.length > 0
  const query = search.trim().toLowerCase()
  const matchingFonts = query
    ? fonts.filter(({ lowerId, lowerName }) => lowerName.includes(query) || lowerId.includes(query))
    : fonts

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader
        title={t("Fonts")}
        actions={<ResourceDialog kind="font" project={project} currentGlyphs={mapStyle.glyphs} onSave={saveGlyphs} />}
      />
      <StyleEditorPanelContent>
        {mapStyle.glyphs && (
          <ResourceDialog
            kind="font"
            initial={{ id: "glyphs", url: mapStyle.glyphs }}
            onSave={saveGlyphs}
            onRemove={() => saveGlyphs()}
          />
        )}
        {!fonts.length && !mapStyle.glyphs ? (
          <StyleEditorPanelEmpty
            icon={<IconTypography size={28} stroke={1.5} />}
            hint={t("Connect a font service to browse fonts for map labels.")}
          >
            {t("No fonts available.")}
          </StyleEditorPanelEmpty>
        ) : fonts.length > 0 ? (
          <StyleEditorPanelSection title={t(showingLayerFonts ? "Fonts used by layers" : "Available fonts")}>
            {showingLayerFonts && (
              <p className="text-body-sm text-muted-foreground">
                {t("These names come from the style. Font availability is unknown.")}
              </p>
            )}
            <Input
              type="search"
              aria-label={t("Search fonts")}
              placeholder={t("Search fonts")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {matchingFonts.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {matchingFonts.map(({ id, name }) => (
                  <li key={id}>
                    <StyleEditorPanelCard
                      title={<span className="block wrap-anywhere whitespace-normal" title={name}>{name}</span>}
                      subtitle={name !== id ? id : undefined}
                      icon={<IconTypography size={19} stroke={1.7} />}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <StyleEditorPanelEmpty>
                {t("No matching fonts.")}
              </StyleEditorPanelEmpty>
            )}
          </StyleEditorPanelSection>
        ) : null}
      </StyleEditorPanelContent>
    </StyleEditorPanelRoot>
  )
}
