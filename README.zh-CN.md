# Mapseek Design

[English](README.md) | 简体中文

Mapseek Design 是从原 Muse 独立出来的 MapLibre 地图样式编辑器。仓库内置街区样例，可直接预览，也支持打开本地 MapLibre Style JSON 文件或加载公开样式 URL。

版本变更记录见 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)（[English](CHANGELOG.md)）。设计规范与组件约束见 [DESIGN.zh-CN.md](DESIGN.zh-CN.md)（[English](DESIGN.md)）。第三方来源与许可说明见 [NOTICE.zh-CN.md](NOTICE.zh-CN.md)（[English](NOTICE.md)）。

## 启动独立界面

需要 Node.js 22.13.0 或更新版本，以及 Bun 1.3.5。

```sh
bun install --frozen-lockfile
bun run dev
```

打开 Vite 输出的本地地址。左侧栏切换图层、数据源、代码和样式设置，选中图层后显示属性编辑面板。

- 图层列表支持搜索、按类型筛选、排序、显隐、复制和新增。图层面板包含属性、筛选条件和 JSON 编辑。
- 数据源面板支持 GeoJSON、TileJSON、瓦片 URL、PMTiles、影像源和视频源，以及精灵图和字体 URL。
- 顶部栏可打开 **AI 配图**、**点选要素改样式**、**批注历史** 和 **版本历史**。点选地图要素后，选择作用范围、调整样式并点击 **应用配置**。也可以在地图上添加本地批注。选中历史版本时只做预览，点击 **恢复为新草稿** 才会写入。再次点击当前工具或按 `Esc` 退出。
- **保存** 将样式存入当前浏览器。**导出** 可下载 Style JSON 或地图 PNG。要在另一台设备继续编辑，导入导出的 JSON 文件即可。

## 代码检查

本地和 CI 统一执行 `bun run lint`，按顺序运行 Oxlint 和 Knip。

Oxlint 启用了 `@shadcn/lint` 和 React 规则。Hooks 调用或依赖错误、列表 key 问题、无返回值的 `useMemo`、在 Effect 中派生状态、不稳定的默认属性或 Context 值、组件内定义组件都会导致检查失败。静态规则只覆盖 React 最佳实践里可静态判断的部分，请求是否并行、资源加载时机和实际渲染开销仍需结合代码审查和性能分析判断。

Knip 检查未使用的依赖、文件、导出和无法解析的引用。`vite.config.ts` 提供组件包入口，`knip.json` 补充工作台、AI 地图运行时、示例和测试入口。仓库保留 `./workbench/*` 供宿主按子路径引入，同时让 Knip 检查该目录下的独立文件。共享 UI 组件以及部分再导出的类型和控件可供宿主单独使用。`@types/randomcolor` 由 MapLibre Inspect 的 TypeScript 源码间接引用。删除工作台子路径前需先核对宿主引用。

## 工作台 UI

`src/workbench/ui` 下的共享组件和主题令牌来自 [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3)（`af52f71f`），时间线组件来自 [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx)。

