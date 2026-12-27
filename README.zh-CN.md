# Mapseek Design

[English](README.md) | 简体中文

Mapseek Design 是面向 MapLibre Style v8 的可视化地图样式编辑器。既可以作为独立 Web 应用直接运行，也可以作为工作台组件嵌入 React 宿主应用。

在线体验：https://mapseekai.github.io/mapseek-design/

配套文档：[变更日志](CHANGELOG.zh-CN.md)（[English](CHANGELOG.md)）· [设计规范](DESIGN.zh-CN.md)（[English](DESIGN.md)）· [来源与许可](NOTICE.zh-CN.md)（[English](NOTICE.md)）· [翻译维护](src/workbench/i18n/README.zh-CN.md)（[English](src/workbench/i18n/README.md)）

## 核心能力

- **可视化样式编辑。** 支持图层搜索、按类型筛选、排序、复制与显隐切换，编辑 paint 与 layout 属性、数据驱动表达式、缩放函数、行内筛选条件或原始 JSON。
- **数据源与资源管理。** 支持配置 GeoJSON、TileJSON、瓦片 URL、PMTiles、影像源、视频源，以及精灵图和字体 URL。
- **地图直选改样式。** 直接点击地图要素并限定作用范围调整样式。要素重叠时，从候选列表选择目标并在地图上实时高亮。
- **AI 辅助配图。** 接入 OpenAI 兼容或 Anthropic 模型，基于自然语言和地图批注检视图层、输出分步方案，或执行经过校验的样式修改。
- **草稿保护与版本历史。** 通过时间线预览当前会话的历史修订，随时恢复为新草稿，并支持导出 MapLibre Style JSON 或地图 PNG。

## 核心特色

- **独立运行与宿主嵌入兼顾。** 构建 `demo-dist/` 即可作为静态站独立部署，也能通过 `mountDesignWorkbench` 挂载到任意 React 容器中。
- **容器级多实例隔离。** 嵌入模式下，快捷键、主题、选层、取色与保存状态自动限定在各自容器内，不改写宿主 URL、路由状态、页面方向和滚动位置。
- **存储与资源由宿主接管。** 通过 [`WorkbenchHost`](src/workbench/components/App.tsx) 注入自定义存储、项目隔离、鉴权请求、字体清单、地图视图和业务面板。
- **受控的 AI 修改。** 模型发起的每次样式修改都会先按 MapLibre Style Spec 校验并支持撤销，配合三级授权审批执行。
- **多语言界面。** 自动检测浏览器语言并以英文作为回退，另有 7 种语言包按需加载（简体中文覆盖核心编辑器，其余语言未翻译条目自动回退英文）。

## 快速开始

需要 Node.js `>=22.13.0` 与 Bun `1.3.5`。

```sh
bun install --frozen-lockfile
bun run dev
```

打开 Vite 输出的本地地址。内置街区样例可直接体验编辑，也可以打开本地 Style JSON 文件或加载公开样式 URL。

- 左侧栏切换 **图层**、**数据源**、**字体**、**图标**、**代码** 与 **设置**。
- 顶部栏打开 **AI 配图**、**点选要素改样式**、**批注历史** 或 **版本历史**。再次点击当前工具或按 `Esc` 退出。
- 点击 **保存** 将草稿存在浏览器中，点击 **导出** 下载 Style JSON 或 PNG 图片。

## AI 配图

从顶部 **AI 配图** 或左侧 **设置** 进入模型配置（传入自定义 `WorkbenchHost` 时，内置 AI 入口与设置页中的 AI 模型配置会隐藏，由宿主 `assistant` 接管）。支持保存多套 OpenAI Chat Completions 与 Anthropic Messages 配置，并在输入框直接切换。

