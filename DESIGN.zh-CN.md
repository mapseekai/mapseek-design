# Mapseek UI 设计规范

[English](DESIGN.md) | 简体中文

设计令牌的机器可读 YAML frontmatter 仅保存在 [DESIGN.md](DESIGN.md) 顶部，避免双份数值漂移。本文件提供对应的简体中文规范说明。

## 概览

Mapseek UI 是面向 GIS 分析、地图配图、数据检视与资源管理的界面规范。布局以紧凑和状态清晰为先。地图、栅格、图表、坐标、数据结构与资源元数据是界面主体，控件框架只负责组织和操作这些数据。

视觉体系以低饱和中性画布、1px 边框与微圆角为基础，保留一种绿色强调色用于当前主操作、焦点或选中态。Geist Variable 用于界面文案和标题，Geist Mono Variable 用于对齐坐标、标识符、计数和各类数值。

核心原则：

- 浅色和深色均使用中性画布，绿色只表示状态或操作，不做装饰。
- 界面文案和标题使用 Geist Variable（配系统中文字体回退），坐标、标识符、统计和代码使用 Geist Mono Variable。
- 圆角令牌基于 `--radius: 0.25rem` 派生（`sm: 2px`、`md: 4px`、`lg: 6px`、`xl: 8px`），覆盖 `--radius: 0rem` 即可全局切换为直角。
- 控件高度按 24px、28px、32px、36px、40px 分档，基于 4px 间距网格。40px（`xl`）只用于顶层图标工具组。
- 用 1px 边框和背景明暗对比区分结构。卡片、强调面板、地图控件和浮层可叠加单层阴影。
- 选中、加载、空态、错误和禁用状态不能只靠颜色表达。
- 以桌面端优先，但面板变窄时布局仍需清晰可读。

### 规范与源码归属

在 Mapseek Design 中，主题令牌位于 `src/workbench/ui/styles/globals.css`，基础组件位于 `src/workbench/ui/components/`，业务区块位于 `src/workbench/ui/blocks/`，工作台专属布局覆盖位于 `src/workbench/styles/editor-overrides.css`。运行 `bun run dev` 通过 `demo/workbench.ts` 预览完整编辑器。

下文提及的 `registry/` 与 `packages/docs/` 均指向 Mapseek UI 上游仓库，升级组件时参考：

- `registry/theme/registry.json` 定义运行时主题变量，包含深色主题、阴影与层级、动效、图表、分类和侧栏令牌。
- `registry/ui/` 定义基础组件变体、尺寸、键盘交互与无障碍行为。
- `registry/blocks/` 将基础组件组合为 GIS 和资源管理业务区块。
- `packages/docs/` 提供视觉验收页面，内嵌示例位于 `packages/docs/src/showcases/`。
- [DESIGN.md](DESIGN.md) 顶部的 YAML frontmatter 映射了组件消费的浅色主题核心令牌。遇到未列出的运行时扩展令牌，直接查阅 `registry/theme/registry.json`，不要另建同名或冲突令牌。

## 色彩

Mapseek 采用绿色色相轴的 OKLCH 调色板搭配低彩度中性色。主绿色只标识有效激活态，让地图、栅格预览、图表与符号保持视觉焦点。

### 操作、状态与文本

