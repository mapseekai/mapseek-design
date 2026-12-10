import React from "react"
import { IconTrash } from "@tabler/icons-react"
import { useTranslation } from "react-i18next"
import { StyleFunctionIconButton } from "../ui/blocks/style-function-editor/index"

type DeleteStopButtonProps = {
  disabled?: boolean
  onClick?(...args: unknown[]): unknown
}

const DeleteStopButton: React.FC<DeleteStopButtonProps> = (props) => {
  const { t } = useTranslation()
  return (
    <StyleFunctionIconButton
      onClick={props.onClick}
      disabled={props.disabled}
      variant="destructive"
      title={t("Remove zoom level from stop")}
      aria-label={t("Remove zoom level from stop")}
    >
      <IconTrash stroke={1.75} />
    </StyleFunctionIconButton>
  )
}

export default DeleteStopButton
