import { latest } from "@maplibre/maplibre-gl-style-spec"
import capitalize from "lodash.capitalize"
import { describe, expect, it } from "vitest"

import type { StyleFieldSpec } from "../../style-spec-types"
import labelFromFieldName from "../lib/label-from-field-name"
import de from "./locales/de.json"
import fr from "./locales/fr.json"
import he from "./locales/he.json"
import itLocale from "./locales/it.json"
import ja from "./locales/ja.json"
import ko from "./locales/ko.json"
import zh from "./locales/zh.json"

const requiredKeys = [
  "Add New Source",
  "From project",
  "Add manually",
  "Add icons",
  "Styles",
  "Style library",
  "Add style",
  "Style type",
  "Point style",
  "Text style",
  "Basic style",
  "Advanced style",
  "Short dash",
  "Double line",
  "Dash length",
  "Gap length",
  "Add dash pair",
  "Remove dash pair {{index}}",
  "Area style",
  "Line style",
  "Line color",
  "Line width",
  "Choose a style",
  "Save to project",
  "Save {{name}} to project",
  "Select one or more datasets/tilesets to add into active sources.",
  "Add Link",
  "Change Link",
  "Unlinked",
  "Select linked source",
  "Pick a dataset or tileset. It will be added via TileJSON URL, consistent with existing source add flow.",
  "Search by name/path...",
  "All",
  "Dataset",
  "Tileset",
  "All types",
  "Vector",
  "Raster",
  "Cancel",
  "Confirm",
  "Confirming...",
  "Loading sources...",
  "No available sources.",
  "Retry",
  "Already Added",
  "Failed to load available datasets/tilesets. Please retry.",
  "Failed to confirm sources. Please retry.",
  "This will remove the source from this style. This action cannot be undone.",
  "Remove",
  "Source link metadata did not exist. Please retry if needed.",
  "Failed to delete source link metadata. Please retry.",
  "No active sources.",
  "Failed to load available datasets/tilesets.",
  "Failed to persist linked source. Please retry save.",
  "Failed to delete source link metadata.",
] as const

const locales: Record<string, Record<string, string>> = {
  de,
  fr,
  he,
  it: itLocale,
  ja,
  ko,
  zh,
}

const requiredPluralKeys: Record<string, readonly string[]> = {
  de: ["Selected {{count}} source(s)_one", "Selected {{count}} source(s)_other"],
  fr: [
    "Selected {{count}} source(s)_one",
    "Selected {{count}} source(s)_many",
    "Selected {{count}} source(s)_other",
  ],
  he: [
    "Selected {{count}} source(s)_one",
    "Selected {{count}} source(s)_two",
    "Selected {{count}} source(s)_other",
  ],
  it: [
    "Selected {{count}} source(s)_one",
    "Selected {{count}} source(s)_many",
    "Selected {{count}} source(s)_other",
  ],
  ja: ["Selected {{count}} source(s)_other"],
  ko: ["Selected {{count}} source(s)_other"],
  zh: ["Selected {{count}} source(s)_other"],
}

it("translates layer property labels and enum options into Chinese", () => {
  const keys = new Set<string>()
  for (const [group, fields] of Object.entries(latest)) {
    if (!group.startsWith("paint_") && !group.startsWith("layout_")) continue
    for (const [name, field] of Object.entries(fields as Record<string, StyleFieldSpec>)) {
      keys.add(labelFromFieldName(name))
      if (field.type === "enum") {
        for (const value of Object.keys(field.values ?? {})) keys.add(capitalize(value))
      }
    }
  }
  expect(keys).toContain("Layer blend")
  expect(keys).toContain("Rounded corner distance")
  expect(keys).toContain("Normal")
  expect([...keys].filter(key => !/\p{Script=Han}/u.test(locales.zh[key] ?? ""))).toEqual([])
})

describe("source link i18n coverage", () => {
  for (const [localeCode, dict] of Object.entries(locales)) {
    it(`contains required source-link keys for ${localeCode}`, () => {
      for (const key of [...requiredKeys, ...(requiredPluralKeys[localeCode] ?? [])]) {
        expect(dict[key], `${localeCode} missing key: ${key}`).toBeDefined()
        expect(dict[key], `${localeCode} empty key: ${key}`).not.toBe("")
        expect(dict[key], `${localeCode} untranslated key: ${key}`).not.toBe(
          "__STRING_NOT_TRANSLATED__",
        )
      }
    })
  }
})

it("keeps the OpenStreetMap link in every debug dialog translation", () => {
  const key = "<0>Open in OSM</0>. Opens the current view on openstreetmap.org"
  for (const [locale, dict] of Object.entries(locales)) {
    expect(dict[key], locale).toMatch(/<0>[^<]+<\/0>/)
  }
})

it("translates every MapLibre Style Spec v8 doc string into Chinese", () => {
  const docs = new Set<string>()
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return
    const record = value as Record<string, unknown>
    if (typeof record.doc === "string" && record.doc.trim()) docs.add(record.doc)
    for (const child of Object.values(record)) walk(child)
  }
  walk(latest)
  const missing = [...docs].filter((doc) => !locales.zh[doc]?.trim())
  expect(missing).toEqual([])
})