- **主色**（`{colors.primary}`）用于单一高优先级主操作、导航选中态、键盘焦点环和关键进度提示，前景色配 `{colors.primary-foreground}`。
- **焦点环**在所有可键盘聚焦控件上统一使用 20% 透明度的 `{colors.ring}`，宽度 3px。
- **次级色**（`{colors.secondary}`）与**强调底色**（`{colors.accent}`）用于次要操作与分组选项，前景色对应 `*-foreground` 令牌。
- **悬停与持久选中**分开处理。普通可交互元素悬停使用 50% 透明度的 `{colors.accent}`（中性灰底，并将悬停文字加深为 `{colors.foreground}`）。持久选中与激活控件使用 `{colors.selection-bg}` 底色配 `{colors.primary}` 文字（需要更强对比时可进阶至 `{colors.selection-bg-deep}`），悬停时保持选中底色与主色文字不变，同时配合选中语义、指示边线或勾选标记。`aria-expanded` 展开触发器不算持久选中，展开时仍保持普通悬停样式。有两类例外：卡片类元素（资源卡、图标瓦片）在悬停和选中时均使用 5% `{colors.primary}` 填充和 1px 主色描边，选中态通过选中语义或勾选标记持久保留；拖拽与缩放手柄（分隔条、排序把手）悬停使用约 40% 的 `{colors.primary}` 淡色，因为中性 50% accent 在细手柄上辨识度不足。
- **透明度混合。** 单一语义令牌与 `transparent` 混合时标明目标不透明度（如 80% 主色）。此单色场景下 `color-mix(in oklch, ...)` 与编译为 `color-mix(in oklab, ...)` 的 Tailwind 透明度工具类等效。混合两个可见颜色时必须显式指定插值色彩空间，OKLCH 混合还须声明色相插值方式。
- **危险**（`destructive`）、**警告**（`warning`）和**信息**（`info`）只用于语义提示，必须配文字或图标。危险按钮保持浅色底，不用纯红实底。

### 表面、边框与深色主题

- **背景**（`{colors.background}`）是应用底层；**卡片**（`card`）和**浮层**（`popover`）是独立抬升表面，配各自的前景色令牌。
- **弱化底色**（`muted`）用于表头、元数据条和空态占位，不作默认悬停底色。关键小号文本不要使用 `{colors.muted-foreground}`。
- **边框**（`border`）用于常规 1px 边界；**强边框**（`border-strong`）用于强调边界和激活的拖放目标。
- 输入框与选择控件边框使用 `{colors.input}`，填充使用 `{colors.input-surface}`。浅色主题下输入填充保持透明。
- 深色模式复用同一套语义令牌名，通过 `.dark` 运行时值定义，而非机械反色。深色面板仅比应用底色略亮，可编辑输入框采用低调半透明填充。
- **深色强调填充反转为深色文字。** 深色模式下 `{colors.primary}`、`{colors.destructive}` 与 sidebar-primary 保持略微提亮的品牌色相，前景色改为深色文字（`oklch(0.1500 0.0100 149)` 或 `oklch(0.1000 0 0)`）。白色文字在这些提亮色底上对比度低于 3:1，深色文字可达约 7:1。不要在未压暗底色的前提下把文字改回白色。
- **浅色语义对比度。** 浅色模式下 `{colors.primary}`（`oklch(0.5350 0.1680 149)`）搭配 `{colors.primary-foreground}` 及置于 `{colors.card}` 上对比度为 4.72:1，满足 WCAG AA 的 4.5:1 基准。`{colors.warning}`、`{colors.info}` 与 `{colors.destructive}` 同样在浅色表面达到 WCAG AA 标准。

### 数据调色板

图表与分类调色板属于运行时扩展。除非业务领域定义了固定语义映射，否则保留 `registry/theme/registry.json` 中的声明顺序。色带、卫星影像和地图符号属于内容调色板，不覆盖界面色彩。

## 排版

界面文案和标题使用 **Geist Variable**（附系统中文无衬线回退），坐标、文件名、字段名、时间戳、存储计数和代码类数值使用 **Geist Mono Variable**。

### 字号层级

