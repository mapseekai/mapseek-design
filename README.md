# Mapseek Design

Mapseek Design 是原 Muse 的独立地图样式编辑器。内置街区样例可以直接预览，也可以打开本地的 MapLibre Style JSON 或加载公开样式 URL。

## 启动独立界面

需要 Node 22.13.0 或更新版本，以及 Bun 1.3.5。

```sh
bun install --frozen-lockfile
bun run dev
```

本地和 CI 都用 `bun run lint` 依次运行 Oxlint 和 Knip。Oxlint 包含 `@shadcn/lint` 和 React 规则。Hooks 调用及依赖、列表 key、无返回值的 useMemo、在 Effect 中派生状态、不稳定的默认属性和 Context 值、组件内定义组件等问题会使检查失败。

Knip 检查未使用的依赖、文件、导出和无法解析的引用。Vite 配置提供组件包入口，`knip.json` 补充工作台、Muse 的 AI 地图接口、示例与测试入口。保留 `./workbench/*` 供宿主按路径引入，同时让 Knip 检查这些路径下的独立文件。共享 UI 组件及部分再导出的类型和控件允许宿主单独使用。`@types/randomcolor` 由 MapLibre Inspect 的 TypeScript 源码间接引用。删除工作台子路径前需核对宿主引用。

React 规则覆盖 Vercel React Best Practices 中可静态判断的部分。请求是否可以并行、资源加载时机和实际渲染开销仍需结合代码审查和性能分析。

打开命令显示的本地地址。左侧是图层、数据源、代码和样式设置，选择图层后会显示原来的属性编辑面板。

- 图层列表支持搜索、按类型筛选、排序、显隐、复制和新增。图层面板包含属性、筛选条件和 JSON 编辑。
- 数据源面板支持自定义 GeoJSON、TileJSON、瓦片 URL、PMTiles、影像和视频，以及精灵图和字体 URL。
- 顶部可直接打开 **AI 配图**、**点选要素改样式**、**批注历史** 和 **版本历史**。点选地图要素后，选择作用范围，调整样式并点击「应用配置」。也可以在地图上添加本地批注。选择历史版本只会预览，点击「恢复为新草稿」才会应用。再次点击工具或按 Esc 退出。
- **保存**把样式保存在当前浏览器。**导出**可以下载 Style JSON 或地图 PNG。要在另一台电脑继续编辑，可以打开已下载的 JSON 文件。

## 工作台 UI

