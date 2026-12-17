import React from "react"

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
}

export default class SingleFilterEditor extends React.Component<SingleFilterEditorProps> {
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

    return (
      <StyleFilterEditorSingle
        className={
          this.props.compact
            ? "grid-cols-filter-compact! [&>div:nth-child(3)]:col-span-2"
            : undefined
        }
        property={
          <InputAutocomplete
              emptyText={i18n.t("No results found.")}
            aria-label={this.props.compact ? "字段" : "key"}
            value={propertyName}
            options={this.context}
            onChange={(newPropertyName: string) =>
              this.onFilterPartChanged(filterOp, newPropertyName, filterArgs)
            }
          />
        }
        operator={
          <InputSelect
            aria-label={this.props.compact ? "判断" : "function"}
            value={filterOp}
            onChange={(newFilterOp: string) =>
              this.onFilterPartChanged(newFilterOp, propertyName, filterArgs)
            }
            options={
              this.props.compact
                ? otherFilterOps.map((op): [string, string] => [
                    op,
                    (
                      {
                        "==": "等于",
                        "!=": "不等",
                        has: "存在",
                        "!has": "缺失",
                        in: "属于",
                        "!in": "排除",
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
              {filterArgs.map((value, index) => {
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
                        className="h-8"
                        aria-label={i18n.t("Value")}
                        value={value}
                        onChange={(next) => {
                          if (next !== undefined) update(next)
                        }}
                      />
                    ) : typeof value === "boolean" ? (
                      <Switch
                        aria-label={i18n.t("Value")}
                        checked={value}
                        onCheckedChange={(next) => update(next)}
                      />
                    ) : (
                      <InputString
                        aria-label={i18n.t("Value")}
                        value={value}
                        onChange={(next) => update(next ?? "")}
                      />
                    )}
                    {["in", "!in"].includes(filterOp) && (
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={i18n.t("Remove array item")}
                        onClick={() =>
                          this.onFilterPartChanged(
                            filterOp,
                            propertyName,
                            filterArgs.filter((_, i) => i !== index),
                          )
                        }
                      >
                        −
                      </Button>
                    )}
                  </div>
                )
              })}
              {["in", "!in"].includes(filterOp) && (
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
