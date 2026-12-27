# 源码来源与许可声明

[English](NOTICE.md) | 简体中文

本文件为中文参考译文。版权归属与法律条款以英文版 [NOTICE.md](NOTICE.md)、[LICENSE](LICENSE) 及 `LICENSES/` 目录下的原始许可正文为准。

样式编辑模块与修订存储提取自 `mapseekai/mapseek` 仓库提交 `7f67b456f` 的 `frontend/apps/muse`。保留原 Muse 声明与许可，见 [LICENSES/maputnik-mit.txt](LICENSES/maputnik-mit.txt)。

原 Muse 中的样式编辑模块改编自 `mapseekai/map-design`，遵循 [Apache License 2.0](LICENSES/map-design-apache-2.0.txt)，并保留原始归属说明。

构建产物包含来自 `@maplibre/maplibre-gl-style-spec` 27.7.0（版本锁定在 `bun.lock`）的 MapLibre Style Spec v8 参考定义（`@maplibre/maplibre-gl-style-spec/src/reference/v8.json`，由 `src/style-spec.ts` 引入）。许可见 [LICENSES/maplibre-style-spec.txt](LICENSES/maplibre-style-spec.txt)。

完整编辑器及对应 UI 组件提取自 Mapseek 集成基线提交 `0b1bea5fd`。改编自 Maputnik 的部分继续适用原 Muse MIT 声明。

共享工作台组件和主题令牌改编自 [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3)（`af52f71f8fff86695755727c6f40087fad62a8c9`）。许可与注册表来源声明见 [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt) 和 [src/workbench/ui/lib/mapseek-ui-notices.md](src/workbench/ui/lib/mapseek-ui-notices.md)。

时间线组件（`src/workbench/ui/components/timeline.tsx`）来自 [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx)。本地修改调整了工具函数导入、对上下文值做了记忆化、提高了连接线对比度，并为原有连接线长度增加了命名间距令牌。许可见 [LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt)。

工作台引入了 MapLibre GL JS 6.23.0 的样式表与 Worker。独立构建使用 `bun.lock` 中锁定的版本，宿主应用通过 `peerDependencies` 自行提供 `maplibre-gl`。许可见 [LICENSES/maplibre-gl.txt](LICENSES/maplibre-gl.txt)。

早期声明曾记录 Style Spec 26.4.3 和 MapLibre GL JS 6.9.1，以上版本号对应当前构建使用的实际版本。

样式模式模型和线条样式选择控件来自初始迁移时合入的 Mapseek Design 改动。

本项目新增的 Mapseek 原创内容适用根目录 [LICENSE](LICENSE)。
