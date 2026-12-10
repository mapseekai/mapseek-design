// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest"
import { act, cleanup, fireEvent, render } from "@testing-library/react"
import EditorFeedback from "./EditorFeedback"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

afterEach(() => {
  cleanup()
  useEditorUiStore.setState({ infos: [], errors: [], draftErrors: {} })
})

test("keeps technical details folded and dismisses without clearing validation errors", () => {
  useEditorUiStore.setState({
    infos: ["Local draft could not be saved", "QuotaExceededError: storage is full"],
    errors: [{ message: "Invalid style" }],
  })
  const view = render(<EditorFeedback onRetry={async () => {}} saveFailed={false} />)
  expect(view.container.querySelector("aside")?.className).toContain("left-20 top-16")
  expect(view.container.querySelector("details")?.open).toBe(false)
  expect(view.getByText("Local draft could not be saved")).toBeTruthy()
  fireEvent.click(view.getByRole("button", { name: "Dismiss" }))
  expect(view.container.querySelector("aside")).toBeNull()
  expect(useEditorUiStore.getState().errors).toEqual([{ message: "Invalid style" }])
  act(() => useEditorUiStore.getState().setInfos(["A different failure"]))
  expect(view.getByText("A different failure")).toBeTruthy()
})
