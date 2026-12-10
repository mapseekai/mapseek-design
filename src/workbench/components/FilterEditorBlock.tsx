import type * as ReactTypes from "react"
import React, { type PropsWithChildren } from "react"
import { IconTrash } from "@tabler/icons-react"
import { type WithTranslation, withTranslation } from "react-i18next"
import { Button } from "../ui/components/button"
import { StyleFilterEditorRow } from "../ui/blocks/style-filter-editor/index"

type FilterEditorBlockInternalProps = PropsWithChildren & {
  onDelete(...args: unknown[]): unknown
} & WithTranslation

class FilterEditorBlockInternal extends React.Component<FilterEditorBlockInternalProps> {
  render() {
    const t = this.props.t
    return (
      <StyleFilterEditorRow
        action={
          <Button
            type="button"
            variant="destructive"
            size="icon-xs"
            onClick={this.props.onDelete}
            title={t("Delete filter block")}
          >
            <IconTrash stroke={1.75} />
          </Button>
        }
      >
        {this.props.children}
      </StyleFilterEditorRow>
    )
  }
}

const FilterEditorBlock: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof FilterEditorBlockInternal>, keyof WithTranslation>> = withTranslation()(FilterEditorBlockInternal)
export default FilterEditorBlock
