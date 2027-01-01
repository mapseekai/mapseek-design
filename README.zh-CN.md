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

- 左侧栏切换 **图层**、**数据源**、**字体**、**图标**、**样式库**、**代码** 与 **设置**。
- 在 **样式库 → 添加样式** 中创建点、线、面和文字样式。在「基础样式」中点选线型图示，用滑杆或数值框调整不透明度。自定义虚线可粘贴 `4, 2, 1, 2` 这样的数值序列，也可逐组编辑线段和间隔。展开「高级样式」可调整端点、转角等细节。图层只显示适用的样式。通过[项目样式库插槽](docs/host-integration.zh-CN.md#可复用的图层样式)可保存单条样式或整个样式库，供其他地图复用。
- 顶部栏打开 **AI 配图**、**点选要素改样式**、**批注历史** 或 **版本历史**。再次点击当前工具或按 `Esc` 退出。
- 点击 **保存** 将草稿存在浏览器中，点击 **更多操作**（`⋯`）导出样式 JSON 或地图图片 PNG。

## 地点搜索

接入 `host.services.placeSearch` 后，工作台隐藏地点搜索设置，所有搜索和重试都只调用宿主服务。[接入示例](docs/host-integration.zh-CN.md#地点搜索)

在「设置 → 地点搜索」选择服务。输入至少两个字符后按回车或点击搜索，最多显示 5 个结果。默认使用 OpenStreetMap Nominatim 公共服务，每秒最多一次请求。请遵守[公共服务使用政策](https://operations.osmfoundation.org/policies/nominatim/)。

高德使用搜索 POI 2.0（Web 服务 Key），百度使用地点检索 v2（AK，可指定城市），Google 使用 Places API (New) Text Search。请确认服务授权、计费和底图展示条款允许当前用法，尤其是 Google 对非 Google 地图的展示限制。高德 GCJ-02 和百度 BD-09 坐标会近似转换到 WGS84。

浏览器会记住服务选择与百度搜索区域。密钥、代理地址和自定义地址只在当前页面有效，刷新后需重新填写，不写入地图样式。直连仅使用允许浏览器调用的受限密钥。遇到跨域限制或需使用私密凭据时，填写代理接口地址（HTTPS 或同源路径），由后端添加密钥，保留原服务请求参数和响应格式。代理不会收到页面中的密钥。

自定义 GeoJSON 接口接收 GET 请求，参数为 `q`、`limit=5` 和 `format=geojson`。返回 WGS84 FeatureCollection，使用 Point 经纬度和 `properties.name` 或 `properties.display_name`，可包含 `bbox`。

## AI 配图

独立版可从顶部 **AI 配图** 进入模型配置，保存多套 OpenAI Chat Completions 与 Anthropic Messages 配置。提供 `host.services.cartography` 后，面板只使用宿主模型，保留模型选择与刷新，配置管理由宿主负责。原有的 `host.assistant` 自定义面板仍可单独使用。

- **本地隐私保护。** 模型配置和对话历史按地图与配置保存在当前浏览器中，API Key 只停留在页面内存里，不写入磁盘。图片附件不存入历史。跨域接口需允许浏览器请求。
- **执行模式。** 可在 **直接执行**（默认，闪电图标）与 **计划模式**（路线图标）之间切换。计划模式先输出最多 12 步、带确切图层 ID 的修改方案，点击 **按计划执行** 后才开放地图工具。
- **专业只读分析。** 可按需勾选 **配色**、**标注** 与 **地图检查** 助手。每勾选一项分析以及每次生成计划都会单独发起一次模型请求。
- **批注与点选分工。** **点选要素改样式** 只做手动改样式，不写入对话。要把地图位置或要素交给 AI，在输入框点击 **添加批注** 或从 **批注历史** 勾选已有批注。AI 应用修改并完成本轮对话后，本轮提交且内容未改动的批注自动标为 **已处理**。
- **三级授权控制。** 模型默认可读当前视图和图层元数据、校验样式并调整地图视角。**请求批准**（默认）在读取要素属性、截屏或修改样式前确认；**帮我批准** 自动通过图层绘制与布局修改；**完全访问权限** 跳过确认，仅用于可信服务。

## 在宿主应用中使用编辑器

### 1. 安装

直接从 npm 官方公共源安装 `@mapseekai/mapseek-design`：

```sh
bun add @mapseekai/mapseek-design
# 或指定具体版本 / 预发布版本
bun add @mapseekai/mapseek-design@0.12.0
```

宿主项目需自行提供 `react`、`react-dom` 和 `maplibre-gl`，版本范围见 [package.json](package.json)。如需离线校验，[GitHub Releases](https://github.com/mapseekai/mapseek-design/releases) 仍同步提供 `mapseekai-mapseek-design-<version>.tgz` 与 `SHA256SUMS`。

本地开发跨仓联调方式：

- **使用 `bun link` 联调**：在本仓库运行 `bun run build && bun link`，再到宿主仓库运行 `bun link @mapseekai/mapseek-design`。联调结束后在宿主仓库执行 `bun unlink @mapseekai/mapseek-design && bun install` 恢复。
- **使用临时 tarball 联调**：在本仓库运行 `bun run build && npm pack --ignore-scripts` 生成临时 `.tgz`，再到宿主仓库执行 `bun add /path/to/mapseekai-mapseek-design-<version>.tgz`，以验证真实打包文件与 `exports`。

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
| `initialStyle` | 同源下无可读最近草稿时的默认样式、打开对话框中的样例样式，以及透传给 `host.document.open` 的第三个参数。 |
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

同源实例默认共享浏览器草稿。宿主可用 `document.open` 提供本地草稿存储，用 `document.save` 处理显式保存。为文档分配稳定的 `id`，用 `open({ savedStyle, draftStyle })` 一次交付已保存版本和用户确认恢复的草稿。这样用户可以撤销回已保存版本。

运行 `bun run dev` 并在地址末尾加上 `?host=1` 即可试用[内存宿主](demo/host.tsx)。[宿主接入指南](docs/host-integration.zh-CN.md)涵盖修订历史、异步存储、资源面板、批注隔离、渲染请求、AI 配图和旧版迁移。使用 `?host=1&draft=1` 可试用恢复草稿后的撤销。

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

### 发布到 npm 公共源

发版通过 [.github/workflows/publish.yml](.github/workflows/publish.yml) 自动将 `@mapseekai/mapseek-design` 发布到 npm 官方公共源（`https://registry.npmjs.org`）。

#### npm 侧一次性配置清单

1. 若尚未创建，先在 npmjs.com 创建 `@mapseekai` 组织（Organization）。
2. **优先方案（npm Trusted Publishing / OIDC）**：在 npmjs.com 包设置中为 `@mapseekai/mapseek-design` 配置 Trusted Publisher，填写 Owner `mapseekai`、Repository `mapseek-design`、Workflow `publish.yml`、Environment `npm`，无需在 GitHub 保存长期 `NPM_TOKEN`。（首次发包前若包页面尚未存在，可先手动发布首个版本或临时使用 `NPM_TOKEN` 完成初始化。）
3. **备选方案（`NPM_TOKEN` Secret）**：在 npmjs.com 生成具备 `@mapseekai/mapseek-design` 发布权限的 Granular Access Token，并配置到 GitHub 仓库的 **Settings → Secrets and variables → Actions**，命名为 `NPM_TOKEN`。

#### 发版步骤

1. 更新 [package.json](package.json) 的 `version`（正式版如 `0.12.0`，预发布版如 `0.12.0-rc.1`），并同步更新 [CHANGELOG.md](CHANGELOG.md) 与 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)。
2. 本地执行完整检查与打包干跑验证：

```sh
bun run lint && bun run typecheck && bun run test && bun run build
npm pack --ignore-scripts --dry-run
npm publish --ignore-scripts --dry-run --access public
```

3. 提交代码并推送对应版本的 tag，触发自动发版：

```sh
git tag v0.12.0
git push origin main v0.12.0
```

工作流会自动校验 tag 与 `package.json` 版本号一致，运行 `lint`、`typecheck`、`test`、`build`，并通过 `npm publish --provenance --access public` 发布（正式版使用 `--tag latest`，包含 `-` 预发布标识的版本使用 `--tag next`），同时在 GitHub Release 中附上 `.tgz` 与 `SHA256SUMS`。也可在 GitHub Actions 中使用 `workflow_dispatch`（默认 `dry_run: true`）先进行无发布演练。

### 静态部署与缓存

`bun run build:demo` 会为至少 1 KiB 的 HTML、JS 和 CSS 生成体积更小的 `.br` 和 `.gz` 副本，同时保留未压缩原文件。

- 将整个 `demo-dist/` 上传到支持 `Accept-Encoding` 协商的静态服务器，保留原文件 MIME 类型，并返回 `Content-Encoding` 与 `Vary: Accept-Encoding`。
- 入口 HTML 设置 `Cache-Control: no-cache`。
- `assets/` 下带内容哈希的 JS、CSS 和 WOFF2 设置 `Cache-Control: public, max-age=31536000, immutable`，发布时先上传新资源再替换 `index.html`。

界面视觉规范、组件复用规则和仓库协作约定见 [DESIGN.zh-CN.md](DESIGN.zh-CN.md) 与 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)。
