// Promoted to the shared UI package as a domain-free block.
// See frontend/packages/ui/BLOCKS-EXTRACTION.md § form-inputs.
import {
  InputSelect as BaseInputSelect,
  type InputSelectProps,
} from "../ui/blocks/form-inputs/index"
import { useTranslation } from "react-i18next"

export type { InputSelectProps }

/** 注入本地化占位文案的 InputSelect。 */
export default function InputSelect(props: InputSelectProps) {
  const { t } = useTranslation()
  return <BaseInputSelect size="sm" placeholder={t("Select option...")} {...props} />
}