- **本地隐私保护。** 模型配置和对话历史按地图与配置保存在当前浏览器中，API Key 只停留在页面内存里，不写入磁盘。图片附件不存入历史。跨域接口需允许浏览器请求。
- **执行模式。** 可在 **直接执行**（默认，闪电图标）与 **计划模式**（路线图标）之间切换。计划模式先输出最多 12 步、带确切图层 ID 的修改方案，点击 **按计划执行** 后才开放地图工具。
- **专业只读分析。** 可按需勾选 **配色**、**标注** 与 **地图检查** 助手。每勾选一项分析以及每次生成计划都会单独发起一次模型请求。
- **批注与点选分工。** **点选要素改样式** 只做手动改样式，不写入对话。要把地图位置或要素交给 AI，在输入框点击 **添加批注** 或从 **批注历史** 勾选已有批注。AI 应用修改并完成本轮对话后，本轮提交且内容未改动的批注自动标为 **已处理**。
- **三级授权控制。** 模型默认可读当前视图和图层元数据、校验样式并调整地图视角。**请求批准**（默认）在读取要素属性、截屏或修改样式前确认；**帮我批准** 自动通过图层绘制与布局修改；**完全访问权限** 跳过确认，仅用于可信服务。

## 在宿主应用中使用编辑器

### 1. 安装与校验

