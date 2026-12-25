import { describe, expect, test } from "vitest"
import entrySource from "./index.tsx?raw"
// Vitest resolves this app's `*.css?raw` imports to an empty string, so read
// the file directly for static stylesheet assertions.
import { readFileSync } from "node:fs"
import { cn } from "./lib/utils"

const editorOverrides = readFileSync(
  new URL("./styles/editor-overrides.css", import.meta.url),
  "utf8",
)

const forbiddenSharedTokenDefinitions = [
  /^\s*--background\s*:/m,
  /^\s*--foreground\s*:/m,
  /^\s*--primary\s*:/m,
  /^\s*--card\s*:/m,
  /^\s*--popover\s*:/m,
  /^\s*--secondary\s*:/m,
  /^\s*--muted\s*:/m,
  /^\s*--accent\s*:/m,
  /^\s*--destructive\s*:/m,
  /^\s*--warning\s*:/m,
  /^\s*--info\s*:/m,
  /^\s*--border\s*:/m,
  /^\s*--input\s*:/m,
  /^\s*--ring\s*:/m,
  /^\s*--font-sans\s*:/m,
  /^\s*--font-mono\s*:/m,
  /^\s*--font-heading\s*:/m,
  /^\s*--radius(?:-[\w-]+)?\s*:/m,
  /^\s*--shadow-[\w-]+\s*:/m,
  /^\s*--sidebar\s*:/m,
  /^\s*--sidebar-[\w-]+\s*:/m,
  /^\s*--chart-[\w-]+\s*:/m,
  /^\s*--selection-bg[\w-]*\s*:/m,
  /^\s*--border-strong\s*:/m,
  /^\s*--color-[\w-]+\s*:/m,
]

describe("style editor style entry", () => {
  test("keeps theme font sizes independent from foreground colors when combining classes", () => {
    const theme = readFileSync(new URL("./ui/styles/globals.css", import.meta.url), "utf8")
    const sizes = Array.from(theme.matchAll(/^\s*--(text-[a-z0-9]+(?:-[a-z0-9]+)*):/gm), match => match[1])
    expect(sizes).toContain("text-body-md")
    for (const size of sizes) {
      expect(cn("text-body-sm", "text-primary", size)).toBe(`text-primary ${size}`)
      expect(cn(size, "text-muted-foreground")).toBe(`${size} text-muted-foreground`)
    }
  })

  test("loads shared UI globals before local editor overrides", () => {
    const sharedIndex = entrySource.indexOf('import "./ui/styles/globals.css"')
    const overridesIndex = entrySource.indexOf('import "./styles/editor-overrides.css"')

    expect(sharedIndex).toBeGreaterThanOrEqual(0)
    expect(overridesIndex).toBeGreaterThan(sharedIndex)
    expect(entrySource).not.toContain('import "./globals.css"')
  })

  test("keeps editor overrides focused on local integration concerns", () => {
    expect(editorOverrides).toContain('@reference "../ui/styles/globals.css";')
    expect(editorOverrides).toContain('@source "../**/*.{ts,tsx,js,jsx}"')
    expect(editorOverrides).toContain("font-family: var(--font-mono);")
    expect(editorOverrides).toContain("@apply text-headline-lg;")
    expect(editorOverrides).toContain("color: var(--muted-foreground);")
    expect(editorOverrides).not.toContain(".maplibregl-ctrl-geocoder")
    expect(editorOverrides).toContain(".maputnik-code-editor .cm-editor")
  })

  test("does not redefine shared visual token systems locally", () => {
    const editorOverridesWithoutComments = editorOverrides.replace(/\/\*[\s\S]*?\*\//g, "")

    expect(editorOverridesWithoutComments).not.toContain("@theme")
    expect(editorOverridesWithoutComments).not.toContain(":root")
    expect(editorOverridesWithoutComments).not.toContain(".dark {")
    expect(editorOverridesWithoutComments).not.toMatch(/border-radius:\s*\d+(?:\.\d+)?(?:px|rem|em)\b/)
    for (const tokenDefinition of forbiddenSharedTokenDefinitions) {
      expect(editorOverridesWithoutComments).not.toMatch(tokenDefinition)
    }
  })
})
