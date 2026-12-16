import React, { useState, useCallback, useLayoutEffect, useRef, type FormEvent } from "react"
import { IconUpload, IconCirclePlus } from "@tabler/icons-react"
import { Trans, useTranslation } from "react-i18next"
import {
  StyleEditorModalAlert,
  StyleEditorModalSection,
  StyleEditorModalTile,
} from "../../ui/blocks/style-editor-modal/index"

import ModalLoading from "./ModalLoading"
import Modal from "./Modal"
import { Button } from "../../ui/components/button"
import InputUrl from "../InputUrl"

import { parseImportedStyle } from "../../lib/style"
import type { StyleSpecificationWithId } from "../../lib/definitions"
import publicStyles from "../../config/styles.json"

type PublicStyleProps = {
  url: string
  thumbnailUrl: string
  title: string
  onSelect(url: string): void
}

const PublicStyle: React.FC<PublicStyleProps> = ({ url, thumbnailUrl, title, onSelect }) => {
  return (
    <StyleEditorModalTile
      title={title}
      imageUrl={thumbnailUrl}
      onClick={() => onSelect(url)}
      action={<IconCirclePlus stroke={1.75} className="size-5" />}
    />
  )
}

import type { StyleSpecification } from "maplibre-gl"

export type ModalOpenProps = {
  sampleStyle?: StyleSpecification
  isOpen: boolean
  onOpenToggle(): void
  onStyleOpen(mapStyle: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle): void
  fileHandle: FileSystemFileHandle | null
}

type StyleImport = {
  body: unknown
  fileHandle?: FileSystemFileHandle
}

function readFile(file: File, signal: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => reader.abort()

    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.onabort = () => reject(signal.reason)
    reader.onloadend = () => signal.removeEventListener("abort", abort)
    signal.addEventListener("abort", abort, { once: true })
    reader.readAsText(file, "UTF-8")
  })
}

