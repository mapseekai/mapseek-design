# 变更日志

[English](CHANGELOG.md) | 简体中文

本文件记录 `@mapseekai/mapseek-design` 的全部发布版本。发布变更日志默认以英文维护在 [CHANGELOG.md](CHANGELOG.md)，本文件为对应的简体中文版本。

在线体验：https://mapseekai.github.io/mapseek-design/

直接从 npm 官方公共源安装任意版本：

```sh
bun add @mapseekai/mapseek-design@<version>
```

每个 GitHub Release 仍同步附带 `mapseekai-mapseek-design-<version>.tgz` 与 `SHA256SUMS` 供离线校验。

## 未发布

## [0.12.1] (2027-01-01)

- 示例宿主增加插槽测试入口，覆盖七组接口及互斥场景。

## [0.12.0] (2027-01-01)

- 破坏性变更：工作台改用可独立接入的分组插槽，统一资源鉴权和服务接管规则。请参阅[迁移指南](docs/host-integration.zh-CN.md#从-0110-迁移)。

## [0.11.0] (2027-01-01)

- 接入 `host.placeSearch` 后，工作台隐藏地点搜索设置，所有搜索和重试都只调用宿主服务。

## [0.10.0] (2027-01-01)

- 地点搜索可选择 OpenStreetMap、高德、百度、Google Places 或自定义 GeoJSON 服务，按回车或点击搜索提交。

## [0.9.1] (2027-01-01)

- 缩短首次打开高级样式和可视化筛选的等待时间，保留按需加载和失败重试。
- 虚拟图层列表共享操作菜单和右键菜单，减少折叠、展开大分组时的挂载开销。详见[交互性能实测](https://github.com/mapseekai/mapseek-design/blob/v0.9.1/benchmarks/interactions.zh-CN.md)。
- 修复展开分组后，拖放控件覆盖当前图层无障碍选中标记的问题。

## [0.9.0] (2027-01-01)

- 大型地图使用图层差量和定期快照，减少长时间编辑的内存占用。撤销深度保持不变，打开不同 ID 的地图时重新开始本地历史。
- 仅修改颜色等绘制属性时复用搜索词和分组索引，打开图层菜单时再生成分组选项。
- 首次使用时再加载高级样式和可视化筛选编辑器，合并演示站共用脚本。详见[性能实测](https://github.com/mapseekai/mapseek-design/blob/v0.9.0/benchmarks/editor.zh-CN.md)。

## [0.8.0] (2026-12-31)

- 移除设置中的「样式信息与全局变量」分组。编辑地图时保留已有的所有者、元数据和全局状态，样式库和 `global-state` 表达式仍可使用。
- 清理旧版缩放控件、变量编辑器、重复的要素检查按钮、未使用的配置和过期翻译。打开分享链接时会忽略已移除的弹窗参数。
- 如果宿主直接引用了内部组件，升级时请移除对 `GlobalStatePanel`、`VariableValueEditor`、`FieldMinZoom` 和 `FieldMaxZoom` 的引用。`MapState` 和 `ModalTypes` 类型已从 `components/AppToolbar` 移至 `lib/store/editor-ui-store`。

## [0.7.0] (2026-12-31)

- 接入 `host.cartography` 后只使用宿主模型，支持 `isDefault` 和手动刷新。模型管理移到宿主，原 `openSettings` 回调不再触发。独立版保留个人模型配置。

## [0.6.0] (2026-12-31)

- 宿主可同步工作台主题和语言。接入项目资源插槽后，添加数据源、图标和字体的弹窗中可切换项目选择和自定义输入。
- 新增[大型地图性能测试与复测说明](https://github.com/mapseekai/mapseek-design/blob/v0.6.0/benchmarks/README.zh-CN.md)，覆盖首次加载、完整校验、批量操作和单图层编辑。
- 加快大型样式的完整校验，减少打开宿主文档时的重复拷贝。批量调整显隐和简单绘制属性时直接更新 MapLibre，单独排序时只移动必要的图层。
- 样式库搜索框移到整行类型筛选器上方，移除样式库下载按钮。接入保存插槽后，可在卡片上直接保存单条样式，或在面板标题旁保存整个样式库。
- 优化了长图层列表滚动、单图层编辑预览与校验、数据源和样式引用计数，以及批注目标检查。
- 拾取要素和校验批注时复用数据源索引。输入批注时复用列表，切换语言时仍会更新操作文案。
- 工作台样式库区分点、线、面和文字，按图层类型筛选。基础样式与高级样式分开展示，线和面边框可直接点选线型预览。
- 样式库与图层编辑器共用 Mapseek UI 表单、滑杆、端点与转角图示和折叠分组。自定义虚线支持粘贴整组数值，也可成对增删线段和间隔。
- 项目选择、自定义导入、保存插槽和 JSON 文件共用同一种样式库格式。加载旧地图时保留已有样式和圆点外观。
- 添加和编辑样式改用等宽的点、线、面、文字页签。移除手动表单中的导入按钮和缩放线宽开关，外部导入插槽与项目选择器共用「从项目选择」页签。

## [0.5.1] (2026-12-30)

### 发布与分发

- 配置 `@mapseekai/mapseek-design` 发布到 npm 官方公共源（`https://registry.npmjs.org`），添加 `publishConfig`（`access: "public"`、`provenance: true`）、`prepublishOnly` 检查以及 `homepage`、`bugs` 等公开包元数据。
- 新增 [.github/workflows/publish.yml](.github/workflows/publish.yml)，自动校验版本 tag、执行完整检查与构建、通过 npm Trusted Publishing（OIDC）或 `NPM_TOKEN` 自动区分 `latest` / `next` 发布，并同步生成 GitHub Release 归档与校验文件。
- 更新 [README.md](README.md)、[README.zh-CN.md](README.zh-CN.md)、[docs/host-integration.md](docs/host-integration.md) 与 [docs/host-integration.zh-CN.md](docs/host-integration.zh-CN.md)，补充 npm 安装方式、发版流程及本地跨仓联调说明。

### 工作台界面

- 调整新增数据源弹窗（`ModalSources`）字段标签宽度，避免标签提前换行影响对齐。

### 发布信息

- 通过 `bun add @mapseekai/mapseek-design@0.5.1`（或 `npm install @mapseekai/mapseek-design@0.5.1`）安装。
- 宿主需使用 Node.js `>=22.13.0`、React 和 React DOM `^19.3.1`、MapLibre GL `6.23.0`。

## [0.5.0] (2026-12-30)

### 工作台接入

- 加载时可同时交付已保存样式和本地草稿。恢复后保留已保存基准、撤销和离开提醒。
- 允许宿主在原生数据源、字体和图标列表底部提供操作。数据源与图层可一次提交，项目源设置显示名后仍保留在列表中。
- 允许宿主指定批注存储键和读取方式，沿用已有批注。返回 `null` 时停用当前范围的批注存储。
- 内置地图支持异步解析 TileJSON 和转换渲染请求。预览地址只用于绘制，编辑与导出保留原始地址。
- 原生 AI 配图面板可接入宿主的模型列表和流式服务。模型设置与会话持久化可由宿主管理。
- 工作稿修订、未完成的输入、批注和 AI 会话均可单独接入异步存储。工具栏显示同步失败和冲突，写入重试沿用相同的操作 ID。
- 可预览历史修订、恢复为新稿，并将显式保存关联到服务端版本。恢复未发送输入和回看中断会话均不会调用模型。
- 参见[接入指南](docs/host-integration.zh-CN.md)和[本地宿主示例](demo/host.tsx)。已有宿主仍可使用原来的样式加载回调、自定义面板和地图视图。

### 文档

- 从仓库作用、核心能力与特色出发重构 [README.md](README.md) 与 [README.zh-CN.md](README.zh-CN.md)，移除偏底层的运行护栏表与历史背景说明。
- 按当前仓库真实目录、令牌、组件清单与 `.oxlintrc.json` 规则对齐 [DESIGN.md](DESIGN.md) 与 [DESIGN.zh-CN.md](DESIGN.zh-CN.md)，并精简 [NOTICE.md](NOTICE.md)、[NOTICE.zh-CN.md](NOTICE.zh-CN.md)、[AGENTS.md](AGENTS.md) 与 [AGENTS.zh-CN.md](AGENTS.zh-CN.md)。

### 发布信息

- 下载 [0.5.0 正式版归档](https://github.com/mapseekai/mapseek-design/releases/download/v0.5.0/mapseekai-mapseek-design-0.5.0.tgz)，使用 [SHA256SUMS](https://github.com/mapseekai/mapseek-design/releases/download/v0.5.0/SHA256SUMS) 校验。
- 宿主需使用 Node.js `>=22.13.0`、React 和 React DOM `^19.3.1`、MapLibre GL `6.23.0`。

## [0.4.2] (2026-12-27)

### 文档

- 将 [README.md](README.md)、[DESIGN.md](DESIGN.md)、[NOTICE.md](NOTICE.md)、[AGENTS.md](AGENTS.md) 与 [src/workbench/i18n/README.md](src/workbench/i18n/README.md) 重写为英文默认版本。
- 配套新增简体中文版本（`*.zh-CN.md`），并在文件顶部互相链接。
- 新增中英文双语发布变更日志 [CHANGELOG.md](CHANGELOG.md) 与 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)，补全自 `v0.1.0-alpha.3` 起的全部版本记录。
- 按当前多语言目录与测试对齐 [src/workbench/i18n/README.md](src/workbench/i18n/README.md)，并在 [NOTICE.md](NOTICE.md) 中明确 `@maplibre/maplibre-gl-style-spec/src/reference/v8.json` 路径。

### 发布信息

- 发布归档：[v0.4.2](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.2)（SHA256：`c86999f3584cd47bfb7707c47c06635aa60a971ab24ae860c09be32862c0711f`）
- 宿主依赖要求：Node.js `>=22.13.0`，`react` 和 `react-dom` `^19.3.1`，`maplibre-gl` `6.23.0`。

## [0.4.1] (2026-12-27)

### 草稿与历史

- 在代码面板粘贴其他地图样式时继续编辑当前草稿；首次加载完成前暂停编辑，避免覆盖已有草稿。
- 撤销和重做到达历史边界时不再触发保存。修复含冒号的草稿 ID 无法恢复，以及异常地图名称阻断导出和历史恢复的问题。
- 历史预览和点选预览统一限制文件操作。无效修订保留诊断信息，确认后才恢复到有效版本。

### 地图编辑与 AI 配图

- 保留贝塞尔曲线中的零值以及属性名首尾空格。小数、布尔和混合类型样本均可用于创建属性驱动样式。
- 修复预览图层错选、Home 返回旧文档视角以及地图异常销毁时资源未释放的问题。
- 批注历史只将仍存在的勾选项加入对话。切换文档后，AI 权限重置为 **请求批准**。搜索框首次按 `Esc` 收起并交回焦点，再次按 `Esc` 才退出当前工具。

### 宿主升级说明

- 默认嵌入模式保留宿主 URL、路由状态、页面方向和滚动位置。多个工作台实例各自隔离选层、保存状态和取色器状态，内置草稿仍共享同源存储。独占页面继续传入 `{ standalone: true }`。接入细节见 [README.zh-CN.md](README.zh-CN.md#在宿主应用中使用编辑器)。

### 发布信息

- 发布归档：[v0.4.1](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.1)（SHA256：`c5bc3228184920c105e5961435a7f07f39bfdd7bdd8979b7dec2119cb89d9b42`）
- 宿主依赖要求：Node.js `>=22.13.0`，`react` 和 `react-dom` `^19.3.1`，`maplibre-gl` `6.23.0`。

## [0.4.0] (2026-12-26)

### AI 配图

- OpenAI 兼容服务和 Anthropic 服务均支持流式回复。对话基于 Mapseek UI Chat，图层标签独立成行并支持 Markdown 表格。向上翻阅暂停自动滚动，点击向下箭头回到最新消息。
- 支持直接执行与计划模式，可多选 **配色**、**标注** 和 **地图检查** 专业分析。
- 新增三种授权级别：**请求批准**（默认）、**帮我批准** 和 **完全访问权限**。开启 **完全访问权限** 需再次确认，仅用于可信服务。
- 模型设置支持测试连接、思考等级、上下文窗口、最大输出和输入类型配置，并可在输入框中直接切换模型和思考等级。
- 输入框圆环显示上下文用量，支持手动压缩，并在预计用量达到窗口 80% 或剩余空间不足以预留最大输出时自动压缩。原对话消息保留，摘要会发起一次模型调用。

### 地图编辑与运行时

- **点选要素改样式** 只用于手动改样式。需要 AI 协助时，通过输入框添加地图批注或从 **批注历史** 引入。
- 地图工具改由 Vercel AI SDK `7.1.20` 的 `ToolLoopAgent` 调度。升级 `maplibre-style-tools` 至 `0.5.0`，`@maplibre/maplibre-gl-style-spec` 至 `27.7.0`。
- 开发和构建环境要求 Node.js `>=22.13.0` 与 Bun `1.3.5`。

## [0.3.0] (2026-12-26)

### AI 配图与批注

- 在 AI 输入框点击 **添加批注** 即可点选地图位置或要素并提交到对话，同时保留已输入文本。
- 拾取范围和批注以引用卡片展示。悬停查看详情，点击卡片或地图标记可编辑，移除卡片不会删除原批注。
- **批注历史** 按时间倒序显示 **未处理**、**已添加** 和 **已处理** 条目。AI 应用地图修改并结束本轮对话后，本轮提交且未改动内容的批注自动标为 **已处理**，对应地图标记默认隐藏，可从历史记录重新定位。

### 版本历史

- **版本历史** 与 **批注历史** 共用 Mapseek UI Timeline。可查看当前会话的草稿时间、地图名称和图层数量，预览后返回当前草稿或恢复为新草稿。
- 批注继续保存在当前浏览器。缺少创建时间的旧批注显示 **时间未知**。

## [0.2.0] (2026-12-26)

### 工作台

- 新增 AI 配图模型配置、本地对话历史、图层引用，以及地图批注与要素拾取的上下文传递。
- 点击重叠要素时显示候选列表，支持悬停和键盘切换并在地图上高亮对应要素。
- 图层与 GeoJSON 数据源共用行内筛选编辑器，支持条件分组、缩放区间和高级表达式。
- 优化大型样式导入、图层列表渲染、样式更新和矢量图层采样性能。

### 宿主升级说明

- 渲染统一迁移至 MapLibre GL。宿主需将 `maplibre-gl` 更新至 `6.23.0`，`react` 和 `react-dom` 要求 `^19.3.1`。移除旧版桌面同步功能。
- `mountDesignWorkbench` 默认以嵌入模式挂载，快捷键和主题限定在工作台容器内。独占页面时在第四个参数传入 `{ standalone: true }`。

## [0.1.0] (2026-12-17)

### 工作台嵌入

- 提供 `@mapseekai/mapseek-design/workbench` 入口挂载完整编辑器，支持宿主接管存储、项目保存、受管资源和设计助手。
- 工作台直接分发 TSX 和样式源码，宿主在 Vite 构建中配置 React 和 Tailwind 插件即可编译。
- 核心依赖更新至 `maplibre-gl` `6.22.0`、`@maplibre/maplibre-gl-style-spec` `27.4.0` 和 `react` `19.3.1`。

## [0.1.0-alpha.3] (2026-12-09)

预发布版本。

### 编辑器包

- 提供 MapLibre 样式校验、样式模式、作用域编辑和撤销历史。
- 包含 Mapseek Design 的线帽（line cap）和线连接（line join）控件。
- 提供独立编辑器，支持打开、预览、编辑和导出 Style JSON。

[0.5.0]: https://github.com/mapseekai/mapseek-design/compare/v0.4.2...v0.5.0
[0.4.2]: https://github.com/mapseekai/mapseek-design/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/mapseekai/mapseek-design/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/mapseekai/mapseek-design/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/mapseekai/mapseek-design/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0-alpha.3...v0.1.0
[0.1.0-alpha.3]: https://github.com/mapseekai/mapseek-design/releases/tag/v0.1.0-alpha.3