| 令牌 | 字号 | 字重 | 行高 | 字距 | 用途 |
|---|---:|---:|---:|---:|---|
| `{typography.headline-lg}` | 18px | 600 | 1.2 | -0.02em | 页面及主面板标题 |
| `{typography.headline-md}` | 15px | 600 | 1.25 | -0.02em | 对话框与分区标题 |
| `{typography.headline-sm}` | 14px | 500 | 1.3 | -0.01em | 卡片标题与分组控件 |
| `{typography.body-base}` | 16px | 400 | 1.5 | 0 | 根文档字号与长文本区域 |
| `{typography.body-lg}` | 14px | 400 | 1.5 | 0 | 醒目界面文案与资源名称 |
| `{typography.body-lg-medium}` | 14px | 500 | 1.5 | 0 | 强调的资源名称与标识符 |
| `{typography.body-md}` | 14px | 400 | 1.3333 | 0 | 表格单元格、字段、面板文本及 `xs` 按钮文案 |
| `{typography.body-md-medium}` | 14px | 500 | 1.3333 | 0 | 交互控件、标签页、徽章和表头 |
| `{typography.body-md-strong}` | 14px | 600 | 1.3333 | 0 | 紧凑区域内的面板与分区标题 |
| `{typography.body-sm}` | 12px | 400 | 1.5 | 0 | 元数据、计数与紧凑状态文案 |
| `{typography.body-sm-medium}` | 12px | 500 | 1.5 | 0 | 强调元数据与紧凑表头 |
| `{typography.label-sm}` | 11px | 500 | 1.2 | 0.04em | 紧凑分类标签与眉标 |
| `{typography.label-md}` | 10px | 500 | 1.2 | 0.04em | 短分类与分区标签 |
| `{typography.data-display}` | 42px | 600 | 1 | -0.02em | 特殊大数字或字体样本预览 |

### 排版规则

- 字重只使用 400、500、600。不要把 `{typography.data-display}` 当作常规页面标题。
- **历史命名兼容。** `label-sm`（11px）出于向后兼容刻意大于 `label-md`（10px），不要按字面互换。`body-lg` 与 `body-md` 均为 14px，仅行高不同（1.5 与 1.3333），按内容密度选择。
- 全大写加字距只用于极短的分类或眉标，不用于完整句子或按钮。
- 坐标、统计值、存储大小、时间戳和计数启用等宽数字（tabular numerals）。
- 超长标识符和数值应截断并提供完整值查看方式，或允许横向滚动，不要把字号缩到难以辨认。
- 不引入额外的展示字体，通过字号、字重、间距和边框建立层级。

## 布局

布局以桌面端优先，采用 4px 基准网格，辅以 2px 和 6px 中间步进做精细对齐。关联控件紧凑排布，独立分组之间留出明确间隔。

### 间距刻度

- `{spacing.hairline}`（1px）：分隔线和边框。
- `{spacing.micro}`（2px）：图标微调和紧密状态细节。
- `{spacing.xs}`（4px）与 `{spacing.sm}`（6px）：紧凑工具栏和控件间距。
- `{spacing.md}`（8px）与 `{spacing.lg}`（12px）：字段组、行内边距和小型容器。
- `{spacing.xl}`（16px）：标准卡片、对话框和面板内边距。
- `{spacing.2xl}`（24px）与 `{spacing.3xl}`（32px）：主要区块分隔与宽松空态。

### 应用框架

- 常见布局为顶栏之下横向排布：导航或资源侧栏、主工作画布、上下文面板或浮层。
- 同一工具栏分组内保持统一控件高度。常驻操作放在顶栏或面板底部。居中 `xl` 图标工具组需预留居中列，中等桌面宽度下先折叠次要信息，避免遮挡居中控件。
- 侧栏和编辑器保持固定宽度、1px 边框与独立滚动。主工作区占满剩余宽度并设置 `min-width: 0`。
- 资源网格采用 `auto-fill` 加业务最小卡片宽度。表格放在有界容器中横向滚动，避免挤压列宽。
- 字段行支持纵向、行内或响应式排布；空间允许时保持固定标签列加弹性内容列。
- 必填字段使用 `FieldLabel required` 或 `FieldLegend required`，组件会在标签后自动附加红色 `*`，同时在控件本身保留原生 `required` 或 `aria-required` 语义。

### 响应式行为

