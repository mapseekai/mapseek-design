import { expect, test } from "vitest"
import { readFileSync } from "node:fs"
test("legacy modal callers use standard header and body without custom padding", () => {
  const source = readFileSync(new URL("./Modal.tsx", import.meta.url), "utf8")
  expect(source).toContain("<DialogHeader>")
  expect(source).toContain("<DialogBody>")
  expect(source).toContain("disablePointerDismissal={!underlayClickExits}")
  expect(source).not.toContain("StyleEditorModal")
  expect(source).not.toContain("px-6")
})
