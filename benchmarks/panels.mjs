import { build, loadConfigFromFile } from "vite"

const { config } = await loadConfigFromFile({ command: "build", mode: "production" })
// Use identical marks on both revisions. Keep profiling out of distributed builds.
const marks = {
  name: "panel-marks",
  enforce: "pre",
  transform(code, id) {
    for (const [file, needle, mark] of [
      ["/lazy-panel.tsx", "ready = module.default", "module"],
      ["/LayerEditorFilter.tsx", 'const filter = "filter" in layer', "Filter"],
      ["/PropertyStylingPopoverBody.tsx", "const uiStore = useEditorUiApi()", "Styling"],
    ]) {
      if (!id.endsWith(file)) continue
      if (!code.includes(needle)) throw Error("Missing marker in " + file)
      return code.replace(needle, 'performance.mark("' + mark + '"); ' + needle)
    }
  },
}
await build({
  ...config,
  configFile: false,
  plugins: [marks, ...config.plugins],
  build: { ...config.build, outDir: ".audit/panels" },
})
