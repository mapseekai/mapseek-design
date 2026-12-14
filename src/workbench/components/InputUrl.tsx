import { InputString } from "../ui/blocks/form-inputs/index"
import type { TFunction } from "i18next"
import { type CSSProperties, type FC, useCallback, useState } from "react"
import { Trans, useTranslation } from "react-i18next"
import { UrlValidationError, validateUrl } from "../lib/url"
import SmallError from "./SmallError"

function ErrorMessage({
  errorType,
  t,
}: {
  errorType: UrlValidationError | undefined
  t: TFunction
}) {
  if (!errorType) return null

  switch (errorType) {
    case UrlValidationError.EmptyHttpsProtocol:
      return (
        <SmallError>
          <Trans t={t}>
            Must provide protocol: <code>https://</code>
          </Trans>
        </SmallError>
      )
    case UrlValidationError.EmptyHttpOrHttpsProtocol:
      return (
        <SmallError>
          <Trans t={t}>
            Must provide protocol: <code>http://</code> or <code>https://</code>
          </Trans>
        </SmallError>
      )
    case UrlValidationError.MixedContent:
      return (
        <SmallError>
          <Trans t={t}>
            CORS policy won&apos;t allow fetching resources served over http from https, use a{" "}
            <code>https://</code> domain
          </Trans>
        </SmallError>
      )
    default:
      return null
  }
}

export type InputUrlProps = {
  "data-wd-key"?: string
  value: string
  style?: CSSProperties
  default?: string
  onChange(url: string | undefined): void
  onInput?(url: string): void
  multi?: boolean
  required?: boolean
  "aria-label"?: string
  type?: string
  className?: string
}

export type FieldUrlProps = InputUrlProps

const InputUrl: FC<InputUrlProps> = (props) => {
  const { t } = useTranslation()
  const { onInput, onChange, value: propsValue } = props
  const [draft, setDraft] = useState<{ baseValue: string; text: string } | null>(null)
  const currentValue = draft && draft.baseValue === propsValue ? draft.text : propsValue
  const error = validateUrl(currentValue)

  const handleInput = useCallback(
    (url: string | undefined) => {
      const resolvedUrl = url ?? ""
      setDraft({ baseValue: propsValue, text: resolvedUrl })
      onInput?.(resolvedUrl)
    },
    [onInput, propsValue],
  )

  const handleChange = useCallback(
    (url: string | undefined) => {
      const resolvedUrl = url ?? ""
      setDraft(null)
      onChange(resolvedUrl || undefined)
    },
    [onChange],
  )

  return (
    <div className="flex flex-col gap-1">
      <InputString
        {...props}
        onInput={handleInput}
        onChange={handleChange}
        aria-label={props["aria-label"]}
      />
      <ErrorMessage errorType={error} t={t} />
    </div>
  )
}

export default InputUrl
