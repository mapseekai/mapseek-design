import { IconTrash } from "@tabler/icons-react"
import capitalize from "lodash.capitalize"
import React, { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import InputColor from "./InputColor"
import InputEnum from "./InputEnum"
import InputUrl from "./InputUrl"

export type InputDynamicArrayProps = {
  value?: (string | number | undefined)[]
  type?: "url" | "number" | "enum" | "string" | "color"
  default?: (string | number | undefined)[]
  onChange?(values: (string | number | undefined)[] | undefined): unknown
  style?: React.CSSProperties
  fieldSpec?: {
    type?: string
    minimum?: number
    maximum?: number
    values?: Record<string, unknown> | unknown[]
  }
  "aria-label"?: string
  label: string
}

const DeleteValueInputButton: React.FC<{ onClick?(): void }> = ({ onClick }) => {
  const { t } = useTranslation()
  return (
    <Button
      type="button"
      variant="destructive"
      size="icon-sm"
      onClick={onClick}
      title={t("Remove array item")}
      aria-label={t("Remove array item")}
    >
      <IconTrash stroke={1.75} />
    </Button>
  )
}

const EMPTY_VALUES: NonNullable<InputDynamicArrayProps["value"]> = []

const InputDynamicArray: React.FC<InputDynamicArrayProps> = (props) => {
  const { t } = useTranslation()
  // Guard against a non-array value: during a function-conversion the parent
  // briefly feeds us a `{ stops: ... }` object before its dataType state
  // catches up and swaps in ZoomProperty/DataProperty. .map would crash
  // here, so coerce to [] in that case.
  const { onChange } = props
  const values = Array.isArray(props.value)
    ? props.value
    : Array.isArray(props.default)
      ? props.default
      : EMPTY_VALUES

  const changeValue = useCallback(
    (idx: number, newValue: string | number | undefined) => {
      const nextValues = [...values]
      nextValues[idx] = newValue
      onChange?.(nextValues)
    },
    [values, onChange],
  )

  const addValue = useCallback(() => {
    const nextValues = [...values]
    if (props.type === "number") {
      nextValues.push(0)
    } else if (props.type === "url") {
      nextValues.push("")
    } else if (props.type === "enum") {
      const firstValue = Object.keys(props.fieldSpec?.values || {})[0]
      nextValues.push(firstValue)
    } else if (props.type === "color") {
      nextValues.push("#000000")
    } else {
      nextValues.push("")
    }
    onChange?.(nextValues)
  }, [values, props.type, props.fieldSpec, onChange])

  const deleteValue = useCallback(
    (idx: number) => {
      const nextValues = [...values]
      nextValues.splice(idx, 1)
      onChange?.(nextValues)
    },
    [values, onChange],
  )

  const inputs = values.map((v, i) => {
    const ariaLabel = props["aria-label"] || props.label
    const stringValue = v === undefined ? undefined : String(v)
    let input

    if (props.type === "url") {
      input = (
        <InputUrl
          value={stringValue ?? ""}
          onChange={(next) => changeValue(i, next)}
          aria-label={ariaLabel}
        />
      )
    } else if (props.type === "number") {
      input = (
        <InputNumber
          value={typeof v === "number" ? v : undefined}
          onChange={(next) => changeValue(i, next)}
          aria-label={ariaLabel}
          min={props.fieldSpec?.minimum}
          max={props.fieldSpec?.maximum}
          className="w-24"
        />
      )
    } else if (props.type === "enum") {
      const options = Object.keys(props.fieldSpec?.values || {}).map((ov) => [
        ov,
        t(capitalize(ov)),
      ]) as [string, string][]
      input = (
        <InputEnum
          options={options}
          value={stringValue}
          onChange={(next) => changeValue(i, next)}
          aria-label={ariaLabel}
        />
      )
    } else if (props.type === "color") {
      input = (
        <InputColor
          value={stringValue}
          onChange={(next) =>
            changeValue(i, typeof next === "string" || typeof next === "number" ? next : undefined)
          }
          aria-label={ariaLabel}
        />
      )
    } else {
      input = (
        <InputString
          value={stringValue}
          onChange={(next) => changeValue(i, next)}
          aria-label={ariaLabel}
        />
      )
    }

    return (
      <div key={i} className="group flex items-center gap-2">
        <div className="min-w-0 flex-1">{input}</div>
        <div className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <DeleteValueInputButton onClick={() => deleteValue(i)} />
        </div>
      </div>
    )
  })

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2">{inputs}</div>
      <Button type="button" variant="outline" size="sm" className="w-full justify-center" onClick={addValue}>
        {t("Add value")}
      </Button>
    </div>
  )
}

export default InputDynamicArray
