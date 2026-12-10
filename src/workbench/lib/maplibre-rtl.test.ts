import { expect, it, vi } from "vitest"

const rtl = vi.hoisted(() => ({ status: "unavailable", set: vi.fn() }))
vi.mock("./maplibre-worker", () => ({}))
vi.mock("maplibre-gl", () => ({
  getRTLTextPluginStatus: () => rtl.status,
  setRTLTextPlugin: rtl.set,
}))

it("does not initialize the shared RTL plugin again during hot replacement", async () => {
  rtl.set.mockImplementation(async () => {
    rtl.status = "deferred"
  })
  await import("./maplibre-rtl")
  vi.resetModules()
  await import("./maplibre-rtl")
  expect(rtl.set).toHaveBeenCalledTimes(1)
  expect(rtl.set.mock.calls[0][1]).toBe(true)
})
