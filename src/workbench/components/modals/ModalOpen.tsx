import React, { useState, useCallback, useLayoutEffect, useRef, type FormEvent } from "react"
import { IconFileUpload, IconLink, IconArrowRight } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { StyleEditorModalAlert } from "../../ui/blocks/style-editor-modal/index"
import StyleGallery from "./StyleGallery"
import ModalLoading from "./ModalLoading"
import Modal from "./Modal"
import { Button } from "../../ui/components/button"
import InputUrl from "../InputUrl"

import { parseImportedStyle } from "../../lib/style"
import type { StyleSpecificationWithId } from "../../lib/definitions"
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

  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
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
      setDragging(false)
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
    if (styleUrl.trim()) void onStyleSelect(styleUrl.trim())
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

  return (
    <>
      <Modal
        data-wd-key="modal:open"
        isOpen={isOpen}
        onOpenToggle={handleOpenToggle}
        title={t("Open Style")}
        layout="gallery"
      >
        {error && (
          <StyleEditorModalAlert onDismiss={clearError} dismissLabel={t("Dismiss")}>
            <span role="alert">{t("Failed to open style. {{message}}", { message: error })}</span>
          </StyleEditorModalAlert>
        )}
        <button
          type="button"
          data-wd-key="modal:open.file.button"
          className={`flex w-full cursor-pointer flex-wrap items-center gap-3 rounded-md border border-dashed p-4 text-start transition-colors hover:bg-primary/10 sm:p-5 ${dragging ? "border-primary bg-primary/15" : "border-primary/45 bg-primary/5"}`}
          onClick={() => typeof window.showOpenFilePicker === "function" ? onOpenFile() : fileInput.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setDragging(true)
          }}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setDragging(false)
            onFileChanged(event.dataTransfer.files)
          }}
        >
          <IconFileUpload stroke={1.6} className="size-10 rounded-md hidden bg-primary/10 p-2 text-primary sm:block" />
          <span className="flex min-w-32 flex-1 flex-col gap-1">
            <strong className="text-sm/relaxed font-semibold">{t("Local file")}</strong>
            <span className="text-xs text-muted-foreground">{t("Drop a JSON style file here")}</span>
          </span>
          <span className="rounded-md bg-primary px-4 py-2 text-body-md-medium/relaxed text-primary-foreground">{t("Choose file")}</span>
        </button>
        <input
          ref={fileInput}
          data-wd-key="modal:open.file.input"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            onFileChanged(e.target.files)
            e.target.value = ""
          }}
        />
        <form onSubmit={onSubmitUrl} className="mt-4 mb-5">
          <div className="flex items-start gap-2">
            <div className="relative min-w-0 flex-1 [&_input]:h-9 [&_input]:ps-9">
              <IconLink aria-hidden size={17} className="pointer-events-none absolute start-3 top-2.5 z-10 text-muted-foreground" />
              <InputUrl
                aria-label={t("Style URL")}
                data-wd-key="modal:open.url.input"
                type="text"
                default={t("Paste a style URL")}
                value={styleUrl}
                onInput={(v) => setStyleUrl(v ?? "")}
                onChange={(v) => setStyleUrl(v ?? "")}
              />
            </div>
            <Button
              data-wd-key="modal:open.url.button"
              type="submit"
              variant="outline"
              size="lg-wide"
              disabled={!styleUrl.trim()}
            >
              {t("Load")} <IconArrowRight size={16} />
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {t("The server must allow cross-origin requests")}{" "}
            <a href="https://enable-cors.org" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">CORS</a>
          </p>
        </form>
        {isOpen && (
          <StyleGallery
            onSample={sampleStyle ? () => openStyle(() => ({ body: structuredClone(sampleStyle) })) : undefined}
            onSelect={onStyleSelect}
          />
        )}
      </Modal>

      <ModalLoading
        isOpen={isOpen && activeRequestUrl !== null}
        title={t("Loading style")}
        onCancel={onCancelActiveRequest}
        message={activeRequestUrl?.split(/[?#]/, 1)[0]}
      />
    </>
  )
}

export default ModalOpen
