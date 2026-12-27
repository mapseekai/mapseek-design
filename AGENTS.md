# Repository guidelines

English | [简体中文](AGENTS.zh-CN.md)

## UI development

- Reuse Mapseek UI primitives and domain blocks whenever adding or changing interface elements. Check `src/workbench/ui/components`, `src/workbench/ui/blocks`, and the Mapseek UI registry before writing native controls or custom styles.

## Documentation and changelogs

- Keep English as the default documentation language (`*.md`) and maintain a Simplified Chinese companion (`*.zh-CN.md`) with top-level cross-links.
- Record every release in [CHANGELOG.md](CHANGELOG.md) (default English) and [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md) (Simplified Chinese). Keep GitHub release notes in English by default with a matching Chinese section or link.
