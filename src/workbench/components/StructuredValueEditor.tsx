import type { StyleFieldSpec } from "../../style-spec-types"
import { IconArrowBackUp, IconPlus, IconTrash } from "@tabler/icons-react"
import { DisclosureSection } from "./DisclosureSection"
import { InputNumber, InputString } from "../ui/blocks/form-inputs/index"
import { Button } from "../ui/components/button"
import capitalize from "lodash.capitalize"
import { useTranslation } from "react-i18next"
import { validateSpecValue } from "../../spec-validation"
import Block from "./Block"
import { Disclosure, ExpressionForm, description } from "./ExpressionForm"
import InputArray from "./InputArray"
import InputColor from "./InputColor"
import InputFont from "./InputFont"
import InputJson from "./InputJson"
import InputSelect from "./InputSelect"

const projections = ["mercator", "globe", "vertical-perspective"]
const anchors = [
  "center",
  "left",
  "right",
  "top",
  "bottom",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
]
export function AnchorOffsetsEditor({
  value,
  onChange,
}: {
  value?: unknown[]
  onChange(value: unknown[]): void
}) {
  const { t } = useTranslation()
  const entries = Array.isArray(value) ? value : []
  const update = (index: number, next: unknown) => {
    const result = [...entries]
    result[index] = next
    onChange(result)
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {entries.length > 0 && (
        <div className="grid grid-cols-anchor-fields items-center gap-2 text-body-sm text-muted-foreground">
          <span>{t("Anchor")}</span>
          <div className="grid grid-cols-2 gap-2"><span>{t("X")}</span><span>{t("Y")}</span></div>
          <span />
          {entries.filter((_, i) => i % 2 === 0).map((anchor, i) => (
            <div key={i} className="col-span-full grid grid-cols-subgrid items-center text-foreground">
              <InputSelect
                aria-label={t("Anchor")}
                value={String(anchor ?? "")}
                options={anchors.map((key) => [key, t(capitalize(key))] as [string, string])}
                onChange={(next) => update(i * 2, next)}
              />
              <InputArray
                aria-label={t("Offset")}
                type="number"
                length={2}
                itemLabels={[t("X"), t("Y")]}
                hideItemLabels
                value={entries[i * 2 + 1] as number[] | undefined}
                onChange={(next) => update(i * 2 + 1, next ?? [0, 0])}
              />
              <Button type="button" size="icon-sm" variant="destructive-ghost"
                aria-label={t("Remove anchor")} title={t("Remove anchor")}
                onClick={() => onChange(entries.filter((_, index) => index < i * 2 || index >= i * 2 + 2))}>
                <IconTrash size={14} />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Button type="button" size="sm" variant="dashed" className="w-full" onClick={() => onChange([...entries, "center", [0, 0]])}>
        <IconPlus size={14} />{t("Add anchor")}
      </Button>
    </div>
  )
}

export function ProjectionEditor({
  value = "mercator",
  onChange,
}: {
  value?: unknown
  onChange(value: unknown): void
}) {
  const { t } = useTranslation()
  const blend = Array.isArray(value)
  return (
    <div className="flex flex-col gap-2">
      <InputSelect
        aria-label={t("Projection mode")}
        value={blend ? "blend" : "single"}
        options={[
          ["single", t("Single projection")],
          ["blend", t("Blend projections")],
        ]}
        onChange={(mode) => {
          if (mode === (blend ? "blend" : "single")) return
          onChange(mode === "blend" ? [value, "globe", 0] : Array.isArray(value) ? value[0] : value)
        }}
      />
      {blend ? (
        <>
          <InputSelect
            aria-label={t("From projection")}
            value={String(value[0] ?? "mercator")}
            options={projections}
            onChange={(next) => onChange([next, value[1], value[2]])}
          />
          <InputSelect
            aria-label={t("To projection")}
            value={String(value[1] ?? "globe")}
            options={projections}
            onChange={(next) => onChange([value[0], next, value[2]])}
          />
          <InputNumber
            aria-label={t("Projection blend")}
            value={typeof value[2] === "number" ? value[2] : undefined}
            min={0}
            max={1}
            onChange={(next) => {
              if (next !== undefined) onChange([value[0], value[1], next])
            }}
          />
        </>
      ) : (
        <InputSelect
          aria-label={t("Projection")}
          value={typeof value === "string" ? value : "mercator"}
          options={projections}
          onChange={onChange}
        />
      )}
    </div>
  )
}

/** Edit recognized expression shapes without rewriting arbitrary imported expressions. */
export function StructuredExpressionEditor({
  value,
  spec,
  onChange,
}: {
  value: unknown
  spec?: StyleFieldSpec
  onChange(value: unknown): void
}) {
  const { t } = useTranslation()
  if (spec?.type === "formatted" && Array.isArray(value) && value[0] === "format") {
    const update = (index: number, next: unknown) => {
      const result = [...value]
      result[index] = next
      onChange(result)
    }
    // Section options are optional; adjacent content entries are separate sections.
    const sections: { index: number; hasOptions: boolean }[] = []
    for (let index = 1; index < value.length; index++) {
      const next = value[index + 1]
      const hasOptions = next !== null && typeof next === "object" && !Array.isArray(next)
      sections.push({ index, hasOptions })
      if (hasOptions) index++
    }
    return (
      <div className="flex flex-col gap-3">
        {sections.map(({ index, hasOptions }, i) => {
          const content = value[index]
          const options = (hasOptions ? value[index + 1] : {}) as Record<string, unknown>
          const withOptions = (next: unknown) => {
            const result = [...value]
            result.splice(index + 1, hasOptions ? 1 : 0, next)
            return result
          }
          const option = (key: string, next: unknown) => {
            const result = { ...options }
            if (next === undefined || next === "") delete result[key]
            else result[key] = next
            onChange(withOptions(result))
          }
          const editor = (
            <div className="flex flex-col gap-2 border-b border-border pb-2">
              <Block label={`${t("Text section")} ${i + 1}`} wideMode>
                {typeof content === "string" ? (
                  <InputString
                    aria-label={t("Section text")}
                    value={content}
                    onChange={(next) => update(index, next ?? "")}
                  />
                ) : (
                  <ExpressionForm
                    label={t("Section text")}
                    value={content}
                    onChange={(next) => update(index, next)}
                  />
                )}
              </Block>
              <Block
                label={Array.isArray(options["font-scale"]) ? undefined : t("Font scale")}
                wideMode={Array.isArray(options["font-scale"])}
              >
                {Array.isArray(options["font-scale"]) ? (
                  <ExpressionForm
                    label={t("Font scale")}
                    compact
                    spec={{ type: "number" }}
                    value={options["font-scale"]}
                    onChange={(next) => option("font-scale", next)}
                  />
                ) : (
                  <InputNumber
                    aria-label={t("Font scale")}
                    value={typeof options["font-scale"] === "number" ? options["font-scale"] : undefined}
                    onChange={(next) => option("font-scale", next)}
                  />
                )}
              </Block>
              <Block label={t("Section fonts")} wideMode>
                {options["text-font"] === undefined ||
                (Array.isArray(options["text-font"]) && options["text-font"][0] === "literal") ? (
                  <InputFont
                    name="section-fonts"
                    value={
                      Array.isArray(options["text-font"])
                        ? (options["text-font"][1] as string[])
                        : []
                    }
                    fonts={[]}
                    onChange={(next) =>
                      option("text-font", next?.length ? ["literal", next] : undefined)
                    }
                  />
                ) : (
                  <ExpressionForm
                    label={t("Section fonts")}
                    spec={{ type: "array", value: "string" }}
                    value={options["text-font"]}
                    onChange={(next) => option("text-font", next)}
                  />
                )}
              </Block>
              <Block
                label={Array.isArray(options["text-color"]) ? undefined : t("Section color")}
                wideMode={Array.isArray(options["text-color"])}
                action={
                  options["text-color"] !== undefined ? (
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t("Inherit text color")}
                      title={t("Inherit text color")}
                      onClick={() => option("text-color", undefined)}
                    >
                      <IconArrowBackUp size={14} stroke={1.75} />
                    </Button>
                  ) : undefined
                }
              >
                {Array.isArray(options["text-color"]) ? (
                  <ExpressionForm
                    label={t("Section color")}
                    compact
                    spec={{ type: "color" }}
                    value={options["text-color"]}
                    onChange={(next) => option("text-color", next)}
                  />
                ) : options["text-color"] === undefined ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => option("text-color", "#000000")}
                  >
                    {t("Override text color")}
                  </Button>
                ) : (
                  <InputColor
                    value={typeof options["text-color"] === "string" ? options["text-color"] : undefined}
                    onChange={(next) => option("text-color", next)}
                  />
                )}
              </Block>
              <DisclosureSection title={t("Section fonts and options")}>
                <InputJson
                  lintType="json"
                  bufferPath={["layout", "text-field", "section", String(i)]}
                  value={options}
                  validateValue={(next) =>
                    validateSpecValue(withOptions(next), spec, "text-field", "layout")
                  }
                  onChange={(next) => onChange(withOptions(next))}
                />
              </DisclosureSection>
              <Button
                size="sm"
                variant="ghost"
                disabled={sections.length <= 1}
                onClick={() =>
                  onChange(
                    value.filter(
                      (_: unknown, j: number) => j !== index && (!hasOptions || j !== index + 1),
                    ),
                  )
                }
              >
                {t("Remove section")}
              </Button>
            </div>
          )
          const complex =
            Array.isArray(content) && !["get", "image", "literal"].includes(content[0])
          return complex ? (
            <Disclosure key={i} title={`${t("Text section")} ${i + 1} · ${description(content)}`}>
              {editor}
            </Disclosure>
          ) : (
            <div key={i}>{editor}</div>
          )
        })}
        <Button size="sm" variant="outline" onClick={() => onChange([...value, "", {}])}>
          {t("Add text section")}
        </Button>
      </div>
    )
  }
  if (spec?.type === "resolvedImage") {
    const images: unknown[][] | null =
      Array.isArray(value) && value[0] === "image"
        ? [value]
        : Array.isArray(value) &&
            value[0] === "coalesce" &&
            value.slice(1).every((item) => Array.isArray(item) && item[0] === "image")
          ? (value.slice(1) as unknown[][])
          : null
    if (!images) return null
    const emit = (items: unknown[][]) =>
      onChange(items.length === 1 ? items[0] : ["coalesce", ...items])
    return (
      <div className="flex flex-col gap-2">
        {images.map((item, index: number) => (
          <div key={index} className="flex flex-col gap-2">
            <Block label={`${t("Image name")} ${index + 1}`} wideMode>
              {typeof item[1] === "string" ? (
                <InputString
                  aria-label={t("Image name")}
                  value={item[1]}
                  onChange={(next) =>
                    emit(
                      images.map((image, i: number) =>
                        i === index ? ["image", next ?? "", ...image.slice(2)] : image,
                      ),
                    )
                  }
                />
              ) : (
                <ExpressionForm
                  label={t("Image name")}
                  value={item[1]}
                  onChange={(next) =>
                    emit(
                      images.map((image, i: number) =>
                        i === index ? ["image", next, ...image.slice(2)] : image,
                      ),
                    )
                  }
                />
              )}
            </Block>
            <Button
              size="sm"
              variant="ghost"
              disabled={images.length <= 1}
              onClick={() => emit(images.filter((_, i: number) => i !== index))}
            >
              {t("Remove image")}
            </Button>
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => emit([...images, ["image", ""]])}>
          {t("Add fallback image")}
        </Button>
      </div>
    )
  }
  return null
}
