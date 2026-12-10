import type * as ReactTypes from "react"
import React from "react"
import { IconMathFunction, IconPlaylistAdd } from "@tabler/icons-react"
import { isEqual } from "lodash"
import { type ExpressionSpecification, type LegacyFilterSpecification } from "maplibre-gl"
import { migrate, convertFilter } from "@maplibre/maplibre-gl-style-spec"
import { maplibreStyleSpec as latest } from "../../index"

import { combiningFilterOps } from "../lib/filterops"
import InputSelect from "./InputSelect"
import Block from "./Block"
import SingleFilterEditor from "./SingleFilterEditor"
import FilterEditorBlock from "./FilterEditorBlock"
import { Button } from "../ui/components/button"
import {
  StyleFilterEditorActions,
  StyleFilterEditorInfo,
  StyleFilterEditorInlineError,
  StyleFilterEditorUnsupported,
} from "../ui/blocks/style-filter-editor/index"
import Doc from "./Doc"
import ExpressionProperty from "./_ExpressionProperty"
import { type WithTranslation, withTranslation } from "react-i18next"
import type { MappedLayerErrors, StyleSpecificationWithId } from "../lib/definitions"

function combiningFilter(
  props: FilterEditorInternalProps,
): LegacyFilterSpecification | ExpressionSpecification {
  const filter = props.filter || ["all"]

  if (!Array.isArray(filter)) {
    return filter
  }

  let combiningOp = filter[0]
  let filters = filter.slice(1)

  if (combiningFilterOps.indexOf(combiningOp) < 0) {
    combiningOp = "all"
    filters = [filter.slice(0)]
  }

  return [combiningOp, ...filters] as LegacyFilterSpecification | ExpressionSpecification
}

function migrateFilter(filter: LegacyFilterSpecification | ExpressionSpecification) {
  // This "any" can be removed in latest version of maplibre where maplibre re-exported types from style-spec
  return (migrate(createStyleFromFilter(filter) as any).layers[0] as any).filter
}

function createStyleFromFilter(
  filter: LegacyFilterSpecification | ExpressionSpecification,
): StyleSpecificationWithId {
  return {
    id: "tmp",
    version: 8,
    name: "Empty Style",
    metadata: { "maputnik:renderer": "mlgljs" },
    sources: {
      tmp: {
        type: "geojson",
        data: "",
      },
    },
    sprite: "",
    glyphs: "https://orangemug.github.io/font-glyphs/glyphs/{fontstack}/{range}.pbf",
    layers: [
      {
        id: "tmp",
        type: "fill",
        source: "tmp",
        filter: filter,
      },
    ],
  }
}

const FILTER_OPS = ["all", "any", "none"]

// If we convert a filter that is an expression to an expression it'll remain the same in value
function checkIfSimpleFilter(filter: LegacyFilterSpecification | ExpressionSpecification) {
  if (filter.length === 1 && FILTER_OPS.includes(filter[0])) {
    return true
  }
  const expression = convertFilter(filter)
  return !isEqual(expression, filter)
}

function hasCombiningFilter(filter: LegacyFilterSpecification | ExpressionSpecification) {
  return combiningFilterOps.indexOf(filter[0]) >= 0
}

function hasNestedCombiningFilter(filter: LegacyFilterSpecification | ExpressionSpecification) {
  if (hasCombiningFilter(filter)) {
    return (
      filter
        .slice(1)
        .map((f) => hasCombiningFilter(f as any))
        .filter((f) => f == true).length > 0
    )
  }
  return false
}

type FilterEditorInternalProps = {
  /** Properties of the vector layer and the available fields */
  properties?: { [key: string]: any }
  filter?: any[]
  errors?: MappedLayerErrors
  onChange(value: LegacyFilterSpecification | ExpressionSpecification): void
} & WithTranslation

type FilterEditorState = {
  showDoc: boolean
  displaySimpleFilter: boolean
  valueIsSimpleFilter?: boolean
}

class FilterEditorInternal extends React.Component<FilterEditorInternalProps, FilterEditorState> {
  static defaultProps = {
    filter: ["all"],
  }

  private combiningOptionsCache?: [string, string][]
  private combiningOptionsT?: FilterEditorInternalProps["t"]

  constructor(props: FilterEditorInternalProps) {
    super(props)
    this.state = {
      showDoc: false,
      displaySimpleFilter: checkIfSimpleFilter(combiningFilter(props)),
    }
  }

  private getCombiningOptions(t: FilterEditorInternalProps["t"]) {
    if (this.combiningOptionsT !== t) {
      this.combiningOptionsT = t
      this.combiningOptionsCache = [
        ["all", t("every filter matches")],
        ["none", t("no filter matches")],
        ["any", t("any filter matches")],
      ]
    }
    return this.combiningOptionsCache!
  }

  // Convert filter to combining filter
  onFilterPartChanged(filterIdx: number, newPart: any) {
    const newFilter = combiningFilter(this.props).slice(0) as
      | LegacyFilterSpecification
      | ExpressionSpecification
    newFilter[filterIdx] = newPart
    this.props.onChange(newFilter)
  }

  deleteFilterItem(filterIdx: number) {
    const newFilter = combiningFilter(this.props).slice(0) as
      | LegacyFilterSpecification
      | ExpressionSpecification
    newFilter.splice(filterIdx + 1, 1)
    this.props.onChange(newFilter)
  }

