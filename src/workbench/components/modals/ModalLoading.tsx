import React from "react"
import "../../assets/mapseek-loading.css"
import { useTranslation } from "react-i18next"

import { Button } from "../../ui/components/button"
import Modal from "./Modal"

export type ModalLoadingProps = {
  isOpen: boolean
  onCancel(e?: React.MouseEvent | Event): void
  title: string
  message: React.ReactNode
}

const ModalLoading: React.FC<ModalLoadingProps> = ({ isOpen, onCancel, title, message }) => {
  const { t } = useTranslation()
  return (
    <Modal
      data-wd-key="modal:loading"
      isOpen={isOpen}
      className="sm:max-w-sm"
      hideClose
      underlayClickExits={false}
      title={title}
      onOpenToggle={() => onCancel()}
    >
      <div className="flex flex-col items-center gap-3 pb-1">
        {isOpen && <span data-mapseek-loading className="size-12" aria-hidden="true" />}
        <output className="w-full truncate text-center text-body-md text-muted-foreground">{message}</output>
        <Button type="button" variant="outline" onClick={(e) => onCancel(e)}>
          {t("Cancel")}
        </Button>
      </div>
    </Modal>
  )
}

export default ModalLoading