`src/workbench/ui` 的共享组件和主题基于 [Mapseek UI v0.1.3](https://github.com/mapseekai/mapseek-ui/releases/tag/v0.1.3)（`af52f71f`），时间线组件来自 [Mapseek UI v0.1.5](https://github.com/mapseekai/mapseek-ui/blob/eb61eaeab466e88555666b429e834de5d1306dd7/registry/ui/timeline.tsx)。组件通过 [shadcn 注册表](https://mapseekai.github.io/mapseek-ui/r/registry.json) 分发源码，不依赖同名 npm 包。注册表地址会随发布更新，升级时先用 `bunx --no-install --bun shadcn add @mapseek/button --diff` 等命令比较，再合并差异。源码分发给宿主时保留相对导入。

Design 保留了嵌入式主题与浮层归属、字段无障碍关联、坐标系键盘导航，以及上游已移除的图层、颜色、范围、筛选和函数编辑器。编辑器数字草稿需要支持无效值回退，不能直接替换成会自动截断输入的控件。

## AI 配图

从顶部「AI 配图」或左侧「设置」进入模型设置。支持添加多套 OpenAI Chat Completions 和 Anthropic Messages 配置，输入区可切换模型。填写服务地址（如 `https://api.anthropic.com/v1`）和支持工具调用的模型名称。跨域服务需要允许浏览器请求。配置保存在当前浏览器，API Key 仅保留在当前页面内存中。历史对话按地图和模型配置保存在当前浏览器，可从「新对话」旁的历史按钮继续或删除。图片附件不存入历史。

输入框底部的闪电图标表示「直接执行」，路线图标表示「计划模式」。悬停可查看当前模式和已选的专业分析，点击可切换。默认选择「直接执行」。选择「计划模式」后，模型会根据当前任务和图层摘要列出步骤、图层 ID 和修改内容。点击「按计划执行」才会开放地图工具，执行时仍按当前授权设置审批，并校验图层范围。点击「仅保留方案」会将方案保存在对话中并恢复输入。可单独勾选配色、标注和地图检查，分别由只读助手分析。每项分析和生成计划各调用一次当前模型，需要服务支持相应的输出格式，可能产生额外费用。

配图使用 Vercel AI SDK 的 `ToolLoopAgent` 调度。OpenAI 兼容和 Anthropic 服务支持流式显示回复。工具按顺序执行，单次发送最多 12 轮，每轮最多调用 32 次工具，跨轮累计输入和输出上限为 262,144 tokens。可修复的参数错误每次发送最多尝试纠正两次，修正后重新校验和审批。连续第三次以相同参数调用同一工具、连续两次修改失败或连续三次工具失败时会停止。停止生成会取消后续调用，已应用的修改仍可撤销。

对话使用 Mapseek UI 的 Chat，支持流式回复和 Markdown 表格。发送后，引用的图层以标签单独显示在问题上方。展开「配图操作」可以查看各步骤的结果和失败原因。上翻时暂停跟随，点击底部向下箭头可回到最新消息。

每轮耗时和用量统计随对话保存在本机。输入框底部的圆环在空闲时显示最近主请求的用量，编辑时估算下次请求的上下文。点击可查看思考、缓存命中、对话累计用量和历史摘要，或手动压缩。没有收到服务用量时使用估算值，实际账单以服务商为准。

长任务会清理较早的只读工具调用和对应结果。发送前及工具调用后，预计上下文达到窗口的 80% 或剩余空间不足以预留最大输出时，会调用当前模型压缩历史。摘要请求不带地图工具、原始截图或工具返回数据。尽量保留最近两轮和当前操作，旧消息仍可在原对话中查阅。当前任务本身过大时请拆分。

在「AI 配图」输入框底部点击「添加批注」，点选地图并填写批注后点击「提交到对话」。也可以在「批注历史」勾选已有批注加入对话。批注历史按创建时间倒序显示，已加入当前输入框的批注显示「已添加」。AI 成功应用地图修改并完成对话后，对应批注保留并标为「已处理」。批注仅保存在当前浏览器。可以先检查输入内容，再发送给可信服务。模型可读取地图视图和图层信息，默认在获取要素属性、请求截图或修改样式前询问。选择「帮我批准」可自动批准图层绘制及布局调整。「完全访问权限」允许上述操作免确认，仅对可信服务开启。修改会先校验，写入草稿后可撤销。停止请求不会撤回已确认的修改。

「点选要素改样式」仅用于手动编辑，点选操作不会把要素写进 AI 对话。要把地图位置交给 AI，可以添加批注。发送前可查看批注标签，移除标签会保留已输入的文字。

## 在宿主应用中使用编辑器

从本仓库的 GitHub Release 下载 `mapseekai-mapseek-design-0.4.0.tgz` 和 `SHA256SUMS`，在下载目录运行 `shasum -a 256 -c SHA256SUMS`。校验通过后，在宿主应用中安装该归档。宿主需要提供 React、React DOM 和 MapLibre GL，版本范围见 [package.json](package.json)。

```ts
import { mountDesignWorkbench } from "@mapseekai/mapseek-design/workbench"

const unmount = mountDesignWorkbench(document.getElementById("editor")!)
// 宿主页面退出时调用 unmount()
```

### 宿主构建

`./workbench` 分发源码。宿主需转换依赖包里的 TypeScript、TSX、带 `.ts` 扩展名的导入、JSON、CSS 和静态资源。语言包和样式缩略图使用 `import.meta.glob`，图标使用 `?url`，MapLibre 使用 `?worker&url` 加载独立 Worker。原有样式操作和小组件入口仍使用编译产物。

下面的 `vite.config.mts` 适用于 Vite 8、`@vitejs/plugin-react` 6 和 `@tailwindcss/vite` 4。给上例的 `#editor` 设置明确的宽度和高度，例如 `width: 500px; height: 400px`。工作台入口已导入 CSS。Tailwind 4 必须处理包内的 [globals.css](src/workbench/ui/styles/globals.css) 及其 `@source`，扫描 `node_modules/@mapseekai/mapseek-design/src/workbench` 下的 TSX。如果宿主限定扫描范围，可在宿主根目录的 Tailwind 样式表中显式添加 `@source "./node_modules/@mapseekai/mapseek-design/src/workbench";`。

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

如果包管理器把 Streamdown 提升到宿主根目录，工作台样式中的相对路径可能找不到 Markdown 组件。在宿主根目录新建 `host.css`，在工作台入口导入之后加入 `import "./host.css"`。下面的路径适用于两个依赖都安装在宿主根目录 `node_modules` 下的情况。按实际安装位置调整路径，确保列表、表头和引用块的样式会生成。

```css
@layer theme, base, components, utilities;
@import "tailwindcss/utilities.css" layer(utilities) source(none);
@reference "@mapseekai/mapseek-design/workbench/ui/styles/globals.css";
@source "./node_modules/streamdown/dist/*.js";
@source "./node_modules/@streamdown/cjk/dist/*.js";
```

用 TypeScript 对宿主做类型检查时，参考仓库根目录的 `tsconfig.json`。示例使用 `moduleResolution: "Bundler"`、`jsx: "react-jsx"`、`resolveJsonModule: true`、`allowImportingTsExtensions: true` 和 `noEmit: true`，加载 `vite/client`、`node`、`geojson` 和 `@types/wicg-file-system-access` 类型。其他构建器需要等价的资源转换。部署时保留构建生成的语言分块、字体和 Worker 文件。

### 初始样式和项目隔离

第二个参数 `initialStyle` 是内置存储的初始值。同源已有可读的最近草稿 A 时，传入 B 仍打开 A。没有最近稿时使用 B，未传入时尝试加载默认样式。最近稿丢失或损坏时，先尝试上一份和其他可读草稿，再以新 ID 打开初始样式或空白样式。有可恢复的原文时，可在恢复提示中展开并复制。独占页面另支持用户确认后优先打开 `?style=` 链接。

第三个参数 [WorkbenchHost](src/workbench/components/App.tsx) 允许宿主接管存储、资源请求、地图视图和面板。多个挂载点的界面状态各自独立，内置草稿仍共享同源存储。要强制打开指定项目，由宿主的 `createStore` 选择文档并调用初始化回调，显式保存走 `host.save`。以下示例复用宿主已有的其他接口，按项目保存在内存，刷新后清空。生产环境可换成宿主的持久化服务。批注按文档 ID 关联，不同项目也应使用不同的文档 ID。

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

在宿主回调中通过 `editor.uiStore` 访问该实例的状态。工作台会忽略过期的自动保存反馈。宿主仍需保证同一文档的异步写入顺序，例如串行写入或按版本拒绝过期数据。

第四个参数可传入 `{ themeStorageKey: "my-app:map-theme" }` 隔离主题偏好。嵌入模式默认使用 `mapseek-design:embedded:theme`，编辑器快捷键限定在工作台内。只有独占整个页面时才应使用 `{ standalone: true }`。

内置草稿存储会从有效草稿和无效备份中移除 OpenMapTiles、Thunderforest、Stadia 和 LocationIQ 的 `maputnik:*_access_token` 元数据。有效草稿的这些令牌按草稿 ID 暂存在当前标签页的 sessionStorage 中，关闭标签页或禁用会话存储后可能需要重新填写。启动时会尝试迁移旧草稿。无法解析或无法写入的旧记录会保留原文。此处理不覆盖 URL 中的凭据和宿主自定义存储。

## 检查与构建

```sh
bun run typecheck
bun run test
bun run build:demo
```

`demo-dist/` 是独立界面的静态产物。原有样式操作和小组件包仍可用 `bun run build` 构建。

### 静态资源压缩与缓存

运行 `bun run build:demo` 后，用 `bun run preview` 验证独立界面。构建会为至少 1 KiB 的 HTML、JS 和 CSS 生成体积更小的 `.br` 和 `.gz` 副本，保留原文件。组件包构建不生成这些副本。

部署时将整个 `demo-dist/` 上传到静态服务器，并启用预压缩文件协商。浏览器仍请求原始 URL，服务器根据 `Accept-Encoding` 返回对应内容，保留原文件的 MIME 类型，设置 `Content-Encoding` 和 `Vary: Accept-Encoding`。普通静态文件服务器可能只返回原文件。

- 入口 HTML 使用 `Cache-Control: no-cache`，每次访问都向服务器确认版本。
- `assets/` 下带内容哈希的 JS、CSS 和 WOFF2 使用 `Cache-Control: public, max-age=31536000, immutable`。发布时先上传静态资源，再更新 HTML，并为仍在使用旧页面的用户保留旧资源。
