// @vitest-environment jsdom
import { act, fireEvent, within } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { mountDesignWorkbench, type WorkbenchHost, type WorkbenchPlaceSearch } from "./index"
import { MapSearchControl } from "./components/MapSearchControl"
import i18n from "./i18n"

vi.mock("./components/MapMaplibreGl", () => ({
  default: ({ placeSearch, searchScope }: { placeSearch?: WorkbenchPlaceSearch; searchScope?: string }) =>
    <MapSearchControl key={searchScope} service={placeSearch} map={null} placeholder="Find" />,
}))

const root = document.createElement("div")
let dispose: () => void
afterEach(() => {
  act(() => dispose())
  root.remove()
})

async function mount(host: WorkbenchHost) {
  await i18n.changeLanguage("en")
  document.body.append(root)
  await act(async () => {
    dispose = mountDesignWorkbench(root, { version: 8, layers: [], sources: {} }, host)
  })
  const ui = within(root)
  expect(ui.getByLabelText("AI Cartography")).toBeTruthy()
  fireEvent.click(ui.getByRole("button", { name: "Settings" }))
  await ui.findByText("Advanced camera", {}, { timeout: 10000 })
  return ui
}

it("supports just search, keeping local documents and native AI", async () => {
  const search = vi.fn(async () => [{ label: "Project result", center: [1, 2] as [number, number] }])
  const ui = await mount({ services: { placeSearch: { search } } })
  expect(ui.queryByText("Place search")).toBeNull()
  fireEvent.click(ui.getByLabelText("Find"))
  const input = ui.getByRole("textbox", { name: "Find" })
  fireEvent.change(input, { target: { value: "London" } })
  fireEvent.keyDown(input, { key: "Enter" })
  await ui.findByText("Project result")
})

it("keeps local search settings when only AI is provided", async () => {
  const ui = await mount({ services: { cartography: { listModels: async () => [], request: vi.fn() } } })
  expect(ui.getByText("Place search")).toBeTruthy()
})

it("clears the previous search session on scope change", async () => {
  let scope = "first"
  let notify!: () => void
  const search = vi.fn((_request: { signal: AbortSignal }) => new Promise<never>(() => {}))
  const ui = await mount({
    services: { placeSearch: { search, scopeKey: () => scope } },
    environment: { subscribe(listener) { notify = listener; return () => {} } },
  })
  fireEvent.click(ui.getByLabelText("Find"))
  const input = ui.getByRole("textbox", { name: "Find" })
  fireEvent.change(input, { target: { value: "Paris" } })
  fireEvent.keyDown(input, { key: "Enter" })
  scope = "second"
  act(notify)
  expect(search.mock.calls[0][0].signal.aborted).toBe(true)
  expect(ui.queryByDisplayValue("Paris")).toBeNull()
})
