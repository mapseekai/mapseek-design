import i18n from "../i18n"
import { useTranslation } from "react-i18next"
import { comparisonRows, restoreComparisons } from "../lib/filter-rows"
import { describeFilter, filterGroup, operators as operatorsForFilter } from "../lib/filter-display"
import { isExpression } from "@maplibre/maplibre-gl-style-spec"
import { IconArrowDown, IconArrowUp, IconInfoCircle, IconPlus, IconX } from "@tabler/icons-react"
import { InputAutocomplete, InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import { TableCell, TableRow } from "../ui/components/table"
import { StyleFunctionStopsTable } from "../ui/blocks/style-function-editor/index"
import { Button } from "../ui/components/button"
import { Checkbox } from "../ui/components/checkbox"
import { Tooltip } from "../ui/components/tooltip"
import type { StyleFieldSpec } from "../../style-spec-types"
import { useContext, useState, type ReactNode } from "react"
import { DisclosureSection } from "./DisclosureSection"
import InputColor from "./InputColor"
import InputSelect from "./InputSelect"
import SingleFilterEditor, { FilterFieldOptions } from "./SingleFilterEditor"

const names: Record<string, string> = {
  interpolate: "Interpolate",
  "interpolate-hcl": "HCL color interpolation",
  "interpolate-lab": "Lab color interpolation",
  step: "Step intervals",
  match: "Match category",
  case: "Conditional rule",
  get: "Get field",
  has: "Has field",
  zoom: "Zoom level",
  "heatmap-density": "Heatmap density",
  "line-progress": "Line progress",
  elevation: "Elevation",
  coalesce: "First valid value",
  concat: "Concatenate text",
  "to-string": "Convert to string",
  "to-number": "Convert to number",
  "to-color": "Convert to color",
  "to-boolean": "Convert to boolean",
  "feature-state": "Feature state",
  all: "All conditions match",
  any: "Any condition matches",
  "!": "Negate condition",
  "==": "Equals",
  "!=": "Does not equal",
  ">": "Greater than",
  ">=": "Greater than or equal",
  "<": "Less than",
  "<=": "Less than or equal",
  in: "Contains",
  "+": "Sum",
  "-": "Subtract",
  "*": "Product",
  "/": "Divide",
  "%": "Modulo",
  "^": "Power of",
  min: "Min",
  max: "Max",
  round: "Round number",
  floor: "Floor",
  ceil: "Ceil",
  let: "Define variable",
  var: "Read variable",
  literal: "Literal value",
  image: "Icon",
  format: "Rich text",
  "geometry-type": "Geometry type",
  id: "Feature ID",
  properties: "Feature properties",
  length: "Length",
  at: "Get by index",
  slice: "Slice",
  upcase: "To uppercase",
  downcase: "To lowercase",
}

type Props = {
  value: unknown
  spec?: StyleFieldSpec
  label?: string
  literal?: boolean
  compact?: boolean
  embedded?: boolean
  onChange(value: unknown): void
}

export function description(value: unknown): string {
  if (!Array.isArray(value)) return String(value ?? i18n.t("Null"))
  const op = value[0]
  if (op === "get") return i18n.t("Field · {{name}}", { name: value[1] })
  if (op === "var") return i18n.t("Variable · {{name}}", { name: value[1] })
  if (op === "literal") return description(value[1])
  if (op === "case") return i18n.t("{{count}} conditional rules", { count: (value.length - 2) / 2 })
  if (op === "match") return i18n.t("{{subject}} · {{count}} categories", { subject: description(value[1]), count: (value.length - 3) / 2 })
  if (op === "step" || String(op).startsWith("interpolate"))
    return i18n.t("{{subject}} · Step intervals", { subject: description(value[op === "step" ? 1 : 2]) })
  return names[op] ? i18n.t(names[op]) : String(op)
}

// Mount only the section being edited: imported label expressions can contain hundreds of branches.
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DisclosureSection title={title} lazy contentClassName="gap-3 p-2">
      {children}
    </DisclosureSection>
  )
}

function Remove({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled?: boolean
  onClick(): void
}) {
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <IconX size={14} stroke={1.75} />
    </Button>
  )
}

type StopPart = "input" | "output"

