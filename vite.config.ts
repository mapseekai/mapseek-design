import { resolve } from "node:path"
import replace from "@rollup/plugin-replace"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type UserConfig } from "vite"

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
    base: mode === "library" ? "./" : "/",
    plugins: [
      replace({
        preventAssignment: true,
        include: /\/jsonlint-lines-primitives\/lib\/jsonlint.js/,
        delimiters: ["", ""],
        values: { "_token_stack:": "" },
      }),
      react(),
      tailwindcss(),
    ],
    define: { global: "globalThis" },
    resolve: {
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
        : undefined,
  }),
)
