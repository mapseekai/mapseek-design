// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import { useFieldIds } from "./field-accessibility"

afterEach(cleanup)

it("keeps the context value stable until error visibility changes", () => {
  const { result, rerender } = renderHook(useFieldIds, { initialProps: false })
  const initial = result.current
  expect(initial.errorId).toBeUndefined()
  rerender(false)
  expect(result.current).toBe(initial)
  rerender(true)
  const invalid = result.current
  expect(invalid.labelId).toBe(initial.labelId)
  expect(invalid.errorId).toBeTruthy()
  rerender(true)
  expect(result.current).toBe(invalid)
  rerender(false)
  expect(result.current.errorId).toBeUndefined()
})
