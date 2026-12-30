import { IconPlus, IconTypography } from "@tabler/icons-react"
import { isExpression, latest } from "@maplibre/maplibre-gl-style-spec"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { validateSpecValue } from "../../spec-validation"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import { validateUrl, UrlValidationError } from "../lib/url"
import {
  StyleEditorPanelCard,
  StyleEditorPanelContent,
  StyleEditorPanelEmpty,
  StyleEditorPanelHeader,
  StyleEditorPanelRoot,
  StyleEditorPanelSection,
} from "../ui/blocks/style-editor-panel/index"
import { Button } from "../ui/components/button"
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "../ui/components/dialog"
import { Input } from "../ui/components/input"
import { Tabs, TabsList, TabsTrigger } from "../ui/components/tabs"
import { Tag } from "../ui/components/tag"
import { FilterModeSwitch } from "./FilterControls"
import { FontDefinitionsEditor } from "./FontDefinitionsEditor"
import InputJson from "./InputJson"
import InputUrl from "./InputUrl"
import ResourceDialog from "./ResourceDialog"
import type { SourcesPanelProps } from "./SourcesPanel"

type FontDialogTab = "service" | "custom"
type FontFaceSpec = NonNullable<SourcesPanelProps["mapStyle"]["font-faces"]>

type CustomFontEntry = {
  name: string
  subtitle: string
}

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

function readCustomFontEntries(fontFaces: FontFaceSpec | undefined): CustomFontEntry[] {
  if (!fontFaces || typeof fontFaces !== "object") return []
  return Object.entries(fontFaces).map(([name, entry]) => {
    if (typeof entry === "string") {
      return { name, subtitle: entry }
    }
    const firstUrl = entry[0]?.url ?? ""
    const subtitle = entry.length > 1 ? `${firstUrl} (+${entry.length - 1})` : firstUrl
    return { name, subtitle }
  })
}

function normalizeFontFaces(value: unknown): FontFaceSpec | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const entries = Object.entries(value)
  return entries.length > 0 ? (value as FontFaceSpec) : undefined
}