  addFilterItem = () => {
    const newFilterItem = combiningFilter(this.props).slice(0) as
      | LegacyFilterSpecification
      | ExpressionSpecification
    ;(newFilterItem as any[]).push(["==", "name", ""])
    this.props.onChange(newFilterItem)
  }

  onToggleDoc = (val: boolean) => {
    this.setState({
      showDoc: val,
    })
  }

  makeFilter = () => {
    this.setState({
      displaySimpleFilter: true,
    })
  }

  makeExpression = () => {
    const filter = combiningFilter(this.props)
    this.props.onChange(migrateFilter(filter))
    this.setState({
      displaySimpleFilter: false,
    })
  }

  static getDerivedStateFromProps(
    props: Readonly<FilterEditorInternalProps>,
    state: FilterEditorState,
  ) {
    const displaySimpleFilter = checkIfSimpleFilter(combiningFilter(props))

    // Upgrade but never downgrade
    if (!displaySimpleFilter && state.displaySimpleFilter === true) {
      return {
        displaySimpleFilter: false,
        valueIsSimpleFilter: false,
      }
    } else if (displaySimpleFilter && state.displaySimpleFilter === false) {
      return {
        valueIsSimpleFilter: true,
      }
    } else {
      return {
        valueIsSimpleFilter: false,
      }
    }
  }

  render() {
    const { errors, t } = this.props
    const { displaySimpleFilter } = this.state
    const fieldSpec = {
      doc:
        t(latest.layer.filter.doc) +
        " " +
        t("Combine multiple filters together by using a compound filter."),
    }
    const defaultFilter = ["all"] as LegacyFilterSpecification | ExpressionSpecification
    const combiningOptions = this.getCombiningOptions(t)

    const isNestedCombiningFilter =
      displaySimpleFilter && hasNestedCombiningFilter(combiningFilter(this.props))

    if (isNestedCombiningFilter) {
      return (
        <StyleFilterEditorUnsupported
          action={
            <Button type="button" onClick={this.makeExpression} title={t("Convert to expression")}>
              <IconMathFunction stroke={1.75} />
              {t("Upgrade to expression")}
            </Button>
          }
        >
          <p>{t("Nested filters are not supported.")}</p>
        </StyleFilterEditorUnsupported>
      )
    } else if (displaySimpleFilter) {
      const filter = combiningFilter(this.props)
      const combiningOp = filter[0]
      const filters = filter.slice(1) as (LegacyFilterSpecification | ExpressionSpecification)[]

      const actions = (
        <div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={this.makeExpression}
            title={t("Convert to expression")}
          >
            <IconMathFunction stroke={1.75} />
          </Button>
        </div>
      )

      const editorBlocks = filters.map((f, idx) => {
        const error = errors![`filter[${idx + 1}]`]

        return (
          <div key={`block-${idx}`} className="mt-2">
            <FilterEditorBlock key={idx} onDelete={this.deleteFilterItem.bind(this, idx)}>
              <SingleFilterEditor
                properties={this.props.properties}
                filter={f}
                onChange={this.onFilterPartChanged.bind(this, idx + 1)}
              />
            </FilterEditorBlock>
            {error && (
              <StyleFilterEditorInlineError key="error">
                {error.message}
              </StyleFilterEditorInlineError>
            )}
          </div>
        )
      })

      return (
        <>
          <Block key="top" fieldSpec={fieldSpec} label={t("Filter")} action={actions}>
            <InputSelect
              value={combiningOp}
              onChange={(value: string) => this.onFilterPartChanged(0, value)}
              options={combiningOptions}
            />
          </Block>
          {editorBlocks}
          {editorBlocks.length === 0 && (
            // Without this hint the Data tab looks empty after the
            // "Filter" / "Add filter" header — users couldn't tell whether
            // the layer matches everything or whether the panel had failed
            // to load.
            <p
              key="empty-hint"
              className="mt-2 px-1 text-body-sm leading-relaxed text-muted-foreground"
            >
              {t(
                "No filters yet — every feature in the source layer is included. Click 'Add filter' to restrict the layer.",
              )}
            </p>
          )}
          <StyleFilterEditorActions key="buttons">
            <Button
              type="button"
              data-wd-key="layer-filter-button"
              onClick={this.addFilterItem}
              variant="outline"
              size="sm"
            >
              <IconPlaylistAdd stroke={1.75} />
              {t("Add filter")}
            </Button>
          </StyleFilterEditorActions>
          <div key="doc" style={{ display: this.state.showDoc ? "" : "none" }}>
            <Doc fieldSpec={fieldSpec} />
          </div>
        </>
      )
    } else {
      const { filter } = this.props

      return (
        <>
          <ExpressionProperty
            onDelete={() => {
              this.setState({ displaySimpleFilter: true })
              this.props.onChange(defaultFilter)
            }}
            fieldName="filter"
            fieldSpec={{ ...latest.layer.filter, type: "filter" }}
            value={filter}
            errors={errors}
            onChange={this.props.onChange}
          />
          {this.state.valueIsSimpleFilter && (
            <StyleFilterEditorInfo>
              {t("You've entered an old style filter.")}{" "}
              <Button type="button" variant="link" size="xs" onClick={this.makeFilter}>
                {t("Switch to filter editor.")}
              </Button>
            </StyleFilterEditorInfo>
          )}
        </>
      )
    }
  }
}

const FilterEditor: ReactTypes.ComponentType<Omit<ReactTypes.ComponentProps<typeof FilterEditorInternal>, keyof WithTranslation>> = withTranslation()(FilterEditorInternal)
export default FilterEditor
