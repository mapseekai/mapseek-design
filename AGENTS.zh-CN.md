# 仓库约定

[English](AGENTS.md) | 简体中文

## 界面开发

- 新增或修改界面时，优先复用 Mapseek UI 的基础组件和业务组件。先检查 `src/workbench/ui/components`、`src/workbench/ui/blocks` 和 `src/workbench/ui/ai-elements`，已有适用组件时不要用原生控件或自定义样式重复实现。
- 遵循 [DESIGN.zh-CN.md](DESIGN.zh-CN.md)（[English](DESIGN.md)）中的视觉令牌、组件规范和 `.oxlintrc.json` 样式检查，修改后运行 `bun run lint`、`bun run typecheck` 和 `bun run test` 验证。

## 文档与变更日志

- 项目文档默认使用英文（`*.md`），并同步维护简体中文配套版本（`*.zh-CN.md`），在文件顶部互相链接。
- 文档内容围绕当前仓库的实际作用、能力与真实路径编写，不保留过时历史背景或外部仓库独有路径。
- 每次发布同步更新 [CHANGELOG.md](CHANGELOG.md)（英文默认版）和 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)（简体中文版）。GitHub Release 说明默认使用英文，并附带中文版本或链接。
