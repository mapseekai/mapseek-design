# Workbench translations

English | [简体中文](README.zh-CN.md)

The workbench uses English UI copy directly as i18next translation keys. English has no locale JSON file. Other languages load on demand from `locales/<locale>.json` through `import.meta.glob` in [index.ts](index.ts).

Supported locales are declared in `supportedLanguages` in [index.ts](index.ts): `de`, `en`, `fr`, `he`, `it`, `ja`, `ko`, and `zh`.

## Add a language

1. Add the ISO language code and native language name to `supportedLanguages` in [index.ts](index.ts) in alphabetical order.
2. Create `locales/<locale>.json` using an existing locale file (such as `locales/zh.json`) as the key list.
3. Translate the values, including plural keys such as `Selected {{count}} source(s)_other` for that language's CLDR plural categories, and replace any `__STRING_NOT_TRANSLATED__` placeholders.
4. Add the new locale to [index.test.ts](index.test.ts) (`locales` and `requiredPluralKeys`) and run `bun run test`.

## Maintain existing translations

This repository does not ship an automatic key extractor. When you add or rename a UI string in `src/workbench/`, update the matching key in `locales/*.json` directly.

Keep dynamic keys intact when cleaning up translations. Layer paint and layout property labels and enum options are generated at runtime from `@maplibre/maplibre-gl-style-spec` and verified for Chinese coverage in [index.test.ts](index.test.ts). That test also checks required source-link keys, non-empty values, absence of `__STRING_NOT_TRANSLATED__`, and preservation of `<0>...</0>` tags in debug dialog links across every locale.
