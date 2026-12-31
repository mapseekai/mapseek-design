import { build, loadConfigFromFile } from "vite"

const { config } = await loadConfigFromFile({ command: "build", mode: "production" })
await build({
  ...config,
  configFile: false,
  plugins: config.plugins.filter(plugin => plugin.name !== "demo-assets"),
  build: {
    ...config.build,
    outDir: ".audit/large-map",
    reportCompressedSize: false,
    copyPublicDir: false,
    rolldownOptions: { ...config.build.rolldownOptions, input: "benchmarks/large-map.html" },
  },
})
