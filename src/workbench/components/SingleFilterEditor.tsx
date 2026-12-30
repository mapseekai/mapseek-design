import React from "react"
import { IconX } from "@tabler/icons-react"
import { Tag } from "../ui/components/tag"
import { operators } from "../lib/filter-display"

import { InputAutocomplete, InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import { StyleFilterEditorSingle } from "../ui/blocks/style-filter-editor/index"
import { Button } from "../ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../ui/components/dropdown-menu"
import { Switch } from "../ui/components/switch"
import i18n from "../i18n"
import { otherFilterOps } from "../lib/filterops"
import InputSelect from "./InputSelect"

export const FilterFieldOptions = React.createContext<string[][]>([])

type SingleFilterEditorProps = {
  filter: unknown[]
  onChange(filter: unknown[]): unknown
  compact?: boolean
  inline?: boolean
  comparisonsOnly?: boolean
}

export default class SingleFilterEditor extends React.Component<SingleFilterEditorProps> {
  state = { selected: -1 }
  static contextType = FilterFieldOptions
  declare context: React.ContextType<typeof FilterFieldOptions>

  onFilterPartChanged(
    filterOp: string,
    propertyName: string,
    filterArgs: (string | boolean | number)[],
  ) {
    let newFilter = [filterOp, propertyName, ...filterArgs]
    if (filterOp === "has" || filterOp === "!has") {
      newFilter = [filterOp, propertyName]
    } else if (filterArgs.length === 0 && !["in", "!in"].includes(filterOp)) {
      newFilter = [filterOp, propertyName, ""]
    }
    if (!["has", "!has", "in", "!in"].includes(filterOp)) newFilter = newFilter.slice(0, 3)
    this.props.onChange(newFilter)
  }

  render() {
    const f = this.props.filter
    const filterOp = typeof f[0] === "string" ? f[0] : "=="
    const propertyName = typeof f[1] === "string" ? f[1] : ""
    const filterArgs = f
      .slice(2)
      .map((arg): string | number | boolean =>
        typeof arg === "number" || typeof arg === "boolean" ? arg : String(arg ?? ""),
      )

    const { inline, compact } = this.props
    const availableOps = this.props.comparisonsOnly ? Array.from(operators.keys()) : otherFilterOps
    const multiple = filterOp === "in" || filterOp === "!in"
    const valueLabel = inline && !multiple ? propertyName + " " + operators.get(filterOp) : i18n.t("Value")
    const remove = (index: number) => {
      this.setState({ selected: -1 })
      this.onFilterPartChanged(filterOp, propertyName, filterArgs.filter((_, i) => i !== index))
    }
    return (
      <StyleFilterEditorSingle
        className={
          compact || (inline && (multiple || filterOp.endsWith("has")))
            ? "grid-cols-filter-compact! [&>div:nth-child(3)]:col-span-2"
            : undefined
        }
        property={
          <InputAutocomplete
            controlSize="sm"
            emptyText={i18n.t("No results found.")}
            aria-label={compact || inline ? i18n.t("Field") : "key"}
            value={propertyName}
            options={this.context}
            onChange={(newPropertyName = "") =>
              this.onFilterPartChanged(filterOp, newPropertyName, filterArgs)
            }
          />
        }
        operator={
          <InputSelect
            aria-label={compact || inline ? i18n.t("Operator") : "function"}
            value={filterOp}
            onChange={(newFilterOp: string) =>
              this.onFilterPartChanged(newFilterOp, propertyName, filterArgs)
            }
            options={
              compact || inline
                ? availableOps.map((op): [string, string] => [
                    op,
                    (
                      {
                        "==": i18n.t("Equals"),
                        "!=": i18n.t("Not equals"),
                        "<=": "≤",
                        ">=": "≥",
                        has: i18n.t("Field exists"),
                        "!has": i18n.t("Missing"),
                        in: i18n.t("In"),
                        "!in": i18n.t("Not in"),
                      } as Record<string, string>
                    )[op] ?? op,
                  ])
                : otherFilterOps
            }
          />
        }
        value={
          !["has", "!has"].includes(filterOp) ? (
            <div className="flex flex-col gap-2">
              {inline && multiple && <div className="flex min-w-0 flex-wrap items-center gap-1">
                {filterArgs.map((v, index) => (
                  <Tag key={index} size="xl" className="max-w-full" color={index === this.state.selected ? "green" : "gray"}>
                    <Button type="button" variant="ghost" size="xs" className="min-w-0"
                      aria-expanded={this.state.selected === index}
                      onClick={() => this.setState({ selected: index === this.state.selected ? -1 : index })}>
                      <span className="truncate">{v === "" ? '""' : String(v)}</span>
                    </Button>
                    <Button type="button" variant="ghost" size="icon-xs" aria-label={i18n.t("Remove array item") + " " + v}
                      onClick={() => remove(index)}><IconX /></Button>
                  </Tag>
                ))}
                <Button type="button" size="xs" variant="outline" onClick={() => {
                  this.setState({ selected: filterArgs.length })
                  this.onFilterPartChanged(filterOp, propertyName, [...filterArgs, ""])
                }}>{i18n.t("Add value")}</Button>
              </div>}
              {filterArgs.map((value, index) => {
                if (inline && multiple && this.state.selected !== index) return null
                const update = (next: string | number | boolean) => {
                  const args = [...filterArgs]
                  args[index] = next
                  this.onFilterPartChanged(filterOp, propertyName, args)
                }
                return (
                  <div
                    key={index}
                    className="grid-cols-filter-value grid min-w-0 items-center gap-1 [&_input]:box-border [&_button]:whitespace-nowrap"
                  >
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="outline"
                            size="icon-sm"
                            aria-label={i18n.t("Value type")}
                            title={i18n.t(
                              typeof value === "number"
                                ? "Number"
                                : typeof value === "boolean"
                                  ? "Boolean"
                                  : "String",
                            )}
                          />
                        }
                      >
                        {typeof value === "number" ? "#" : typeof value === "boolean" ? "✓" : "Aa"}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuRadioGroup
                          value={typeof value}
                          onValueChange={(type) =>
                            update(
                              type === "number" ? 0 : type === "boolean" ? false : String(value),
                            )
                          }
                        >
                          <DropdownMenuRadioItem value="string">
                            {i18n.t("String")}
                          </DropdownMenuRadioItem>
                          <DropdownMenuRadioItem value="number">
                            {i18n.t("Number")}
                          </DropdownMenuRadioItem>
                          <DropdownMenuRadioItem value="boolean">
                            {i18n.t("Boolean")}
                          </DropdownMenuRadioItem>
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {typeof value === "number" ? (
                      <InputNumber
                        controls={inline ? "compact" : "auto"}
                        aria-label={valueLabel}
                        value={value}
                        onChange={(next) => {
                          if (next !== undefined) update(next)
                        }}
                      />
                    ) : typeof value === "boolean" ? (
                      <Switch
                        aria-label={valueLabel}
                        checked={value}
                        onCheckedChange={(next) => update(next)}
                      />
                    ) : (
                      <InputString
                        aria-label={valueLabel}
                        value={value}
                        onChange={(next) => update(next ?? "")}
                      />
                    )}
                    {!inline && multiple && (
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={i18n.t("Remove array item")}
                        onClick={() => remove(index)}
                      >
                        −
                      </Button>
                    )}
                  </div>
                )
              })}
              {!inline && multiple && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    this.onFilterPartChanged(filterOp, propertyName, [...filterArgs, ""])
                  }
                >
                  {i18n.t("Add value")}
                </Button>
              )}
            </div>
          ) : undefined
        }
      />
    )
  }
}
