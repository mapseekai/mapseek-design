# 仓库约定

[English](AGENTS.md) | 简体中文

## 界面开发

- 新增或修改界面时，优先复用 Mapseek UI 的基础组件和业务组件。先检查 `src/workbench/ui/components`、`src/workbench/ui/blocks` 和 Mapseek UI 组件库，已有适用组件时不要用原生控件或自定义样式重复实现。

## 文档与变更日志

- 项目文档默认使用英文（`*.md`），并同步维护简体中文配套版本（`*.zh-CN.md`），在文件顶部互相链接。
- 每次发布同步更新 [CHANGELOG.md](CHANGELOG.md)（英文默认版）和 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)（简体中文版）。GitHub Release 说明默认使用英文，并附带中文版本或链接。
