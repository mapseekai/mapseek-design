import { useTranslation } from "react-i18next"
import "../assets/mapseek-loading.css"

export function MapToolLoading() {
  const { t } = useTranslation()
  return (
    <output aria-label={t("Loading map tools")} className="grid min-h-24 flex-1 place-items-center">
      <span data-mapseek-loading className="size-10" aria-hidden="true" />
    </output>
  )
}
