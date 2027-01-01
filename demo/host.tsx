import { DemoControls, DemoMap, createDemoFiles } from "./host-testing"
import { Dialog, DialogBody, DialogContent } from "../src/workbench/ui/components/dialog"
import { mapNotesSchema } from "../src/workbench/lib/map-design-notes"
import { ProjectStyleImport, ProjectStylePicker, ProjectStyleSave } from "./style-library"
import { browserCartographyHistory, type WorkbenchSyncControls, createMemoryRecords, type StyleSpecificationWithId, type WorkbenchHost, type WorkbenchResourceContext } from "../src/workbench"
import { IconCopy, IconDatabase, IconIcons, IconTypography } from "@tabler/icons-react"
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "../src/workbench/ui/components/item"
import { Button } from "../src/workbench/ui/components/button"
import { sampleStyle } from "./sample-style"

const catalog = "https://catalog.example.invalid"
const places = catalog + "/places.json"
const glyphs = catalog + "/fonts/{fontstack}/{range}.pbf"
const sprite = catalog + "/icons"
const metadata = {
  tiles: [catalog + "/tiles/{z}/{x}/{y}.pbf"],
  minzoom: 14,
  maxzoom: 14,
  bounds: [121.465, 31.223, 121.486, 31.24],
  vector_layers: [{ id: "places", fields: { name: "String" } }],
}

// The single vector tile at 14/13720/6694 contains a point named Pier.
const tile = "data:application/x-protobuf;base64,Gix4AQoGcGxhY2VzKIAgEg8IARICAAAYASIFCYIPtiUaBG5hbWUiBgoEUGllcg=="
const json = (value: unknown) => "data:application/json," + encodeURIComponent(JSON.stringify(value))

function catalogRequest(url: string) {
  if (url === places) return { url: json(metadata) }
  if (url.startsWith(catalog + "/tiles/")) return { url: tile }
  if (url === sprite + ".json" || url === sprite + "@2x.json")
    return { url: json({ pier: { x: 0, y: 0, width: 16, height: 16, pixelRatio: 1 } }) }
  if (url === sprite + ".png" || url === sprite + "@2x.png") {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 16
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas is unavailable")
    context.fillStyle = "#076a61"
    context.beginPath()
    context.arc(8, 8, 7, 0, 2 * Math.PI)
    context.fill()
    return { url: canvas.toDataURL() }
  }
  return { url }
}

function ProjectResource({ icon: Icon, name, detail, canEdit, status, onAdd }: {
  icon: typeof IconDatabase
  name: string
  detail: string
  canEdit: boolean
  status?: string
  onAdd(): void
}) {
  return (
    <Item variant="outline">
      <ItemMedia variant="icon"><Icon aria-hidden /></ItemMedia>
      <ItemContent>
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription>{detail}</ItemDescription>
      </ItemContent>
      <Button type="button" size="sm" disabled={!canEdit || !!status} onClick={onAdd}>
        {status ?? "添加"}
      </Button>
    </Item>
  )
}

function addPlaces({ style, commit }: WorkbenchResourceContext) {
  commit({
    ...style,
    sources: { ...style.sources, piers: { type: "vector", url: places } },
    layers: [...style.layers, {
      id: "Piers", type: "circle", source: "piers", "source-layer": "places",
      paint: { "circle-color": "#076a61", "circle-radius": 9, "circle-stroke-color": "#fff", "circle-stroke-width": 2 },
    }],
  })
}

