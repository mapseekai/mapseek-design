import React, { useMemo } from "react"
import { Trans, useTranslation } from "react-i18next"
import {
  StyleEditorModalKbd,
  StyleEditorModalSection,
} from "../../ui/blocks/style-editor-modal/index"

import Modal from "./Modal"

export type ModalShortcutsProps = {
  isOpen: boolean
  onOpenToggle(): void
}

const ModalShortcuts: React.FC<ModalShortcutsProps> = ({ isOpen, onOpenToggle }) => {
  const { t } = useTranslation()

  const help = useMemo(
    () => [
      { key: <StyleEditorModalKbd>Shift + D</StyleEditorModalKbd>, text: t("Toggle theme") },
      {
        key: <StyleEditorModalKbd>?</StyleEditorModalKbd>,
        text: t("Shortcuts menu"),
      },
      {
        key: <StyleEditorModalKbd>o</StyleEditorModalKbd>,
        text: t("Open modal"),
      },
      {
        key: <StyleEditorModalKbd>e</StyleEditorModalKbd>,
        text: t("Export modal"),
      },
      {
        key: <StyleEditorModalKbd>d</StyleEditorModalKbd>,
        text: t("Data Sources"),
      },
      {
        key: <StyleEditorModalKbd>i</StyleEditorModalKbd>,
        text: t("Toggle inspect"),
      },
      {
        key: <StyleEditorModalKbd>m</StyleEditorModalKbd>,
        text: t("Focus map"),
      },
      {
        key: <StyleEditorModalKbd>!</StyleEditorModalKbd>,
        text: t("Debug modal"),
      },
    ],
    [t],
  )

  const mapShortcuts = useMemo(
    () => [
      {
        key: <StyleEditorModalKbd>+</StyleEditorModalKbd>,
        text: t("Increase the zoom level by 1."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>+</StyleEditorModalKbd>
          </>
        ),
        text: t("Increase the zoom level by 2."),
      },
      {
        key: <StyleEditorModalKbd>-</StyleEditorModalKbd>,
        text: t("Decrease the zoom level by 1."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>-</StyleEditorModalKbd>
          </>
        ),
        text: t("Decrease the zoom level by 2."),
      },
      {
        key: <StyleEditorModalKbd>Up</StyleEditorModalKbd>,
        text: t("Pan up by 100 pixels."),
      },
      {
        key: <StyleEditorModalKbd>Down</StyleEditorModalKbd>,
        text: t("Pan down by 100 pixels."),
      },
      {
        key: <StyleEditorModalKbd>Left</StyleEditorModalKbd>,
        text: t("Pan left by 100 pixels."),
      },
      {
        key: <StyleEditorModalKbd>Right</StyleEditorModalKbd>,
        text: t("Pan right by 100 pixels."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>Right</StyleEditorModalKbd>
          </>
        ),
        text: t("Increase the rotation by 15 degrees."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>Left</StyleEditorModalKbd>
          </>
        ),
        text: t("Decrease the rotation by 15 degrees."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>Up</StyleEditorModalKbd>
          </>
        ),
        text: t("Increase the pitch by 10 degrees."),
      },
      {
        key: (
          <>
            <StyleEditorModalKbd>Shift</StyleEditorModalKbd> +{" "}
            <StyleEditorModalKbd>Down</StyleEditorModalKbd>
          </>
        ),
        text: t("Decrease the pitch by 10 degrees."),
      },
    ],
    [t],
  )

  return (
    <Modal
      data-wd-key="modal:shortcuts"
      isOpen={isOpen}
      onOpenToggle={onOpenToggle}
      title={t("Shortcuts")}
    >
      <StyleEditorModalSection className="gap-6">
        <div className="flex flex-col gap-4">
          <p className="text-body-md text-muted-foreground">
            <Trans t={t}>
              Press <StyleEditorModalKbd>ESC</StyleEditorModalKbd> to lose focus of any active
              elements, then press one of:
            </Trans>
          </p>
          <dl className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {help.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between border-b py-1 last:border-0 sm:border-0"
              >
                <dt>{item.key}</dt>
                <dd className="text-body-md">{item.text}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-col gap-4">
          <p className="border-b pb-1 text-body-md-strong">
            {t("If the Map is in focused you can use the following shortcuts")}
          </p>
          <ul className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {mapShortcuts.map((item, idx) => (
              <li key={idx} className="flex items-center gap-4">
                <span>{item.key}</span>
                <span className="text-body-md text-muted-foreground">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </StyleEditorModalSection>
    </Modal>
  )
}

export default ModalShortcuts
