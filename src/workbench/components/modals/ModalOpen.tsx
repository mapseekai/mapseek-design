import React, { useState, useCallback, type FormEvent } from "react"
import { IconUpload, IconCirclePlus } from "@tabler/icons-react"
import { Trans, useTranslation } from "react-i18next"
import {
  StyleEditorModalAlert,
  StyleEditorModalSection,
  StyleEditorModalTile,
} from "../../ui/blocks/style-editor-modal/index"

import ModalLoading from "./ModalLoading"
import Modal from "./Modal"
import InputButton from "../InputButton"
import InputUrl from "../InputUrl"

import style from "../../lib/style"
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
      action={<IconCirclePlus stroke={1.75} className="h-5 w-5" />}
    />
  )
}

import type { StyleSpecification } from "maplibre-gl"

export type ModalOpenProps = {
  sampleStyle?: StyleSpecification
  isOpen: boolean
  onOpenToggle(): void
  onStyleOpen(mapStyle: any, fileHandle?: FileSystemFileHandle): void
  fileHandle: FileSystemFileHandle | null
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
  const [activeRequest, setActiveRequest] = useState<any>(null)
  const [activeRequestUrl, setActiveRequestUrl] = useState<string | null>(null)

  const clearError = useCallback(() => setError(null), [])

  const onCancelActiveRequest = useCallback(
    (e: React.MouseEvent | Event) => {
      if (e) e.stopPropagation()

      if (activeRequest) {
        activeRequest.abort()
        setActiveRequest(null)
        setActiveRequestUrl(null)
      }
    },
    [activeRequest],
  )

  const onStyleSelect = useCallback(
    (url: string) => {
      clearError()

      let canceled = false
      setActiveRequest({
        abort: () => {
          canceled = true
        },
      })
      setActiveRequestUrl(url)

      fetch(url, {
        mode: "cors",
        credentials: "same-origin",
      })
        .then((response) => response.json())
        .then((body) => {
          if (canceled) return

          setActiveRequest(null)
          setActiveRequestUrl(null)

          const mapStyle = style.ensureStyleValidity(body)
          onStyleOpen(mapStyle)
          onOpenToggle()
        })
        .catch((err) => {
          if (canceled) return

          setError(`Failed to load: '${url}'`)
          setActiveRequest(null)
          setActiveRequestUrl(null)
          console.error(err)
          console.warn("Could not open the style URL", url)
        })
    },
    [onStyleOpen, onOpenToggle, clearError],
  )

  const onSubmitUrl = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    onStyleSelect(styleUrl)
  }

  const onOpenFile = async () => {
    clearError()

    const pickerOpts: OpenFilePickerOptions = {
      types: [
        {
          description: "json",
          accept: { "application/json": [".json"] },
        },
      ],
      multiple: false,
    }

    try {
      const [fileHandle] = (await window.showOpenFilePicker(
        pickerOpts,
      )) as Array<FileSystemFileHandle>
      const file = await fileHandle.getFile()
      const content = await file.text()

      let mapStyle
      try {
        mapStyle = JSON.parse(content)
      } catch (err) {
        setError((err as Error).toString())
        return
      }
      mapStyle = style.ensureStyleValidity(mapStyle)

      onStyleOpen(mapStyle, fileHandle)
      onOpenToggle()
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError((err as Error).toString())
      }
    }
  }

  const onFileChanged = (files: FileList | null) => {
    if (!files || files.length === 0) return
    const file = files[0]
    const reader = new FileReader()
    clearError()

    reader.readAsText(file, "UTF-8")
    reader.onload = (e) => {
      let mapStyle
      try {
        mapStyle = JSON.parse(e.target?.result as string)
      } catch (err) {
        setError((err as Error).toString())
        return
      }
      mapStyle = style.ensureStyleValidity(mapStyle)
      onStyleOpen(mapStyle)
      onOpenToggle()
    }
    reader.onerror = (e) => console.error("File read error", e.target)
  }

  const handleOpenToggle = useCallback(() => {
    setStyleUrl("")
    clearError()
    onOpenToggle()
  }, [onOpenToggle, clearError])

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
        {error && <StyleEditorModalAlert onDismiss={clearError}>{error}</StyleEditorModalAlert>}
        {sampleStyle && (
          <StyleEditorModalSection title={t("Built-in sample")}>
            <InputButton
              onClick={() => {
                onStyleOpen(structuredClone(sampleStyle))
                onOpenToggle()
              }}
            >
              {t("Open sample")}
            </InputButton>
          </StyleEditorModalSection>
        )}
        <StyleEditorModalSection
          title={t("Open local Style")}
          description={t("Open a local JSON style from your computer.")}
        >
          <div>
            {typeof window.showOpenFilePicker === "function" ? (
              <InputButton
                data-wd-key="modal:open.file.button"
                className="flex h-10 w-full items-center justify-center sm:w-auto"
                onClick={onOpenFile}
              >
                <IconUpload stroke={1.75} className="mr-2" /> {t("Open Style")}
              </InputButton>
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
                  onChange={(e) => onFileChanged(e.target.files)}
                />
              </label>
            )}
          </div>
        </StyleEditorModalSection>

        <StyleEditorModalSection title={t("Load from URL")}>
          <form onSubmit={onSubmitUrl} className="space-y-4">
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
              onInput={(v: any) => setStyleUrl(v)}
              onChange={(v: any) => setStyleUrl(v)}
            />
            <div>
              <InputButton
                data-wd-key="modal:open.url.button"
                type="submit"
                className="w-full sm:w-auto"
                disabled={styleUrl.length < 1}
              >
                {t("Load from URL")}
              </InputButton>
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
        isOpen={!!activeRequest}
        title={t("Loading style")}
        onCancel={(e: any) => onCancelActiveRequest(e)}
        message={t("Loading: {{requestUrl}}", { requestUrl: activeRequestUrl })}
      />
    </>
  )
}

export default ModalOpen
