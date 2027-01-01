// Run from the repository root. Playwright is only needed by the benchmark.
const { chromium } = require("playwright")
const http = require("node:http")
const path = require("node:path")
const fs = require("node:fs")
const { gzipSync } = require("node:zlib")

const [mode, ...roots] = process.argv.slice(2)
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".woff2": "font/woff2", ".svg": "image/svg+xml" }

function serve(root) {
  return http.createServer((req, res) => {
    const key = new URL(req.url, "http://localhost").pathname
    const file = path.resolve(root, "." + (key === "/" ? "/index.html" : key))
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404)
      res.end()
      return
    }
    const extension = path.extname(file)
    res.setHeader("Content-Type", types[extension] ?? "application/octet-stream")
    if ([".js", ".css", ".html"].includes(extension)) {
      res.setHeader("Content-Encoding", "gzip")
      res.end(fs.existsSync(file + ".gz") ? fs.readFileSync(file + ".gz") : gzipSync(fs.readFileSync(file)))
    } else res.end(fs.readFileSync(file))
  })
}

async function layers(page, url, count) {
  await page.goto(url + "/benchmarks/layers.html?count=" + count + (mode === "groups" ? "&groups" : ""))
  await page.waitForFunction(() => window.results || document.querySelector("pre")?.textContent, null, { timeout: 120000 })
  const data = await page.evaluate(() => window.results ?? document.body.innerText.slice(-300))
  if (!Array.isArray(data)) throw Error(data)
  return { count, data }
}

// Outside the timed interval, exercise real keyboard and pointer input on the same rows.
async function verifyGroups(page) {
  const group = page.locator('[data-wd-key="layer-list-group:区域19"]')
  const first = page.locator('[data-layer-id="road-9999"] button:is([aria-pressed],[aria-current])')
  const next = page.locator('[data-layer-id="road-9979"] button:is([aria-pressed],[aria-current])')
  // v0.9.0 also used aria-pressed for selection. The drag sensor overwrites
  // that attribute on remount, so verify the highlight on both versions.
  const current = await first.evaluate(node => node.hasAttribute("aria-current"))
  await first.click()
  const selected = page.locator('[data-layer-id="road-9999"].bg-selection-bg')
  await selected.waitFor()
  await group.focus()
  for (const expanded of ["false", "true"]) {
    await page.keyboard.press("Enter")
    await page.waitForFunction(value => {
      const button = document.activeElement
      return button?.getAttribute("data-wd-key") === "layer-list-group:区域19" &&
        button.getAttribute("aria-expanded") === value
    }, expanded)
  }
  await selected.waitFor()
  if (current && await first.getAttribute("aria-current") !== "true") throw Error("Lost selection")
  const a = await first.boundingBox()
  const b = await next.boundingBox()
  const x = a.x + a.width / 2
  await page.mouse.move(x, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, b.y + b.height * 0.8, { steps: 8 })
  await page.locator('[data-layer-id="road-9979"][data-drop="below"]').waitFor()
  await page.mouse.up()
  await page.waitForFunction(() => window.order)
  const valid = await page.evaluate(() => window.order.length === 10000 &&
    window.order.every((id, i) => id === "road-" + (i === 9979 ? 9999 : i === 9999 ? 9979 : i)))
  if (!valid) throw Error("Drag changed interleaved paint slots")
}

