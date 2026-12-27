# Mapseek Design 界面设计规范

[English](DESIGN.md) | 简体中文

本文件说明 Mapseek Design 工作台的视觉令牌、布局规则与组件约束。机器可读的浅色主题令牌 YAML frontmatter 仅保存在 [DESIGN.md](DESIGN.md) 顶部，避免双份数值漂移。

## 概览

工作台是面向 MapLibre 样式编辑与地理数据检视的紧凑型桌面界面。地图、图层、坐标和样式结构承担视觉主体，面板与控件保持克制并清晰表达状态。

核心规则：

- **中性画布。** 浅色与深色均使用中性底色。主绿色只表示激活操作、焦点或选中态，不做装饰。
- **Geist 字体搭配。** 界面文案和标题使用 Geist Variable（配系统中文字体回退），坐标、标识符、计数和 JSON 使用 Geist Mono Variable。
- **令牌驱动微圆角。** 圆角由 `--radius: 0.25rem` 派生（`sm: 2px`、`md: 4px`、`lg: 6px`、`xl: 8px`），设为 `0rem` 即可全局切换为直角。
- **紧凑 4px 网格。** 控件高度按 24px、28px、32px、36px、40px 分档，40px（`xl`）仅用于顶层图标工具组。
- **边框优先。** 用 1px 边框与表面明暗对比区分结构。卡片、强调面板、地图控件和浮层可叠加克制阴影。
- **可访问状态。** 选中、加载、空态、错误和禁用状态不能只靠颜色表达。

## 界面文件位置

- `src/workbench/ui/styles/globals.css`：运行时主题令牌（浅色与 `.dark` 值、阴影、层级、动效与排版）。
- `src/workbench/styles/editor-overrides.css`：工作台专属布局覆盖。
- `src/workbench/ui/components/`：基础 UI 组件（`Button`、`Input`、`InputNumber`、`Select`、`Combobox`、`Dialog`、`Popover`、`Timeline`、`MessageScroller`、`Badge`、`Tag` 等）。
- `src/workbench/ui/ai-elements/`：AI 对话与规划组件（`attachments`、`chat`、`checkpoint`、`confirmation`、`context`、`lazy-markdown`、`markdown`、`model-selector`、`plan`、`prompt-input`、`subagent`、`suggestion`、`task`）。
- `src/workbench/ui/blocks/`：GIS 与样式编辑业务区块（`layer-style-editor`、`layer-editor-group`、`style-color-input`、`style-filter-editor`、`style-function-editor`、`style-editor-panel`、`style-editor-modal`、`json-editor`、`map-controls`、`map-coordinate-status`、`crs-picker`、`number-range-input`、`form-inputs`、`layout`、`product-logo`）。
- `src/workbench/assets/mapseek-mark.svg`：工作台品牌标识。

运行 `bun run dev`（`demo/workbench.ts`）预览改动。若某个运行时令牌未列入 YAML frontmatter，直接查阅 `src/workbench/ui/styles/globals.css`，不要另建冲突令牌。

## 色彩

调色板由低彩度中性色与绿色色相轴 OKLCH 强调色组成。

### 操作、悬停与选中

- **主色。** `{colors.primary}` 用于单一高优先级主操作、导航选中态、键盘焦点环和关键进度提示，前景色配 `{colors.primary-foreground}`。
- **焦点环。** 可键盘聚焦控件统一使用 20% 透明度的 `{colors.ring}`，宽度 3px。
- **次级与强调底色。** `{colors.secondary}` 与 `{colors.accent}` 用于次要操作与分组选项，前景色对应 `*-foreground` 令牌。
- **悬停态。** 普通可交互元素悬停使用 50% 透明度的 `{colors.accent}`（中性灰底，并将悬停文字加深为 `{colors.foreground}`）。`aria-expanded` 展开触发器打开时保持该普通悬停样式。
- **持久选中态。** 激活选中项使用 `{colors.selection-bg}` 底色配 `{colors.primary}` 文字（需要更强对比时可进阶至 `{colors.selection-bg-deep}`），悬停时保持底色与主色文字不变，并配合选中语义、指示边线或勾选标记。
- **悬停例外。** 卡片类瓦片在悬停与选中时均使用 5% `{colors.primary}` 填充和 1px 主色描边，选中态通过选中语义或勾选标记保留。细拖拽与缩放手柄悬停使用约 40% 的 `{colors.primary}` 淡色以保证辨识度。
- **透明度混合。** 单一语义令牌与 `transparent` 混合可使用 `color-mix(in oklch, ...)` 或 Tailwind 透明度工具类（`color-mix(in oklab, ...)`）。混合两个可见颜色时必须显式声明插值色彩空间，OKLCH 混合还须注明色相插值方式。
- **语义色。** `destructive`、`warning` 和 `info` 只用于语义提示，必须配文字或图标。常规危险按钮保持浅底（`variant="destructive"`），仅在弹窗最终删除确认中使用实底 `variant="destructive-solid"`。

