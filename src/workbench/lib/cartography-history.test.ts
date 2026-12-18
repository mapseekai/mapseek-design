// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest"
import { saveChat, readChats, deleteChat, removeProfileChats } from "./cartography-history"

afterEach(() => localStorage.clear())
it("keeps text and steps per map and profile without image data or tool payloads", () => {
  const id = crypto.randomUUID()
  saveChat("one", "city", id, [
    { role: "user", content: "调整道路", images: [{ label: "test", data: "secret" }] },
  ])
  expect(readChats("two", "city")).toHaveLength(0)
  expect(readChats("one", "region")).toHaveLength(0)
  expect(readChats("one", "city")[0].messages).toStrictEqual([{ role: "user", content: "调整道路" }])
  saveChat("one", "city", id, [
    {
      role: "tool",
      content: "道路",
      step: { name: "map_search_layers", title: "road", detail: "返回 1 个" },
    },
  ])
  expect(readChats("one", "city")).toHaveLength(1)
  expect(readChats("one", "city")[0].messages[0].step?.title).toBe("road")
  saveChat("two", "city", id, [])
  removeProfileChats("one")
  expect(readChats("one", "city")).toHaveLength(0)
  expect(readChats("two", "city")).toHaveLength(1)
  deleteChat("two", "city", id)
  expect(readChats("two", "city")).toHaveLength(0)
})
