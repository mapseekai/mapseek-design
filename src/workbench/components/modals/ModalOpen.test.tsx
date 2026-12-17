// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import i18n from "../../i18n"
import ModalOpen from "./ModalOpen"

beforeEach(async () => {
  await i18n.changeLanguage("en")
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { resolve, promise }
}

const sampleStyle = { version: 8 as const, name: "Test style", sources: {}, layers: [] }

function openModal() {
  const onStyleOpen = vi.fn()
  const onOpenToggle = vi.fn()
  const props = { onStyleOpen, onOpenToggle, fileHandle: null }
  const view = render(<ModalOpen {...props} isOpen />)
  const close = () => view.rerender(<ModalOpen {...props} isOpen={false} />)
  return { ...view, onStyleOpen, onOpenToggle, close }
}

function submitUrl(url = "https://example.test/style.json") {
  const input = screen.getByRole("textbox", { name: "Style URL" })
  fireEvent.change(input, { target: { value: url } })
  const form = input.closest("form")
  if (!form) throw new Error("Style URL form is missing")
  fireEvent.submit(form)
}

function selectFile() {
  const button = document.querySelector('[data-wd-key="modal:open.file.button"]')
  if (!button) throw new Error("Open file button is missing")
  fireEvent.click(button)
}

it.each([
  ["a JSON document without style fields", () => new Response("{}")],
  ["invalid JSON", () => new Response("{")],
  ["an HTTP error", () => new Response("error", { status: 503 })],
])("shows an error and keeps the dialog open for %s", async (_, reply) => {
  const fetchStyle = vi.fn(async () => reply())
  vi.stubGlobal("fetch", fetchStyle)
  const { onStyleOpen, onOpenToggle } = openModal()

  await act(async () => submitUrl())

  expect(fetchStyle).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/Failed to open style/)).toBeTruthy()
  expect(screen.queryByRole("dialog", { name: "Loading style" })).toBeNull()
  expect(onStyleOpen).not.toHaveBeenCalled()
  expect(onOpenToggle).not.toHaveBeenCalled()
})

it.each(["is closed", "unmounts"])("ignores a native file read after the dialog %s", async (action) => {
  const file = deferred<string>()
  const text = vi.fn(() => file.promise)
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile: async () => ({ text }) }])
  const { onStyleOpen, onOpenToggle, close, unmount } = openModal()

  selectFile()
  await waitFor(() => expect(text).toHaveBeenCalledTimes(1))
  if (action === "is closed") close()
  else unmount()
  await act(async () => file.resolve(JSON.stringify(sampleStyle)))

  expect(onStyleOpen).not.toHaveBeenCalled()
  expect(onOpenToggle).not.toHaveBeenCalled()
})

it("uses the URL style when it finishes before an earlier local file read", async () => {
  const file = deferred<string>()
  const text = vi.fn(() => file.promise)
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile: async () => ({ text }) }])
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(sampleStyle)))
  const { onStyleOpen, onOpenToggle } = openModal()

  selectFile()
  await waitFor(() => expect(text).toHaveBeenCalledTimes(1))
  await act(async () => submitUrl())
  await act(async () => file.resolve(JSON.stringify({ ...sampleStyle, name: "Late local file" })))

  expect(onStyleOpen).toHaveBeenCalledTimes(1)
  expect(onStyleOpen.mock.calls[0][0]).toMatchObject({ name: "Test style" })
  expect(onOpenToggle).toHaveBeenCalledTimes(1)
})

it("shows a local file read error", async () => {
  const text = vi.fn(async () => {
    throw new Error("File is unavailable")
  })
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile: async () => ({ text }) }])
  const { onStyleOpen, onOpenToggle } = openModal()

  selectFile()

  expect(await screen.findByText(/File is unavailable/)).toBeTruthy()
  expect(onStyleOpen).not.toHaveBeenCalled()
  expect(onOpenToggle).not.toHaveBeenCalled()
})

it("aborts a URL request on Cancel and ignores its late response", async () => {
  const pending = deferred<Response>()
  const fetchStyle = vi.fn((_url: string, _options: RequestInit) => pending.promise)
  vi.stubGlobal("fetch", fetchStyle)
  const { onStyleOpen, onOpenToggle } = openModal()

  submitUrl("https://example.test/style.json?key=private")
  expect(screen.getByRole("status").textContent).toBe("https://example.test/style.json")
  const { signal } = fetchStyle.mock.calls[0][1]
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
  expect(signal?.aborted).toBe(true)
  await act(async () => pending.resolve(Response.json(sampleStyle)))

  expect(onStyleOpen).not.toHaveBeenCalled()
  expect(onOpenToggle).not.toHaveBeenCalled()
  expect(screen.queryByText(/Failed to open style/)).toBeNull()
})

it("cancels the first browser file read when a second file is selected", async () => {
  vi.stubGlobal("showOpenFilePicker", undefined)
  const abort = vi.spyOn(FileReader.prototype, "abort")
  const { onStyleOpen, onOpenToggle } = openModal()
  const input = document.querySelector('[data-wd-key="modal:open.file.input"]')
  if (!input) throw new Error("Open file input is missing")

  const first = new File([JSON.stringify({ ...sampleStyle, name: "First" })], "first.json")
  const second = new File([JSON.stringify({ ...sampleStyle, name: "Second" })], "second.json")
  fireEvent.change(input, { target: { files: [first] } })
  fireEvent.change(input, { target: { files: [second] } })

  await waitFor(() => expect(onStyleOpen).toHaveBeenCalledTimes(1))
  expect(abort).toHaveBeenCalledTimes(1)
  expect(onStyleOpen.mock.calls[0][0]).toMatchObject({ name: "Second" })
  expect(onStyleOpen.mock.calls[0][1]).toBeUndefined()
  expect(onOpenToggle).toHaveBeenCalledTimes(1)
})

it("pages through styles and returns to the built-in sample", async () => {
  const onStyleOpen = vi.fn()
  render(<ModalOpen isOpen fileHandle={null} sampleStyle={sampleStyle} onStyleOpen={onStyleOpen} onOpenToggle={vi.fn()} />)
  fireEvent.click(screen.getByRole("button", { name: "Next page" }))
  expect(screen.queryByRole("button", { name: "Open sample" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Previous page" }))
  fireEvent.click(screen.getByRole("button", { name: "Open sample" }))
  await waitFor(() => expect(onStyleOpen).toHaveBeenCalledTimes(1))
  expect(onStyleOpen.mock.calls[0][0]).toMatchObject({ name: sampleStyle.name })
})

it("recovers from invalid JSON when another style is dropped", async () => {
  const { onStyleOpen } = openModal()
  const target = screen.getByRole("button", { name: /Choose file/ })
  const drop = (body: string) =>
    fireEvent.drop(target, { dataTransfer: { files: [new File([body], "style.json")] } })
  drop("{")
  expect(await screen.findByRole("alert")).toBeTruthy()
  drop(JSON.stringify(sampleStyle))
  await waitFor(() => expect(onStyleOpen).toHaveBeenCalledTimes(1))
  expect(screen.queryByRole("alert")).toBeNull()
})
