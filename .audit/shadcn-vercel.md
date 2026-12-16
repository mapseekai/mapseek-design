# Mapseek Design 前端检查

检查对象为 main 分支 3917732 加当前工作区改动。仅安装技能和生成报告，未改动应用逻辑或放宽检查规则。浏览器范围为桌面 Chromium、中文、浅色、1550 × 940、滨江街区示例。未覆盖触屏、深色和真实读屏软件。

## 工具与结果

- 已安装的 @shadcn/lint 0.2.5 与 npm 最新版本一致。项目 Oxlint 配置启用 6 条 shadcn 规则，测试文件等按现有 overrides 排除相应规则。
- 采用 vercel-labs/agent-skills 的 vercel-react-best-practices、vercel-composition-patterns、web-design-guidelines。原本的绝对路径在云端失效，现以 .agents/skills 为源，.codex/skills 和 .omp/skills 使用相对链接。官方 main 源归档 SHA256 为 c4d49efb8d4fc2a30a6dc631eb1566bd896088a74a9464f5b1f57d48d5a019f0。
- 默认扫描 329 个文件，无错误，50 条警告集中在 13 个文件。shadcn 包括 32 条组件样式覆盖、9 条任意值、7 条原始颜色和 1 条内联样式。剩余 1 条为 switch 缺少 default。扩展扫描共 133 条，含前述 50 条，新增 React 22 条、Hooks 15 条、JSX 可访问性 46 条。规则命中不等于独立缺陷。完整明细见同目录 shadcn-vercel.tsv。
- 类型检查和 demo 生产构建通过，构建提示 3 个 JS 分块超过 500 kB。81 个测试文件通过，1081 项通过、1 项跳过。ExpressionForm.test.tsx:316 依赖外部文件，另以包含背景插值、分类、分段、字段和字号插值的 3 图层样例补跑，该文件 39 项全部通过。
- Vercel 指南用于人工复核。项目使用 Vite，跳过 Next.js 服务端和 RSC 专用规则。React 和 JSX 额外静态提示来自 Oxlint。运行时核查使用独立临时安装的 axe-core 4.14.1，未增加项目依赖。

## 优先处理

### 1. 坐标系选择器无法通过键盘切换

- src/workbench/ui/blocks/crs-picker/CrsPicker.tsx:70,80,165 — 搜索框按 ↓ 再按 Enter，焦点停在搜索框，无活动选项，弹窗仍打开。选项仅响应点击。使用已有可搜索组合框或实现活动项、上下键、Enter 选择、Escape 退出及焦点归还。补充搜索框可访问名称。
- src/workbench/ui/blocks/map-coordinate-status/MapCoordinateStatus.tsx:153 — 按钮显示 EPSG 编码，可访问名称只有「切换坐标参考系」。建议使用「EPSG:3857，切换坐标参考系」，随当前值更新。7 个视图都命中同一个按钮。

### 2. 代码编辑器和非活动标签对比度不足

- src/workbench/ui/blocks/json-editor/JsonEditor.tsx:123-124 — 浅色背景 #f8fbfb 上的数字 #fe9900 仅 2.06∶1，字符串 #008de5 为 3.39∶1。13px 普通字目标至少 4.5∶1。建议分设语法高亮颜色变量，避免改变地图分类颜色。代码页有 55 个低对比度节点，主要源于这两条配色。
- src/workbench/ui/components/tabs.tsx:27 — 非活动 tab 实测 4.24∶1，需核对未选中状态的前景色与透明度。代码页另命中 cm-scroller 的键盘滚动提示，先验证 CodeMirror 内容区的 PageDown 和 Tab 行为，避免增加重复焦点。
- index.html:2 — 中文界面的 document.documentElement.lang 仍为 en。演示页应随语言更新，嵌入组件可在工作区根节点设置 lang，避免更改宿主页面。

### 3. 大图层列表的搜索与排序

