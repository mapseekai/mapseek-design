# Mapseek Design 0.5.0 宿主接入指南

[English](host-integration.md) | 简体中文

先按[安装与构建说明](../README.zh-CN.md#在宿主应用中使用编辑器)准备宿主项目。推荐直接从 npm 官方公共源安装（`bun add @mapseekai/mapseek-design@0.5.1`），无需再在宿主仓库维护离线 `vendor/*.tgz`。本地跨仓联调时，可在本仓库执行 `bun run build && bun link` 并在宿主中 `bun link @mapseekai/mapseek-design`，或通过 `npm pack --ignore-scripts` 生成临时 tarball 安装验证。从 `@mapseekai/mapseek-design/workbench` 导入类型和 `mountDesignWorkbench`。这个入口随包分发源码。请让宿主与工作台共用 React、React DOM 和 MapLibre。

在仓库运行 `bun run dev`，直接打开开发地址即可进入独立版。加上 `?host=1` 可打开[内存宿主](../demo/host.tsx)，加上 `?host=1&draft=1` 可试用草稿恢复。示例的文档、修订、未完成的输入、批注和会话都只保留到页面刷新。

## 加载和保存文档

宿主只需实现 `createStore` 和 `save`。下面的示例接收服务端快照、可选的本地草稿和异步保存函数。需要刷新后恢复时，请将示例中的草稿变量接入宿主的持久化存储。

```ts
import {
  mountDesignWorkbench,
  type StyleSpecificationWithId,
  type WorkbenchHost,
} from "@mapseekai/mapseek-design/workbench"

function attach(
  container: HTMLElement,
  savedStyle: StyleSpecificationWithId,
  draft: StyleSpecificationWithId | undefined,
  saveRemote: (style: StyleSpecificationWithId) => Promise<void>,
) {
  const host: WorkbenchHost = {
    async createStore(_changed, confirm, _initial, { open, signal }) {
      const recover = draft && await confirm({ title: "Restore your local changes?" })
      signal.throwIfAborted()
      if (!recover) draft = undefined
      open({ savedStyle, draftStyle: draft })
      return {
        getLatestStyle: async () => structuredClone(draft ?? savedStyle),
        save(style) {
          draft = structuredClone(style)
          return style
        },
      }
    },
    async save(style) {
      await saveRemote(style)
      savedStyle = structuredClone(style)
    },
    saved() { draft = undefined },
  }
  return mountDesignWorkbench(container, undefined, host)
}
```

1. 加载已保存版本，询问用户是否恢复草稿。两个 v8 样式必须使用同一个稳定、非空的 `id`。异步工作应使用传入的取消信号。加载失败时让创建存储的 Promise 拒绝，可通过 `loadError` 提供重试界面。
2. 调用一次 `open`。文档和存储可以按任意顺序到达，两者就绪后才允许编辑。恢复不同的草稿会增加一次可撤销的修改，并开启离开提醒。取消恢复或两个版本相同时保持已保存状态。加载过程不会触发保存。
3. 存储对象的 `save` 接收防抖后的本地修改和可选的校验状态。工具栏显式保存调用 `host.save(style, map)`。保存失败或版本冲突时应抛出错误。成功后工作台更新已保存基准，仅在应答仍对应最新修订时调用 `host.saved?.()`。请按文档串行处理持久化写入，避免旧的本地写入把刚清除的草稿写回来。
4. 更换项目或移除容器之前调用挂载函数返回的清理函数，取消加载，释放地图、存储和订阅。每个编辑器实例各用一个宿主对象。

## 异步工作稿、批注和会话

把下面的 `storage` 传给 `host.storage`。四个集合都可单独接入。测试双端时，让两个工作台共用这四个集合，分别保存各自的控制接口。[参考实现](../src/workbench/lib/memory-records.ts)仅在内存中存储数据。正式接入时，由宿主提供持久化服务并在服务端校验权限。

```ts
import {
  createMemoryRecords,
  type WorkbenchStorage,
  type WorkbenchSyncControls,
} from "@mapseekai/mapseek-design/workbench"

let controls: WorkbenchSyncControls | undefined
const storage: WorkbenchStorage = {
  label: "Demo",
  scopeKey: () => "user-17:project-3:map-8",
  edits: createMemoryRecords(),
  buffers: createMemoryRecords(),
  notes: createMemoryRecords(),
  cartography: createMemoryRecords(),
  connect(active) {
    controls = active
    return () => { if (controls === active) controls = undefined }
  },
}

async function leave(unmount: () => void) {
  await controls?.flush()
  unmount()
}
```

导航前调用 `leave`。如果刷新写入失败，保留编辑器并提示用户检查同步状态。直接关闭标签页可能中断未完成的请求。宿主可以实现 `flush` 等待自己的队列写完，通过 `dispose(scope)` 释放资源。

| 集合 | 记录与行为 |
| --- | --- |
| `edits` | 通过 `open` 传入 `savedVersion`。工作台在启用编辑前读取 `draft` 组的 `head`。每次手动修改、AI 事务、撤销、重做或恢复，都会把修订写入 `revisions`，同时更新当前位置。历史面板只读预览，恢复会生成新修订并保留旧分支。已接管的工作稿优先于初始草稿，并停用 `StyleStorage.save` 的防抖写入。 |
| `buffers` | `invalid` 组保留样式、图层、表达式、JSON 和表单中未完成的输入及字段路径。修正或明确放弃后才允许保存。目标改名或删除后，仍可从校验详情复制原文。 |
| `notes` | `draft` 和 `note` 分别存放未提交输入和正式的文档备注、修订备注及地图批注。确认时，在一次写入中关联草稿 ID 并清除草稿。批注和配图面板共用记录，保留 AI 引用的批注版本。接管后优先使用该集合，停用浏览器键。 |
| `cartography` | `chats` 组列出会话，各会话 ID 下保存输入、消息和运行记录。可在原生历史面板恢复未发送的文字或查看中断记录。回看不会重发请求，历史决定不授予权限。模型 ID 应包含版本信息。该集合优先于同步历史接口。 |

启用 `edits` 后，显式保存调用 `host.save(style, map, { revisionId, savedVersion, signal })`。宿主检查基准版本后提交，成功时返回 `{ version: "v2" }`。工作台在 `saves` 组记录应答。保存期间产生的新修订仍待提交。使用 `host.editAssociation.capture(style)` 和 `restore(data)` 在样式之外保存业务关联。应在调用 `commit` 前暂存新关联，以便工作台同步捕获，返回 `false` 时撤回暂存。

### 对接持久化服务

- 分别为四类记录实现 `WorkbenchRecords<T>` 的 `read`、`list`、`history` 和 `write`。公开类型为 `WorkbenchEdit`、`WorkbenchBuffer`、`WorkbenchAnnotation`、`WorkbenchChat`。每次请求都携带 `scope`、`schemaVersion: 1` 和取消信号。记录格式为 `{ id, version, updatedAt, value }`，缺失时返回 `null`。列表按从新到旧返回 `{ items, next? }`，下次请求使用游标续读。通过 `history` 保留历史版本。
- 同一批写入必须全部成功或全部撤回。逐条核对 `expectedVersion`，预期记录不存在时传 `null`，值为 `null` 表示删除。按作用域、集合和 `operationId` 留存应答。重复请求按原顺序返回同一批结果，删除项返回 `null`。版本冲突时抛出 `new StorageConflict(latest)`。重试存储不会重跑模型或工具。工作稿发生冲突时，先复制本地修改，再重新打开远端版本。
- 作用域应包含账号、项目和文档。无权访问时返回 `null`。通过 `host.subscribe` 的监听器通知刷新或撤权。更换文档或切换工作稿、编辑缓冲的作用域时重新挂载。键、快照、会话记录中均不得写入凭据。
- 可选的 `storage.files.upload` 接收带名称的 Blob，返回受控引用。`download` 校验权限后返回 Blob。授权和过期时间由服务端管理。不可用的附件会显示失效提示，继续已发送的会话时需重新附加文件。

## 外部主题与语言同步

嵌入工作台本身不提供冗余的主题或语言切换按钮。通过 `host.theme`（`"light" | "dark" | "system"`）和 `host.locale`（如 `"zh-CN"`、`"zh"`、`"en"`）返回当前外观与语言，并在宿主切换时调用 `host.subscribe` 监听器通知工作台实时同步。主题类仅作用于挂载容器及其弹窗 Portal，不会影响宿主的 `document.documentElement`。也可以在 `mountDesignWorkbench` 第四个参数中传入初始 `{ theme, locale }`，或直接调用 `setWorkbenchLocale(locale)`。

```ts
let theme: "light" | "dark" = "light"
let locale = "zh-CN"
const hostThemeLocale = {
  theme: () => theme,
  locale: () => locale,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => listeners.delete(notify)
  },
}
```

## 顶部工具栏扩展

顶部工具栏右侧在 **保存** 之后仅预留一个主操作位（`toolbarActions.primary`，通常用于 **发布** 按钮）；内置导出（**导出** 分组下的 **样式 JSON** 与 **地图图片 PNG**）以及宿主的其余扩展操作（`toolbarActions.more`）统一收纳在 **更多操作**（`⋯`）下拉菜单中。旧版 `host.actions` 插槽已移除。

```tsx
import type { WorkbenchToolbarActions } from "@mapseekai/mapseek-design/workbench"

const toolbarActions: WorkbenchToolbarActions = {
  primary: ({ style, canEdit }) => (
    <button type="button" disabled={!canEdit} onClick={() => publishStyle(style)}>
      发布
    </button>
  ),
  more: ({ style }) => [
    { id: "share", label: "复制分享链接", onSelect: () => copyShareLink(style.id) },
  ],
}
```

## 项目资源

「添加数据源」「添加字体」「添加图标」各自打开独立弹窗。宿主可分别提供 `resourceActions.sources`、`.fonts` 和 `.icons`。函数返回的 React 元素显示在默认选中的「从项目选择」页签内。可以直接渲染资源列表，也可以返回打开宿主选择器的按钮。宿主管理资源目录、权限和关联数据。「手动添加」沿用原生表单，切换页签时保留已填内容。未提供对应函数或返回 `null` 时，直接显示原生表单，不显示页签。编辑已有资源时仍打开原生编辑器。

```tsx
import type { WorkbenchResourceContext } from "@mapseekai/mapseek-design/workbench"

function addSites({ style, canEdit, commit }: WorkbenchResourceContext) {
  if (!canEdit || style.sources.sites) return
  return commit({
    ...style,
    sources: {
      ...style.sources,
      sites: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [...style.layers, { id: "Sites", type: "circle", source: "sites" }],
  })
}
```

保留选择器打开时取得的上下文。它的 `style` 是独立快照。`commit` 成功后关闭弹窗，批量添加的数据源和图层可一次撤销。离开「从项目选择」页签或关闭弹窗后，未完成的选择即失效。修订过期、面板已关闭、样式无效、内容未变或处于只读状态时返回 `false`，请让用户根据当前内容重新确认。使用外部字体目录时，通过 `setFontLabels` 传入相应的字形地址和名称映射。提交成功后，按需调用 `fitBounds([west, south, east, north], options)` 定位。保存或撤销时根据当前数据源重新匹配关联。

`sourceLabels` 可传入源 ID 到名称的映射，也可以传入根据当前数据源生成映射的函数。原生列表同时显示名称和 ID。旧的 `sourceNames` 默认会隐藏由外部管理的源。为同一个 ID 显式提供 `sourceLabels` 后，列表会保留这条记录。对同一个面板，新操作入口优先于旧的 `resources` 包装器。

## 批注和范围切换

```ts
let key: string | null = "notes:user-17:project-3:map-8"
const listeners = new Set<() => void>()
const scope = {
  notes: { noteKey: () => key },
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => listeners.delete(notify)
  },
}
function changeOwner(nextKey: string | null) {
  key = nextKey
  for (const notify of listeners) notify()
}
```

把 `scope` 展开到宿主对象中。按当前用户、项目和文档生成稳定的键，避免在键名中包含凭据。返回 `null` 会停用批注存储。省略 `notes` 时沿用独立版按样式 ID 管理批注的行为。需要迁移历史批注时，实现同步的 `readNotes(): MapNote[]`。该函数必须反映同一个 localStorage 键下的最新值，包括其他标签页的写入。工作台合并修改并在写入前检查归属。指定宿主范围后，面板不会列出其他独立版草稿的批注。

批注键、渲染资源范围或 AI 会话变化后，即使样式 ID 没变，也要调用订阅者。订阅函数返回的清理函数负责取消监听。切换文档时应重新挂载编辑器。

## 渲染和元数据

编辑、撤销、保存和导出 JSON 共用原始样式。展开后的瓦片地址仅用于绘制。可在宿主演示中打开「数据源 → 添加数据源 → 从项目选择」，点击「码头」旁的「添加」，撤销一次会同时移除数据源及其图层。重做、保存并导出后，`piers` 的地址仍是 `https://catalog.example.invalid/places.json`。

| 使用方 | 调用顺序 |
| --- | --- |
| 编辑器元数据 | 同步调用 `host.request(url)`，用返回的地址和请求选项获取矢量 TileJSON 及精灵图的 JSON、PNG。遇到 `pmtiles://` 会用原地址直接读取归档。`host.fonts(glyphs)` 可以返回字体名称到显示名的映射，返回 `undefined` 时沿用内置字体元数据查询。 |
| 渲染样式 | 替换令牌后，工作台向 `rendering.resolveStyle` 传入独立的样式副本。同步或异步返回版本 8 样式即可。工作台继续处理标签、增量更新和相机。普通 MapLibre 样式可省略解析器。 |
| 地图请求 | 先执行地图已有的 `options.transformRequest`，再调用 `rendering.transformRequest(url, type, signal)`。不需要改写时返回 `undefined`。改写时要包含 `url`，同名请求头以后者为准，名称不区分大小写。最后由内置资源处理器接管符合条件的 HTTP GET，包括已知 TileJSON 数据源、`SpriteJSON` 和 `SpriteImage`。瓦片、字形等其他资源继续使用改写后的请求。类型缺省值为 `Unknown`。 |

解析器里的 `context.transformRequest` 只执行前两步请求转换，不包装内部协议。发起请求时传递返回的请求参数和 `context.signal`。只为匹配项目目录的地址添加授权。编辑器与地图分别发起请求，共用需要授权的服务时请同时接入两处。[示例解析器](../demo/host.tsx) 只展开指定来源，其余数据源保持原样。

收到取消信号时结束任务。新样式会取代上一次解析。仅修改绘制属性时可复用瓦片请求。资源范围变化时，更新 `rendering.scopeKey()` 并通知订阅者，相同 URL 的旧请求和元数据也会失效。可用转为字符串的递增序号表示范围。解析出错时地图会显示重试入口。`rendering.onMap(map)` 可注册监听并返回清理函数。省略 `MapView` 即可使用内置地图。

## 原生 AI 配图

本地示例只返回预设文本，不会访问模型。在宿主中添加 `cartography` 即可接入自己的网关。以下示例假定同源服务接收兼容 OpenAI 聊天补全格式的请求，凭据由服务端管理。

```ts
import type { WorkbenchCartography } from "@mapseekai/mapseek-design/workbench"

function gateway(sessionKey: () => string): WorkbenchCartography {
  return {
    scopeKey: sessionKey,
    async listModels(signal) {
      signal.throwIfAborted()
      return [{ id: "project-v1", name: "Project model", model: "cartography", imageInput: false }]
    },
    request({ body, signal }) {
      return fetch("/api/cartography/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      })
    },
  }
}
```

- 每个模型提供稳定唯一的 `id`、显示名 `name` 和服务端模型标识 `model`。不支持图片或文字时，把相应的 `imageInput` 或 `textInput` 设为 `false`。原生选择器支持重新加载。提供 `openSettings` 后才显示管理入口，回调完成后刷新列表。
- `request({ model, body, signal, turn })` 接收当前模型和可序列化的请求体。返回 `Response`，流式响应使用 `text/event-stream`，完整响应使用 `application/json`。计划、专业分析和上下文压缩还需支持非流式请求。完整保留工具调用 ID 和参数。同一轮可能请求多次，可用共享的 `turn` 信号作为 WeakMap 的键保存续接信息。每次请求都应响应其 `signal`。失败时返回非成功 HTTP 状态，或抛出可安全展示的错误。`formatToolError` 可转换平台工具错误。
- 推荐卡片、`@` 图层引用、授权、修订校验和撤销由工作台处理。关闭面板会停止进行中的任务并保留未发送的输入。已应用的修改仍在草稿中。启用 `textAttachments: true` 后可添加最多 3 个 UTF-8 文本附件，支持 TXT、MD、CSV 和 JSON，单个不超过 32 KiB。写入历史时会排除原始附件，模型回复仍可能引用其内容。
- 接入宿主模型且未配置 `storage.cartography` 时，默认只在内存中保留会话。需要持久化时，实现同步的 `history.readChats`、`saveChat` 和 `deleteChat`。导出的 `browserCartographyHistory` 按模型 ID 和文档 ID 使用 localStorage，请为模型 ID 加入账号、项目和模型版本信息。切换会话时更新不含凭据的 `cartography.scopeKey()` 并通知订阅者。更换批注键也会清空内存对话和授权。宿主负责持久化历史的隔离。

## 从 0.4.x 升级

已有的三个参数的存储实现可以继续调用 `onStyleChanged`。如果通过类型化接口直接调用 `createStore`，还要传入第四个上下文参数。恢复草稿时建议用 `open`。同一文档只采用一种加载方式。直接调用可选回调时使用 `?.`。

可按面板逐个替换旧资源包装组件。将请求处理迁入 `rendering` 后即可移除自定义地图。提供 `cartography` 时原生面板优先于旧的 `assistant`、`toolsLabel` 和 `onPrompt`。删除构建配置中对布局、Hook 和面板的替换。独立版独占页面时省略宿主，将 `{ standalone: true }` 作为挂载函数第四个参数传入。