- 640px 以下：堆叠对话框底部按钮，保留 16px 视口边距，折叠多列网格，把次要面板收进显式触发器后。
- 640px 至 1023px：优先保障主画布可用，必要时折叠或浮层化次要侧栏，避免挤压地图、表格或编辑器。
- 1024px 及以上：呈现完整桌面壳层，包含常驻侧栏、工具栏、画布和上下文面板。
- 工具栏仅在操作分组边界换行，低频操作收入溢出菜单。

## 层级与阴影

优先用 1px 边框和表面对比区分层级。卡片、强调面板、地图控件和浮层可叠加单层阴影增强方位感，但阴影不替代 1px 边框。

| 层级 | 样式 | 用途 |
|---|---|---|
| 扁平（Flat） | 仅背景色 | 应用底壳、地图画布、普通内容区 |
| 结构（Structured） | 1px `{colors.border}`，可选单层阴影（`--shadow-xs` 或 `--shadow-sm`） | 面板、表格、卡片、分组控件、强调容器 |
| 选中（Selected） | 选中底色加主色边线或指示符 | 当前行、资源、图层或导航项 |
| 浮层（Floating） | 浮层底色、1px 边框或描边，配 `--elevation-popup`（菜单、弹出框）或 `--elevation-modal`（对话框、抽屉） | 菜单、弹出框、对话框、抽屉、提示条 |
| 地图浮层（Map floating） | 高对比带边框表面加 `--shadow-map-float` | 直接悬浮在地图内容上的控件 |

- Tooltip 是明确例外：采用反色表面（`{colors.foreground}` 填充配 `{colors.background}` 文字，无边框），以便与可交互弹出框和菜单区分。
- **阴影规则。** 卡片、强调容器、地图控件和浮层可使用单层轻阴影（`--shadow-2xs` 至 `--shadow-md`、`--shadow-map-float`、`--elevation-popup`、`--elevation-modal`）。深色模式下 `--shadow-color` 会随 `--elevation-popup` 和 `--elevation-modal` 自动加深。禁止大模糊投影、彩色发光或在嵌套容器上叠多层阴影。
- 对话框遮罩保持轻度暗化（`black/10`），可配轻微模糊以保留空间上下文。
- 过渡动画保持短促实用（不透明度、颜色、微小位移），遵守减少动效（reduced motion）系统设置，不为常规操作增加长动效。
- 统一使用以下 `z-index` 分档，不要随意递增：

| 档位 | 用途 |
|---|---|
| `z-[1]` / `z-10` | 局部层叠（吸顶表头、分组头、聚焦的按钮组或标签页项） |
| `z-20` | 应用顶栏、面板标题栏与局部操作徽章 |
| `z-30` | 工作区内部嵌入式面板（如 `AttrTableSheet`） |
| `z-50` | 独立浮层与弹窗（Popover、Dropdown、ContextMenu、Select、Dialog、AlertDialog、Tooltip） |
| `z-[1060]` | 全局侧滑抽屉（`Sheet`） |

## 形状与圆角

所有圆角均由 `--radius` 派生（默认 `0.25rem`，即 4px）。将 `--radius` 设为 `0rem` 即可在不改组件源码的情况下切换为全局直角。

| 令牌 | 公式 | 默认值 | 用途 |
|---|---|---:|---|
| `{rounded.none}` | `0px` | 0px | 贴边面板、抽屉（`Sheet`）、滚动条、行或网格按钮 |
| `{rounded.sm}` | `calc(var(--radius) * 0.5)` | 2px | 复选框、徽章、标签、按键提示、滑块、进度条、骨架屏、`xs` 按钮、菜单项 |
| `{rounded.md}` | `var(--radius)` | 4px | 标准按钮、输入框、选择器、开关按钮、提示框、消息气泡、吐司提示 |
| `{rounded.lg}` | `calc(var(--radius) * 1.5)` | 6px | 卡片、表格、弹出框、下拉与右键菜单、命令面板、警告条、产物卡片 |
| `{rounded.xl}` | `calc(var(--radius) * 2)` | 8px | 对话框与确认弹窗 |
| `{rounded.full}` | `9999px` | 9999px | 圆形状态点、头像、单选框、胶囊开关、关闭小圆钮 |

