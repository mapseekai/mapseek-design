# 变更日志

[English](CHANGELOG.md) | 简体中文

本文件记录 `@mapseekai/mapseek-design` 的全部发布版本。发布变更日志默认以英文维护在 [CHANGELOG.md](CHANGELOG.md)，本文件为对应的简体中文版本。

在线体验：https://mapseekai.github.io/mapseek-design/

## 未发布

暂无未发布的代码变更。

## [0.4.2] (2026-12-27)

### 文档

- 将 [README.md](README.md)、[DESIGN.md](DESIGN.md)、[NOTICE.md](NOTICE.md)、[AGENTS.md](AGENTS.md) 与 [src/workbench/i18n/README.md](src/workbench/i18n/README.md) 重写为英文默认版本，清理冗余套话。
- 配套新增简体中文版本（[README.zh-CN.md](README.zh-CN.md)、[DESIGN.zh-CN.md](DESIGN.zh-CN.md)、[NOTICE.zh-CN.md](NOTICE.zh-CN.md)、[AGENTS.zh-CN.md](AGENTS.zh-CN.md) 与 [src/workbench/i18n/README.zh-CN.md](src/workbench/i18n/README.zh-CN.md)），在文件顶部互相链接。
- 新增中英文双语发布变更日志 [CHANGELOG.md](CHANGELOG.md)（英文默认）与 [CHANGELOG.zh-CN.md](CHANGELOG.zh-CN.md)，补全自 `v0.1.0-alpha.3` 起的全部版本记录。
- 按当前工作台多语言结构和测试重写 [src/workbench/i18n/README.md](src/workbench/i18n/README.md)，移除已失效的 Muse 路径与提取命令，并在 [NOTICE.md](NOTICE.md) 中明确 `@maplibre/maplibre-gl-style-spec/src/reference/v8.json` 的真实引用路径。

### 安装与校验

从 [v0.4.2 发布页](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.2) 下载 `mapseekai-mapseek-design-0.4.2.tgz` 和 `SHA256SUMS` 到宿主项目根目录，校验后安装：

```sh
shasum -a 256 -c SHA256SUMS && npm install ./mapseekai-mapseek-design-0.4.2.tgz
```

- SHA256：`c86999f3584cd47bfb7707c47c06635aa60a971ab24ae860c09be32862c0711f`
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

### 安装与校验

从 [v0.4.1 发布页](https://github.com/mapseekai/mapseek-design/releases/tag/v0.4.1) 下载 `mapseekai-mapseek-design-0.4.1.tgz` 和 `SHA256SUMS` 到宿主项目根目录，校验后安装：

```sh
shasum -a 256 -c SHA256SUMS && npm install ./mapseekai-mapseek-design-0.4.1.tgz
```

- SHA256：`c5bc3228184920c105e5961435a7f07f39bfdd7bdd8979b7dec2119cb89d9b42`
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
- **批注历史** 按时间倒序显示未处理、已添加和已处理条目。AI 应用地图修改并结束本轮对话后，本轮提交且未改动内容的批注自动标为已处理，对应地图标记默认隐藏，可从历史记录重新定位。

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

[0.4.2]: https://github.com/mapseekai/mapseek-design/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/mapseekai/mapseek-design/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/mapseekai/mapseek-design/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/mapseekai/mapseek-design/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/mapseekai/mapseek-design/compare/v0.1.0-alpha.3...v0.1.0
[0.1.0-alpha.3]: https://github.com/mapseekai/mapseek-design/releases/tag/v0.1.0-alpha.3
