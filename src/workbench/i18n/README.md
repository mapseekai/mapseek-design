# Workbench translations

English | [简体中文](README.zh-CN.md)

The core workbench uses English UI copy as i18next translation keys, with English configured as the fallback language and no `en.json` file. Other languages load on demand from `locales/<locale>.json` through `import.meta.glob` in [index.ts](index.ts) after browser language detection.

Supported locales are declared in `supportedLanguages` in [index.ts](index.ts): `de`, `en`, `fr`, `he`, `it`, `ja`, `ko`, and `zh`. `locales/zh.json` holds the full key list. Other locale files cover a partial subset and fall back to English for missing keys. The AI cartography, feature-picking, annotation-history, and version-history panels currently use hardcoded Chinese labels and are not yet routed through i18next.

## Add a language

1. Add the ISO language code and native language name to `supportedLanguages` in [index.ts](index.ts) in alphabetical order.
2. Copy `locales/zh.json` to `locales/<locale>.json` so you start from the complete key set.
3. Translate the values, add the CLDR plural keys for that language (such as `Selected {{count}} source(s)_other`), and replace any `__STRING_NOT_TRANSLATED__` placeholders.
4. Register the new locale in [index.test.ts](index.test.ts) (`locales` and `requiredPluralKeys`) and run `bun run test`.

## Maintain existing translations

This repository does not include an automatic key extractor. When you add or rename a UI string in `src/workbench/`, update the matching key in `locales/*.json` directly.

Before removing old keys, check runtime references instead of relying on static string search alone. Layer paint and layout property labels and enum options are generated at runtime from `@maplibre/maplibre-gl-style-spec` and verified for Chinese coverage in [index.test.ts](index.test.ts). That test also verifies across every locale that required source-link keys (including plural forms) are non-empty and translated (not `__STRING_NOT_TRANSLATED__`), and that the debug dialog link keeps its `<0>...</0>` tag.
