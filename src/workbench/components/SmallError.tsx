import React from "react"
import { useTranslation } from "react-i18next"
import { Alert, AlertDescription } from "../ui/components/alert"

type SmallErrorProps = {
  children?: React.ReactNode
}

const SmallError: React.FC<SmallErrorProps> = ({ children }) => {
  const { t } = useTranslation()

  return (
    <Alert variant="destructive" className="mt-1">
      <AlertDescription>{t("Error:")} {children}</AlertDescription>
    </Alert>
  )
}

export default SmallError
