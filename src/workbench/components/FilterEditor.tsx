import type * as ReactTypes from "react"
import React from "react"
import { IconMathFunction, IconPlus, IconChecks, IconCheck, IconBan } from "@tabler/icons-react"
import isEqual from "lodash.isequal"
import { type ExpressionSpecification, type LegacyFilterSpecification } from "maplibre-gl"
import { migrate, convertFilter } from "@maplibre/maplibre-gl-style-spec"
import latest from "../../style-spec"

import { combiningFilterOps } from "../lib/filterops"
import FieldDocLabel from "./FieldDocLabel"
import SingleFilterEditor from "./SingleFilterEditor"
import FilterEditorBlock from "./FilterEditorBlock"
import { Button } from "../ui/components/button"
import {
  StyleFilterEditorActions,
  StyleFilterEditorInfo,
  StyleFilterEditorInlineError,
  StyleFilterEditorUnsupported,
} from "../ui/blocks/style-filter-editor/index"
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

  let combiningOp = String(filter[0] ?? "all")
  let filters = filter.slice(1)

  if (combiningFilterOps.indexOf(combiningOp) < 0) {
    combiningOp = "all"
    filters = [filter.slice(0)]
  }

  return [combiningOp, ...filters] as LegacyFilterSpecification | ExpressionSpecification
}

function migrateFilter(
  filter: LegacyFilterSpecification | ExpressionSpecification,
): LegacyFilterSpecification | ExpressionSpecification {
  const migratedStyle = migrate(
    createStyleFromFilter(filter) as unknown as Parameters<typeof migrate>[0],
  )
  const firstLayer = migratedStyle.layers[0]
  return ((firstLayer && "filter" in firstLayer ? firstLayer.filter : undefined) ??
    filter) as LegacyFilterSpecification | ExpressionSpecification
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
    return filter
      .slice(1)
      .some((f) => hasCombiningFilter(f as LegacyFilterSpecification | ExpressionSpecification))
  }
  return false
}

type FilterEditorInternalProps = {
  filter?: LegacyFilterSpecification | ExpressionSpecification | unknown[]
  rowsOnly?: boolean
  errors?: MappedLayerErrors
  onChange(value: LegacyFilterSpecification | ExpressionSpecification): void
} & WithTranslation

type FilterEditorState = {
  displaySimpleFilter: boolean
  valueIsSimpleFilter?: boolean
}

class FilterEditorInternal extends React.Component<FilterEditorInternalProps, FilterEditorState> {
  static defaultProps = {
    filter: ["all"],
  }

  constructor(props: FilterEditorInternalProps) {
    super(props)
    this.state = {
      displaySimpleFilter: props.rowsOnly || checkIfSimpleFilter(combiningFilter(props)),
    }
  }

  // Convert filter to combining filter
  onFilterPartChanged(filterIdx: number, newPart: unknown) {
    const newFilter = [...(combiningFilter(this.props) as unknown[])]
    newFilter[filterIdx] = newPart
    this.props.onChange(newFilter as LegacyFilterSpecification | ExpressionSpecification)
  }

  deleteFilterItem(filterIdx: number) {
    const newFilter = [...(combiningFilter(this.props) as unknown[])]
    newFilter.splice(filterIdx + 1, 1)
    this.props.onChange(newFilter as LegacyFilterSpecification | ExpressionSpecification)
  }

  addFilterItem = () => {
    const newFilterItem = [
      ...(combiningFilter(this.props) as unknown[]),
      ["==", "name", ""],
    ] as LegacyFilterSpecification | ExpressionSpecification
    this.props.onChange(newFilterItem)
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
    const displaySimpleFilter = props.rowsOnly || checkIfSimpleFilter(combiningFilter(props))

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
    const combiningOptions = [
      ["all", t("Match all"), IconChecks],
      ["any", t("Match any"), IconCheck],
      ["none", t("Match none"), IconBan],
    ] as const

    const isNestedCombiningFilter =
      displaySimpleFilter && hasNestedCombiningFilter(combiningFilter(this.props))

    if (isNestedCombiningFilter) {
      return (
        <StyleFilterEditorUnsupported
          action={
            <Button type="button" onClick={this.makeExpression} title={t("Convert to expression")}>
              <IconMathFunction data-icon="inline-start" stroke={1.75} />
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

      const editorBlocks = filters.map((f, idx) => {
        const error = errors?.[`filter[${idx + 1}]`]

        return (
          <div key={`block-${idx}`} className="mt-2">
            <FilterEditorBlock key={idx} onDelete={this.deleteFilterItem.bind(this, idx)}>
              <SingleFilterEditor
                filter={Array.isArray(f) ? f : [f]}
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
          <fieldset className="grid grid-cols-3 border-b border-border"  aria-label={t("Filter")}>
            {combiningOptions.map(([op, label, Icon]) => (
              <button
                key={op}
                type="button"
                aria-pressed={combiningOp === op}
                onClick={() => this.onFilterPartChanged(0, op)}
                className="flex h-9 cursor-pointer items-center justify-center gap-1 border-b-2 border-transparent text-body-sm text-muted-foreground hover:bg-selection-bg aria-pressed:border-primary aria-pressed:text-primary"
              >
                <Icon size={14} stroke={1.75} />
                {label}
              </button>
            ))}
          </fieldset>
          {!this.props.rowsOnly && <div className="mt-3 flex items-center justify-between">
            <FieldDocLabel fieldSpec={fieldSpec} label={t("Filter")} />
            <Button type="button" variant="ghost" size="icon-xs" onClick={this.makeExpression} title={t("Convert to expression")}>
              <IconMathFunction stroke={1.75} />
            </Button>
          </div>}
          {editorBlocks}
          {!editorBlocks.length && (
            <p className="py-3 text-center text-body-sm text-muted-foreground">
              {combiningOp === "any" ? t("No features") : t("All features")}
            </p>
          )}
          <StyleFilterEditorActions key="buttons">
            <Button
              type="button"
              data-wd-key="layer-filter-button"
              className="w-full"
              onClick={this.addFilterItem}
              variant="dashed"
              size="sm"
            >
              <IconPlus data-icon="inline-start" stroke={1.75} />
              {t("Add condition")}
            </Button>
          </StyleFilterEditorActions>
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
