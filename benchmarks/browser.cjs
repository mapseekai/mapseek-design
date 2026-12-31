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
  await page.goto(url + "/benchmarks/layers.html?count=" + count)
  await page.waitForFunction(() => window.results || document.querySelector("pre")?.textContent, null, { timeout: 120000 })
  const data = await page.evaluate(() => window.results ?? document.body.innerText.slice(-300))
  if (!Array.isArray(data)) throw Error(data)
  return { count, data }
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
  await page.locator('[data-layer-id="主干道"] button[aria-pressed]').click()
  const editor = page.locator('[data-wd-key="layer-editor"]')
  const popover = page.locator('[data-slot="popover-content"]')
  const panels = {}
  async function openPanel(name, trigger, ready) {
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
  if (!["layers", "startup", "hosted"].includes(mode) || !roots.length) throw Error("Expected layers|startup|hosted and build directories")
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
          for (const variant of mode === "layers" ? [2000, 10000] : mode === "hosted" ? [true] : [false, true]) {
            const page = await browser.newPage({ locale: "en-US", viewport: mode === "layers"
              ? { width: 1000, height: 640 } : { width: 1280, height: 760 } })
            page.setDefaultTimeout(60000)
            const errors = []
            page.on("pageerror", error => errors.push(error.message))
            const result = await (mode === "layers" ? layers : startup)(page, url, variant)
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
