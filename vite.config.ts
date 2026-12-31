import { demoAssets } from "./demo-assets.ts"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type UserConfig } from "vite"
import type {} from "vitest/config"

const external = [
  "@maplibre/maplibre-gl-style-spec",
  "maplibre-gl",
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "zod",
]

export default defineConfig(
  ({ mode }): UserConfig => ({
    test: { maxWorkers: 2 },
    base: mode === "library" ? "./" : "/",
    plugins: [
      react(),
      tailwindcss(),
      mode !== "library" && demoAssets(),
    ],
    define: { global: "globalThis" },
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "src"),
        "@tabler/icons-react": "@tabler/icons-react/dist/esm/icons/index.mjs",
      },
      dedupe: ["@codemirror/state", "@codemirror/view", "@codemirror/language"],
    },
    worker: { format: "es" },
    build:
      mode === "library"
        ? {
            copyPublicDir: false,
            lib: {
              entry: {
                index: resolve(import.meta.dirname, "src/index.ts"),
                editor: resolve(import.meta.dirname, "editor-entry.ts"),
                "line-choice": resolve(import.meta.dirname, "src/InputLineChoice.tsx"),
              },
              formats: ["es"],
              cssFileName: "style",
            },
            rolldownOptions: { external },
          }
        : {
            rolldownOptions: {
              output: {
                codeSplitting: {
                  groups: [
                    {
                      name: "vendor-maplibre-gl",
                      test: /node_modules[/\\]maplibre-gl[/\\]/,
                      priority: 30,
                    },
                    {
                      name: "vendor-maplibre-style-spec",
                      test: /node_modules[/\\]@maplibre[/\\]maplibre-gl-style-spec[/\\]/,
                      priority: 25,
                    },
                    {
                      name: "vendor-base-ui",
                      test: /node_modules[/\\]@base-ui[/\\]/,
                      priority: 20,
                    },
                    {
                      name: "vendor-react",
                      test: /node_modules[/\\](react|react-dom|scheduler)[/\\]/,
                      priority: 15,
                    },
                    // Coalesce the editor's static dependencies shared with lazy panels.
                    // Dynamic imports stay separate and the library remains ungrouped.
                    {
                      name: "workbench",
                      test: /src[/\\]workbench[/\\]index\.tsx$/,
                      includeDependenciesRecursively: true,
                    },
                  ],
                },
              },
            },
          },
  }),
)
