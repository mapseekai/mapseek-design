// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { MapSearchControl } from "./MapSearchControl"

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("removes previous results immediately and ignores superseded requests", async () => {
  vi.useFakeTimers()
  const response = (text: string) => Response.json({ features: [{ text, center: [1, 2] }] })
  const delayed = Promise.withResolvers<Response>()
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(response("First"))
    .mockReturnValueOnce(delayed.promise)
    .mockResolvedValueOnce(response("Latest"))
  vi.stubGlobal("fetch", fetch)
  render(<MapSearchControl map={null} placeholder="Search" />)
  fireEvent.click(screen.getByRole("button", { name: "Search" }))
  const search = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } })
  const debounce = () => act(async () => { await vi.advanceTimersByTimeAsync(300) })
  search("First")
  await debounce()
  expect(screen.getByText("First")).toBeTruthy()
  const query = new URL(String(fetch.mock.calls[0][0])).searchParams
  expect(query.has("polygon_geojson")).toBe(false)
  expect(query.has("addressdetails")).toBe(false)
  search("Second")
  expect(screen.queryByText("First")).toBeNull()
  await debounce()
  search("Latest")
  await debounce()
  await act(async () => { delayed.resolve(response("Second")) })
  expect(screen.queryByText("Second")).toBeNull()
  expect(screen.getByText("Latest")).toBeTruthy()
})
