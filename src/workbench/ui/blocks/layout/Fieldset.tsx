import { FieldAccessibilityContext } from "../../lib/field-accessibility"
import React, { type PropsWithChildren, type ReactElement, type ReactNode } from "react"
import { cn } from "../../lib/utils"

export type FieldsetProps = PropsWithChildren & {
  label?: ReactNode
  /** Full label node; when set it replaces the default `<label>{label}</label>`. */
  labelSlot?: ReactNode
  action?: ReactElement
  error?: { message: string }
  className?: string
}

/** Grouped section with a top hairline + label/action header. Label is slot-driven. */
export const Fieldset: React.FC<FieldsetProps> = (props) => {
  const labelId = React.useId()
  const errorId = React.useId()
  const rootRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const input = rootRef.current?.querySelector<HTMLElement>(
      "input:not([type=hidden]), textarea, [role=combobox], [role=checkbox]",
    )
    const label = rootRef.current?.querySelector<HTMLLabelElement>("label")
    if (input?.id && label) label.htmlFor = input.id
  })
  return (
    <FieldAccessibilityContext.Provider
      value={{ labelId, errorId: props.error ? errorId : undefined }}
    >
      <div ref={rootRef} className="w-full" data-invalid={props.error ? true : undefined}>
        <fieldset
          className={cn(
            "flex flex-col gap-2 border-t border-border/60 pt-3 first:border-t-0 first:pt-0",
            { "text-destructive": props.error },
            props.className,
          )}
          aria-labelledby={labelId}
        >
          <div className="flex items-start justify-between gap-3">
            <div id={labelId} className="min-w-0 flex-1">
              {props.labelSlot ?? (
                <label className="block text-body-md leading-tight font-medium text-muted-foreground">
                  {props.label}
                </label>
              )}
            </div>
            {props.action && <div className="shrink-0">{props.action}</div>}
          </div>

          <div className="flex flex-col gap-2">{props.children}</div>
        </fieldset>
        {props.error && (
          <p id={errorId} role="alert" className="text-body-sm text-destructive">
            {props.error.message}
          </p>
        )}
      </div>
    </FieldAccessibilityContext.Provider>
  )
}
