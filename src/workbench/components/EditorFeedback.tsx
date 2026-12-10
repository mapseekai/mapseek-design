import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { StyleEditorModalAlert } from "../ui/blocks/style-editor-modal/index"
import { useEditorUiStore } from "../lib/store/editor-ui-store"

export default function EditorFeedback({
  onRetry,
  saveFailed,
}: {
  onRetry(): Promise<void>
  saveFailed: boolean
}) {
  const { t } = useTranslation()
  const { infos, errors, draftErrors, loadFailed, setInfos } = useEditorUiStore()
  const messages = [
    ...new Set([...infos, ...errors.map((e) => e.message), ...Object.values(draftErrors).flat()]),
  ]
  const [dismissed, setDismissed] = useState("")
  const signature = JSON.stringify(messages)
  if (!messages.length || signature === dismissed) return null
  const details = messages[0].length > 180 ? messages : messages.slice(1)
  return (
    <aside
      className="fixed left-20 top-16 z-40 max-h-[35vh] w-[min(28rem,calc(100vw-6rem))] overflow-auto bg-card"
      aria-live="polite"
    >
      <StyleEditorModalAlert dismissLabel={t("Dismiss")} onDismiss={() => setDismissed(signature)}>
        <div className="flex flex-col gap-2">
          <p className="line-clamp-3 break-words">{messages[0]}</p>
          {details.length > 0 && (
            <details>
              <summary className="cursor-pointer text-body-sm">{t("Error details")}</summary>
              <div className="mt-2 space-y-1 break-words text-body-sm">
                {details.map((message, index) => (
                  <p key={index}>{message}</p>
                ))}
              </div>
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
                  setInfos([t("Clipboard unavailable. Select and copy the error text.")])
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