- src/workbench/components/LayerList.tsx:169,235,359 — 图层行 key 含当前数组下标，跨行调序会重建受影响行。使用稳定 ID，重复 ID 单独处理。当前搜索同步构造所有匹配行，优先缓存规范化搜索字段、延迟结果更新，并对长列表做窗口化。验收时检查跨屏拖拽、筛选后选中、折叠和焦点保留。
- src/workbench/lib/layer-folders.ts:50 — 隐藏分组保存时 restore.filter 内反复 ids.includes，最坏为平方级。改成 Set.has，保留原数组顺序。
- src/workbench/lib/layer-folders.ts:30-37 — JSON 手动将同组图层排成不相邻片段时，只识别第一段，后续成员会在重新序列化分组时脱组。建议给出提示或明确拆组策略，并加往返测试。

|合成图层数|列表后代元素|搜索 L1 命中|三轮毫秒数|中位数|
|---:|---:|---:|---|---:|
|14|295|5|22.6 / 22.1 / 22.2|22.2|
|100|2101|11|50.9 / 52.3 / 69.7|52.3|
|300|6301|111|218.6 / 134.5 / 279.8|218.6|

隔离浏览器写入 L0 到 L(n−1) 的背景图层，加载后向空搜索框分发 input 事件，计至第二次 requestAnimationFrame。包含渲染和帧调度成本，样本量小且匹配数不同，只用于定位趋势，不能作为线上 INP 或网络延迟。

## 后续改进

- src/workbench/components/App.tsx:499、LayerEditor.tsx:175、lazy-panel.tsx:26 — 首次未点「代码」就请求 JsonEditor（432.57 kB，gzip 140.58 kB），还有 Doc（119.36 kB，gzip 36.13 kB）。已有 Promise 复用，重复调用不代表重复下载。保留预加载的切换收益，比较地图就绪后空闲预取与悬停或聚焦预取，测首屏及首次切换再决定。入口 563.53 kB、样式规范 574.90 kB、MapLibre GL 1032.41 kB，均为构建大小，不能直接推断阻塞时间。
- src/workbench/lib/metadata.ts:48-55 — 不同图标源已并发，每个源内部先取 JSON 再取 PNG。确认需要预览时可试并发请求，保留单源失败降级，并衡量无效源额外流量。
- src/workbench/components/InputFont.tsx:59、LayerDataPopover.tsx:25 — 两个文件合计 21 条覆盖警告。把通用边框、交互、选中态做成共享触发器变体，业务层传图标、摘要与操作。不要全局关闭 no-restyle。
- src/workbench/components/FieldSpec.tsx:47、ui/blocks/layout/Block.tsx:29-35 — wideMode、inline、actionPosition 组合有隐含优先级。可引入明确的布局变体和操作插槽，回归窄面板、长标签、尾部按钮。FieldSpec:70 只是选择已定义的 Block 或 Fieldset，static-components 提示不宜直接认定为重挂载。
- src/workbench/components/LayerEditor/LayerZoomRange.tsx:72-73、styling-popover/ZoomStylingSection.tsx:100-128、PropertyModeSummary.tsx:95 — 将橙色缩放指示统一为语义变量，动态位置通过 CSS 变量传递，保留边界钳制。IconsPanel.tsx:82 的 content-visibility 对长列表有益，建议迁移到命名工具类。
- src/workbench/ui/blocks/crs-picker/CrsPicker.tsx:36 — useMemo 的依赖每次都 JSON.stringify，优先稳定调用方数组引用。InputDynamicArray.tsx:49-88 可提取稳定空数组和 onChange。JsonEditor.tsx:241 用内容键减少重复通知，修改依赖前检查回调循环。VariableValueEditor.tsx:22 已覆盖类型联合，建议用 never 穷尽断言。

## 浏览器核查汇总

|视图|对比度节点|可访问名称不匹配|滚动区域待核查|
|---|---:|---:|---:|
|图层列表|1|1|0|
|车站名称详情|2|1|0|
|数据源、字体、图标、设置（各自）|0|1|0|
|代码|55|1|1|

## 复查命令

```sh
npm run lint
node_modules/.bin/oxlint --react-plugin --jsx-a11y-plugin -W react/exhaustive-deps -W jsx-a11y -f json
npm run typecheck
npm test -- --maxWorkers=4
npm run build:demo
```
