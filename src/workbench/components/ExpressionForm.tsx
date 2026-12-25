import i18n from "../i18n"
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
  interpolate: "连续插值",
  "interpolate-hcl": "HCL 颜色插值",
  "interpolate-lab": "Lab 颜色插值",
  step: "分段设置",
  match: "分类匹配",
  case: "条件规则",
  get: "读取字段",
  has: "字段存在",
  zoom: "缩放级别",
  "heatmap-density": "热力密度",
  "line-progress": "线进度",
  elevation: "高程",
  coalesce: "按顺序取有效值",
  concat: "拼接文本",
  "to-string": "转为文本",
  "to-number": "转为数值",
  "to-color": "转为颜色",
  "to-boolean": "转为布尔值",
  "feature-state": "要素状态",
  all: "全部条件满足",
  any: "任一条件满足",
  "!": "条件取反",
  "==": "等于",
  "!=": "不等于",
  ">": "大于",
  ">=": "大于等于",
  "<": "小于",
  "<=": "小于等于",
  in: "包含",
  "+": "求和",
  "-": "相减",
  "*": "相乘",
  "/": "相除",
  "%": "取余",
  "^": "乘方",
  min: "最小值",
  max: "最大值",
  round: "四舍五入",
  floor: "向下取整",
  ceil: "向上取整",
  let: "定义变量",
  var: "读取变量",
  literal: "固定值",
  image: "图标",
  format: "富文本",
  "geometry-type": "几何类型",
  id: "要素 ID",
  properties: "要素属性",
  length: "长度",
  at: "按索引读取",
  slice: "截取",
  upcase: "转为大写",
  downcase: "转为小写",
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
  if (!Array.isArray(value)) return String(value ?? "空值")
  const op = value[0]
  if (op === "get") return `字段 · ${value[1]}`
  if (op === "var") return `变量 · ${value[1]}`
  if (op === "literal") return description(value[1])
  if (op === "case") return `${(value.length - 2) / 2} 条条件规则`
  if (op === "match") return `${description(value[1])} · ${(value.length - 3) / 2} 个分类`
  if (op === "step" || String(op).startsWith("interpolate"))
    return `${description(value[op === "step" ? 1 : 2])} · 分段设置`
  return names[op] ?? String(op)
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
  return (
    <>
      <TableRow data-state={expanded ? "selected" : undefined}>
        <TableCell className="whitespace-normal">
          {category ? (
            <Button
              variant="outline"
              size="sm-compact"
              className="w-full justify-between"
              aria-label={`编辑分类 ${index}`}
              aria-expanded={expanded === "input"}
              onClick={() => toggle("input")}
              title={category.join("、")}
            >
              <span className="min-w-0 truncate">{String(category[0] ?? "")}</span>
              <span className="shrink-0 text-muted-foreground">{category.length} 项</span>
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
              aria-label={`编辑输出值 ${index}`}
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
  const op = Array.isArray(value) ? value[0] : undefined
  if (Array.isArray(value) && (op === "any" || op === "all")) {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-body-sm text-muted-foreground">
          <span className="shrink-0">满足</span>
          <div className="w-32">
            <InputSelect
              aria-label="条件关系"
              value={op}
              options={[
                ["all", "全部条件"],
                ["any", "任一条件"],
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
              label={`删除条件 ${index + 1}`}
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
          添加条件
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
          添加条件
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
        <div className="text-body-sm text-muted-foreground">不满足以下条件</div>
        <Condition inline={inline} value={value[1]} onChange={(next) => onChange(["!", next])} />
      </div>
    )
  const structured = op === "step" || op === "case" || op === "match"
  return (
    <ExpressionForm
      label="条件"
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
  label = "值",
  literal = false,
  compact = false,
  embedded = false,
  onChange,
}: Props) {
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
                    label={`删除 ${label} ${index + 1}`}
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
              添加值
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
          <span className="text-body-sm">空值</span>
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
    ["Point", "点"],
    ["LineString", "线"],
    ["Polygon", "面"],
  ]
  if (
    ["==", "!="].includes(op) &&
    value.length === 3 &&
    geometryIndex &&
    geometryTypes.some(([type]) => type === value[3 - geometryIndex])
  ) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <div className="text-body-sm text-muted-foreground">几何类型</div>
        <div className="grid-cols-expr-field grid gap-1">
          <InputSelect
            aria-label="几何类型判断"
            value={op}
            options={[
              ["==", "等于"],
              ["!=", "不等于"],
            ]}
            onChange={(next) => update(0, next)}
          />
          <InputSelect
            aria-label="几何类型"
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
      ? "按缩放级别"
      : "按数值范围"
    : op === "match"
      ? "按属性分类"
      : op === "case"
        ? "按条件设置"
        : (names[op] ?? op)
  const addPair = (end: number) => {
    const previous = Array.isArray(value[end - 2]) ? value[end - 2][0] : value[end - 2]
    const key =
      op === "case"
        ? ["==", ["get", "class"], ""]
        : op === "match"
          ? typeof previous === "number"
            ? previous + 1
            : "新分类"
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
            label: op === "match" ? "属性值" : input?.[0] === "zoom" ? "缩放级别" : "数值",
            className: op === "match" ? "w-2/5" : "w-24",
          },
          { id: "output", label: filter ? i18n.t("Filter condition") : spec?.type === "color" ? "颜色" : "样式值" },
          { id: "remove", label: <span className="sr-only">操作</span>, className: "w-11" },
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
              ) : child(i + 1, `输出值 ${n + 1}`, spec, false, !nested)}
              outputSummary={nested ? (filter ? describeFilter(value[i + 1], i18n.t) : description(value[i + 1])) : undefined}
              action={
                <Remove
                  label="删除分段"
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
        {op === "match" ? "添加分类" : "添加分段"}
      </Button>
    </>
  )

  if (op === "image" && value.length === 2 && typeof value[1] === "string")
    return child(1, "图标名称", { type: "string" }, true, compact)
  if (op === "literal") return child(1, "固定值", spec, true, compact)
  if (op === "get" && value.length === 2 && typeof value[1] === "string")
    return child(1, label === "值" ? "字段" : label, { type: "string" }, true, compact)
  if (value.length === 1)
    return <div className="py-1 text-body-sm text-muted-foreground">{names[op] ?? op}</div>

  const content = ranged ? (
    <>
      {input?.[0] !== "zoom" && child(interpolated ? 2 : 1, "依据字段 / 数值", { type: "number" })}
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="shrink-0 text-muted-foreground">变化方式</span>
        {interpolated ? (
          <div className="w-36">
            <InputSelect
              aria-label="插值方式"
              value={value[1][0]}
              options={[
                ["linear", "线性渐变"],
                ["exponential", "指数渐变"],
                ["cubic-bezier", "贝塞尔曲线"],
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
          <span>阶梯分段</span>
        )}
      </div>
      {interpolated && Array.isArray(value[1]) && value[1].length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          {value[1].slice(1).map((n: unknown, i: number) => (
            <ExpressionForm
              key={i}
              label={
                value[1][0] === "exponential"
                  ? "指数底数"
                  : ["控制点 X1", "控制点 Y1", "控制点 X2", "控制点 Y2"][i]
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
          <div className="text-body-sm text-muted-foreground">低于首个分段</div>
          {child(2, "默认值", spec, false, true)}
        </div>
      )}
      {rows(3, value.length, "阈值", { type: "number" }, interpolated ? 2 : 1)}
    </>
  ) : op === "match" ? (
    <>
      {child(1, "分类字段")}
      {rows(2, value.length - 1, "匹配值", undefined, 1)}
      <div className="border-t border-border pt-3">
        {child(value.length - 1, "其他属性值", spec)}
      </div>
    </>
  ) : op === "case" ? (
    <>
      {Array.from({ length: (value.length - 2) / 2 }, (_, n) => {
        const i = 1 + n * 2
        return (
          <div key={i} className="overflow-hidden rounded-lg border border-border bg-background">
            <div className="flex items-center justify-between bg-muted/50 px-2 py-1 text-body-sm font-medium">
              <span>{embedded ? `规则 ${n + 1} · 当以下条件成立` : `规则 ${n + 1}`}</span>
              <div className="flex items-center">
                {[-1, 1].map((direction) => (
                  <Button
                    key={direction}
                    size="icon-sm"
                    variant="ghost"
                    aria-label={direction < 0 ? "上移规则" : "下移规则"}
                    title={direction < 0 ? "上移规则" : "下移规则"}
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
                  label="删除规则"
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
                  {filter ? i18n.t("Filter condition") : spec?.type === "color" ? "使用颜色" : "使用样式值"}
                </div>
                {child(i + 1, `输出值 ${n + 1}`, spec, false, true)}
              </div>
            </div>
          </div>
        )
      })}
      <Button size="sm" variant="ghost" onClick={() => addPair(value.length - 1)}>
        <IconPlus data-icon="inline-start" stroke={1.75} />
        添加规则
      </Button>
      <div className="border-t border-border pt-3">{child(value.length - 1, "其他情况", spec)}</div>
    </>
  ) : (
    value.slice(1).map((_: unknown, n: number) => {
      const i = n + 1
      if (filterGroupExpression) {
        return <Condition key={i} inline value={value[i]} onChange={(next) => update(i, next)} />
      }
      const title =
        ["get", "has", "feature-state"].includes(op) && i === 1
          ? "字段名称"
          : op === "var" || (op === "let" && i % 2 === 1 && i < value.length - 1)
            ? "变量名称"
            : op === "coalesce"
              ? `候选值 ${i}`
              : op === "concat"
                ? `文本片段 ${i}`
                : `参数 ${i}`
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
              emptyText={i18n.t("No results found.")}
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
    const summary = predicate ? describeFilter(value, i18n.t) : description(value)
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
              filter ? (op === "case" ? "按顺序匹配，使用首个满足条件的分支。" : "达到分段数值时，切换到对应过滤条件。") : op === "case"
                ? "按顺序匹配，使用首个满足条件的样式。"
                : interpolated
                  ? "分段之间平滑变化，范围外沿用端点值。"
                  : "达到分段数值时，切换到对应样式。"
            }
          >
            <Button variant="ghost" size="icon-xs" aria-label={`${mode}说明`}>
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
