// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { Map } from "maplibre-gl"
import { afterEach, expect, it, vi } from "vitest"
import "../i18n"
import { MapSearchControl } from "./MapSearchControl"

let clock = Date.now()

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function openSearch() {
  const flyTo = vi.fn()
  const map = { flyTo, getZoom: () => 13 } as unknown as Map
  render(<MapSearchControl map={map} placeholder="Find a place" />)
  fireEvent.click(screen.getByRole("button", { name: "Find a place" }))
  const input = screen.getByRole<HTMLInputElement>("textbox", { name: "Find a place" })
  return {
    input,
    flyTo,
    enter: (value: string) => {
      fireEvent.change(input, { target: { value } })
      fireEvent.keyDown(input, { key: "Enter" })
    },
  }
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(1001))

const results = (place: string) => ({
  ok: true,
  json: async () => ({ features: [{ place_name: place, center: [2, 48] }] }),
})

it("searches the next typed location after the same result is selected twice", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(clock += 10000)
  const fetchPlaces = vi.fn()
    .mockResolvedValueOnce(results("Paris, France"))
    .mockResolvedValueOnce(results("Berlin, Germany"))
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter, flyTo } = openSearch()

  enter("Paris")
  await settle()
  fireEvent.click(screen.getByRole("button", { name: "Paris, France" }))
  expect(input.value).toBe("Paris, France")
  fireEvent.focus(input)
  fireEvent.click(screen.getByRole("button", { name: "Paris, France" }))
  await settle()
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
  expect(flyTo).toHaveBeenCalledTimes(2)

  enter("Berlin")
  await settle()
  const requestedUrl = fetchPlaces.mock.calls[1]?.[0] as URL | undefined
  expect(requestedUrl?.searchParams.get("q")).toBe("Berlin")
  expect(screen.getByRole("button", { name: "Berlin, Germany" })).toBeTruthy()
})

it("removes stale choices and aborts an in-flight request on clear", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(clock += 10000)
  let finish: (response: ReturnType<typeof results>) => void = () => {}
  const late = new Promise<ReturnType<typeof results>>((resolve) => { finish = resolve })
  const fetchPlaces = vi.fn()
    .mockResolvedValueOnce(results("Paris, France"))
    .mockReturnValueOnce(late)
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter } = openSearch()

  enter("Paris")
  await settle()
  enter("Berlin")
  await settle()
  const signal = fetchPlaces.mock.calls[1][1].signal as AbortSignal
  expect(signal.aborted).toBe(false)
  expect(screen.queryByRole("button", { name: "Paris, France" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }))
  expect(signal.aborted).toBe(true)
  expect(input.value).toBe("")

  await act(async () => finish(results("Berlin, Germany")))
  fireEvent.focus(input)
  expect(screen.queryByRole("button", { name: "Berlin, Germany" })).toBeNull()
})

it("clears unsubmitted input and retries a failed current query", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(clock += 10000)
  vi.spyOn(console, "error").mockImplementation(() => {})
  const fetchPlaces = vi.fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(results("Paris, France"))
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter } = openSearch()

  fireEvent.change(input, { target: { value: "London" } })
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }))
  await settle()
  expect(input.value).toBe("")
  expect(fetchPlaces).not.toHaveBeenCalled()

  enter("Paris")
  await settle()
  expect(screen.getByRole("alert").textContent).toContain("Search failed.")
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  await settle()
  expect(fetchPlaces.mock.calls.map(([url]) => (url as URL).searchParams.get("q"))).toEqual([
    "Paris",
    "Paris",
  ])
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.getByRole("button", { name: "Paris, France" })).toBeTruthy()
})

it("waits for submission and keeps pending and completed results across whitespace edits", async () => {
  vi.useFakeTimers()
  vi.setSystemTime(clock += 10000)
  let finish!: (response: ReturnType<typeof results>) => void
  const fetchPlaces = vi.fn(() => new Promise<ReturnType<typeof results>>(resolve => { finish = resolve }))
  vi.stubGlobal("fetch", fetchPlaces)
  const { input } = openSearch()
  const type = (value: string) => fireEvent.change(input, { target: { value } })
  type("Paris ")
  await settle()
  expect(fetchPlaces).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Search" }))
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
  type(" Paris")
  await act(async () => finish(results("Paris, France")))
  type(" Paris ")
  expect(screen.getByRole("button", { name: "Paris, France" })).toBeTruthy()
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
})

it("switches providers from Settings, cancels the pending search and keeps keys isolated", async () => {
  const { PlaceSearchSettings } = await import("./PlaceSearchSettings")
  const { createEditorUiStore, EditorUiContext } = await import("../lib/store/editor-ui-store")
  const editor = createEditorUiStore()
  const fetchPlaces = vi.fn(() => new Promise<Response>(() => {}))
  vi.stubGlobal("fetch", fetchPlaces)
  render(
    <EditorUiContext.Provider value={editor}>
      <PlaceSearchSettings />
      <MapSearchControl map={null} placeholder="Find a place" />
    </EditorUiContext.Provider>,
  )
  const choose = (name: string) => {
    fireEvent.click(screen.getByRole("combobox", { name: "Search provider" }))
    fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" })
  }
  choose("Amap")
  fireEvent.change(screen.getByLabelText("API Key"), { target: { value: "example-key" } })
  fireEvent.click(screen.getByRole("button", { name: "Find a place" }))
  const input = screen.getByRole("textbox", { name: "Find a place" })
  fireEvent.change(input, { target: { value: "上海" } })
  fireEvent.keyDown(input, { key: "Enter" })
  const [url, init] = vi.mocked(fetch).mock.calls[0]
  expect(new URL(String(url)).hostname).toBe("restapi.amap.com")
  expect(init?.signal?.aborted).toBe(false)
  choose("Baidu Maps")
  expect(init?.signal?.aborted).toBe(true)
  expect(screen.getByLabelText<HTMLInputElement>("AK").value).toBe("")
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
  localStorage.removeItem("mapseek-design:place-search")
})
