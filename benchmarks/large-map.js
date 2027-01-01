import { mountDesignWorkbench } from "../src/workbench/index"
import { applyPreset, savePreset, syncPresetLayers } from "../src/workbench/lib/style-library"
import style, { parseImportedStyle } from "../src/workbench/lib/style"
import { validateDocument } from "../src/style-document"

const now = () => performance.now()
const waitFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
const preset = { type: "fill", id: "parks", name: "Parks", fillColor: "#85c593", strokeColor: "#35705f", strokeWidth: 1 }

function sample(count, borders, stress) {
  const source = {
    type: "geojson",
    data: {
      type: "Feature",
      properties: { kind: "park" },
      geometry: {
        type: "Polygon",
        coordinates: [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]],
      },
    },
  }
  const layers = Array.from({ length: count }, (_, i) => {
    const layer = {
      id: "area-" + i, type: "fill", source: "areas", filter: ["==", "kind", "park"],
      ...(stress ? {} : { minzoom: i % 20, maxzoom: i % 20 + 1 }),
      paint: { "fill-color": preset.fillColor },
    }
    return borders ? applyPreset(layer, preset) : layer
  })
  const doc = {
    id: "bench", version: 8, center: [0, 0], zoom: 2,
    transition: { duration: 0, delay: 0 }, sources: { areas: source }, layers,
  }
  return borders ? savePreset(doc, preset) : doc
}

function measureStages(json) {
  const stages = {}
  // Discard the warm-up pass.
  for (let i = 0; i < 4; i++) {
    const t0 = now()
    const input = parseImportedStyle(JSON.parse(json))
    const t1 = now()
    const normalized = style.ensureStyleValidity(input)
    const t2 = now()
    const synced = syncPresetLayers(normalized)
    const t3 = now()
    if (validateDocument(synced).length) throw Error("Invalid sample")
    const t4 = now()
    if (i === 0) continue
    const times = { parse: t1 - t0, normalize: t2 - t1, sync: t3 - t2, validation: t4 - t3 }
    for (const [key, ms] of Object.entries(times)) (stages[key] ??= []).push(ms)
  }
  return stages
}

window.benchmark = async (count, borders, bulk, stress = false) => {
  const json = JSON.stringify(sample(count, borders, stress))
  let camera
  let map, editor, ready, tick, first, frame, start, last, reloads, diffs, calls, gaps, submit
  const errors = []
  const results = {}
  const tasks = []
  const observer = new PerformanceObserver(list => tasks.push(...list.getEntries()))
  observer.observe({ type: "longtask" })
  const frames = t => {
    if (last && t - last > 50) gaps++
    last = t
    frame = requestAnimationFrame(frames)
  }
  function begin() {
    submit = calls = diffs = reloads = gaps = 0
    first = ready = 0
    start = tick = last = now()
  }
  const host = {
    document: {
      async open(_changed, _confirm, _initial, { open }) {
        const savedStyle = JSON.parse(json)
        open({ savedStyle })
        return { save: s => s, getLatestStyle: async () => savedStyle }
      },
      save: async () => {},
    },
    ui: { toolbar: { primary: ctx => { editor = ctx.editor; return null } } },
    rendering: { onMap(m) {
      map = m
      m.on("error", e => errors.push(String(e.error)))
      m.on("render", () => {
        if (!first && m.getLayer("area-0")) first = now()
      })
      m.on("idle", () => { if (m.getLayer("area-0")) ready = now() })
      const set = m.setStyle
      m.setStyle = function(doc, options) {
        if (params.has("reload")) options = { ...options, diff: false }
        if (options?.diff === false) reloads++
        else diffs++
        const before = now()
        const result = set.call(this, doc, options)
        calls += now() - before
        return result
      }
    } },
  }
  async function finish(key) {
    while (!ready || !first || tick === start) {
      await waitFrame()
      if (tick === start && editor?.state.loaded && document.querySelector("[data-layer-id]")) tick = now()
      if (now() - start > 90000) throw Error(JSON.stringify({ key, errors, first, ready, loaded: editor?.state.loaded }))
    }
    const end = ready
    const frameGaps = gaps
    await waitFrame()
    await waitFrame()
    const longest = Math.max(0, ...tasks.filter(t => t.startTime + t.duration > start && t.startTime < end).map(t => t.duration))
    const currentCamera = JSON.stringify([map.getCenter(), map.getZoom(), map.getBearing(), map.getPitch()])
    camera ??= currentCamera
    const layers = map.getStyle().layers
    if (editor.state.dirtyMapStyle || layers.length !== editor.state.mapStyle.layers.length ||
      camera !== currentCamera || layers.some((l, i) => {
        const expected = editor.state.mapStyle.layers[i]
        const color = l.type === "fill" ? "fill-color" : "line-color"
        return l.id !== expected.id || l.paint?.[color] !== expected.paint?.[color] ||
          (l.layout?.visibility ?? "visible") !== (expected.layout?.visibility ?? "visible")
      }) || errors.length) throw Error(key + JSON.stringify(errors))
    const row = { editable: tick - start, first: first - start, idle: end - start, longest, gaps: frameGaps, submit, calls, diffs, reloads }
    results[key] = row
    console.info("BENCH", key, JSON.stringify(row))
  }
  await waitFrame()
  frame = requestAnimationFrame(frames)
  begin()
  const dispose = mountDesignWorkbench(document.querySelector("#app"), undefined, host)
  await finish("open")
  const update = async (key, doc, opts = {}) => {
    // Drain the previous draw outside the next operation's timing window.
    const gl = map.getCanvas().getContext("webgl2")
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    await waitFrame()
    begin()
    editor.onStyleChanged(doc, { save: false, ...opts })
    submit = now() - start
    await finish(key)
  }
  if (params.has("single")) {
    for (let i = 0; i < 10; i++) {
      const doc = editor.state.mapStyle
      const layers = doc.layers.slice()
      layers[2] = { ...layers[2], paint: { ...layers[2].paint, "fill-color": i % 2 ? "#f07547" : "#f9a08b" } }
      await update("single-" + i, { ...doc, layers }, { editedLayerIndex: 2 })
    }
  }
  if (bulk) {
    const doc = editor.state.mapStyle
    await update("hide", { ...doc, layers: doc.layers.map(l => ({ ...l, layout: { ...l.layout, visibility: "none" } })) })
    await update("show", doc)
    await update("palette", savePreset(doc, { ...preset, fillColor: "#5599bb", strokeColor: "#112233" }))
    const changed = editor.state.mapStyle
    await update("order", { ...changed, layers: [...changed.layers.slice(2), ...changed.layers.slice(0, 2)] })
    const moved = editor.state.mapStyle
    await update("source", { ...moved, sources: { areas: { ...moved.sources.areas, tolerance: 1 } } })
  }
  cancelAnimationFrame(frame)
  observer.disconnect()
  dispose()
  return { count, borders, stress, results, stages: measureStages(json) }
}

const params = new URLSearchParams(location.search)
if (params.has("count")) {
  const results = document.querySelector("#results")
  window.benchmark(Number(params.get("count")), params.has("borders"), params.has("bulk"), params.has("stress"))
    .then(data => { results.textContent = JSON.stringify(data, null, 2) })
    .catch(error => { results.textContent = String(error) })
}