组件通过 [shadcn 注册表](https://mapseekai.github.io/mapseek-ui/r/registry.json) 分发源码，不依赖同名 npm 包。注册表地址会随版本更新。升级组件前先执行 `bunx --no-install --bun shadcn add @mapseek/button --diff` 对比差异，再合并到本地。分发给宿主的源码必须保留相对导入。

本仓库保留了嵌入式主题与浮层归属、字段无障碍关联、坐标系键盘导航，以及上游已移除的图层、颜色、范围、筛选和函数编辑器。数字输入框需要接受无效草稿并支持回退，不要直接替换成输入时自动截断的控件。

## AI 配图

从顶部 **AI 配图** 或左侧 **设置** 打开模型设置。可配置多套 OpenAI Chat Completions 和 Anthropic Messages 接口，并在输入框切换。填写接口地址（例如 `https://api.anthropic.com/v1`）和支持工具调用的模型名称。跨域接口需要允许浏览器直接请求。

模型配置和对话历史按地图与配置保存在当前浏览器中，API Key 只留在当前页面内存里。点击 **新对话** 旁的历史按钮可继续或删除旧对话。图片附件不存入历史记录。

### 执行模式与专业分析

输入框底部的闪电图标是 **直接执行**（默认），路线图标是 **计划模式**。悬停查看当前模式和已选分析项，点击切换。

选择 **计划模式** 后，模型根据当前任务和图层摘要生成包含步骤、确切图层 ID 和修改内容的方案（最多 12 步）。点击 **按计划执行** 后才开放地图工具，执行过程仍遵守当前授权设置并校验图层范围。点击 **仅保留方案** 会把方案留在对话里并恢复输入。

可单独勾选 **配色**、**标注** 和 **地图检查** 三个只读分析助手。每勾选一项分析以及生成计划都会额外调用一次当前模型，需要接口支持对应输出格式，也可能产生额外费用。

### 工具调度与硬性限制

配图由 Vercel AI SDK 的 `ToolLoopAgent` 调度，OpenAI 兼容接口和 Anthropic 接口均支持流式回复。工具按顺序执行，受以下限制约束：

- 单次发送最多执行 12 轮模型调用。
- 单轮最多调用 32 次地图工具。
- 单次发送跨轮累计输入和输出上限为 262,144 tokens。
- 可修复的参数错误每次发送最多自动纠正 2 次，修正后重新校验并走审批。
- 连续第 3 次以相同参数调用同一工具、连续 2 次修改失败或连续 3 次工具调用失败时自动停止。

手动停止会取消后续调用，已写入草稿的修改仍可撤销。

对话界面基于 Mapseek UI Chat，支持流式输出和 Markdown 表格。引用的图层以标签形式显示在问题上方。展开 **配图操作** 可查看各步结果与失败原因。向上翻阅消息时暂停自动跟随，点击底部向下箭头回到最新消息。

### 上下文用量与自动压缩

每轮耗时和用量统计随对话保存在本地。输入框底部的圆环空闲时显示最近一次主请求的用量，输入时估算下次请求的上下文大小。点击圆环可查看思考 tokens、缓存命中、对话累计用量与历史摘要，或手动触发压缩。接口未返回用量时显示估算值，实际计费以服务商账单为准。

长任务会清理较早的只读工具调用及返回结果。发送前与工具调用后，如果预计上下文达到模型窗口的 80%，或剩余空间不足以预留最大输出，编辑器会调用当前模型压缩历史对话。摘要请求不包含地图工具、原始截图和工具返回数据。最近几轮和当前任务会尽量保留，旧消息仍留在原对话中可查阅。单个任务本身超出窗口时请拆分执行。

### 批注与授权控制

在 **AI 配图** 输入框底部点击 **添加批注**，点选地图位置或要素、填写说明后点击 **提交到对话**。也可以从 **批注历史** 勾选已有批注加入对话。批注历史按创建时间倒序排列，已加入当前输入框的条目显示 **已添加**。AI 应用地图修改并完成本轮对话后，本轮提交的批注标记为 **已处理**。批注只保存在当前浏览器。

请先核对输入内容，再发送给可信服务。模型可读取当前地图视图和图层信息。默认模式（**请求批准**）在读取要素属性、截取地图画面或修改样式前会征求确认。选择 **帮我批准** 可自动通过图层绘制和布局修改。选择 **完全访问权限** 会跳过上述确认，只应对可信服务开启。所有修改都会先校验再写入草稿，并支持撤销。停止请求不会回退已确认的修改。

**点选要素改样式** 只用于手动改样式，不会把点选的要素写入 AI 对话。要把地图位置交给 AI，请使用地图批注。发送前可检查批注标签，移除标签时已输入的文字会保留。

## 在宿主应用中使用编辑器

从 GitHub Release 下载 `mapseekai-mapseek-design-0.4.2.tgz` 和 `SHA256SUMS`，在下载目录校验后再安装到宿主项目中：

```sh
shasum -a 256 -c SHA256SUMS
```

宿主项目需自行提供 `react`、`react-dom` 和 `maplibre-gl`，版本范围见 [package.json](package.json)。

```ts
import { mountDesignWorkbench } from "@mapseekai/mapseek-design/workbench"

const unmount = mountDesignWorkbench(document.getElementById("editor")!)
// 宿主页面退出或销毁容器时调用 unmount()
```

### 宿主构建配置

`./workbench` 直接分发源码。宿主构建器需要处理包内的 TypeScript、TSX、带 `.ts` 扩展名的导入、JSON、CSS 和静态资源。语言包和样式缩略图通过 `import.meta.glob` 加载，图标使用 `?url`，MapLibre 通过 `?worker&url` 加载独立 Worker。原有的样式操作和小组件入口（`.`、`./editor`、`./line-choice`）仍使用 `dist/` 下的编译产物。

下面的 `vite.config.mts` 适用于 Vite 8、`@vitejs/plugin-react` 6 和 `@tailwindcss/vite` 4。请给上例的 `#editor` 指定明确的宽高（例如 `width: 500px; height: 400px`）。工作台入口会自动导入样式表。Tailwind 4 必须处理包内的 [globals.css](src/workbench/ui/styles/globals.css) 及其 `@source` 指令，扫描 `node_modules/@mapseekai/mapseek-design/src/workbench` 下的 TSX 文件。如果宿主限制了扫描范围，请在宿主根样式表中显式添加 `@source "./node_modules/@mapseekai/mapseek-design/src/workbench";`。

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

如果包管理器将 `streamdown` 提升到了宿主根目录的 `node_modules`，`globals.css` 中的相对 `@source` 路径可能扫描不到 Markdown 组件样式。在宿主根目录新建 `host.css`，在工作台入口导入之后加入 `import "./host.css"`，按实际安装路径调整下面的 `@source`，确保列表、表头和引用块样式正常生成。

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

宿主做 TypeScript 类型检查时，可参考根目录的 [tsconfig.json](tsconfig.json)：启用 `moduleResolution: "Bundler"`、`jsx: "react-jsx"`、`resolveJsonModule: true`、`allowImportingTsExtensions: true` 和 `noEmit: true`，并引入 `vite/client`、`node`、`geojson` 和 `@types/wicg-file-system-access` 类型。使用其他构建器时需要提供等价的资源转换。部署时请保留构建产出的语言分块、字体和 Worker 文件。

### 初始样式与项目隔离

第二个参数 `initialStyle` 是内置浏览器存储的初始样式。如果同源下已有可读的最近草稿 A，传入样式 B 仍会打开 A；没有最近草稿时加载 B，未传入时尝试加载默认样式。最近草稿丢失或损坏时，编辑器先尝试上一修订和其他可读草稿，最后才以新 ID 打开 `initialStyle` 或空白样式。如果原文可恢复，恢复提示条允许展开并复制。独占页面模式还支持在用户确认后优先打开 `?style=` 链接。

第三个参数 [`WorkbenchHost`](src/workbench/components/App.tsx) 允许宿主接管存储、资源请求、地图视图和面板。多个挂载实例的界面状态相互独立，但内置草稿仍共用同源存储。要确定打开指定项目，可在宿主的 `createStore` 中读取对应文档并调用初始 `changed` 回调，显式保存走 `host.save`。下面的示例按项目将草稿存在内存中，刷新后清空，生产环境请替换为宿主的持久化服务。批注按文档 ID 绑定，不同项目应分配不同的文档 ID。

```ts
import type { WorkbenchHost } from "@mapseekai/mapseek-design/workbench"

type DocumentStyle = Parameters<WorkbenchHost["save"]>[0]
const drafts = new Map<string, DocumentStyle>()

function forProject(host: WorkbenchHost, projectId: string, seed: DocumentStyle): WorkbenchHost {
	const read = () => structuredClone(drafts.get(projectId) ?? seed)
	const write = (style: DocumentStyle) => {
		drafts.set(projectId, structuredClone(style))
		return style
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

在宿主回调中通过 `editor.uiStore` 读取对应实例的状态。工作台会自动忽略过期的自动保存响应，宿主仍需保证同一文档的异步写入顺序，例如串行化写入或按版本号拒绝旧数据。

第四个参数支持传入 `{ themeStorageKey: "my-app:map-theme" }` 隔离主题偏好。嵌入模式默认使用 `mapseek-design:embedded:theme`，快捷键作用域限定在工作台容器内。只有在独占整个页面时才传入 `{ standalone: true }`（默认主题键为 `mapseek-design:theme`）。

内置草稿存储会从有效草稿和损坏备份中移除 OpenMapTiles、Thunderforest、Stadia 和 LocationIQ 的 `maputnik:*_access_token` 元数据键。有效草稿中的这些令牌按草稿 ID 暂存在当前标签页的 `sessionStorage` 中，关闭标签页或禁用会话存储后可能需要重新填写。启动时会迁移旧草稿，无法解析或无法写入的旧记录会保留原文。此机制不处理直接写在 URL 里的凭据和宿主自定义存储。

## 检查与构建

```sh
bun run typecheck
bun run test
bun run build:demo
```

`demo-dist/` 为独立界面的静态产物。执行 `bun run build` 可构建 `dist/` 下的组件包入口。

### 静态资源压缩与缓存

执行 `bun run build:demo` 后，运行 `bun run preview` 验证独立界面。构建会为至少 1 KiB 的 HTML、JS 和 CSS 生成体积更小的 `.br` 和 `.gz` 副本，并保留原文件。组件包构建不会生成预压缩副本。

部署时把整个 `demo-dist/` 上传到支持预压缩协商的静态服务器。浏览器请求原始 URL，服务器按 `Accept-Encoding` 返回 `.br` 或 `.gz`，保留原文件 MIME 类型，并设置 `Content-Encoding` 与 `Vary: Accept-Encoding`。普通静态文件服务器可能只返回未压缩原文件。

- 入口 HTML 设置 `Cache-Control: no-cache`，每次访问都向服务器校验版本。
- `assets/` 下带内容哈希的 JS、CSS 和 WOFF2 设置 `Cache-Control: public, max-age=31536000, immutable`。发布时先上传新资源再更新 `index.html`，并为仍打开旧页面的用户保留旧哈希资源。