export function createDemoHost(withDraft = false, scenario = "default"): WorkbenchHost {
  let saved: StyleSpecificationWithId = { ...structuredClone(sampleStyle), id: "riverfront" }
  let draft: StyleSpecificationWithId | undefined = withDraft ? { ...saved, name: "滨江街区 · 草稿" } : undefined

  let theme: "light" | "dark" = "light"
  let locale = "zh-CN"
  let generation = 1
  let version = 1
  let published: StyleSpecificationWithId | undefined
  let links: string[] = []
  let prompt = ""
  let map: import("maplibre-gl").Map | undefined
  let controls: WorkbenchSyncControls | undefined
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(listener => listener())
  const scopeKey = () => "demo:riverfront:" + generation
  const files = createDemoFiles()
  const browser = scenario === "browser"
  const noteKey = () => "mapseek:demo:notes:" + saved.id
  const formatToolError = (error: unknown) => error instanceof Error ? "示例服务暂时无法执行此工具，请重试。" : undefined
  const sync = async () => {
    if (!controls) throw Error("同步未连接")
    if (controls.getSnapshot().phase === "failed") await controls.retry()
    else await controls.flush()
  }

  return {
    environment: {
      theme: () => theme,
      locale: () => locale,
      subscribe(listener) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    storage: {
      label: "内存示例",
      scopeKey: () => "demo:viewer:project:" + saved.id,
      edits: createMemoryRecords(),
      notes: browser ? undefined : createMemoryRecords(),
      cartography: browser ? undefined : createMemoryRecords(),
      files: files.files,
      connect(session) {
        controls = session
        return () => { controls = undefined }
      },
      async flush({ signal }) {
        signal.throwIfAborted() // In-memory writes are already committed.
      },
      dispose() { files.clear() },
      buffers: createMemoryRecords(),
    },
    document: {
      notes: browser ? {
        noteKey,
        readNotes: () => mapNotesSchema.parse(JSON.parse(localStorage.getItem(noteKey()) ?? "[]")),
      } : undefined,
      editAssociation: {
        capture(style) {
          links = Object.keys(style.sources).filter(id => id === "piers")
          return { links }
        },
        restore(value) {
          links = Array.isArray(value?.links) ? value.links.filter(id => typeof id === "string") : []
        },
      },
      async open(_changed, confirm, _initial, { open, signal }) {
        if (scenario === "error") throw Error("模拟项目加载失败")
        const restore = draft && await confirm({ title: "恢复未保存的示例草稿？", confirmText: "恢复", cancelText: "跳过" })
        signal.throwIfAborted()
        if (!restore) draft = undefined
        open({ savedStyle: saved, draftStyle: draft, savedVersion: String(version) })
        return {
          getLatestStyle: async () => structuredClone(draft ?? saved),
          save(style) {
            draft = structuredClone(style)
            return style
          },
        }
      },
      async save(style, _map, context) {
        context?.signal.throwIfAborted()
        saved = structuredClone(style)
        return { version: String(++version) }
      },
      onSaved() { draft = undefined },
    },
    ui: {
      loadError: () => (
        <div data-demo-load-error className="flex h-full flex-col items-center justify-center gap-3 bg-background text-foreground">
          <h2 className="font-medium">模拟项目加载失败</h2>
          <p>这是加载错误插槽示例，点击下方按钮重新打开正常项目。</p>
          <Button onClick={() => location.assign("?host=1")}>重新加载项目</Button>
        </div>
      ),
      ...(scenario === "assistant" && {
        toolsLabel: "项目助手",
        onPrompt(text) { prompt = text },
        assistant: editor => (
          <Dialog open={!!editor.state.toolsOpen} onOpenChange={open => { if (!open) editor.setMapTool(null) }}>
            <DialogContent title="项目助手">
              <DialogBody className="whitespace-pre-wrap break-words">
                {prompt || "请使用点选或批注工具发送配图请求，此处会显示转发的内容。"}
              </DialogBody>
            </DialogContent>
          </Dialog>
        ),
      }),
      toolbar: {
        primary: context => <DemoControls {...context} scenario={withDraft ? "draft" : scenario}
          describe={() => `保存版本 ${version} · 关联数据源 ${links.length} · 服务范围 ${generation} · ${locale}${published ? " · 已发布 " + published.name : ""}`}
          toggleTheme={() => { theme = theme === "light" ? "dark" : "light"; notify() }}
          toggleLocale={() => { locale = locale === "zh-CN" ? "en" : "zh-CN"; notify() }}
          refreshServices={() => { generation++; notify() }}
          locate={() => {
            if (!map) return false
            map.flyTo({ center: [121.475, 31.232], zoom: 14 })
            return true
          }}
          sync={sync}
          toolError={() => formatToolError(Error("test")) ?? ""}
          publish={async () => {
            await sync()
            published = structuredClone(context.style)
            return "已模拟发布 " + (published.name || published.id)
          }}
        />,
        more: ({ style }) => [
          {
            id: "copy-id",
            label: "复制样式 ID",
            icon: <IconCopy size={14} stroke={1.75} />,
            onSelect: () => { void navigator.clipboard?.writeText(style.id) },
          },
        ],
      },
    },
    services: {
      placeSearch: {
        scopeKey,
        attribution: "示例项目",
        async search({ query, signal }) {
          signal.throwIfAborted()
          const label = "上海码头 · Pier"
          return label.toLowerCase().includes(query.toLowerCase())
            ? [{ label, center: [121.475, 31.232] }]
            : []
        },
      },
      cartography: scenario === "assistant" ? undefined : {
        scopeKey,
        formatToolError,
        history: browser ? browserCartographyHistory : undefined,
        textAttachments: true,
        async listModels(signal) {
          signal.throwIfAborted()
          return [
            { id: "quick", name: "快速配图示例", model: "quick", imageInput: false },
            { id: "project", name: "项目配图示例", model: "sample", imageInput: true, isDefault: true },
          ]
        },
        async request({ model, body, signal }) {
          signal.throwIfAborted()
          // No network or model account. Exercise both completion response formats.
          const plan = { title: "示例方案", summary: "检查码头可读性", steps: [
            { title: "对比度", layerIds: ["河流"], change: "使用深色圆点和白色描边" },
          ] }
          if (!("tools" in body)) return Response.json({
            choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(plan) }, finish_reason: "stop" }],
          })
          const parts = [`${model.name}已收到配图要求。`, "在数据源面板添加码头，试试撤销和重做。"]
          const events = parts.map((content, index) => {
            const choice = { index: 0, delta: { content }, finish_reason: index === parts.length - 1 ? "stop" : null }
            return "data: " + JSON.stringify({ choices: [choice] }) + "\n\n"
          })
          return new Response(events.join(""), { headers: { "Content-Type": "text/event-stream" } })
        },
      },
    },
    resources: {
      sources: {
        labels: { piers: "码头" },
        select: context => (
          <ProjectResource
            icon={IconDatabase} name="码头" detail="矢量数据源 · 包含 1 个点图层"
            canEdit={context.canEdit}
            status={context.style.sources.piers ? "已添加" : context.style.layers.some(layer => layer.id === "Piers") ? "图层重名" : undefined}
            onAdd={() => addPlaces(context)}
          />
        ),
      },
      styles: {
        import: context => <ProjectStyleImport {...context} />,
        save: context => <ProjectStyleSave {...context} />,
        select: context => <ProjectStylePicker context={context} />,
      },
      fonts: {
        select: ({ style, canEdit, commit }) => (
          <ProjectResource
            icon={IconTypography} name="Noto Sans" detail="示例字体服务"
            canEdit={canEdit} status={style.glyphs === glyphs ? "已添加" : style.glyphs ? "已配置其他服务" : undefined}
            onAdd={() => commit({ ...style, glyphs })}
          />
        ),
        async labels(url) {
          if (url === glyphs) return { "Noto Sans": "示例字体 · Noto Sans" }
        },
      },
      icons: {
        select: ({ style, canEdit, commit }) => (
          <ProjectResource
            icon={IconIcons} name="码头图标" detail="图标集 · 1 个图标"
            canEdit={canEdit} status={style.sprite === sprite ? "已添加" : style.sprite ? "已配置其他图标集" : undefined}
            onAdd={() => commit({ ...style, sprite })}
          />
        ),
      },
    },
    rendering: {
      scopeKey,
      MapView: scenario === "map" ? DemoMap : undefined,
      onMap(instance) {
        map = instance
        return () => { if (map === instance) map = undefined }
      },
      async resolveStyle(style, { signal, transformRequest }) {
        for (const [id, source] of Object.entries(style.sources)) {
          if (source.type !== "vector" || source.url !== places) continue
          const request = await transformRequest(source.url, "Source")
          const response = await fetch(request.url, { ...request, signal })
          const { tiles, minzoom, maxzoom, bounds } = await response.json()
          const resolved = { tiles, minzoom, maxzoom, bounds, ...source }
          delete resolved.url
          style.sources[id] = resolved
        }
        // Use browser fonts in this offline example.
        if (style.glyphs === glyphs) delete style.glyphs
        return style
      },
      transformRequest: url => catalogRequest(url),
    },
  }
}
