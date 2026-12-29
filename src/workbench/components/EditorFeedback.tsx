import { BufferRecovery } from "./WorkbenchBuffers"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { Textarea } from "../ui/components/textarea"
import { StyleEditorModalAlert } from "../ui/blocks/style-editor-modal/index"
import { useEditorUiApi, useEditorUiStore } from "../lib/store/editor-ui-store"

export default function EditorFeedback({
  onRetry,
  saveFailed,
}: {
  onRetry(): Promise<void>
  saveFailed: boolean
}) {
  const { t } = useTranslation()
  const uiStore = useEditorUiApi()
  const recoveryText = useEditorUiStore((state) => state.recoveryText)
  const infos = useEditorUiStore((state) => state.infos)
  const errors = useEditorUiStore((state) => state.errors)
  const draftErrors = useEditorUiStore((state) => state.draftErrors)
  const loadFailed = useEditorUiStore((state) => state.loadFailed)
  const messages = [
    ...new Set([...infos, ...errors.map((e) => e.message), ...Object.values(draftErrors).flat()]),
  ]
  const [dismissed, setDismissed] = useState("")
  const signature = JSON.stringify(messages)
  if (!messages.length || signature === dismissed) return null
  const details = messages[0].length > 180 ? messages : messages.slice(1)
  return (
    <aside
      className="max-h-35vh w-feedback-toast absolute left-20 top-16 z-40 overflow-auto rounded-lg bg-card shadow-(--elevation-popup)"
      aria-live="polite"
    >
      <StyleEditorModalAlert className="mb-0" dismissLabel={t("Dismiss")} onDismiss={() => setDismissed(signature)}>
        <div className="flex flex-col gap-2">
          <p className="line-clamp-3 break-words">{messages[0]}</p>
          {details.length > 0 && (
            <details>
              <summary className="cursor-pointer text-body-sm">{t("Error details")}</summary>
              <div className="mt-2 flex flex-col gap-1 break-words text-body-sm">
                {details.map((message, index) => (
                  <p key={index}>{message}</p>
                ))}
              </div>
            </details>
          )}
          <BufferRecovery />
          {recoveryText !== undefined && (
            <details>
              <summary className="cursor-pointer text-body-sm">{t("Recover original draft")}</summary>
              <Textarea
                className="mt-1 max-h-48 w-full"
                font="mono"
                density="compact"
                readOnly
                aria-label={t("Original draft")}
                value={recoveryText}
                onFocus={event => event.currentTarget.select()}
              />
            </details>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(messages.join("\n"))
                } catch {
                  uiStore
                    .getState()
                    .setInfos([t("Clipboard unavailable. Select and copy the error text.")])
                }
              }}
            >
              {t("Copy error")}
            </Button>
            {loadFailed ? (
              <Button size="sm" onClick={() => window.location.reload()}>
                {t("Reload")}
              </Button>
            ) : (
              saveFailed &&
              infos.length > 0 && (
                <Button size="sm" onClick={() => void onRetry()}>
                  {t("Retry save")}
                </Button>
              )
            )}
          </div>
        </div>
      </StyleEditorModalAlert>
    </aside>
  )
}
