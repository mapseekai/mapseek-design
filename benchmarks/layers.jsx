import { createRoot } from "react-dom/client"
import LayerList from "../src/workbench/components/LayerList"
import { TooltipProvider } from "../src/workbench/ui/components/tooltip"
import { ConfirmProvider } from "../src/workbench/ui/components/confirm-dialog"
import i18n from "../src/workbench/i18n"
import "../src/workbench/ui/styles/globals.css"
import "../src/workbench/styles/editor-overrides.css"

window.calls = { render: 0, model: 0, groups: 0, index: 0 }
const groupsOnly = new URLSearchParams(location.search).has("groups")
const count = Number(new URLSearchParams(location.search).get("count") || 2000)
const noop = () => {}
const groups = Array.from({ length: 20 }, (_, i) => ({ name: "区域" + i, position: i, ids: [] }))
let layers = Array.from({ length: count }, (_, i) => {
  const id = "road-" + i
  groups[i % groups.length].ids.push(id)
  return { id, type: i % 2 ? "line" : "fill", source: "source-" + (i % 4), "source-layer": "road",
    metadata: i % 5 === 0 ? { name: "道路" + i } : i % 5 === 1 ? { name: "轨道" + i } : undefined }
})
const props = { metadata: { "mapseek:layer-folders": groups }, sources: {}, errors: [], selectedLayerIndex: -1,
  onLayerFile: noop, onLayersChange: noop, onLayerSelect: noop, onLayerCopy: noop, onLayerVisibilityToggle: noop, onMoveLayer: noop }
if (groupsOnly) {
  props.onLayersChange = next => { window.order = next.map(layer => layer.id) }
  props.onLayerSelect = index => {
    props.selectedLayerIndex = index
    render()
  }
}
const root = createRoot(document.querySelector("main"))
const render = () => root.render(<TooltipProvider><ConfirmProvider><LayerList {...props} layers={layers} /></ConfirmProvider></TooltipProvider>)
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
const wait = async check => {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > 8000) throw Error(document.body.innerText.slice(0, 200))
    await frame()
  }
}
const get = selector => document.querySelector(selector)
const input = () => get('input[aria-label="Search layers"]')
const results = []
async function step(label, run, done) {
  await frame()
  const rows = () => document.querySelectorAll("li[data-layer-id]")
  const previous = groupsOnly && new Set(rows())
  const before = { ...window.calls }
  const start = performance.now()
  run()
  await wait(done)
  const ms = performance.now() - start
  const details = {}
  if (groupsOnly) {
    document.body.getBoundingClientRect()
    details.layout = performance.now() - start - ms
    details.mounted = [...rows()].filter(row => !previous.has(row)).length
    await frame()
    details.nextFrame = performance.now() - start
  }
  results.push({ label, ms, ...details, model: window.calls.model - before.model, renders: window.calls.render - before.render, groups: window.calls.groups - before.groups,
    index: window.calls.index - before.index })
}
async function main() {
  await i18n.changeLanguage("en")
  render()
  await wait(() => input() && get("[data-layer-id]"))
  const group = () => get('[data-wd-key="layer-list-group:区域19"]')
  const toggle = async () => {
    await step("collapse", () => group().click(), () => group()?.getAttribute("aria-expanded") === "false")
    await step("expand", () => group().click(), () => group()?.getAttribute("aria-expanded") === "true")
  }
  const change = (text, expected) => step(text || "clear", () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input(), text)
    input().dispatchEvent(new Event("input", { bubbles: true }))
  }, () => text ? document.body.textContent.includes(expected + " / " + count) : group())
  if (groupsOnly) {
    input().focus()
    await toggle()
    results.length = 0
    for (let pass = 0; pass < 6; pass++) await toggle()
    return
  }
  for (let pass = 0; pass < 4; pass++) {
    input().focus()
    await change("道", count * 2 / 5)
    await change("道路", count / 5)
    await change("道路1", layers.filter(l => l.metadata?.name.startsWith("道路1")).length)
    if (document.activeElement !== input()) throw Error("Search lost focus")
    await change("", count)
    await change("source-3", count / 4)
    await change("", count)
    const filter = get('fieldset button[aria-label]')
    await step("type", () => filter.click(), () => document.body.textContent.includes(count / 2 + " / " + count))
    await step("all", () => filter.click(), group)
    await toggle()
    const previous = window.calls.render
    await step("paint", () => {
      layers = layers.slice()
      layers[0] = { ...layers[0], paint: { "fill-color": pass % 2 ? "blue" : "red" } }
      render()
    }, () => window.calls.render > previous)
    if (!pass) results.length = 0
  }
}
main().then(() => {
  window.results = results
  get("pre").textContent = JSON.stringify(results)
}).catch(e => { document.querySelector("pre").textContent = e.message; throw e })
