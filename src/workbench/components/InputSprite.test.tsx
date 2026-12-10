// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { downloadSpriteMetadata } from "../lib/metadata"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
import InputSprite from "./InputSprite"

vi.mock("../i18n", () => ({
  default: {
    t: (key: string) => key,
  },
}))
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      dir: () => "ltr",
    },
  }),
  Trans: ({ children }: any) => children,
  withTranslation: () => (C: any) => (props: any) => <C {...props} t={(key: string) => key} />,
}))
describe("spec-alignment", () => {
  afterEach(() => {
    cleanup()
    useEditorUiStore.setState(useEditorUiStore.getInitialState(), true)
  })
  it("loads sprite atlas previews and selects the namespaced icon", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) =>
      String(url).includes(".json")
        ? new Response(
            JSON.stringify({
              pin: {
                x: 4,
                y: 8,
                width: 16,
                height: 24,
              },
            }),
          )
        : ({
            ok: true,
            blob: async () =>
              new Blob(["image"], {
                type: "image/png",
              }),
          } as Response),
    )
    try {
      const names = await downloadSpriteMetadata(
        [
          {
            id: "poi",
            url: "https://example.test/sprite?key=x",
          },
        ],
        (spritePreviews) =>
          useEditorUiStore.setState({
            spritePreviews,
          }),
      )
      expect(fetch.mock.calls[1][0]).toBe("https://example.test/sprite.png?key=x")
      expect(useEditorUiStore.getState().spritePreviews["poi:pin"]).toMatchObject({
        x: 4,
        y: 8,
        width: 16,
        height: 24,
      })
      const onChange = vi.fn()
      render(<InputSprite names={names} onChange={onChange} />)
      fireEvent.click(
        screen.getByRole("button", {
          name: "Choose sprite icon",
        }),
      )
      const option = await screen.findByRole("button", {
        name: "poi:pin",
      })
      expect(option.querySelector("svg")?.getAttribute("viewBox")).toBe("4 8 16 24")
      expect(option.querySelector("image")?.getAttribute("href")).toMatch(
        /^data:image\/png;base64,/,
      )
      fireEvent.click(option)
      expect(onChange).toHaveBeenCalledWith("poi:pin")
    } finally {
      fetch.mockRestore()
    }
  })
})