function StopRow({
  expanded,
  toggle,
  input,
  output,
  action,
  category,
  outputSummary,
  index,
}: {
  expanded?: StopPart
  toggle(part: StopPart): void
  input: ReactNode
  output: ReactNode
  action: ReactNode
  category?: unknown[]
  outputSummary?: string
  index: number
}) {
  const { t } = useTranslation()
  return (
    <>
      <TableRow data-state={expanded ? "selected" : undefined}>
        <TableCell className="whitespace-normal">
          {category ? (
            <Button
              variant="outline"
              size="sm-compact"
              className="w-full justify-between"
              aria-label={t("Edit category {{index}}", { index })}
              aria-expanded={expanded === "input"}
              onClick={() => toggle("input")}
              title={category.join(", ")}
            >
              <span className="min-w-0 truncate">{String(category[0] ?? "")}</span>
              <span className="shrink-0 text-muted-foreground">{t("{{count}} items", { count: category.length })}</span>
            </Button>
          ) : (
            input
          )}
        </TableCell>
        <TableCell className="whitespace-normal">
          {outputSummary ? (
            <Button
              variant="outline"
              size="sm-compact"
              className="w-full justify-start"
              aria-label={t("Edit output value {{index}}", { index })}
              aria-expanded={expanded === "output"}
              onClick={() => toggle("output")}
              title={outputSummary}
            >
              <span className="min-w-0 truncate">{outputSummary}</span>
            </Button>
          ) : (
            output
          )}
        </TableCell>
        <TableCell className="whitespace-normal">{action}</TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={3} className="whitespace-normal">
            {expanded === "input" ? input : output}
          </TableCell>
        </TableRow>
      )}
    </>
  )
}

/** Keep each expression's original structure; editing a condition must not rewrite unrelated branches. */
function Condition({
  value,
  onChange,
  group = false,
  inline = false,
}: {
  value: unknown
  group?: boolean
  inline?: boolean
  onChange(value: unknown): void
}) {
  const { t } = useTranslation()
  const op = Array.isArray(value) ? value[0] : undefined
  if (Array.isArray(value) && (op === "any" || op === "all")) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-body-sm text-muted-foreground">
          <span className="shrink-0">{t("Match")}</span>
          <div className="w-32">
            <InputSelect
              aria-label={t("Condition logic")}
              value={op}
              options={[
                ["all", t("All conditions")],
                ["any", t("Any condition")],
              ]}
              onChange={(next) => onChange([next, ...value.slice(1)])}
            />
          </div>
        </div>
        {value.slice(1).map((item: unknown, index: number) => (
          <div key={index} className="flex min-w-0 items-start gap-1">
            <div className="min-w-0 flex-1">
              <Condition
                inline={inline}
                value={item}
                onChange={(next) =>
                  onChange(value.map((v: unknown, i: number) => (i === index + 1 ? next : v)))
                }
              />
            </div>
            <Remove
              label={t("Delete condition {{index}}", { index: index + 1 })}
              disabled={value.length <= 2}
              onClick={() => onChange(value.filter((_: unknown, i: number) => i !== index + 1))}
            />
          </div>
        ))}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange([...value, ["==", ["get", "class"], ""]])}
        >
          <IconPlus data-icon="inline-start" stroke={1.75} />
          {t("Add condition")}
        </Button>
      </div>
    )
  }
  if (group)
    return (
      <div className="flex flex-col gap-2">
        <Condition inline={inline} value={value} onChange={onChange} />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange(["all", value, ["==", ["get", "class"], ""]])}
        >
          <IconPlus data-icon="inline-start" stroke={1.75} />
          {t("Add condition")}
        </Button>
      </div>
    )
  const row = Array.isArray(value) && !filterGroup(value) && comparisonRows(value, true)?.[1]
  if (Array.isArray(row)) {
    return (
      <SingleFilterEditor
        inline={inline}
        compact={!inline}
        filter={row}
        onChange={next => onChange(restoreComparisons(["all", next])[1])}
      />
    )
  }
  if (op === "!" && Array.isArray(value) && value.length === 2)
    return (
      <div className="flex flex-col gap-2">
        <div className="text-body-sm text-muted-foreground">{t("Does not match the following condition")}</div>
        <Condition inline={inline} value={value[1]} onChange={(next) => onChange(["!", next])} />
      </div>
    )
  const structured = op === "step" || op === "case" || op === "match"
  return (
    <ExpressionForm
      label={t("Condition")}
      compact={!inline}
      embedded={inline && !structured}
      spec={inline ? { type: "filter" } : undefined}
      value={value}
      onChange={onChange}
    />
  )
}