### 表面、边框与深色模式

- **底色与浮层。** `{colors.background}` 是应用底层，`card` 和 `popover` 是独立抬升表面，配各自的前景色令牌。
- **弱化底色。** `{colors.muted}` 用于表头、元数据条和空态，不作默认悬停底色。关键小号文本不用 `{colors.muted-foreground}`。
- **边框。** `{colors.border}` 用于常规 1px 边界，`{colors.border-strong}` 用于强调边界和激活的拖放目标。
- **输入框。** 边框使用 `{colors.input}`，填充使用 `{colors.input-surface}`（浅色模式透明，深色模式半透明）。
- **深色强调文字。** `.dark` 下 `{colors.primary}` 与 `{colors.destructive}` 保持略微提亮的色相，前景色切为深色文字（`--primary-foreground` 为 `oklch(0.1400 0.0120 149)`，对比度约 8:1；`--destructive-foreground` 为 `oklch(0.1000 0 0)`，对比度约 7:1；`--warning-foreground` 与 `--info-foreground` 为 `oklch(0.1500 0.0100 149)`）。白色文字会跌破 3:1，未压暗底色前不要改回白字。
- **浅色对比度。** `{colors.primary}`（`oklch(0.5350 0.1680 149)`）搭配 `{colors.primary-foreground}` 及置于 `{colors.card}` 上达到 4.72:1，通过 WCAG AA（4.5:1），`{colors.warning}`、`{colors.info}` 与 `{colors.destructive}` 同样达标。
- **内容调色板。** 色带、卫星影像和地图符号属于地图内容，不覆盖界面色彩令牌。

## 排版

界面文案和标题使用 **Geist Variable**（附系统中文回退），坐标、标识符、字段名、时间戳、计数和 JSON 使用 **Geist Mono Variable**。

| 令牌 | 字号 | 字重 | 行高 | 字距 | 用途 |
|---|---:|---:|---:|---:|---|
| `{typography.headline-lg}` | 18px | 600 | 1.2 | -0.02em | 页面及主面板标题 |
| `{typography.headline-md}` | 15px | 600 | 1.25 | -0.02em | 对话框与分区标题 |
| `{typography.headline-sm}` | 14px | 500 | 1.3 | -0.01em | 卡片标题与分组控件 |
| `{typography.body-base}` | 16px | 400 | 1.5 | 0 | 根文档字号与正文 |
| `{typography.body-lg}` | 14px | 400 | 1.5 | 0 | 醒目界面文案与资源名称 |
| `{typography.body-lg-medium}` | 14px | 500 | 1.5 | 0 | 强调的资源名称与标识符 |
| `{typography.body-md}` | 14px | 400 | 1.3333 | 0 | 表格单元格、字段、面板文本与 `xs` 按钮文案 |
| `{typography.body-md-medium}` | 14px | 500 | 1.3333 | 0 | 交互控件、标签页与表头 |
| `{typography.body-md-strong}` | 14px | 600 | 1.3333 | 0 | 紧凑区域内的面板与分区标题 |
| `{typography.body-sm}` | 12px | 400 | 1.5 | 0 | 元数据、计数与紧凑状态文案 |
| `{typography.body-sm-medium}` | 12px | 500 | 1.5 | 0 | 徽章、强调元数据与紧凑表头 |
| `--body-xs`（运行时） | 11px | 400 | 1.4 | 0 | 图标栏标签与紧凑说明 |
| `--micro`（运行时） | 9px | 400 | 1.2 | 0 | 紧凑地图或图表注记 |
| `{typography.label-sm}` | 11px | 500 | 1.2 | 0.04em | 紧凑分类标签与眉标 |
| `{typography.label-md}` | 10px | 500 | 1.2 | 0.04em | 短分类与分区标签 |
| `{typography.data-display}` | 42px | 600 | 1 | -0.02em | 特殊大数字展示专用 |

### 排版规则

- 字重只使用 400、500、600。不要将 `{typography.data-display}` 用作常规标题。
- **令牌命名注意。** 出于令牌兼容性，`label-sm`（11px）刻意大于 `label-md`（10px），不要互换。`body-lg` 与 `body-md` 同为 14px，仅行高不同（1.5 与 1.3333）。
- 全大写加字距只用于短分类或眉标，不用于句子或按钮。
- 坐标、统计值、时间戳和计数启用等宽数字（`tnum`）。
- 超长标识符应截断并提供完整值查看方式或横向滚动，不要缩到难以辨认。

## 布局与间距

采用 4px 基准网格，辅以 2px 和 6px 中间步进做精细对齐：

