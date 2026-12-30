import { IconFileText, IconX } from "@tabler/icons-react"
import { useLayoutEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { PromptInputButton } from "../ui/ai-elements/prompt-input"
import { Button } from "../ui/components/button"

type Reference = { name: string; text: string }

type Props = {
  files: Reference[]
  onChange(files: Reference[]): void
  disabled: boolean
  onError(message: string): void
  onReadingChange(reading: boolean): void
}

async function readReference(file: File): Promise<Reference> {
  const text = await file.text()
  // File.text replaces malformed UTF-8. Reject binary controls as well.
  if (/[\p{Cc}\uFFFD]/u.test(text.replaceAll(/[\t\n\r]/g, ""))) {
    throw new TypeError("Invalid text attachment")
  }
  return { name: file.name, text }
}

export default function CartographyReferences({ files, onChange, disabled, onError, onReadingChange }: Props) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const pending = useRef<(() => void) | null>(null)
  const locked = disabled || reading

  useLayoutEffect(() => () => {
    pending.current?.()
  }, [files, disabled])

  async function attach(selected: File[]) {
    if (disabled || pending.current || !selected.length) return
    if (
      files.length + selected.length > 3 ||
      selected.some(file =>
        !/\.(txt|md|json|csv)$/i.test(file.name) ||
        file.size > 32768 ||
        /^(image\/|audio\/|video\/|application\/(octet-stream|pdf|zip)$)/i.test(file.type),
      )
    ) {
      onError(t("AI_FILE_LIMIT: Up to 3 text attachments allowed, max 32 KB each"))
      return
    }

    const finish = () => {
      pending.current = null
      setReading(false)
      onReadingChange(false)
    }
    pending.current = finish
    setReading(true)
    onReadingChange(true)
    onError("")
    try {
      const added = await Promise.all(selected.map(readReference))
      if (pending.current === finish) onChange([...files, ...added])
    } catch {
      if (pending.current === finish) onError(t("Unable to read text attachment"))
    } finally {
      if (pending.current === finish) finish()
    }
  }

  return (
    <>
      <input
        hidden
        ref={input}
        type="file"
        multiple
        disabled={locked}
        accept=".txt,.md,.json,.csv"
        onChange={event => {
          const selected = Array.from(event.target.files ?? [])
          event.target.value = ""
          void attach(selected)
        }}
      />
      <PromptInputButton
        title={t("Add text reference (TXT, MD, JSON, CSV)")}
        aria-label={t("Add text reference")}
        disabled={locked}
        onClick={() => input.current?.click()}
      >
        <IconFileText />
      </PromptInputButton>
      {files.map((file, index) => (
        <Button
          key={index}
          type="button"
          variant="ghost"
          size="sm"
          className="min-w-0 max-w-full"
          aria-label={t("Remove attachment {{name}}", { name: file.name })}
          disabled={locked}
          onClick={() => onChange(files.filter((_, i) => i !== index))}
        >
          <span className="truncate">{file.name}</span>
          <IconX />
        </Button>
      ))}
    </>
  )
}
