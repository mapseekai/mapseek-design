// Promoted to the shared UI package as a domain-free block.
// See frontend/packages/ui/BLOCKS-EXTRACTION.md § form-inputs.
import { InputEnum as BaseInputEnum, type InputEnumProps } from "../ui/blocks/form-inputs/index"
import { useTranslation } from "react-i18next"

export type { InputEnumProps }

/** 注入本地化占位文案的 InputEnum。 */
export default function InputEnum(props: InputEnumProps) {
  const { t } = useTranslation()
  return <BaseInputEnum placeholder={t("Select option...")} {...props} />
}
