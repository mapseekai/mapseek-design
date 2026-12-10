import { describe, expect, it } from "vitest"

import de from "./locales/de.json"
import fr from "./locales/fr.json"
import he from "./locales/he.json"
import itLocale from "./locales/it.json"
import ja from "./locales/ja.json"
import ko from "./locales/ko.json"
import zh from "./locales/zh.json"

const requiredKeys = [
  "Add New Source",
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
