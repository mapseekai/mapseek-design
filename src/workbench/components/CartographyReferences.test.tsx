// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeAll, expect, it, vi } from "vitest"
import i18n from "../i18n"
import CartographyReferences from "./CartographyReferences"

beforeAll(async () => {
  await i18n.changeLanguage("en")
})

afterEach(cleanup)

const existing = { name: "地图.txt", text: "图例规范" }

function setup(files = [existing]) {
  const props = { files, disabled: false, onChange: vi.fn(), onError: vi.fn(), onReadingChange: vi.fn() }
  const view = render(<CartographyReferences {...props} />)
  const input = view.container.querySelector<HTMLInputElement>("input[type=file]")
  if (!input) throw Error("Missing attachment input")
  return {
    ...props,
    ...view,
    select: (...files: File[]) => fireEvent.change(input, { target: { files } }),
    update: (changes: Partial<typeof props>) => view.rerender(<CartographyReferences {...props} {...changes} />),
  }
}

it("adds UTF-8 text up to 32 KiB in order and only shows the removable names", async () => {
  const view = setup()
  const text = "河".repeat(10922) + "AB"
  view.select(new File([text], "rivers.MD"), new File(["{}"], "config.json"))
  const files = [existing, { name: "rivers.MD", text }, { name: "config.json", text: "{}" }]
  await waitFor(() => expect(view.onChange).toHaveBeenCalledWith(files))
  expect(view.onReadingChange.mock.calls).toEqual([[true], [false]])
  view.update({ files })
  expect(screen.getByText(existing.name)).toBeTruthy()
  expect(screen.queryByText(existing.text)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Remove attachment rivers.MD" }))
  expect(view.onChange).toHaveBeenLastCalledWith([existing, files[2]])
  view.select(new File(["next"], "extra.csv"))
  expect(view.onError).toHaveBeenLastCalledWith(expect.stringContaining("AI_FILE_LIMIT"))
})

it.each([
  new File(["text"], "style.txt.exe"),
  new File(["image"], "image.txt", { type: "image/png" }),
  new File(["a".repeat(32769)], "huge.csv"),
  new File([new Uint8Array([255, 0, 1])], "binary.txt"),
  new File(["a\0b"], "binary.md"),
])("rejects the entire selection when it includes $name", async invalid => {
  const view = setup()
  view.select(new File(["name,value"], "valid.csv"), invalid)
  await waitFor(() => expect(view.onError).toHaveBeenLastCalledWith(expect.stringMatching(/AI_FILE_LIMIT|Unable to read text attachment/)))
  expect(view.onChange).not.toHaveBeenCalled()
})

it.each(["disabled", "files", "unmount"])("discards outstanding reads after %s", async scenario => {
  const view = setup()
  const file = new File([], "old.csv")
  let resolve!: (text: string) => void
  const deferred = new Promise<string>(done => { resolve = done })
  vi.spyOn(file, "text").mockReturnValue(deferred)
  view.select(file)
  expect(screen.getByRole("button", { name: "Add text reference" }).hasAttribute("disabled")).toBe(true)
  if (scenario === "unmount") view.unmount()
  else if (scenario === "disabled") view.update({ disabled: true })
  else view.update({ files: [] })
  expect(view.onReadingChange).toHaveBeenLastCalledWith(false)
  view.onError.mockClear()
  await act(async () => {
    resolve("stale")
    await deferred
  })
  expect(view.onChange).not.toHaveBeenCalled()
  expect(view.onError).not.toHaveBeenCalled()
})
