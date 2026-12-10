import { IconTrash } from "@tabler/icons-react"
import capitalize from "lodash.capitalize"
import React, { useCallback } from "react"
import { useTranslation } from "react-i18next"

import { InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import InputButton from "./InputButton"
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
    values?: any
  }
  "aria-label"?: string
  label: string
}

const DeleteValueInputButton: React.FC<{ onClick?(): void }> = ({ onClick }) => {
  const { t } = useTranslation()
  return (
    <InputButton
      variant="destructive"
      className="flex items-center justify-center"
      onClick={onClick}
      title={t("Remove array item")}
      aria-label={t("Remove array item")}
    >
      <IconTrash stroke={1.75} className="h-4 w-4" />
    </InputButton>
  )
}

const InputDynamicArray: React.FC<InputDynamicArrayProps> = (props) => {
  const { t } = useTranslation()
  // Guard against a non-array value: during a function-conversion the parent
  // briefly feeds us a `{ stops: ... }` object before its dataType state
  // catches up and swaps in ZoomProperty/DataProperty. .map would crash
  // here, so coerce to [] in that case.
  const values = Array.isArray(props.value)
    ? props.value
    : Array.isArray(props.default)
      ? props.default
      : []

  const changeValue = useCallback(
    (idx: number, newValue: string | number | undefined) => {
      const nextValues = [...values]
      nextValues[idx] = newValue
      props.onChange?.(nextValues)
    },
    [values, props.onChange],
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
    props.onChange?.(nextValues)
  }, [values, props.type, props.fieldSpec, props.onChange])

  const deleteValue = useCallback(
    (idx: number) => {
      const nextValues = [...values]
      nextValues.splice(idx, 1)
      props.onChange?.(nextValues)
    },
    [values, props.onChange],
  )

  const inputs = values.map((v, i) => {
    let input
    const commonProps = {
      value: v as any,
      onChange: (next: any) => changeValue(i, next),
      "aria-label": props["aria-label"] || props.label,
    }

    if (props.type === "url") {
      input = <InputUrl {...commonProps} />
    } else if (props.type === "number") {
      input = (
        <InputNumber
          {...commonProps}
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
      input = <InputEnum options={options} {...commonProps} />
    } else if (props.type === "color") {
      input = <InputColor {...commonProps} />
    } else {
      input = <InputString {...commonProps} />
    }

    return (
      <div key={i} className="group flex items-center gap-2">
        <div className="w-auto min-w-0">{input}</div>
        <div className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <DeleteValueInputButton onClick={() => deleteValue(i)} />
        </div>
      </div>
    )
  })

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2">{inputs}</div>
      <InputButton variant="outline" className="w-full justify-center" onClick={addValue}>
        {t("Add value")}
      </InputButton>
    </div>
  )
}

export default InputDynamicArray
