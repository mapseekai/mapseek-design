import type { StyleSpecification } from "maplibre-gl"
import type { ConfirmOptions } from "../../ui/components/confirm-dialog"
import i18n from "../../i18n"
import { type StyleStorage, type OnStyleChangedCallback } from "../definitions"
import { loadStyleUrl, takeSearchParam } from "../url"
import { ApiStyleStore } from "./apistore"
import { StyleStore } from "./stylestore"
import { useEditorUiStore } from "./editor-ui-store"

export async function createStyleStore(
  onStyleChanged: OnStyleChangedCallback,
  confirm: (options: ConfirmOptions) => Promise<boolean>,
  initialStyle?: StyleSpecification,
): Promise<StyleStorage> {
  const styleUrl = takeSearchParam("style")
  const useStyleUrl =
    styleUrl &&
    (await confirm({
      title: i18n.t("Load style from {{url}} and discard current changes?", { url: styleUrl }),
      confirmText: i18n.t("Confirm"),
      cancelText: i18n.t("Cancel"),
    }))
  let styleStore: StyleStorage
  if (import.meta.env.MODE === "desktop" && !useStyleUrl) {
    const apiStyleStore = new ApiStyleStore({
      onLocalStyleChange: (mapStyle) => onStyleChanged(mapStyle, { save: false }),
    })
    try {
      await apiStyleStore.init()
      styleStore = apiStyleStore
    } catch {
      styleStore = new StyleStore(initialStyle)
    }
  } else {
    styleStore = new StyleStore(initialStyle)
  }
  useEditorUiStore.setState({ sourceNames: {} })
  const styleToLoad =
    useStyleUrl && styleUrl ? await loadStyleUrl(styleUrl) : await styleStore.getLatestStyle()
  onStyleChanged(styleToLoad, { initialLoad: true, save: false })
  return styleStore
}

export type { StyleStorage }
