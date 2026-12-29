import { createMemoryRecords, type StyleSpecificationWithId, type WorkbenchHost, type WorkbenchResourceContext } from "../src/workbench"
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
    async createStore(_changed, confirm, _initial, { open, signal }) {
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
    saved() { draft = undefined },
    cartography: {
      textAttachments: true,
      async listModels() {
        return [{ id: "local", name: "本地示例", model: "sample", imageInput: false }]
      },
      async request({ body, signal }) {
        signal.throwIfAborted()
        // No network or model account. Exercise both completion response formats.
        const plan = { title: "示例方案", summary: "检查码头可读性", steps: [
          { title: "对比度", layerIds: ["河流"], change: "使用深色圆点和白色描边" },
        ] }
        if (!("tools" in body)) return Response.json({
          choices: [{ index: 0, message: { role: "assistant", content: JSON.stringify(plan) }, finish_reason: "stop" }],
        })
        const parts = ["本地示例已收到配图要求。", "在数据源面板添加码头，试试撤销和重做。"]
        const events = parts.map((content, index) => {
          const choice = { index: 0, delta: { content }, finish_reason: index === parts.length - 1 ? "stop" : null }
          return "data: " + JSON.stringify({ choices: [choice] }) + "\n\n"
        })
        return new Response(events.join(""), { headers: { "Content-Type": "text/event-stream" } })
      },
    },
    sourceLabels: { piers: "码头" },
    resourceActions: {
      sources: context => (
        <Button variant="outline" className="w-full"
          disabled={!context.canEdit || !!context.style.sources.piers || context.style.layers.some(layer => layer.id === "Piers")}
          onClick={() => addPlaces(context)}>从项目添加码头</Button>
      ),
      fonts: ({ style, canEdit, commit }) => (
        <Button variant="outline" className="w-full" disabled={!canEdit || !!style.glyphs}
          onClick={() => commit({ ...style, glyphs })}>添加示例字体服务</Button>
      ),
      icons: ({ style, canEdit, commit }) => (
        <Button variant="outline" className="w-full" disabled={!canEdit || !!style.sprite}
          onClick={() => commit({ ...style, sprite })}>添加码头图标</Button>
      ),
    },
    request: catalogRequest,
    async fonts(url) {
      if (url === glyphs) return { "Noto Sans": "示例字体 · Noto Sans" }
    },
    rendering: {
      async resolveStyle(style, { signal }) {
        for (const [id, source] of Object.entries(style.sources)) {
          if (source.type !== "vector" || source.url !== places) continue
          const response = await fetch(catalogRequest(source.url).url, { signal })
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
