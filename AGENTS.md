# Repository guidelines

English | [简体中文](AGENTS.zh-CN.md)

## UI development

- Reuse Mapseek UI primitives and domain blocks whenever adding or changing interface elements. Check `src/workbench/ui/components`, `src/workbench/ui/blocks`, and `src/workbench/ui/ai-elements` before writing native controls or custom styles.
- Follow the visual tokens, component rules, and `.oxlintrc.json` styling checks documented in [DESIGN.md](DESIGN.md) ([中文版](DESIGN.zh-CN.md)), and verify changes with `bun run lint`, `bun run typecheck`, and `bun run test`.

## Documentation and changelogs

- Keep English as the default documentation language (`*.md`) and maintain a Simplified Chinese companion (`*.zh-CN.md`) with top-level cross-links.
- Write documentation around this repository's actual purpose, capabilities, and paths. Avoid obsolete historical background or file paths from external repositories.
- Record every release in [CHANGELOG.md](CHANGELOG.md) (default English) and [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md) (Simplified Chinese). Keep GitHub release notes in English by default with a matching Chinese section or link.
