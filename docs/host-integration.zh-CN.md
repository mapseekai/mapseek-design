# Mapseek Design 宿主接入指南

[English](host-integration.md) | 简体中文

使用 `bun add @mapseekai/mapseek-design@0.12.0` 安装。联调时在本仓库运行 `bun run build && bun link`，在宿主运行 `bun link @mapseekai/mapseek-design`。从 `@mapseekai/mapseek-design/workbench` 导入挂载函数及类型，宿主和工作台共用 React、React DOM 和 MapLibre。

运行 `bun run dev`。不带参数时打开独立版。进入 [示例宿主](../demo/host.tsx) 后点击顶部插头按钮「插槽测试」，可切换明暗和中英文、更新渲染、搜索及 AI 的作用域、定位码头、校验文件读写、手动同步和预览 AI 工具错误。每个场景可在新标签页独立打开。

| 地址参数 | 如何测试 |
| --- | --- |
| `?host=1` | 搜索「码头」或「Pier」。依次从项目添加数据源、字体、图标和样式。在样式选择器中导入「夜间交通」，再保存到项目。添加码头源并撤销，观察插槽测试中的关联数。保存后查看版本。 |
| `?host=1&draft=1` | 选择恢复草稿或跳过。 |
| `?host=1&scenario=assistant` | 点击「项目助手」，或从点选、批注发送配图请求，检查转发内容。此场景不提供宿主模型。 |
| `?host=1&scenario=browser` | 创建批注和对话后刷新。停用对应的异步集合，测试浏览器批注键和同步会话历史。 |
| `?host=1&scenario=map` | 查看自定义地图顶部标记，并测试地图定位。 |
| `?host=1&scenario=error` | 模拟文档打开失败，点击「重新加载项目」返回正常示例。 |

模型、搜索、文件和发布均为模拟服务。示例文档和文件只在当前页面内存中保留。项目样式库使用浏览器存储，浏览器场景还会保存批注和对话。

## 加载和保存文档

所有分组均可选。只提供需要的能力，未接入的功能继续使用内置实现。以下示例同时接管文档打开和显式保存，也可以只提供其中一个。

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
    document: {
      async open(_changed, confirm, _initial, { open, signal }) {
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
      onSaved() { draft = undefined },
    },
  }
  return mountDesignWorkbench(container, undefined, host)
}
```

1. 加载已保存版本，询问用户是否恢复草稿。两个 v8 样式必须使用同一个稳定、非空的 `id`。异步工作应使用传入的取消信号。加载失败时让创建存储的 Promise 拒绝，可通过 `ui.loadError` 提供重试界面。
2. 调用一次 `open`。文档和存储可以按任意顺序到达，两者就绪后才允许编辑。恢复不同的草稿会增加一次可撤销的修改，并开启离开提醒。取消恢复或两个版本相同时保持已保存状态。加载过程不会触发保存。
3. 存储对象的 `save` 接收防抖后的本地修改和可选的校验状态。工具栏显式保存调用 `host.document.save(style, map)`。保存失败或版本冲突时应抛出错误。成功后工作台更新已保存基准，仅在应答仍对应最新修订时调用 `host.document.onSaved?.()`。请按文档串行处理持久化写入，避免旧的本地写入把刚清除的草稿写回来。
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

启用 `edits` 后，显式保存调用 `host.document.save(style, map, { revisionId, savedVersion, signal })`。宿主检查基准版本后提交，成功时返回 `{ version: "v2" }`。工作台在 `saves` 组记录应答。保存期间产生的新修订仍待提交。使用 `host.document.editAssociation.capture(style)` 和 `restore(data)` 在样式之外保存业务关联。应在调用 `commit` 前暂存新关联，以便工作台同步捕获，返回 `false` 时撤回暂存。

### 对接持久化服务

- 分别为四类记录实现 `WorkbenchRecords<T>` 的 `read`、`list`、`history` 和 `write`。公开类型为 `WorkbenchEdit`、`WorkbenchBuffer`、`WorkbenchAnnotation`、`WorkbenchChat`。每次请求都携带 `scope`、`schemaVersion: 1` 和取消信号。记录格式为 `{ id, version, updatedAt, value }`，缺失时返回 `null`。列表按从新到旧返回 `{ items, next? }`，下次请求使用游标续读。通过 `history` 保留历史版本。
- 同一批写入必须全部成功或全部撤回。逐条核对 `expectedVersion`，预期记录不存在时传 `null`，值为 `null` 表示删除。按作用域、集合和 `operationId` 留存应答。重复请求按原顺序返回同一批结果，删除项返回 `null`。版本冲突时抛出 `new StorageConflict(latest)`。重试存储不会重跑模型或工具。工作稿发生冲突时，先复制本地修改，再重新打开远端版本。
- 作用域应包含账号、项目和文档。无权访问时返回 `null`。通过 `host.environment.subscribe` 的监听器通知刷新或撤权。更换文档或切换工作稿、编辑缓冲的作用域时重新挂载。键、快照、会话记录中均不得写入凭据。
- 可选的 `storage.files.upload` 接收带名称的 Blob，返回受控引用。`download` 校验权限后返回 Blob。授权和过期时间由服务端管理。不可用的附件会显示失效提示，继续已发送的会话时需重新附加文件。

## 外部主题与语言同步

嵌入工作台本身不提供冗余的主题或语言切换按钮。通过 `host.environment.theme`（`"light" | "dark" | "system"`）和 `host.environment.locale`（如 `"zh-CN"`、`"zh"`、`"en"`）返回当前外观与语言，并在宿主切换时调用 `host.environment.subscribe` 监听器通知工作台实时同步。主题类仅作用于挂载容器及其弹窗 Portal，不会影响宿主的 `document.documentElement`。也可以在 `mountDesignWorkbench` 第四个参数中传入初始 `{ theme, locale }`，或直接调用 `setWorkbenchLocale(locale)`。

```ts
let theme: "light" | "dark" = "light"
let locale = "zh-CN"
const environment = {
  theme: () => theme,
  locale: () => locale,
  subscribe(notify: () => void) {
    listeners.add(notify)
    return () => listeners.delete(notify)
  },
}
```

## 顶部工具栏扩展

顶部工具栏右侧在 **保存** 之后仅预留一个主操作位（`ui.toolbar.primary`，通常用于 **发布** 按钮）；内置导出（**导出** 分组下的 **样式 JSON** 与 **地图图片 PNG**）以及宿主的其余扩展操作（`ui.toolbar.more`）统一收纳在 **更多操作**（`⋯`）下拉菜单中。旧版 `host.actions` 插槽已移除。

```tsx
import type { WorkbenchToolbarActions } from "@mapseekai/mapseek-design/workbench"

