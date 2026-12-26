import type { StyleSpecification } from "maplibre-gl"
import type { ConfirmOptions } from "../../ui/components/confirm-dialog"
import i18n from "../../i18n"
import { type StyleStorage, type OnStyleChangedCallback, type StyleSpecificationWithId } from "../definitions"
import style, { parseImportedStyle } from "../style"
import { loadStyleUrl, takeSearchParam } from "../url"
import { prepareImport, StyleStore } from "./stylestore"
import { type EditorUiStore, useEditorUiStore } from "./editor-ui-store"

export async function createStyleStore(
  onStyleChanged: OnStyleChangedCallback,
  confirm: (options: ConfirmOptions) => Promise<boolean>,
  initialStyle?: StyleSpecification,
  { embedded = false, uiStore = useEditorUiStore }: { embedded?: boolean; uiStore?: EditorUiStore } = {},
): Promise<StyleStorage> {
  const styleUrl = embedded ? null : takeSearchParam("style")
  const useStyleUrl =
    styleUrl &&
    (await confirm({
      title: i18n.t("Load style from {{url}} and discard current changes?", { url: styleUrl }),
      confirmText: i18n.t("Confirm"),
      cancelText: i18n.t("Cancel"),
    }))
  const ui = uiStore.getState()
  uiStore.setState({ sourceNames: {}, recoveryText: undefined, loadFailed: false })
  const local = new StyleStore(initialStyle, (raw) => {
    uiStore.setState({ recoveryText: raw })
    ui.setInfos([i18n.t("Could not restore the latest draft. Opened a recovery copy.")])
  })
  let document: StyleSpecificationWithId | undefined
  if (useStyleUrl && styleUrl) {
    try {
      document = prepareImport(await loadStyleUrl(styleUrl))
    } catch (error) {
      ui.setInfos([i18n.t("Failed to open style. {{message}}", { message: String(error) })])
    }
  }
  if (!document) {
    try {
      document = await local.getLatestStyle()
    } catch (error) {
      ui.setInfos([i18n.t("Failed to open style. {{message}}", { message: String(error) })])
      document = parseImportedStyle({ ...style.emptyStyle, id: style.generateId() })
    }
  }
  onStyleChanged(document, { initialLoad: true, save: false })
  return local
}

export type { StyleStorage }