export default function FontsPanel({ mapStyle, onStyleChanged, footer }: SourcesPanelProps) {
  const { t } = useTranslation()
  const saveGlyphs = (glyphs?: string) => onStyleChanged({ ...mapStyle, glyphs })
  const saveFontFaces = (fontFaces?: FontFaceSpec) =>
    onStyleChanged({ ...mapStyle, "font-faces": fontFaces })

  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogTab, setDialogTab] = useState<FontDialogTab>("service")
  const [editingCustomOnly, setEditingCustomOnly] = useState(false)
  const [glyphAddress, setGlyphAddress] = useState("")
  const [customDraft, setCustomDraft] = useState<unknown>({})
  const [customInvalid, setCustomInvalid] = useState(false)
  const [customJson, setCustomJson] = useState(false)
  const [customError, setCustomError] = useState("")

  const fontNames = useEditorUiStore((state) => state.fontNames)
  const glyphNames = useEditorUiStore((state) => state.spec.$root.glyphs?.values)
  const catalog = useMemo(() => {
    const map = new Map(Object.entries(fontNames))
    if (Array.isArray(glyphNames)) {
      for (const name of glyphNames) {
        if (typeof name === "string" && !map.has(name)) map.set(name, name)
      }
    }
    return map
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
  const fontFaces = mapStyle["font-faces"]
  const customFontEntries = useMemo(
    () => readCustomFontEntries(fontFaces),
    [fontFaces],
  )
  const showingLayerFonts = !catalog.size && fonts.length > 0
  const query = search.trim().toLowerCase()
  const matchingFonts = query
    ? fonts.filter(({ lowerId, lowerName }) => lowerName.includes(query) || lowerId.includes(query))
    : fonts

  const fontFacesSpec = latest.$root["font-faces"]
  const trimmedGlyphs = glyphAddress.trim()
  const replacingGlyphs = !!mapStyle.glyphs
  const glyphValid = !!trimmedGlyphs
    && validateUrl(trimmedGlyphs) === UrlValidationError.None
    && trimmedGlyphs.includes("{fontstack}")
    && trimmedGlyphs.includes("{range}")
    && trimmedGlyphs !== mapStyle.glyphs

  function openFontDialog(tab: FontDialogTab, customOnly = false) {
    const currentFaces = mapStyle["font-faces"] ?? {}
    setDialogTab(tab)
    setEditingCustomOnly(customOnly)
    setGlyphAddress("")
    setCustomDraft(currentFaces)
    setCustomInvalid(false)
    setCustomError("")
    setCustomJson(validateSpecValue(currentFaces, fontFacesSpec, "font-faces").length > 0)
    setDialogOpen(true)
  }

  return (
    <StyleEditorPanelRoot>
      <StyleEditorPanelHeader
        title={t("Fonts")}
        actions={
          <Button type="button" size="sm" onClick={() => openFontDialog("service", false)}>
            <IconPlus data-icon="inline-start" aria-hidden="true" />
            {t("Add font")}
          </Button>
        }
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
        {customFontEntries.length > 0 && (
          <div className="flex flex-col gap-2">
            {customFontEntries.map(({ name, subtitle }) => (
              <StyleEditorPanelCard
                key={name}
                title={name}
                subtitle={subtitle}
                icon={<IconTypography size={19} stroke={1.7} />}
                meta={<Tag color="green" size="sm">{t("Custom font")}</Tag>}
                onOpenDialog={() => openFontDialog("custom", true)}
              />
            ))}
          </div>
        )}
        {!fonts.length && !mapStyle.glyphs && !customFontEntries.length ? (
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
      {footer}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        {dialogOpen && (
          <DialogContent
            width={dialogTab === "custom" ? "42rem" : 440}
            title={
              dialogTab === "custom" ? (
                <div className="flex items-center justify-between gap-2 pe-8">
                  <span className="truncate">{editingCustomOnly ? t("Custom fonts") : t("Add font")}</span>
                  <FilterModeSwitch
                    json={customJson}
                    onChange={setCustomJson}
                    visualDisabled={customInvalid}
                    jsonDisabled={!!customError}
                  />
                </div>
              ) : t("Add font")
            }
          >
            {dialogTab === "service" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!glyphValid) return
                  saveGlyphs(trimmedGlyphs)
                  setDialogOpen(false)
                }}
              >
                <DialogBody>
                  <div className="flex flex-col gap-3">
                    {!editingCustomOnly && (
                      <Tabs
                        value={dialogTab}
                        onValueChange={(next) => {
                          if (next === "service" || next === "custom") setDialogTab(next)
                        }}
                      >
                        <TabsList aria-label={t("Font type")} className="w-fit">
                          <TabsTrigger value="service">{t("Font service")}</TabsTrigger>
                          <TabsTrigger value="custom">{t("Custom fonts")}</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    )}
                    {replacingGlyphs && (
                      <p>{t("This style supports one font service. Adding a new URL will replace the current one.")}</p>
                    )}
                    <div className="flex flex-col gap-1">
                      <span>{t("Glyphs URL")}</span>
                      <InputUrl
                        aria-label={t("Glyphs URL")}
                        value={glyphAddress}
                        onInput={setGlyphAddress}
                        onChange={(value) => setGlyphAddress(value ?? "")}
                      />
                      <p className="text-body-sm text-muted-foreground">
                        {t("Use a glyph URL template with {fontstack} and {range}.")}
                      </p>
                    </div>
                  </div>
                </DialogBody>
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="outline" />}>{t("Cancel")}</DialogClose>
                  <Button type="submit" disabled={!glyphValid}>
                    {replacingGlyphs ? t("Replace") : t("Add")}
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <>
                <DialogBody>
                  <div className="flex flex-col gap-3">
                    {!editingCustomOnly && (
                      <Tabs
                        value={dialogTab}
                        onValueChange={(next) => {
                          if (next === "service" || next === "custom") setDialogTab(next)
                        }}
                      >
                        <TabsList aria-label={t("Font type")} className="w-fit">
                          <TabsTrigger value="service">{t("Font service")}</TabsTrigger>
                          <TabsTrigger value="custom">{t("Custom fonts")}</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    )}
                    {customJson ? (
                      <div className="h-json-field">
                        <InputJson
                          lintType="json"
                          spec={fontFacesSpec}
                          propertyKey="font-faces"
                          withScroll
                          hideTitle
                          value={customDraft}
                          onChange={setCustomDraft}
                          onInvalidChange={setCustomInvalid}
                        />
                      </div>
                    ) : (
                      <FontDefinitionsEditor
                        value={customDraft}
                        onChange={(next, message) => {
                          setCustomDraft(next)
                          setCustomError(message)
                        }}
                      />
                    )}
                    {customError && (
                      <p role="alert" className="text-body-sm text-destructive">{customError}</p>
                    )}
                  </div>
                </DialogBody>
                <DialogFooter>
                  {editingCustomOnly && mapStyle["font-faces"] !== undefined && (
                    <Button
                      type="button"
                      variant="destructive-ghost"
                      className="sm:me-auto"
                      onClick={() => {
                        saveFontFaces(undefined)
                        setDialogOpen(false)
                      }}
                    >
                      {t("Reset")}
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    {t("Cancel")}
                  </Button>
                  <Button
                    type="button"
                    disabled={customInvalid || !!customError || customDraft === undefined}
                    onClick={() => {
                      saveFontFaces(normalizeFontFaces(customDraft))
                      setDialogOpen(false)
                    }}
                  >
                    {t("Apply")}
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        )}
      </Dialog>
    </StyleEditorPanelRoot>
  )
}