const toolbar: WorkbenchToolbarActions = {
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

「添加数据源」「添加字体」「添加图标」「添加样式」各自打开独立弹窗。宿主可分别提供 `resources.sources.select`、`resources.fonts.select`、`resources.icons.select` 和 `resources.styles.select`。函数返回的 React 元素显示在默认选中的「从项目选择」页签内。可以直接渲染资源列表，也可以返回打开宿主选择器的按钮。宿主管理资源目录、权限和关联数据。「手动添加」沿用原生表单，切换页签时保留已填内容。未提供对应函数或返回 `null` 时，直接显示原生表单，不显示页签。编辑已有资源时仍打开原生编辑器。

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

`resources.sources.labels` 可传入源 ID 到名称的映射，也可以传入根据当前数据源生成映射的函数。原生列表同时显示名称和 ID。旧的 `sourceNames` 默认会隐藏由外部管理的源。为同一个 ID 显式提供 `resources.sources.labels` 后，列表会保留这条记录。

### 可复用的图层样式

打开「样式库 → 添加样式」。「从项目选择」沿用数据源、字体和图标的项目资源插槽。「手动添加」提供内置表单，两个项目插槽均无内容时直接显示。在点、线、面、文字四个页签中选择类型并命名后，在「基础样式」中设置常用属性，点击线型图示即可预览。展开「高级样式」可继续调整。图层的「样式」页签只列出适用的样式。

项目选择 `resources.styles.select`、自定义导入 `resources.styles.import`、保存 `resources.styles.save` 和 JSON 文件共用同一份 `StyleLibrary` 格式，一个库可以同时包含四类样式。项目选择与自定义导入都显示在「从项目选择」页签中。可在内置示例地图中试用[滨江街区样式库](examples/riverfront.styles.json)。

```json
{
  "name": "滨江街区",
  "presets": [
    { "type": "point", "name": "站点", "radius": 6, "fillColor": "#fff", "strokeColor": "#ad4a26", "strokeWidth": 2 },
    { "type": "line", "name": "步道", "strokeColor": "#89643b", "strokeWidth": 2, "lineStyle": "short-dash" },
    { "type": "fill", "name": "绿地", "fillColor": "#b8e2c5", "strokeColor": "#308367", "strokeWidth": 1 },
    { "type": "text", "name": "街区名称", "textColor": "#234a62", "textSize": 16, "haloColor": "#fff", "haloWidth": 1 }
  ]
}
```

| 样式类型 | 适用图层 | 可选字段 |
| --- | --- | --- |
| 点 `point` | 圆点 `circle` | 填充和边框不透明度 `fillOpacity`、`strokeOpacity`，模糊 `blur`，水平和垂直偏移 `offsetX`、`offsetY` |
| 线 `line` | 线 `line` | 下方线型设置、双线中间填充色 `centerColor`、方向箭头间距 `arrowSpacing`、GeoJSON 实线的渐变终点颜色 `gradientColor` |
| 面 `fill` | 面 `fill` | 下方线型设置、填充不透明度 `fillOpacity`、填充图案 `fillPattern`。图案使用目标地图已有的图标名称，启用后替代填充色。 |
| 文字 `text` | 已设置 `text-field` 的标注图层 `symbol` | 字体优先级列表 `textFont`、不透明度 `textOpacity`、光晕颜色 `haloColor`、宽度 `haloWidth`、模糊 `haloBlur`、字间距 `letterSpacing` 和行高 `lineHeight`（em）、旋转角度 `textRotate`（度）。保留原标注内容和图标。 |

JSON 中的不透明度取值为 0 到 1，宽度、半径、偏移、箭头间距和字号使用像素。目标地图需能加载样式指定的字体。方向箭头使用默认字体栈中的 ▶ 字符。使用渐变线时，编辑器自动为 GeoJSON 源开启 `lineMetrics`。

线和面边框共用不透明度 `strokeOpacity`、偏移 `offset`、模糊 `blur`、端点 `lineCap`（`butt`、`round`、`square`）、转角 `lineJoin`（`miter`、`round`、`bevel`）和线型 `lineStyle`。六种预览按顺序对应实线 `solid`、短虚线 `short-dash`、长虚线 `long-dash`、圆点线 `dot`、点划线 `dash-dot`、双线 `double`。圆点线和点划线使用圆头。双线用 `gapWidth` 调整间距。自定义虚线 `custom` 需要提供 `dashArray`，如 `[4, 2, 1, 2]`，按线宽倍数交替指定线段和间隔。数值须成对、非负，且至少有一个大于 0。手动表单只提供固定线宽。已有样式和插件传入的 `widthAtZoom18` 仍会保留，表示从 10 级的 `strokeWidth` 线性变化到 18 级的指定宽度。

旧版未指定类型的通用样式仍适用于面、圆点和线图层。已关联面样式的圆点在加载时保留外观和关联。套用新样式会替换冲突的图案、渐变和原生面描边。编辑库中的样式会同步更新关联图层，一次撤销即可还原。修改样式类型会解除不兼容图层的关联。直接在图层中修改样式控制的属性只解除当前图层的关联。删除样式或解除关联时保留当前外观。

面边框、双线中间填色和方向箭头使用相邻的原生 MapLibre 图层，跟随主图层移动和隐藏。保存地图时请保留这些生成的图层，以及地图和图层中所有以 `mapseek:` 开头的元数据。导出的地图无需插件即可渲染。

样式库和样式名称不能为空，同一库内的样式名称应唯一。颜色须符合 MapLibre 规范，粗细使用非负有限数值，单位为像素。`parseStyleLibrary` 返回只含标准字段的副本，格式无效时返回 `null`。`addStyleLibrary` 将新增样式写入新的地图快照，输入无效时抛出错误。重复导入会跳过相同样式，同名但内容不同的样式自动加序号。项目样式库更新后，之前导入的地图保留各自的副本。

示例中的组件由宿主提供，三个插槽可独立接入。已有其他资源选择器时，把 `styles` 合并到 `resourceActions` 即可。

```tsx
import { addStyleLibrary, parseStyleLibrary, type WorkbenchHost } from "@mapseekai/mapseek-design/workbench"

const slots: WorkbenchHost = {
  resources: {
    styles: {
      select: ctx => <ProjectLibraries
        disabled={!ctx.canEdit}
        onSelect={(data: unknown) => {
          const library = parseStyleLibrary(data)
          return !!library && ctx.commit(addStyleLibrary(ctx.style, library))
        }}
      />,

      import: ({ canEdit, commit }) =>
        <ImportLibrary disabled={!canEdit} onImport={commit} />,
      save: ({ library, close }) =>
        <SaveLibrary library={library} onSuccess={close} />,
    },
  },
}
```

`resources.styles.select` 使用标准项目资源上下文，`commit` 接收更新后的地图。宿主可单独提供 `resources.styles.import`，也可让它与项目选择器一起显示。该插槽的 `commit` 接收 `StyleLibrary`，校验并导入成功后返回 `true`，整次导入可一次撤销。数据无效、重复或版本已过期时返回 `false`。离开项目页签或关闭弹窗后，原导入操作失效。

接入 `resources.styles.save` 后，面板标题旁的「保存到项目」传递当前地图的全部样式，样式卡片右侧的上传按钮只传递当前样式。未接入时两个按钮均隐藏。保存插槽仅接收样式库和关闭回调。宿主负责选库、鉴权、处理同名冲突，写入成功后调用 `close()`，失败时在插槽内提示。[宿主演示](../demo/style-library.tsx)（`?host=1`）使用浏览器存储。跨设备或账号复用时，由宿主接入共享存储。

## 批注和范围切换

```ts
let key: string | null = "notes:user-17:project-3:map-8"
const listeners = new Set<() => void>()
const scope = {
  document: { notes: { noteKey: () => key } },
  environment: {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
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
| 编辑器元数据 | 与地图共用 `rendering.transformRequest(url, type, signal)`，支持异步鉴权。类型为 `Source`、`SpriteJSON`、`SpriteImage` 或 `Glyphs`。`pmtiles://` 仍直接读取原始归档。`resources.fonts.labels(glyphs)` 返回显示名称映射或 `undefined`（使用内置查询）。 |
| 渲染样式 | 替换令牌后，工作台向 `rendering.resolveStyle` 传入独立的样式副本。同步或异步返回版本 8 样式即可。工作台继续处理标签、增量更新和相机。普通 MapLibre 样式可省略解析器。 |
| 地图请求 | 先执行地图已有的 `options.transformRequest`，再调用 `rendering.transformRequest(url, type, signal)`。不需要改写时返回 `undefined`。改写时要包含 `url`，同名请求头以后者为准，名称不区分大小写。最后由内置资源处理器接管符合条件的 HTTP GET，包括已知 TileJSON 数据源、`SpriteJSON` 和 `SpriteImage`。瓦片、字形等其他资源继续使用改写后的请求。类型缺省值为 `Unknown`。 |

解析器里的 `context.transformRequest` 只执行前两步请求转换，不包装内部协议。发起请求时传递返回的请求参数和 `context.signal`。只为匹配项目目录的地址添加授权。[示例解析器](../demo/host.tsx) 只展开指定来源，其余数据源保持原样。

收到取消信号时结束任务。新样式会取代上一次解析。仅修改绘制属性时可复用瓦片请求。资源范围变化时，更新 `rendering.scopeKey()` 并通知订阅者，相同 URL 的旧请求和元数据也会失效。可用转为字符串的递增序号表示范围。解析出错时地图会显示重试入口。`rendering.onMap(map)` 可注册监听并返回清理函数。省略 `rendering.MapView` 即可使用内置地图。

## 地点搜索

接入 `host.services.placeSearch` 后，工作台隐藏地点搜索设置，所有搜索和重试都只调用宿主服务。不传该插槽时保留独立配置。将下方对象作为 `host.services.placeSearch` 传入，鉴权和密钥由宿主管理。可选的 `attribution` 显示在结果底部。查询已去除首尾空格，最多展示 5 条。请转发取消信号，返回 `WorkbenchPlace[]`，无匹配时返回空数组。坐标采用 WGS84 经纬度，可选的 `bbox` 按西、南、东、北排列。

```ts
import type { WorkbenchPlaceSearch } from "@mapseekai/mapseek-design/workbench"

const placeSearch: WorkbenchPlaceSearch = {
  attribution: "Project places",
  async search({ query, limit, signal }) {
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    const response = await fetch(`/api/places?${params}`, { signal })
    if (!response.ok) throw new Error("Search failed")
    return response.json()
  },
}
```

```json
[{"label":"Paris","center":[2.35,48.86],"bbox":[2.22,48.81,2.47,48.91]}]
```

```ts
mountDesignWorkbench(container, initialStyle, { services: { placeSearch } })
```

项目或用户切换时，更新 `services.placeSearch.scopeKey()` 的返回值，并通过 `environment.subscribe` 通知工作台。旧请求会取消，搜索结果和输入会清空。

## 原生 AI 配图

独立运行时，用户仍在工作台内添加模型、设置 API 地址并输入密钥。挂载时传入 `host.services.cartography` 后，原生配图面板只列出宿主提供的模型，所有模型请求都交给宿主。工作台不会读取或更改个人模型配置，加载失败、列表为空或请求失败时也不会回退到个人模型。请在宿主自己的设置页管理模型。

在本仓库运行 `bun run dev`，打开 `?host=1`。示例提供两个模拟模型，默认选中第二个。可切换模型、刷新列表并发送配图要求，回复中会显示所选模型名称。示例只返回预设文本，不需要密钥。

真实接入时，将下列函数的返回值赋给 `host.services.cartography`。示例假设同源后台根据当前登录账号和项目返回已授权的模型数组，并提供兼容 OpenAI Chat Completions 的请求接口。后台应对每次请求重新校验模型权限，供应商密钥只保存在服务端。

```ts
import type { WorkbenchCartography } from "@mapseekai/mapseek-design/workbench"

function gateway(sessionKey: () => string): WorkbenchCartography {
  return {
    scopeKey: sessionKey,
    async listModels(signal) {
      const response = await fetch("/api/cartography/models", { signal })
      if (!response.ok) throw new Error("Cannot load models")
      return response.json()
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

`GET /api/cartography/models` 响应示例

```json
[
  { "id": "quick-v1", "name": "Quick", "model": "quick", "imageInput": false },
  { "id": "project-v1", "name": "Project", "model": "cartography", "isDefault": true }
]
```

- `id` 是稳定且唯一的标识，`name` 是显示名，`model` 是发送给后台的模型标识。三项均须为非空字符串。模型不支持图片或文字时，将对应的 `imageInput` 或 `textInput` 设为 `false`。
- 打开配图面板或点击「刷新模型列表」时调用 `listModels`。优先保留当前仍可用的模型，否则选择第一个标有 `isDefault: true` 的模型，再回退到列表首项。只有一个模型时自动选中。列表为空或加载失败时暂停发送，可在面板内重试。
- `request({ model, body, signal, turn })` 接收当前模型和可序列化的请求体。返回 `Response`，流式响应使用 `text/event-stream`，完整响应使用 `application/json`。计划、专业分析和上下文压缩还需支持非流式请求。完整保留工具调用 ID 和参数。同一轮可能请求多次，可用共享的 `turn` 信号作为 WeakMap 的键保存续接信息。每次请求都应响应其 `signal`。失败时返回非成功 HTTP 状态，或抛出可安全展示的错误。`formatToolError` 可转换平台工具错误。
- 推荐卡片、`@` 图层引用、授权、修订校验和撤销由工作台处理。关闭面板会停止进行中的任务并保留未发送的输入。已应用的修改仍在草稿中。启用 `textAttachments: true` 后可添加最多 3 个 UTF-8 文本附件，支持 TXT、MD、CSV 和 JSON，单个不超过 32 KiB。写入历史时会排除原始附件，模型回复仍可能引用其内容。
- 接入宿主模型且未配置 `storage.cartography` 时，默认只在内存中保留会话。需要持久化时，实现同步的 `history.readChats`、`saveChat` 和 `deleteChat`。导出的 `browserCartographyHistory` 按模型 ID 和文档 ID 使用 localStorage，请为模型 ID 加入账号、项目和模型版本信息。切换会话时更新不含凭据的 `services.cartography.scopeKey()` 并通知订阅者。更换批注键也会清空内存对话和授权。宿主负责持久化历史的隔离。

## 从 0.11.0 迁移

这是破坏性变更。旧字段不再读取。传入第三个参数时按下表分组，保留已有分组的其他成员。接入 AI 服务时优先使用原生配图界面。仅在未接入 AI 服务时使用自定义助手。

| 原接口 | 新接口 |
| --- | --- |
| `createStore`, `save`, `saved`, `notes`, `editAssociation` | `document.open`, `document.save`, `document.onSaved`, `document.notes`, `document.editAssociation` |
| `resourceActions.<kind>` | `resources.<kind>.select` |
| `sourceLabels`, `fonts` | `resources.sources.labels`, `resources.fonts.labels` |
| `styleLibraryImport`, `styleLibrarySave` | `resources.styles.import`, `resources.styles.save` |
| `cartography`, `placeSearch` | `services.cartography`, `services.placeSearch` |
| `request`, `MapView` | `rendering.transformRequest`, `rendering.MapView` |
| `toolbarActions`, `assistant`, `onPrompt`, `toolsLabel`, `loadError` | `ui.toolbar`, `ui.assistant`, `ui.onPrompt`, `ui.toolsLabel`, `ui.loadError` |
| `subscribe`, `theme`, `locale` | `environment.subscribe`, `environment.theme`, `environment.locale` |
| `storage` | `storage` |

移除旧的 `resources(editor, panel)` 包装器和 `cartography.openSettings`。请使用各资源的选择插槽，并在宿主管理模型。
