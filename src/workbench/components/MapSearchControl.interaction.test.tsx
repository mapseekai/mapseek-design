// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { Map } from "maplibre-gl"
import { afterEach, expect, it, vi } from "vitest"
import "../i18n"
import { MapSearchControl } from "./MapSearchControl"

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
    enter: (value: string) => fireEvent.change(input, { target: { value } }),
  }
}

const debounce = () => act(() => vi.advanceTimersByTimeAsync(300))

const results = (place: string) => ({
  ok: true,
  json: async () => ({ features: [{ place_name: place, center: [2, 48] }] }),
})

it("searches the next typed location after the same result is selected twice", async () => {
  vi.useFakeTimers()
  const fetchPlaces = vi.fn()
    .mockResolvedValueOnce(results("Paris, France"))
    .mockResolvedValueOnce(results("Berlin, Germany"))
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter, flyTo } = openSearch()

  enter("Paris")
  await debounce()
  fireEvent.click(screen.getByRole("button", { name: "Paris, France" }))
  expect(input.value).toBe("Paris, France")
  fireEvent.focus(input)
  fireEvent.click(screen.getByRole("button", { name: "Paris, France" }))
  await debounce()
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
  expect(flyTo).toHaveBeenCalledTimes(2)

  enter("Berlin")
  await debounce()
  const requestedUrl = fetchPlaces.mock.calls[1]?.[0] as URL | undefined
  expect(requestedUrl?.searchParams.get("q")).toBe("Berlin")
  expect(screen.getByRole("button", { name: "Berlin, Germany" })).toBeTruthy()
})

it("removes stale choices and aborts an in-flight request on clear", async () => {
  vi.useFakeTimers()
  let finish: (response: ReturnType<typeof results>) => void = () => {}
  const late = new Promise<ReturnType<typeof results>>((resolve) => { finish = resolve })
  const fetchPlaces = vi.fn()
    .mockResolvedValueOnce(results("Paris, France"))
    .mockReturnValueOnce(late)
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter } = openSearch()

  enter("Paris")
  await debounce()
  enter("Berlin")
  await debounce()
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

it("clears a scheduled search and retries a failed current query", async () => {
  vi.useFakeTimers()
  vi.spyOn(console, "error").mockImplementation(() => {})
  const fetchPlaces = vi.fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(results("Paris, France"))
  vi.stubGlobal("fetch", fetchPlaces)
  const { input, enter } = openSearch()

  enter("London")
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }))
  await debounce()
  expect(input.value).toBe("")
  expect(fetchPlaces).not.toHaveBeenCalled()

  enter("Paris")
  await debounce()
  expect(screen.getByRole("alert").textContent).toContain("Search failed.")
  fireEvent.click(screen.getByRole("button", { name: "Retry" }))
  await debounce()
  expect(fetchPlaces.mock.calls.map(([url]) => (url as URL).searchParams.get("q"))).toEqual([
    "Paris",
    "Paris",
  ])
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.getByRole("button", { name: "Paris, France" })).toBeTruthy()
})

it("keeps scheduled, in-flight and completed searches across whitespace edits", async () => {
  vi.useFakeTimers()
  let finish!: (response: ReturnType<typeof results>) => void
  const fetchPlaces = vi.fn(() => new Promise<ReturnType<typeof results>>(resolve => { finish = resolve }))
  vi.stubGlobal("fetch", fetchPlaces)
  const { enter } = openSearch()
  enter("Paris")
  await act(() => vi.advanceTimersByTimeAsync(200))
  enter("Paris ")
  await act(() => vi.advanceTimersByTimeAsync(100))
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
  enter(" Paris")
  await act(async () => finish(results("Paris, France")))
  enter(" Paris ")
  expect(screen.getByRole("button", { name: "Paris, France" })).toBeTruthy()
  await debounce()
  expect(fetchPlaces).toHaveBeenCalledTimes(1)
})
