# Mapseek Design

Mapseek Design 是原 Muse 的独立地图样式编辑器。内置街区样例可以直接预览，也可以打开本地的 MapLibre Style JSON 或加载公开样式 URL。

## 启动独立界面

需要 Node 22.12 或更新版本，以及 Bun 1.3.5。

```sh
bun install --frozen-lockfile
bun run dev
```

打开命令显示的本地地址。左侧是图层、数据源、代码和样式设置，选择图层后会显示原来的属性编辑面板。

- 图层列表支持搜索、按类型筛选、排序、显隐、复制和新增。图层面板包含属性、筛选条件和 JSON 编辑。
- 数据源面板支持自定义 GeoJSON、TileJSON、瓦片 URL、PMTiles、影像和视频，以及精灵图和字体 URL。
- **地图设计工具**提供拾取配置、地图批注和本次会话的版本历史。
- **保存**把样式保存在当前浏览器。**导出**可以下载 Style JSON 或地图 PNG。要在另一台电脑继续编辑，可以打开已下载的 JSON 文件。

## 检查与构建

```sh
bun run typecheck
bun run test
bun run build:demo
```

`demo-dist/` 是独立界面的静态产物。原有样式操作和小组件包仍可用 `bun run build` 构建。