const ModalOpen: React.FC<ModalOpenProps> = ({
  isOpen,
  onOpenToggle,
  onStyleOpen,
  sampleStyle,
}) => {
  const { t } = useTranslation()
  const [styleUrl, setStyleUrl] = useState("")
  const [error, setError] = useState<string | null>(null)
  const activeImportRef = useRef<AbortController | null>(null)
  const [activeRequestUrl, setActiveRequestUrl] = useState<string | null>(null)

  const clearError = () => setError(null)

  const cancelImport = useCallback(() => {
    const active = activeImportRef.current
    activeImportRef.current = null
    active?.abort()
  }, [])

  const [wasOpen, setWasOpen] = useState(isOpen)
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen)
    if (!isOpen) {
      setStyleUrl("")
      setActiveRequestUrl(null)
      setError(null)
    }
  }
  useLayoutEffect(() => cancelImport, [isOpen, cancelImport])

  const openStyle = async (
    read: (signal: AbortSignal) => StyleImport | Promise<StyleImport>,
    requestUrl: string | null = null,
  ) => {
    cancelImport()
    const controller = new AbortController()
    activeImportRef.current = controller
    setActiveRequestUrl(requestUrl)
    clearError()

    try {
      const { body, fileHandle } = await read(controller.signal)
      if (activeImportRef.current !== controller) return
      const mapStyle = parseImportedStyle(body)
      onStyleOpen(mapStyle, fileHandle)
      setStyleUrl("")
      onOpenToggle()
    } catch (err) {
      if (activeImportRef.current !== controller) return
      if (err instanceof Error && err.name === "AbortError") return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (activeImportRef.current === controller) {
        activeImportRef.current = null
        setActiveRequestUrl(null)
      }
    }
  }

  const onCancelActiveRequest = (event?: React.MouseEvent | Event) => {
    event?.stopPropagation()
    cancelImport()
    setActiveRequestUrl(null)
  }

  const onStyleSelect = (url: string) =>
    openStyle(async (signal) => {
      const response = await fetch(url, { mode: "cors", credentials: "same-origin", signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return { body: await response.json() }
    }, url)

  const onSubmitUrl = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void onStyleSelect(styleUrl)
  }

  const onOpenFile = () =>
    openStyle(async (signal) => {
      const [fileHandle] = await window.showOpenFilePicker({
        types: [{ description: "json", accept: { "application/json": [".json"] } }],
        multiple: false,
      })
      signal.throwIfAborted()
      const file = await fileHandle.getFile()
      signal.throwIfAborted()
      const text = await file.text()
      signal.throwIfAborted()
      return { body: JSON.parse(text), fileHandle }
    })

  const onFileChanged = (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    void openStyle(async (signal) => {
      const text = await readFile(file, signal)
      signal.throwIfAborted()
      return { body: JSON.parse(text) }
    })
  }

  const handleOpenToggle = () => {
    onCancelActiveRequest()
    setStyleUrl("")
    clearError()
    onOpenToggle()
  }

  const styleOptions = publicStyles.map((s) => (
    <PublicStyle
      key={s.id}
      url={s.url}
      title={s.title}
      thumbnailUrl={s.thumbnail}
      onSelect={onStyleSelect}
    />
  ))

  return (
    <>
      <Modal
        data-wd-key="modal:open"
        isOpen={isOpen}
        onOpenToggle={handleOpenToggle}
        title={t("Open Style")}
      >
        {error && (
          <StyleEditorModalAlert onDismiss={clearError} dismissLabel={t("Dismiss")}>
            <span role="alert">{t("Failed to open style. {{message}}", { message: error })}</span>
          </StyleEditorModalAlert>
        )}
        {sampleStyle && (
          <StyleEditorModalSection title={t("Built-in sample")}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openStyle(() => ({ body: structuredClone(sampleStyle) }))}
            >
              {t("Open sample")}
            </Button>
          </StyleEditorModalSection>
        )}
        <StyleEditorModalSection
          title={t("Open local Style")}
          description={t("Open a local JSON style from your computer.")}
        >
          <div>
            {typeof window.showOpenFilePicker === "function" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-wd-key="modal:open.file.button"
                className="flex h-10 w-full items-center justify-center sm:w-auto"
                onClick={onOpenFile}
              >
                <IconUpload data-icon="inline-start" stroke={1.75} /> {t("Open Style")}
              </Button>
            ) : (
              <label>
                <div
                  className="inline-flex h-8 cursor-pointer items-center border border-border bg-background px-2.5 text-body-sm-medium transition-colors hover:bg-accent/50"
                  aria-label={t("Open Style")}
                >
                  <IconUpload stroke={1.75} className="mr-2" /> {t("Open Style")}
                </div>
                <input
                  data-wd-key="modal:open.file.input"
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    onFileChanged(e.target.files)
                    e.target.value = ""
                  }}
                />
              </label>
            )}
          </div>
        </StyleEditorModalSection>

        <StyleEditorModalSection title={t("Load from URL")}>
          <form onSubmit={onSubmitUrl} className="flex flex-col gap-4">
            <p className="text-body-md text-muted-foreground">
              <Trans t={t}>
                Load from a URL. Note that the URL must have{" "}
                <a
                  href="https://enable-cors.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  CORS enabled
                </a>
                .
              </Trans>
            </p>
            <InputUrl
              aria-label={t("Style URL")}
              data-wd-key="modal:open.url.input"
              type="text"
              className="w-full"
              default={t("Enter URL...")}
              value={styleUrl}
              onInput={(v) => setStyleUrl(v ?? "")}
              onChange={(v) => setStyleUrl(v ?? "")}
            />
            <div>
              <Button
                data-wd-key="modal:open.url.button"
                type="submit"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={styleUrl.length < 1}
              >
                {t("Load from URL")}
              </Button>
            </div>
          </form>
        </StyleEditorModalSection>

        <StyleEditorModalSection
          title={t("Gallery Styles")}
          description={t("Open one of the publicly available styles to start from.")}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{styleOptions}</div>
        </StyleEditorModalSection>
      </Modal>

      <ModalLoading
        isOpen={isOpen && activeRequestUrl !== null}
        title={t("Loading style")}
        onCancel={onCancelActiveRequest}
        message={t("Loading: {{requestUrl}}", { requestUrl: activeRequestUrl })}
      />
    </>
  )
}

export default ModalOpen
