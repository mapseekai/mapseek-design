# Muse 翻译维护

Muse 直接使用英文文案作为翻译 key。英语不生成 locale JSON；其他语言由 i18next 按需加载。
支持语言的名称与代码定义在 [index.ts](index.ts)，提取配置位于应用根目录的 `i18next-parser.config.ts`。

## 新增语言

1. 在 `i18next-parser.config.ts` 的 `locales` 数组加入 ISO 语言代码，按字母排序。
2. 在 `src/i18n/index.ts` 的 `supportedLanguages` 加入相同代码及该语言的本地名称。
3. 在 `frontend/apps/muse/` 执行提取命令。
4. 翻译生成的 `src/i18n/locales/<locale>.json`，检查未翻译标记。

```bash
bun run i18n:refresh
```

新条目的默认值为 `__STRING_NOT_TRANSLATED__`。配置保留未被静态扫描发现的 key，
因为部分文案动态生成；清理旧翻译前需要核对实际调用，不能仅按扫描结果删除。
