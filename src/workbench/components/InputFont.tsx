import { Button } from "../ui/components/button"
import { InputFont as FontStackInput, type InputFontProps } from "../ui/blocks/form-inputs/index"
import { useTranslation } from "react-i18next"
import InputSelect from "./InputSelect"
import { useEditorUiStore } from "../lib/store/editor-ui-store"
export type { InputFontProps }

export default function InputFont(props: InputFontProps) {
  const { t } = useTranslation()
  const names = useEditorUiStore((state) => state.fontNames)
  const fonts = useEditorUiStore((state) => state.spec.$root?.glyphs?.values)
  const label = (uid: string) => (Object.hasOwn(names, uid) ? names[uid] : uid)
  const available = [
    ...new Set(
      Object.keys(names).length
        ? Object.keys(names)
        : props.fonts?.length
          ? props.fonts
          : Array.isArray(fonts)
            ? fonts
            : [],
    ),
  ] as string[]
  if (available.length) {
    const values = Array.isArray(props.value) ? props.value : []
    return (
      <div className="flex flex-col gap-2" style={props.style}>
        {[...values, ""].map((value, index) => (
          <InputSelect
            key={index}
            aria-label={props["aria-label"] || props.name}
            value={value}
            options={[
              ["", t(index < values.length ? "Remove font" : "Choose font from source")],
              ...[...new Set([...available, ...(value ? [value] : [])])].map(
                (uid): [string, string] => [uid, label(uid)],
              ),
            ]}
            onChange={(next) => {
              const updated = [...values]
              updated[index] = next
              props.onChange(updated.filter(Boolean))
            }}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2" style={props.style}>
      <p className="text-body-sm text-muted-foreground">
        {t("Font list unavailable. Enter a font name supported by the glyph source.")}
      </p>
      <FontStackInput {...props} fonts={[]} />
      <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={() => useEditorUiStore.getState().setActiveSideView("fonts")}
      >
        {t("Manage fonts")}
      </Button>
    </div>
  )
}
