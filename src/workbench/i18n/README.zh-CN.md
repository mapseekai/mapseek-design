# 工作台翻译维护

[English](README.md) | 简体中文

核心工作台使用英文界面文案作为 i18next 翻译 key，以英文作为回退语言，不单独生成 `en.json`。其余语言在浏览器语言检测后，由 [index.ts](index.ts) 通过 `import.meta.glob` 从 `locales/<locale>.json` 按需加载。

支持的语言定义在 [index.ts](index.ts) 的 `supportedLanguages` 中，包含 `de`、`en`、`fr`、`he`、`it`、`ja`、`ko` 和 `zh`。其中 `locales/zh.json` 包含完整 key 列表，其余语言文件仅覆盖部分条目，缺失项自动回退英文。AI 配图、点选要素改样式、批注历史和版本历史面板目前使用硬编码中文文案，尚未接入 i18next。

## 新增语言

1. 按字母顺序在 [index.ts](index.ts) 的 `supportedLanguages` 中添加 ISO 语言代码及该语言的本地名称。
2. 复制 `locales/zh.json` 为 `locales/<locale>.json`，以完整 key 列表为起点开始翻译。
3. 翻译全部条目，按该语言的 CLDR 复数规则补齐复数 key（例如 `Selected {{count}} source(s)_other`），并替换所有 `__STRING_NOT_TRANSLATED__` 占位符。
4. 将新语言加入 [index.test.ts](index.test.ts) 的 `locales` 与 `requiredPluralKeys`，然后运行 `bun run test`。

## 维护已有翻译

当前仓库不包含自动文案提取脚本。在 `src/workbench/` 中新增或修改界面文案时，需同步更新 `locales/*.json` 里的对应 key。

清理旧翻译前先核对运行时引用，不要只靠静态搜索删除。图层绘制与布局属性标签及枚举项会在运行时根据 `@maplibre/maplibre-gl-style-spec` 动态生成，[index.test.ts](index.test.ts) 会校验这些 key 的中文翻译覆盖率，并校验所有语言的必需 source-link key（含复数形式）非空且不含 `__STRING_NOT_TRANSLATED__`，同时检查调试对话框链接中的 `<0>...</0>` 标签完整。