- 默认刻度下圆角不超过 8px。不使用大胶囊按钮或 12px 及以上的大圆角卡片。
- 纯图标按钮为正方形，尺寸分 24px、28px、32px、36px、40px（`xl`）。`xl` 使用 20px 图标，仅用于内行高至少 40px 的工具栏。
- 默认使用 Tabler Icons，同一行或同一工具栏内保持图标尺寸与描边粗细一致。
- 分隔线固定 1px，不叠多层外框、不用粗线、不加装饰性边框。
- 保留上游 Mapseek UI 的 `public/img/mapseek.png` 透明原图不做修改。本工作台使用 `src/workbench/assets/mapseek-mark.svg`。
- 透明棋盘格、色带、字形样本和地图缩略图只出现在有明确边界的数据预览区里。

## 组件规范

组件所有权分四层：主题令牌定义语义值，基础组件定义可复用交互，业务区块组合 GIS 模式，产品页面注入数据与业务逻辑。

### 样式归属与静态检查

在本仓库执行 `bun run lint`（Oxlint 与 Knip）、`bun run typecheck` 与 `bun run test`，并通过 `bun run build:demo --base=/mapseek-design/` 验证独立界面构建。

以下检查规则同样适用于上游 Mapseek UI 仓库（上游执行 `pnpm lint:all`）。Oxlint 通过 `.oxlintrc.json` 启用 `shadcn/no-restyle`、`shadcn/no-raw-colors`、`shadcn/no-unknown-classes` 和 `shadcn/require-static-classes`，上游的 `packages/docs/src/showcases` 与 `examples` 还启用了 `shadcn/no-inline-styles`。`shadcn/no-restyle` 约束基础组件调用方，实现归属 `registry/ui`。调用方仅用 `className` 控制位置、宽度、溢出与响应式布局，可复用外观和状态通过组件 props 表达：

- `Button`：`variant="plain"` 用于无背景文字操作，`field` 用于类输入框触发器，`card` 用于资源预览，`menu` 用于可选菜单项，`nav` 与 `nav-leaf` 用于侧栏导航行，`row` 用于交互数据行，`map` 用于不透明地图控件。使用 `selected` 表达持久选中，`tone` 表达弱化、主色或危险文字，并在调用处保留 `aria-pressed`、`aria-current` 等对应无障碍属性。
- `Button` 的 content、tile、card、menu 尺寸自带内边距与间距；`motion="none"` 关闭行操作按压位移；`reveal` 让悬停操作在聚焦和触屏时可见；小号 `dismiss` 变体是移除色标的圆形悬浮例外。
- `FieldGroup`、`Field`、`FieldSet` 通过 `density` 控制紧凑间距。`FieldGroup` 的 panel、section、options 变体自带边框与内边距。
- `Input` 提供 `controlSize`、`leadingIcon`、`numeric`；`InputNumber` 提供 `reserveControls` 固定步进控件占位。避免使用后代选择器覆盖内部样式。
- `PopoverContent`（`flush`、`bare`、`compact`）与 `DialogContent`（`flush`、`panel`）自带内容间距。`ToggleGroupItem selection="soft" | "solid"`、分类和状态 `Badge` 变体以及 `Progress tone="warning" | "destructive"` 将状态色收敛在基础组件内部。

无头布局原语需要一次性边框或间距时，使用普通容器包裹。禁止禁用 lint 规则或借用其他 prop 绕过检查。

### 按钮与操作

