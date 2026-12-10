import { InputString } from "../ui/blocks/form-inputs/index"
import React from "react"
import { useTranslation } from "react-i18next"
import Block from "./Block"

type FieldCommentProps = {
  value?: string
  onChange(value: string | undefined): void
  error?: { message: string }
}

const FieldComment: React.FC<FieldCommentProps> = ({ value, onChange, error }) => {
  const { t } = useTranslation()
  const fieldSpec = {
    doc: t("Comments for the current layer. This is non-standard and not in the spec."),
  }

  return (
    <Block label={t("Comments")} fieldSpec={fieldSpec} data-wd-key="layer-comment" error={error}>
      <InputString
        multi={true}
        value={value}
        onChange={onChange}
        default={t("Comment...")}
        data-wd-key="layer-comment.input"
      />
    </Block>
  )
}

export default FieldComment
