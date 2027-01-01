import { ProjectStylePicker, ProjectStyleSave } from "./style-library"
import { createMemoryRecords, type StyleSpecificationWithId, type WorkbenchHost, type WorkbenchResourceContext } from "../src/workbench"
import { IconCopy, IconDatabase, IconIcons, IconSend, IconTypography } from "@tabler/icons-react"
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

export function createDemoHost(withDraft = false): WorkbenchHost {
  let saved: StyleSpecificationWithId = { ...structuredClone(sampleStyle), id: "riverfront" }
  let draft: StyleSpecificationWithId | undefined = withDraft ? { ...saved, name: "滨江街区 · 草稿" } : undefined

  return {
    storage: {
      label: "内存示例",
      scopeKey: () => "demo:viewer:project:" + saved.id,
      edits: createMemoryRecords(),
      notes: createMemoryRecords(),
      cartography: createMemoryRecords(),
      buffers: createMemoryRecords(),
    },
    document: {
      async open(_changed, confirm, _initial, { open, signal }) {
        const restore = draft && await confirm({ title: "恢复未保存的示例草稿？", confirmText: "恢复", cancelText: "跳过" })
        signal.throwIfAborted()
        if (!restore) draft = undefined
        open({ savedStyle: saved, draftStyle: draft })
        return {
          getLatestStyle: async () => structuredClone(draft ?? saved),
          save(style) {
            draft = structuredClone(style)
            return style
          },
        }
      },
      async save(style) { saved = structuredClone(style) },
      onSaved() { draft = undefined },
    },
    ui: {
      toolbar: {
        primary: ({ style, canEdit }) => (
          <Button
            type="button"
            size="toolbar"
            variant="outline"
            disabled={!canEdit}
            onClick={() => console.info("Demo publish:", style.name ?? style.id)}
          >
            <IconSend data-icon="inline-start" size={14} stroke={1.75} />
            <span className="hidden @min-[80rem]/workbench:inline">发布</span>
          </Button>
        ),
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
        attribution: "示例项目",
        async search({ query, signal }) {
          signal.throwIfAborted()
          const label = "上海码头 · Pier"
          return label.toLowerCase().includes(query.toLowerCase())
            ? [{ label, center: [121.475, 31.232] }]
            : []
        },
      },
      cartography: {
        textAttachments: true,
        async listModels(signal) {
          signal.throwIfAborted()
          return [
            { id: "quick", name: "快速配图示例", model: "quick", imageInput: false },
            { id: "project", name: "项目配图示例", model: "sample", imageInput: false, isDefault: true },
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