- **`button-primary`** 高 32px，14px 中等字重，左右内边距 10px。每个局部任务只放一个主操作。悬停降低主色强度，按压可下移 1px，聚焦显示 3px 焦点环。24px 的 `button-xs` 是明确例外，使用 14px 常规字重。
- **Outline、secondary、ghost、link 变体**用于区分次要层级，不引入新操作色。`link` 只用于行内导航或低视觉权重操作。
- **`button-destructive`** 使用浅红底色、`border-destructive/10` 边框与危险色文字，悬停提升至 `hover:bg-destructive/20` 与 `hover:border-destructive/20`。不可逆或难恢复的操作必须二次确认。
- **`button-group`** 将关联按钮沿水平或垂直边拼接，合并相邻内边框，并抬升聚焦子项层级。
- **图标按钮**为 24px 至 40px 正方形，`xl` 为 40px 配 20px 图标（用于 40px 内行高顶栏）。图标按钮必须具备无障碍名称，含义不自明时附加 Tooltip。

### 表单与选择控件

- **`input`** 高 32px，圆角 `{rounded.md}`，14px 常规字重，1px `{colors.input}` 边框，左右内边距 10px，浅色模式背景透明。占位符只作辅助，不能替代标签。
- **透明输入框对比度契约。** `input`、`textarea`、`input-group`（含组合框输入）、`select-trigger`、`native-select` 与 `combobox-chips` 使用 `{colors.input-surface}`，文字对比度需与宿主背景合成后评估。这些控件只允许放在 `background`、`card` 或 `popover` 上，且各主题文本对比度不低于 4.5:1。禁止直接放在 `primary`、`destructive`、影像、地图、图表或未入表的彩色底上（`muted` 在加入对比度矩阵前同样不予放行）。下拉与组合框弹窗保持不透明 `{colors.popover}`，单个 chip 保留各自的状态填充。
- **`field`** 组合标签、说明、控件与报错。校验失败时设置 `aria-invalid` 并展示明确报错文案，`FieldError` 使用 `role="alert"` 播报。
- **`button-radio-group`** 是连体单选控件，支持 24px、28px、32px、36px（`xs`、`sm`、`default`、`lg`）。默认选中为实底 `{colors.primary}` 配 `{colors.primary-foreground}` 文字；`soft` 选中为 `{colors.selection-bg}` 配 `{colors.primary}` 文字且悬停保持选中态。
- **Checkbox、switch、slider、select、combobox、toggle、tabs** 保留 Base UI 键盘语义，勾选与选中态必须有超出悬停态的持久标识。
- **紧凑选择控件的视觉尺寸与点击热区分离。** 复选框和单选框视觉指示为 16x16px，滑块手柄为 12x12px，伪元素将点击热区分别扩展到 40x32px、32x32px 与 28x28px，不归入 24px 至 36px 单行控件刻度。`textarea` 最小高度 64px（两行标准输入高度）并随内容增高，同样独立于该刻度。
- **`switch`** 轨道保持紧凑：`default` 为 32x18px 配 16px 滑块，`sm` 为 24x14px 配 12px 滑块，`after` 点击热区在轨道上下各延伸 8px，属于控件高度刻度的明确例外。

### 容器与浮层

- **`card`** 使用 1px `{colors.border}` 边框与 `{rounded.lg}` 圆角，默认内边距 16px，紧凑变体 12px。
- **`dialog`** 由 `DialogContent` 组织 `DialogHeader`、`DialogBody` 与 `DialogFooter`，内边距 16px，标题清晰，底部操作靠尾对齐并在窄屏下堆叠。
- **`sheet`** 承载长表单或详情编辑；Popover、Dropdown、ContextMenu、Command 与 Tooltip 提供局部选择而不遮挡主任务。

### 数据与业务区块

