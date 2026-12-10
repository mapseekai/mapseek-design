import { expect, test } from "vitest"
import searchControlSource from "./MapSearchControl.tsx?raw"
test("builds the search input from shared UI primitives", () => {
  expect(searchControlSource).toContain('from "../ui/components/input-group"')
  expect(searchControlSource).toContain("<InputGroup")
  expect(searchControlSource).toContain("<InputGroupInput")
  expect(searchControlSource).toContain("IconSearch")
})