export function ExpressionForm({
  value,
  spec,
  label: labelProp,
  literal = false,
  compact = false,
  embedded = false,
  onChange,
}: Props) {
  const { t } = useTranslation()
  const label = labelProp ?? t("Value")
  const fieldOptions = useContext(FilterFieldOptions)
  const [activeStop, setActiveStop] = useState<{ index: number; part: StopPart }>()
  const expression = !literal && isExpression(value)
  if (!expression) {
    if (Array.isArray(value)) {
      const itemSpec =
        spec?.type === "colorArray"
          ? { type: "color" }
          : typeof spec?.value === "string"
            ? { type: spec.value }
            : (spec?.value ?? {})
      return (
        <div className="flex min-w-0 flex-col gap-1">
          {!compact && <div className="text-body-sm text-muted-foreground">{label}</div>}
          <div
            className={
              value.every((v) => typeof v === "number")
                ? "grid min-w-0 grid-cols-2 gap-1"
                : "grid min-w-0 grid-cols-1 gap-1"
            }
          >
            {value.map((item, index) => (
              <div key={index} className="flex min-w-0 items-start gap-1">
                <div className="min-w-0 flex-1">
                  <ExpressionForm
                    compact
                    label={`${label} ${index + 1}`}
                    spec={itemSpec}
                    literal
                    value={item}
                    onChange={(next) => onChange(value.map((v, i) => (i === index ? next : v)))}
                  />
                </div>
                {!spec?.length && (
                  <Remove
                    label={t("Delete {{label}} {{index}}", { label, index: index + 1 })}
                    disabled={value.length <= (spec?.minimum ?? 1)}
                    onClick={() => onChange(value.filter((_, i) => i !== index))}
                  />
                )}
              </div>
            ))}
          </div>
          {!spec?.length && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onChange([
                  ...value,
                  value.at(-1) ??
                    (itemSpec.type === "number" ? 0 : itemSpec.type === "color" ? "#000000" : ""),
                ])
              }
            >
              <IconPlus data-icon="inline-start" stroke={1.75} />
              {t("Add value")}
            </Button>
          )}
        </div>
      )
    }
    if (value !== null && typeof value === "object")
      return (
        <Disclosure title={label}>
          {Object.entries(value).map(([key, item]) => (
            <ExpressionForm
              key={key}
              label={key}
              value={item}
              literal={literal}
              onChange={(next) => onChange({ ...value, [key]: next })}
            />
          ))}
        </Disclosure>
      )
    return (
      <div className="flex min-w-0 flex-col gap-1">
        {!compact && <div className="text-body-sm text-muted-foreground">{label}</div>}
        {typeof value === "number" ? (
          <InputNumber
            aria-label={label}
            value={value}
            min={spec?.minimum}
            max={spec?.maximum}
            onChange={(next) => {
              if (next !== undefined) onChange(next)
            }}
          />
        ) : typeof value === "boolean" ? (
          <Checkbox
            aria-label={label}
            checked={value}
            onCheckedChange={(next) => onChange(next === true)}
          />
        ) : value === null ? (
          <span className="text-body-sm">{t("Null")}</span>
        ) : ["color", "colorArray"].includes(spec?.type ?? "") ? (
          <InputColor
            aria-label={label}
            value={typeof value === "string" ? value : undefined}
            onChange={onChange}
          />
        ) : spec?.type === "enum" ? (
          <InputSelect
            aria-label={label}
            value={typeof value === "string" ? value : ""}
            options={Object.keys(spec.values ?? {})}
            onChange={onChange}
          />
        ) : (
          <InputString
            aria-label={label}
            value={typeof value === "string" ? value : ""}
            onChange={(next) => onChange(next ?? "")}
          />
        )}
      </div>
    )
  }

  if (!Array.isArray(value)) return null
  const op = String(value[0])
  const update = (index: number, next: unknown) =>
    onChange(value.map((v: unknown, i: number) => (i === index ? next : v)))
  const geometryIndex = [1, 2].find(
    (index) =>
      Array.isArray(value[index]) &&
      value[index].length === 1 &&
      value[index][0] === "geometry-type",
  )
  const geometryTypes: [string, string][] = [
    ["Point", t("Point")],
    ["LineString", t("Line")],
    ["Polygon", t("Area")],
  ]
  if (
    ["==", "!="].includes(op) &&
    value.length === 3 &&
    geometryIndex &&
    geometryTypes.some(([type]) => type === value[3 - geometryIndex])
  ) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="text-body-sm text-muted-foreground">{t("Geometry type")}</div>
        <div className="grid-cols-expr-field grid gap-1">
          <InputSelect
            aria-label={t("Geometry type check")}
            value={op}
            options={[
              ["==", t("Equals")],
              ["!=", t("Does not equal")],
            ]}
            onChange={(next) => update(0, next)}
          />
          <InputSelect
            aria-label={t("Geometry type")}
            value={value[3 - geometryIndex]}
            options={geometryTypes}
            onChange={(next) => update(3 - geometryIndex, next)}
          />
        </div>
      </div>
    )
  }
  const filter = spec?.type === "filter"
  const filterGroupExpression = filter && (op === "all" || op === "any")
  const child = (
    index: number,
    title: string,
    childSpec?: StyleFieldSpec,
    isLiteral = false,
    inline = false,
  ) => (
    <ExpressionForm
      key={index}
      label={title}
      value={value[index]}
      spec={childSpec}
      literal={isLiteral}
      compact={inline}
      embedded={filter && embedded && !isLiteral}
      onChange={(next) => update(index, next)}
    />
  )
  const interpolated = ["interpolate", "interpolate-hcl", "interpolate-lab"].includes(op)
  const ranged = interpolated || op === "step"
  const input = ranged ? value[interpolated ? 2 : 1] : value[1]
  const mode = ranged
    ? input?.[0] === "zoom"
      ? t("By zoom level")
      : t("By numeric range")
    : op === "match"
      ? t("By property category")
      : op === "case"
        ? t("By condition")
        : (names[op] ? t(names[op]) : op)
  const addPair = (end: number) => {
    const previous = Array.isArray(value[end - 2]) ? value[end - 2][0] : value[end - 2]
    const key =
      op === "case"
        ? ["==", ["get", "class"], ""]
        : op === "match"
          ? typeof previous === "number"
            ? previous + 1
            : t("New category")
          : previous + 1
    const result = [...value]
    result.splice(end, 0, key, value[end - 1])
    onChange(result)
  }
  const rows = (
    start: number,
    end: number,
    keyTitle: string,
    keySpec: StyleFieldSpec | undefined,
    minimum: number,
  ) => (
    <>
      <StyleFunctionStopsTable
        className="mt-0"
        label={mode}
        columns={[
          {
            id: "input",
            label: op === "match" ? t("Property value") : input?.[0] === "zoom" ? t("Zoom level") : t("Numeric value"),
            className: op === "match" ? "w-2/5" : "w-24",
          },
          { id: "output", label: filter ? t("Filter condition") : spec?.type === "color" ? t("Color") : t("Style value") },
          { id: "remove", label: <span className="sr-only">{t("Actions")}</span>, className: "w-11" },
        ]}
      >
        {Array.from({ length: (end - start) / 2 }, (_, n) => {
          const i = start + n * 2
          const category = op === "match" && Array.isArray(value[i]) ? value[i] : undefined
          const nested =
            isExpression(value[i + 1]) && !["get", "image", "literal"].includes(value[i + 1][0])
          return (
            <StopRow
              key={i}
              index={n + 1}
              expanded={activeStop?.index === i ? activeStop.part : undefined}
              toggle={part => setActiveStop(current =>
                current?.index === i && current.part === part ? undefined : { index: i, part }
              )}
              category={category}
              input={child(i, `${keyTitle} ${n + 1}`, keySpec, true, !category)}
              output={filter && nested ? (
                <Condition inline value={value[i + 1]} onChange={next => update(i + 1, next)} />
              ) : child(i + 1, t("Output value {{index}}", { index: n + 1 }), spec, false, !nested)}
              outputSummary={nested ? (filter ? describeFilter(value[i + 1], t) : description(value[i + 1])) : undefined}
              action={
                <Remove
                  label={t("Remove interval")}
                  disabled={(end - start) / 2 <= minimum}
                  onClick={() => {
                    setActiveStop(undefined)
                    onChange(value.filter((_: unknown, j: number) => j !== i && j !== i + 1))
                  }}
                />
              }
            />
          )
        })}
      </StyleFunctionStopsTable>
      <Button size="sm" variant="ghost" onClick={() => addPair(end)}>
        <IconPlus data-icon="inline-start" stroke={1.75} />
        {op === "match" ? t("Add category") : t("Add interval")}
      </Button>
    </>
  )

  if (op === "image" && value.length === 2 && typeof value[1] === "string")
    return child(1, t("Icon name"), { type: "string" }, true, compact)
  if (op === "literal") return child(1, t("Literal value"), spec, true, compact)
  if (op === "get" && value.length === 2 && typeof value[1] === "string")
    return child(1, labelProp === undefined ? t("Field") : label, { type: "string" }, true, compact)
  if (value.length === 1)
    return <div className="py-1 text-body-sm text-muted-foreground">{names[op] ? t(names[op]) : op}</div>

  const content = ranged ? (
    <>
      {input?.[0] !== "zoom" && child(interpolated ? 2 : 1, t("Input field / value"), { type: "number" })}
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="shrink-0 text-muted-foreground">{t("Transition mode")}</span>
        {interpolated ? (
          <div className="w-36">
            <InputSelect
              aria-label={t("Interpolation method")}
              value={value[1][0]}
              options={[
                ["linear", t("Linear interpolation")],
                ["exponential", t("Exponential interpolation")],
                ["cubic-bezier", t("Cubic bezier")],
              ]}
              onChange={(next) =>
                update(
                  1,
                  next === "linear"
                    ? [next]
                    : next === "exponential"
                      ? [next, 1]
                      : [next, 0, 0, 1, 1],
                )
              }
            />
          </div>
        ) : (
          <span>{t("Stepped intervals")}</span>
        )}
      </div>
      {interpolated && Array.isArray(value[1]) && value[1].length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          {value[1].slice(1).map((n: unknown, i: number) => (
            <ExpressionForm
              key={i}
              label={
                value[1][0] === "exponential"
                  ? t("Exponential base")
                  : t(["Control point X1", "Control point Y1", "Control point X2", "Control point Y2"][i])
              }
              value={n}
              onChange={(next) =>
                update(
                  1,
                  (value[1] as unknown[]).map((v: unknown, j: number) => (j === i + 1 ? next : v)),
                )
              }
            />
          ))}
        </div>
      )}
      {op === "step" && (
        <div className="flex flex-col gap-1">
          <div className="text-body-sm text-muted-foreground">{t("Below first interval")}</div>
          {child(2, t("Default value"), spec, false, true)}
        </div>
      )}
      {rows(3, value.length, t("Threshold"), { type: "number" }, interpolated ? 2 : 1)}
    </>
  ) : op === "match" ? (
    <>
      {child(1, t("Category field"))}
      {rows(2, value.length - 1, t("Match value"), undefined, 1)}
      <div className="border-t border-border pt-3">
        {child(value.length - 1, t("Other property values"), spec)}
      </div>
    </>
  ) : op === "case" ? (
    <>
      {Array.from({ length: (value.length - 2) / 2 }, (_, n) => {
        const i = 1 + n * 2
        return (
          <div key={i} className="overflow-hidden rounded-lg border border-border bg-background">
            <div className="flex items-center justify-between bg-muted/50 px-2 py-1 text-body-sm font-medium">
              <span>{embedded ? t("Rule {{index}} · When the following condition holds", { index: n + 1 }) : t("Rule {{index}}", { index: n + 1 })}</span>
              <div className="flex items-center">
                {[-1, 1].map((direction) => (
                  <Button
                    key={direction}
                    size="icon-sm"
                    variant="ghost"
                    aria-label={direction < 0 ? t("Move rule up") : t("Move rule down")}
                    title={direction < 0 ? t("Move rule up") : t("Move rule down")}
                    disabled={direction < 0 ? n === 0 : i + 2 >= value.length - 1}
                    onClick={() => {
                      const next = [...value]
                      const pair = next.splice(i, 2)
                      next.splice(i + direction * 2, 0, ...pair)
                      onChange(next)
                    }}
                  >
                    {direction < 0 ? (
                      <IconArrowUp size={14} stroke={1.75} />
                    ) : (
                      <IconArrowDown size={14} stroke={1.75} />
                    )}
                  </Button>
                ))}
                <Remove
                  label={t("Delete rule")}
                  disabled={value.length <= 4}
                  onClick={() =>
                    onChange(value.filter((_: unknown, j: number) => j !== i && j !== i + 1))
                  }
                />
              </div>
            </div>
            <div className="flex flex-col gap-3 p-2">
              <Condition group inline={filter} value={value[i]} onChange={(next) => update(i, next)} />
              <div className="border-t border-border pt-2">
                <div className="mb-1 text-body-sm text-muted-foreground">
                  {filter ? t("Filter condition") : spec?.type === "color" ? t("Use color") : t("Use style value")}
                </div>
                {child(i + 1, t("Output value {{index}}", { index: n + 1 }), spec, false, true)}
              </div>
            </div>
          </div>
        )
      })}
      <Button size="sm" variant="ghost" onClick={() => addPair(value.length - 1)}>
        <IconPlus data-icon="inline-start" stroke={1.75} />
        {t("Add rule")}
      </Button>
      <div className="border-t border-border pt-3">{child(value.length - 1, t("Otherwise"), spec)}</div>
    </>
  ) : (
    value.slice(1).map((_: unknown, n: number) => {
      const i = n + 1
      if (filterGroupExpression) {
        return <Condition key={i} inline value={value[i]} onChange={(next) => update(i, next)} />
      }
      const title =
        ["get", "has", "feature-state"].includes(op) && i === 1
          ? t("Field name")
          : op === "var" || (op === "let" && i % 2 === 1 && i < value.length - 1)
            ? t("Variable name")
            : op === "coalesce"
              ? t("Fallback candidate {{index}}", { index: i })
              : op === "concat"
                ? t("Text segment {{index}}", { index: i })
                : t("Argument {{index}}", { index: i })
      if (
        fieldOptions.length > 0 &&
        (op === "get" || op === "has") &&
        value.length === 2 &&
        typeof value[i] === "string"
      ) {
        return (
          <div key={i} className="flex min-w-0 flex-col gap-1">
            <span className="text-body-sm text-muted-foreground">{title}</span>
            <InputAutocomplete
              emptyText={t("No results found.")}
              aria-label={title}
              value={value[i]}
              options={fieldOptions}
              onChange={(next) => update(i, next ?? "")}
            />
          </div>
        )
      }
      return child(
        i,
        title,
        op === "coalesce" || (filter && op === "!") || (op === "let" && i === value.length - 1) ? spec : undefined,
      )
    })
  )

  if (embedded) return <div className="flex min-w-0 flex-col gap-2">{content}</div>
  if (compact || (!ranged && !["case", "match"].includes(op))) {
    const predicate = filter && (operatorsForFilter.has(op) || ["has", "in", "!"].includes(op))
    const summary = predicate ? describeFilter(value, t) : description(value)
    return (
      <Disclosure title={`${label} · ${summary}`}>
        {filter && !filterGroupExpression && !ranged && !["case", "match"].includes(op)
          ? <Condition inline value={value} onChange={onChange} />
          : content}
      </Disclosure>
    )
  }
  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={label} data-expression-operator={op}>
      <div className="flex items-center gap-2 border-b border-border pb-2 text-body-sm font-medium">
        <span className="h-3 w-0.5 bg-primary" />
        {mode}
        {(ranged || op === "case") && (
          <Tooltip
            delay={0}
            content={
              filter ? (op === "case" ? t("Matches in order and uses the first branch whose condition is met.") : t("Switches to the corresponding filter condition when reaching each threshold.")) : op === "case"
                ? t("Matches in order and uses the first style whose condition is met.")
                : interpolated
                  ? t("Interpolates smoothly between stops and clamps outside the range.")
                  : t("Switches to the corresponding style when reaching each threshold.")
            }
          >
            <Button variant="ghost" size="icon-xs" aria-label={t("{{mode}} info", { mode })}>
              <IconInfoCircle size={14} stroke={1.75} />
            </Button>
          </Tooltip>
        )}
        {["interpolate-hcl", "interpolate-lab"].includes(op) && (
          <span className="text-muted-foreground">{op.split("-")[1].toUpperCase()}</span>
        )}
      </div>
      {content}
    </section>
  )
}
