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
  const search = (value: string) => {
    const input = screen.getByRole("textbox")
    fireEvent.change(input, { target: { value } })
    fireEvent.keyDown(input, { key: "Enter" })
  }
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(1001) })
  search("First")
  await settle()
  expect(screen.getByText("First")).toBeTruthy()
  const query = new URL(String(fetch.mock.calls[0][0])).searchParams
  expect(query.has("polygon_geojson")).toBe(false)
  expect(query.has("addressdetails")).toBe(false)
  search("Second")
  expect(screen.queryByText("First")).toBeNull()
  await settle()
  search("Latest")
  await settle()
  await act(async () => { delayed.resolve(response("Second")) })
  expect(screen.queryByText("Second")).toBeNull()
  expect(screen.getByText("Latest")).toBeTruthy()
})
