import { createContext, useContext, useId, useMemo } from "react"
export const FieldAccessibilityContext = createContext<{ labelId?: string; errorId?: string }>({})

export function useFieldIds(hasError: boolean) {
  const labelId = useId()
  const errorId = useId()
  return useMemo(() => ({ labelId, errorId: hasError ? errorId : undefined }), [labelId, errorId, hasError])
}

export function useFieldAccessibility<
  T extends {
    id?: string
    "aria-label"?: string
    "aria-labelledby"?: string
    "aria-describedby"?: string
    "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling"
  },
>(props: T) {
  const field = useContext(FieldAccessibilityContext)
  const id = useId()
  return {
    id: props.id ?? id,
    "aria-labelledby":
      props["aria-labelledby"] ?? (props["aria-label"] ? undefined : field.labelId),
    "aria-describedby":
      [props["aria-describedby"], field.errorId].filter(Boolean).join(" ") || undefined,
    "aria-invalid": props["aria-invalid"] ?? (field.errorId ? true : undefined),
  } as const
}
