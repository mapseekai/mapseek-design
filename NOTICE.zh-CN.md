# 源码来源与许可声明

[English](NOTICE.md) | 简体中文

本文件列出 Mapseek Design 包含的第三方组件归属。版权归属与法律条款以英文版 [NOTICE.md](NOTICE.md)、[LICENSE](LICENSE) 及 `LICENSES/` 目录下的原始许可正文为准。

## MapLibre

- **MapLibre Style Spec v8**（`@maplibre/maplibre-gl-style-spec/src/reference/v8.json`，由 `src/style-spec.ts` 引入）：版本锁定为 `bun.lock` 中的 `@maplibre/maplibre-gl-style-spec` 27.7.0。许可：[LICENSES/maplibre-style-spec.txt](LICENSES/maplibre-style-spec.txt)。
- **MapLibre GL JS 6.23.0**：编辑器与工作台从 `maplibre-gl` 引入样式表、Worker 以及运行时类（`Map`、`NavigationControl`、`Marker` 等，独立构建使用 `bun.lock` 锁定版本，宿主嵌入时通过 `peerDependencies` 提供）。许可：[LICENSES/maplibre-gl.txt](LICENSES/maplibre-gl.txt)。

## Mapseek UI、shadcn/ui 与 Vercel AI Elements

- **共享工作台组件与主题令牌**：改编自 [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3)（`af52f71f8fff86695755727c6f40087fad62a8c9`），包含 `src/workbench/ui/components/` 下对 `shadcn/ui`（MIT）的改编以及 `src/workbench/ui/ai-elements/` 下对 `Vercel AI Elements`（Apache License 2.0）的改编。许可与声明：[LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt) 与 [src/workbench/ui/lib/mapseek-ui-notices.md](src/workbench/ui/lib/mapseek-ui-notices.md)。
- **时间线组件**（`src/workbench/ui/components/timeline.tsx`）：改编自 [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx)，本地调整了工具导入、上下文记忆化、连接线对比度与命名间距令牌。许可：[LICENSES/mapseek-ui-mit.txt](LICENSES/mapseek-ui-mit.txt)。

## 编辑器、样式编辑与无障碍滤镜归属

- **Maputnik 衍生部分**：工作台编辑器、部分界面组件、样式编辑模块与修订存储包含 Maputnik MIT 归属（来自 `mapseekai/mapseek` 提交 `7f67b456f` 与 `0b1bea5fd`）。许可：[LICENSES/maputnik-mit.txt](LICENSES/maputnik-mit.txt)。
- **map-design 衍生部分**：样式编辑模块（`src/style-edit.ts`）与工作台辅助模块（`src/workbench/lib/map-design-highlight.ts`、`src/workbench/lib/map-design-picking.ts`、`src/workbench/lib/ai-style.ts`）保留对 `mapseekai/map-design` 的 Apache License 2.0 归属。许可：[LICENSES/map-design-apache-2.0.txt](LICENSES/map-design-apache-2.0.txt)。
- **色盲模拟滤镜**：`index.html` 中的内联 SVG 色彩矩阵滤镜来自 [hail2u/color-blindness-emulation](https://github.com/hail2u/color-blindness-emulation)。
- **gcoord 1.0.7** 用于地点搜索坐标转换。[MIT](LICENSES/gcoord-mit.txt)
