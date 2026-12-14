import React from "react"
import { useTranslation } from "react-i18next"

import {
  StyleEditorModalActions,
  StyleEditorModalSection,
} from "../../ui/blocks/style-editor-modal/index"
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
      hideClose
      underlayClickExits={false}
      title={title}
      onOpenToggle={() => onCancel()}
    >
      <StyleEditorModalSection>
        <p className="text-body-md text-foreground/80">{message}</p>
        <StyleEditorModalActions>
          <Button type="button" variant="outline" onClick={(e) => onCancel(e)}>
            {t("Cancel")}
          </Button>
        </StyleEditorModalActions>
      </StyleEditorModalSection>
    </Modal>
  )
}

export default ModalLoading