- **`table`** 带边框且支持横向滚动，表头高 40px。单元格保持 14px 常规字重，表头使用 14px 中等字重。
- **`badge`** 高 20px、左右内边距 8px，用于短小、高权重的状态或计数。默认使用主绿底配主前景字，其余层级使用 `secondary`、浅底 `destructive`、`outline`（主色边框与文字）、`ghost` 与 `link`。
- **`tag`** 是派生自 Badge 的静态短文本标签，用于低干扰分类、简短元数据与轻量状态，`xs`、`sm`、`default`、`lg`、`xl` 高度依次为 12px、16px、20px、24px、28px。支持分类浅色描边（`green`、`blue`、`yellow`、`orange`、`purple`、`cyan`、`gray`）以及语义 `info`、`destructive`。所有档位保持零圆角，内边距、间距与直属 SVG 尺寸同步缩放，独立于 24px 至 40px 控件刻度。不要在 Tag 里放长文本，也不要把 Tag 当作按钮或链接。
- **`Badge` 与 `Tag` 选型。** 需要强调的短状态或计数用 `Badge`；位于密集内容旁的静态分类、元数据或低干扰语义标签用 `Tag`。
- **反馈组件**（进度条、骨架屏、空态、吐司、通知中心）应匹配状态持久度，不要把持久状态只存在临时吐司中。
- **`MapControls`、`MapCoordinateStatus`、`MapSwitcher`** 使用 `--shadow-map-float` 并保留文本标签或 Tooltip。
- **`LayerPanel`、`AttrTable`、`AttrInspector`、`JSONEditor`** 保持与基础组件一致的密度、可注入文案、溢出处理和状态清晰度。

### 对话与 AI 元素

- **对话原语**（`MessageScroller`、`Message`、`Bubble`、`Attachment`、`Marker`）与 **`registry/ai-elements/*`**（`Conversation`、`PromptInput`、`Reasoning`、`Plan`、`Tool`、`Task`、`Queue`、`Sources`、`InlineCitation`、`Confirmation`、`CodeBlock`、`Shimmer`）沿用微圆角、1px 边框与等宽数据规范。消息和工具正文添加 `wrap-anywhere` 或 `wrap-break-word`，防止长坐标、文件路径或 JSON 撑破容器。
- **会话结构。** 使用 `MessageScroller`、`Message` 和 `Bubble` 组合对话（通过 `align` 和 `variant` 区分角色与语义），附件用 `Attachment`，系统提示和分隔线用 `Marker`。
- **可折叠过程块。** `Reasoning`、`Tool`、`Task`、`Plan`、`Queue` 和 `Sources` 保持紧凑，提供清晰状态标识与持久展开/收起按钮。
- **流式微光。** `Shimmer` 复用 `registry/theme/registry.json` 中的 `@keyframes mapseek-ai-shimmer`，并保留 `motion-safe` 与 `forced-colors` 回退。

## 应该与避免

### 应该

- 优先使用语义主题令牌和现有基础组件变体，再考虑局部样式。
- 相邻控件保持同一高度，遵守 4px 间距网格。
- 仅在主操作、焦点、选中态和关键进度中使用主绿色。
- 状态颜色必须配合文字、图标、边框、进度条或其他结构变化。
- 验收时覆盖浅色模式、深色模式、键盘导航、RTL、窄屏宽度、溢出、减少动效，以及加载、空态与错误状态。
- 公开视觉契约变更时，同步更新主题、英文与中文设计规范文档及相关示例。

### 避免

- 不引入营销页式大留白、大号展示标题、渐变、毛玻璃或纯装饰性模糊。
- 不在控件、卡片、面板、对话框、菜单或字段上使用 12px 及以上的大圆角，所有圆角均经由 `--radius` 控制。
- 不使用重度模糊投影、彩色光晕或嵌套阴影叠加，阴影始终弱于 1px 边框。
- 不把主绿色用于无关分类、全部图表系列或纯装饰元素。
- 有语义令牌时不在组件里硬编码颜色字面量。
- 不把关键操作藏在无标签图标、仅悬停可见状态或纯颜色提示之后。
- 不重复实现基础组件行为，不在可复用业务区块里硬编码产品文案或网络请求。