async function measurePanel(trigger, name) {
  return trigger.evaluate((button, panel) => new Promise((resolve, reject) => {
    performance.clearMarks()
    const timeout = setTimeout(() => reject(Error("Timed out opening " + panel)), 15000)
    const observer = new MutationObserver(() => {
      const content = document.querySelector('[data-slot="popover-content"]')
      if (!(panel === "Styling" ? content?.querySelector("h4") : content?.textContent.includes("Match mode"))) return
      const end = performance.now()
      observer.disconnect()
      clearTimeout(timeout)
      const render = performance.getEntriesByName(panel, "mark")[0]?.startTime
      const loaded = performance.getEntriesByName("module", "mark")[0]?.startTime
      const js = performance.getEntriesByType("resource").filter(r => r.startTime >= start && r.name.endsWith(".js"))
      if (!render) return reject(Error("Missing render mark for " + panel))
      resolve({
        ms: end - start, module: loaded ? loaded - start : 0,
        network: js.length ? Math.max(...js.map(r => r.responseEnd)) - Math.min(...js.map(r => r.startTime)) : 0,
        mount: end - render, requests: js.length,
      })
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const start = performance.now()
    button.click()
  }), name)
}

async function startup(page, url, hosted) {
  const session = await page.context().newCDPSession(page)
  await session.send("Performance.enable")
  async function metrics() {
    const { metrics } = await session.send("Performance.getMetrics")
    return Object.fromEntries(metrics.map(m => [m.name, m.value * 1000]))
  }
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements
    WebGL2RenderingContext.prototype.drawElements = function(...args) {
      if (!window.frame && this.canvas.classList?.contains("maplibregl-canvas")) window.frame = performance.now()
      return draw.apply(this, args)
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector('[data-wd-key="layer-list"] li[id^="layers-list-"]') &&
          document.querySelector("canvas.maplibregl-canvas")) {
        window.edit = performance.now()
        observer.disconnect()
      }
    })
    observer.observe(document, { subtree: true, childList: true })
  })
  const before = await metrics()
  await page.goto(url + (hosted ? "/?host=1" : "/"), { waitUntil: "domcontentloaded" })
  await page.waitForFunction(() => window.frame && window.edit)
  const after = await metrics()
  const data = await page.evaluate(() => ({
    edit: window.edit,
    frame: window.frame,
    js: performance.getEntriesByType("resource").filter(r => r.name.endsWith(".js"))
      .map(r => [r.name.split("/").pop(), r.encodedBodySize, Math.round(r.startTime), Math.round(r.responseEnd)]),
  }))
  const result = { hosted, ...data, bytes: data.js.reduce((sum, entry) => sum + entry[1], 0),
    compile: after.V8CompileDuration - before.V8CompileDuration,
    script: after.ScriptDuration - before.ScriptDuration }
  if (mode === "hosted") return result
  await page.waitForTimeout(800)
  // Both panels are tied to a selected non-background layer in the demo.
  await page.locator('[data-layer-id="主干道"] button:is([aria-pressed],[aria-current])').click()
  const editor = page.locator('[data-wd-key="layer-editor"]')
  const popover = page.locator('[data-slot="popover-content"]')
  const panels = {}
  async function openPanel(name, trigger, ready) {
    if (mode === "panels") {
      for (const key of [name, name + "Warm"]) {
        panels[key] = await measurePanel(trigger, name)
        await popover.getByRole("button", { name: "Close", exact: true }).click()
        await popover.waitFor({ state: "hidden" })
      }
      return
    }
    const start = await trigger.evaluate(button => {
      const now = performance.now()
      button.click()
      return now
    })
    await ready.waitFor()
    panels[name] = await page.evaluate(start => performance.now() - start, start)
    await popover.getByRole("button", { name: "Close", exact: true }).click()
    await popover.waitFor({ state: "hidden" })
  }
  await openPanel("Styling", editor.locator('button[aria-label="Value options"]').first(), popover.locator("h4"))
  await editor.getByRole("tab", { name: "Data", exact: true }).click()
  await openPanel("Filter", editor.getByRole("button", { name: /^Filter/ }), popover.getByText("Match mode", { exact: true }))

  if (mode === "panels") return { ...result, panels }

  for (const [button, ready] of [
    ["Settings", "Advanced camera"], ["Styles", "Add style"], ["Fonts", "Add font"],
    ["Icons", "Add icons"], ["Data Sources", "Add New Source"],
  ]) {
    panels[button] = await page.evaluate(([button, ready]) => {
      const nav = [...document.querySelectorAll("nav button")].find(b => b.textContent.trim() === button)
      if (!nav) throw Error(button)
      return new Promise((resolve, reject) => {
        const start = performance.now()
        nav.click()
        function check() {
          if (document.body.innerText.includes(ready) || document.querySelector('button[aria-label="' + ready + '"]')) {
            resolve(performance.now() - start)
          } else if (performance.now() - start > 15000) reject(Error(ready))
          else requestAnimationFrame(check)
        }
        requestAnimationFrame(check)
      })
    }, [button, ready])
  }
  return { ...result, panels }
}

async function main() {
  const list = mode === "layers" || mode === "groups"
  if ((!list && !["startup", "hosted", "panels"].includes(mode)) || !roots.length) throw Error("Expected layers|groups|startup|hosted|panels and build directories")
  const variants = { groups: [10000], layers: [2000, 10000], hosted: [true] }
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  })
  try {
    for (let i = 0; i < Number(process.env.N ?? 3); i++) {
      for (const name of i % 2 ? [...roots].reverse() : roots) {
        const server = serve(path.resolve(name))
        await new Promise(resolve => server.listen(0, "127.0.0.1", resolve))
        const url = "http://127.0.0.1:" + server.address().port
        try {
          for (const variant of variants[mode] ?? [false, true]) {
            const page = await browser.newPage({ locale: "en-US", viewport: list
              ? { width: 1000, height: 640 } : { width: 1280, height: 760 } })
            page.setDefaultTimeout(60000)
            const errors = []
            page.on("pageerror", error => errors.push(error.message))
            const result = await (list ? layers : startup)(page, url, variant)
            if (mode === "groups" && !i) await verifyGroups(page)
            console.log(JSON.stringify({ name, i, browser: browser.version(), ...result, errors }))
            await page.close()
            if (errors.length) throw Error(errors.join("\n"))
          }
        } finally {
          server.close()
        }
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