- `{spacing.hairline}`（1px）：分隔线与边框。
- `{spacing.micro}`（2px）：图标微调与紧密状态细节。
- `{spacing.xs}`（4px）与 `{spacing.sm}`（6px）：紧凑工具栏与控件间距。
- `{spacing.md}`（8px）与 `{spacing.lg}`（12px）：字段组、行内边距与小型容器。
- `{spacing.xl}`（16px）：标准卡片、对话框与面板内边距。
- `{spacing.2xl}`（24px）与 `{spacing.3xl}`（32px）：主要区块分隔与空态留白。

### 框架与响应式

- 工作台壳层在顶栏之下横向排布图标栏、侧面板、地图画布与上下文面板。
- 同一工具栏分组保持统一控件高度。侧面板使用固定宽度、1px 边框与独立滚动，主画布占满剩余宽度并设置 `min-width: 0`。
- 表格放在有界横向滚动容器中，避免挤压列宽。
- 工作台断点基于 `@container/workbench` 容器查询（`40rem` = 640px 与 `64rem` = 1024px）而非视口媒体查询，以便嵌入式编辑器随宿主容器宽度自适应。640px 以下堆叠对话框底部按钮、保留 16px 边距，并将次要面板收进显式触发器；640px 至 1023px 优先保障地图画布可用，必要时折叠或浮层化次要面板；1024px 及以上呈现完整桌面布局。

## 层级、阴影与形状

优先用 1px 边框区分结构，克制阴影只用于增强层次而不替代边框。

| 层级 | 样式 | 用途 |
|---|---|---|
| 扁平（Flat） | 仅背景色 | 应用底壳、地图画布、普通内容区 |
| 结构（Structured） | 1px `{colors.border}`，可选 `--shadow-xs` 或 `--shadow-sm` | 面板、表格、分组控件、强调容器 |
| 选中（Selected） | 选中底色加主色边线或指示符 | 当前行、图层或导航项 |
| 浮层（Floating） | 浮层底色、1px 边框或描边，配 `--elevation-popup` 或 `--elevation-modal` | 菜单、弹出框、对话框、提示条 |
| 地图浮层（Map floating） | 高对比带边框表面加 `--shadow-map-float` | 悬浮在地图瓦片上的控件 |

- **Tooltip。** Tooltip 采用反色表面（`{colors.foreground}` 底色配 `{colors.background}` 文字，无边框），以区别于可交互菜单。
- **阴影与动效。** 使用主题阴影令牌（`--shadow-2xs` 至 `--shadow-lg`、`--shadow-map-float`、`--elevation-popup`、`--elevation-modal`）。禁止大模糊自定义投影、彩色发光和嵌套叠影。对话框遮罩保持轻度暗化（`black/10`），过渡动画短促实用并遵守减少动效设置。
- **层级分档。** 统一使用标准 Tailwind `z-*` 类（禁用任意值 `z-[...]`，Oxlint 会拦截）：`z-1` 或 `z-10` 用于局部层叠（时间线连接点、吸顶头、聚焦分组项），`z-20` 用于工作区内嵌浮层（`MapToolPopup`、`LayerMentionInput`）与面板头，`z-30` 用于顶栏（`AppToolbar`），`z-40` 用于编辑器反馈浮层（`EditorFeedback`），`z-50` 用于独立弹窗、菜单、对话框和 Tooltip。

### 圆角与图标

| 令牌 | 公式 | 默认值 | 用途 |
|---|---|---:|---|
| `{rounded.none}` | `0px` | 0px | 贴边面板、滚动条、行按钮 |
| `{rounded.sm}` | `calc(var(--radius) * 0.5)` | 2px | 复选框、徽章、标签、按键提示、滑块、进度条、`InputGroupButton` `xs`、菜单项 |
| `{rounded.md}` | `var(--radius)` | 4px | 标准按钮（含 `Button` `xs`）、输入框、选择器、开关按钮、提示框、对话气泡 |
| `{rounded.lg}` | `calc(var(--radius) * 1.5)` | 6px | 表格、弹出框、下拉与右键菜单、警告条、对话框与确认弹窗 |
| `{rounded.xl}` | `calc(var(--radius) * 2)` | 8px | 预留大档圆角令牌（当前基础组件未使用） |
| `{rounded.full}` | `9999px` | 9999px | 状态点、单选框、胶囊开关、关闭小圆钮 |

- 默认刻度下圆角不超过 8px，所有圆角通过 `--radius` 派生。
- 纯图标按钮为正方形，尺寸分 24px、28px、32px、36px 与 40px（`xl`，内含 20px 图标，仅用于 40px 工具栏）。图标按钮必须具备无障碍名称，含义不自明时配 Tooltip。
- 统一使用 Tabler Icons，同行或同工具栏内保持尺寸与描边粗细一致。

## 组件与检查规则

