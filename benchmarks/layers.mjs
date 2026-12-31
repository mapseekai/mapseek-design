import { build, loadConfigFromFile } from "vite"

const { config } = await loadConfigFromFile({ command: "build", mode: "production" })
// Instrument both builds at the same boundaries without shipping counters.
const counters = {
  name: "layer-counters",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("/LayerList.tsx")) {
      return code.replace("const [collapsedGroups",
        "window.calls.render++; const modelStart = performance.now(); const [collapsedGroups")
        .replace("return (\n    <aside", "window.calls.model += performance.now() - modelStart; return (\n    <aside")
    }
    if (id.endsWith("/layer-folders.ts")) return code.replace(/(function readFolders\(.*\{)/, "$1 window.calls.groups++;")
    if (id.endsWith("/layer-window.ts")) return code.replace(/(function indexLayerRows\(.*\{)/, "$1 window.calls.index++;")
  },
}
await build({
  ...config,
  configFile: false,
  plugins: [counters, ...config.plugins.filter(plugin => plugin.name !== "demo-assets")],
  build: {
    ...config.build,
    outDir: ".audit/layers",
    copyPublicDir: false,
    reportCompressedSize: false,
    rolldownOptions: { ...config.build.rolldownOptions, input: "benchmarks/layers.html" },
  },
})