从 [GitHub Release](https://github.com/mapseekai/mapseek-design/releases) 下载 `mapseekai-mapseek-design-0.4.2.tgz` 和 `SHA256SUMS`，校验后安装到宿主项目：

```sh
shasum -a 256 -c SHA256SUMS && npm install ./mapseekai-mapseek-design-0.4.2.tgz
```

宿主项目需自行提供 `react`、`react-dom` 和 `maplibre-gl`，版本范围见 [package.json](package.json)。

### 2. 挂载工作台

给挂载容器指定明确的宽高（例如 `width: 100%; height: 600px`），调用挂载函数并保存返回的清理回调：

```ts
import { mountDesignWorkbench } from "@mapseekai/mapseek-design/workbench"

const unmount = mountDesignWorkbench(document.getElementById("editor")!)
// 页面离开或销毁容器时调用 unmount()
```

`mountDesignWorkbench(container, initialStyle?, host?, options?)` 接收四个参数：

| 参数 | 作用 |
|---|---|
| `container` | 承载工作台的宿主 `HTMLElement`。 |
| `initialStyle` | 同源下无可读最近草稿时的默认样式、打开对话框中的样例样式，以及透传给 `host.createStore` 的第三个参数。 |
| `host` | [`WorkbenchHost`](src/workbench/components/App.tsx) 适配器，用于接管存储、资源请求、地图视图、设计助手和自定义面板。 |
| `options` | `{ themeStorageKey?: string, standalone?: boolean }`。嵌入模式默认主题键为 `mapseek-design:embedded:theme`；仅在独占整页时传入 `standalone: true`（使用 `mapseek-design:theme`、全局快捷键和 `?style=` 链接加载）。 |

### 3. 配置宿主构建

`./workbench` 直接分发 TypeScript、TSX、CSS 和静态资源源码。宿主构建器需要支持 `.ts` 扩展名导入、JSON、CSS、`import.meta.glob`（语言包和样式缩略图）、`?url`（图标）以及 `?worker&url`（MapLibre Worker）。包入口 `.`、`./editor` 与 `./line-choice` 则提供 `dist/` 下的预编译产物。

Vite 8、`@vitejs/plugin-react` 6 和 `@tailwindcss/vite` 4 的最小配置如下：

```ts
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default {
	plugins: [react(), tailwindcss()],
	define: { global: "globalThis" },
	resolve: {
		alias: { "@tabler/icons-react": "@tabler/icons-react/dist/esm/icons/index.mjs" },
		dedupe: ["@codemirror/state", "@codemirror/view", "@codemirror/language"],
	},
	worker: { format: "es" },
}
```

- **Tailwind 扫描。** 工作台入口会自动导入 [globals.css](src/workbench/ui/styles/globals.css)。如果宿主限制了扫描范围，在宿主样式表中添加相对该 CSS 文件位置的 `@source` 指向 `node_modules/@mapseekai/mapseek-design/src/workbench`（例如根目录 CSS 用 `./node_modules/...`，`src/` 下用 `../node_modules/...`）。
- **Streamdown 依赖提升。** 如果包管理器将 `streamdown` 提升到了宿主根目录的 `node_modules`，在导入工作台入口之后再引入 `host.css`（按该 CSS 文件所在目录调整相对路径），确保 Markdown 列表、表头和引用块样式生效：

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

- **TypeScript 配置。** 参考根目录 [tsconfig.json](tsconfig.json) 开启 `moduleResolution: "Bundler"`、`jsx: "react-jsx"`、`resolveJsonModule: true`、`allowImportingTsExtensions: true`、`noEmit: true`，并引入 `vite/client`、`node`、`geojson` 与 `@types/wicg-file-system-access` 类型。部署时保留构建产出的语言分块、字体和 Worker 文件。

### 4. 项目隔离与自定义存储

多个挂载实例会自动隔离界面状态，但内置浏览器存储仍共享同源草稿。要将工作台绑定到指定项目，在 `WorkbenchHost` 中实现 `createStore` 和 `save`，并为每个项目分配独立文档 `id`（批注按文档 ID 关联）：

```ts
import type { WorkbenchHost } from "@mapseekai/mapseek-design/workbench"

type DocumentStyle = Parameters<WorkbenchHost["save"]>[0]
const drafts = new Map<string, DocumentStyle>()

function forProject(host: WorkbenchHost, projectId: string, seed: DocumentStyle): WorkbenchHost {
	const read = (): DocumentStyle => {
		const stored = drafts.get(projectId)
		return stored ? structuredClone(stored) : { ...structuredClone(seed), id: projectId }
	}
	const write = (style: DocumentStyle) => {
		const next = { ...structuredClone(style), id: projectId }
		drafts.set(projectId, next)
		return next
	}
	return {
		...host,
		async createStore(changed) {
			changed(read(), { initialLoad: true, save: false })
			return { getLatestStyle: async () => read(), save: write }
		},
		async save(style) { write(style) },
	}
}
```

宿主回调内通过 `editor.uiStore` 访问当前实例状态，并在持久化层保证同一文档的异步写入顺序。

使用内置浏览器存储时，OpenMapTiles、Thunderforest、Stadia 和 LocationIQ 的 `maputnik:*_access_token` 元数据会从持久草稿和备份中剔除，仅暂存在当前标签页的 `sessionStorage` 中。该机制不覆盖直接写在 URL 中的凭据或宿主自定义存储。

## 开发与部署

| 命令 | 作用 |
|---|---|
| `bun run dev` | 启动本地独立编辑器 |
| `bun run lint` | 运行 Oxlint（`@shadcn/lint` 与 React 规则）和 Knip 无用代码检查 |
| `bun run typecheck` | 运行 TypeScript 类型检查（`tsc --noEmit`） |
| `bun run test` | 运行 Vitest 测试套件 |
| `bun run build` | 构建 `dist/` 下的组件包入口 |
| `bun run build:demo` | 构建 `demo-dist/` 独立静态应用 |
| `bun run preview` | 预览 `demo-dist/` 并验证预压缩协商 |

### 静态部署与缓存

`bun run build:demo` 会为至少 1 KiB 的 HTML、JS 和 CSS 生成体积更小的 `.br` 和 `.gz` 副本，同时保留未压缩原文件。

- 将整个 `demo-dist/` 上传到支持 `Accept-Encoding` 协商的静态服务器，保留原文件 MIME 类型，并返回 `Content-Encoding` 与 `Vary: Accept-Encoding`。
- 入口 HTML 设置 `Cache-Control: no-cache`。
- `assets/` 下带内容哈希的 JS、CSS 和 WOFF2 设置 `Cache-Control: public, max-age=31536000, immutable`，发布时先上传新资源再替换 `index.html`。

界面视觉规范、组件复用规则和仓库协作约定见 [DESIGN.zh-CN.md](DESIGN.zh-CN.md) 与 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)。