组件归属分四层：主题令牌、基础组件（`src/workbench/ui/components/`）、业务区块（`src/workbench/ui/blocks/`）与工作台视图（`src/workbench/components/`）。

### 静态检查

修改界面后运行 `bun run lint`（Oxlint 与 Knip）、`bun run typecheck` 与 `bun run test`。`.oxlintrc.json` 对组件调用方强制执行以下样式规则：

- `shadcn/no-restyle`（仅允许布局类，在 `src/workbench/ui/components/**` 内关闭）
- `shadcn/no-raw-colors`
- `shadcn/no-arbitrary-values`
- `shadcn/no-inline-styles`
- `shadcn/no-unknown-classes`
- `shadcn/require-static-classes`

调用方只用 `className` 控制位置、宽度、溢出和响应式布局，可复用外观与状态通过组件 props 表达：

- `Button`：使用 `variant`（`plain`、`field`、`card`、`menu`、`nav`、`nav-leaf`、`row`、`map`、`dismiss`、`destructive`、`destructive-solid` 等）、`selected`、`tone`（`muted`、`primary`、`destructive`）、`motion="none"` 与 `reveal`，并在调用处保留 `aria-pressed` 或 `aria-current`。
- `Input`：使用 `controlSize`、`leadingIcon` 与 `numeric`。`InputNumber`：使用 `controlSize` 与 `reserveControls`。避免后代选择器覆盖。
- `PopoverContent`（`variant="flush" | "bare" | "compact"`）、`DialogContent`（`variant="flush" | "panel"`）、`ToggleGroupItem`（`selection="soft" | "solid"`）、`Badge`、`Tag`（`variant="outline" | "solid"`）与 `Progress`（`tone="warning" | "destructive"`）自带内部间距和状态色。

无头布局原语需要一次性边框或间距时使用普通容器包裹，不要禁用 lint 规则或借用其他 prop 绕过检查。

### 控件契约

- **按钮。** `button-primary` 高 32px、14px 中等字重、左右内边距 10px，每个局部任务只放一个主操作。24px 的 `button-xs` 使用 14px 常规字重与 `rounded-md`。`button-destructive` 采用浅底（`bg-destructive/10 border-destructive/10`，悬停升至 20%），不可逆操作需二次确认。`button-group` 合并相邻内边框并抬升聚焦子项。
- **透明输入框。** `input`、`textarea`、`input-group`、`select-trigger` 与组合框输入使用 `{colors.input-surface}`，只允许放在 `background`、`card` 或 `popover` 上，确保各主题文本对比度不低于 4.5:1，禁止直接放在 `primary`、`destructive`、`muted`、地图或影像上。
- **紧凑选择控件。** 复选框和单选框视觉尺寸 16x16px、滑块手柄 12x12px，伪元素分别将点击热区扩至 40x32px、32x32px 与 28x28px。`switch` 轨道为 32x18px（`default`）、24x14px（`sm`）或 24x16px（`variant="square"`），热区横向各扩 12px、纵向各扩 8px（`after:-inset-x-3 after:-inset-y-2`）。`textarea` 最小高 64px。这些控件独立于 24px 至 36px 单行刻度。
- **`Badge` 与 `Tag`。** `Badge`（高 20px、`text-body-sm-medium`，默认主绿底）用于高权重状态或计数；`Tag`（12px 至 28px 静态 `rounded-sm` 标签，支持 `outline` 与 `solid` 变体及分类/语义色）用于密集内容旁的低干扰元数据，不要作为按钮或放长文本。
- **AI 对话元素。** 基础对话组件（`MessageScroller`、`Message`、`Bubble`、`Attachment`、`Marker`）与 `src/workbench/ui/ai-elements/*` 遵循微圆角、1px 边框和等宽数据规范。消息和工具正文使用 `wrap-anywhere` 或 `wrap-break-word` 防止坐标、路径或 JSON 溢出。

## 应该与避免

### 应该

- 优先复用主题令牌、基础组件与业务区块，再编写局部样式。
- 相邻控件在 4px 网格上保持同一高度。
- 状态颜色必须配合文字、图标、边框或其他结构提示。
- 验收时覆盖浅色、深色、键盘导航、RTL、窄屏宽度、溢出、减少动效以及加载、空态与错误状态。
- 公开视觉契约变更时同步更新 `DESIGN.md` 与 `DESIGN.zh-CN.md`。

### 避免

- 不引入营销页式留白、展示大标题、渐变、毛玻璃或装饰性模糊。
- 不使用 12px 及以上大圆角、重度模糊投影、彩色光晕或嵌套叠影。
- 不将主绿色用于无关分类或装饰，有语义令牌时不硬编码颜色值。
- 不把关键操作藏在无标签图标、仅悬停态或纯颜色提示后。
- 不在业务区块或页面视图中重复实现基础组件行为。
