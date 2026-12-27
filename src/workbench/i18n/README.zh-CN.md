# 工作台翻译维护

[English](README.md) | 简体中文

工作台直接使用英文界面文案作为 i18next 翻译 key，不单独生成英语 locale JSON。其他语言由 [index.ts](index.ts) 通过 `import.meta.glob` 从 `locales/<locale>.json` 按需加载。

支持的语言在 [index.ts](index.ts) 的 `supportedLanguages` 中定义，目前包含 `de`、`en`、`fr`、`he`、`it`、`ja`、`ko` 和 `zh`。

## 新增语言

1. 按字母顺序在 [index.ts](index.ts) 的 `supportedLanguages` 中添加 ISO 语言代码及该语言的本地名称。
2. 参考现有语言文件（例如 `locales/zh.json`）创建 `locales/<locale>.json`。
3. 翻译全部条目，按该语言的 CLDR 复数规则补齐复数 key（例如 `Selected {{count}} source(s)_other`），并替换所有 `__STRING_NOT_TRANSLATED__` 占位符。
4. 将新语言加入 [index.test.ts](index.test.ts) 的 `locales` 与 `requiredPluralKeys`，然后运行 `bun run test`。

## 维护已有翻译

当前仓库不包含自动文案提取脚本。在 `src/workbench/` 中新增或修改界面文案时，需要同步更新 `locales/*.json` 里的对应 key。

清理旧翻译前先核对运行时引用，不要只靠静态搜索删除。图层绘制与布局属性标签及枚举项会在运行时根据 `@maplibre/maplibre-gl-style-spec` 动态生成，[index.test.ts](index.test.ts) 会校验这些 key 的中文翻译覆盖率，并检查所有语言的 source-link 必需 key、非空值、`__STRING_NOT_TRANSLATED__` 残留以及调试对话框链接中的 `<0>...</0>` 标签完整性。
