import { FieldAccessibilityContext } from "../../lib/field-accessibility"
import React, { useRef, type CSSProperties, type PropsWithChildren, type ReactNode } from "react"
import { cn } from "../../lib/utils"
import { Label } from "../../components/label"

export type BlockProps = PropsWithChildren & {
  "data-wd-key"?: string
  label?: ReactNode
  /** Full label node; when set it replaces the default `<Label>{label}</Label>`. */
  labelSlot?: ReactNode
  action?: React.ReactElement
  /** `after`: single-row `label | control | action`; `before` (default) keeps the legacy order. */
  actionPosition?: "before" | "after"
  style?: CSSProperties
  wideMode?: boolean
  inline?: boolean
  error?: { message: string }
  className?: string
}

/**
 * Wrap a control with a label, action, and content area. Three layouts:
 * `wideMode` (label+action header above content), `inline`, or default
 * three-column. Label rendering is slot-driven (`labelSlot`) so callers can
 * inject a doc-aware label without coupling this block. See BLOCKS-EXTRACTION.md § layout.
 */
export const Block: React.FC<BlockProps> = (props) => {
  const blockElRef = useRef<HTMLDivElement>(null)

  const trailing = props.actionPosition === "after" && !props.wideMode
  const containerClasses = cn(
    "w-full",
    {
      "flex flex-col gap-1.5 py-1": props.wideMode,
      "flex items-center gap-2 py-1": props.inline,
      "flex items-start gap-2 py-1": !props.wideMode && !props.inline,
      "text-destructive": props.error,
    },
    props.className,
  )

  const labelNode = props.labelSlot ?? (
    <Label tone={props.error ? "destructive" : "muted"}>{props.label}</Label>
  )

  const labelId = React.useId()
  const errorId = React.useId()
  const rootRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const input = rootRef.current?.querySelector<HTMLElement>(
      "input:not([type=hidden]), textarea, [role=combobox], [role=checkbox]",
    )
    const label = rootRef.current?.querySelector<HTMLLabelElement>("label")
    if (input?.id && label) label.htmlFor = input.id
  }, [labelId])
  return (
    <FieldAccessibilityContext.Provider
      value={{ labelId, errorId: props.error ? errorId : undefined }}
    >
      <div ref={rootRef} className="w-full" data-invalid={props.error ? true : undefined}>
        <div style={props.style} data-wd-key={props["data-wd-key"]} className={containerClasses}>
          {props.wideMode ? (
            <>
              {/* wideMode: label + action share a header row, content below */}
              <div className="flex items-center justify-between gap-2 overflow-visible">
                <div id={labelId} className="maputnik-input-block-label min-w-0 flex-1">
                  {labelNode}
                </div>
                {props.action && (
                  <div className="maputnik-input-block-action !w-auto !flex-none !basis-auto overflow-visible">
                    {props.action}
                  </div>
                )}
              </div>
              <div className="maputnik-input-block-content w-full min-w-0" ref={blockElRef}>
                {props.children}
              </div>
            </>
          ) : (
            <>
              {/* inline / default: three-column horizontal */}
              <div
                id={labelId}
                className={cn("maputnik-input-block-label shrink-0", {
                  "w-[100px] leading-tight": trailing,
                  "w-auto min-w-[72px]": props.inline && !trailing,
                  "w-[96px]": !props.inline && !trailing,
                  "pt-0.5": !props.inline && !trailing,
                })}
              >
                {labelNode}
              </div>

              {props.action && !trailing ? (
                <div
                  className={cn("maputnik-input-block-action shrink-0 text-right", {
                    "self-center": props.inline,
                    "self-start pt-0.5": !props.inline,
                  })}
                >
                  {props.action}
                </div>
              ) : null}

              <div
                className={cn("maputnik-input-block-content", {
                  "min-w-0 flex-1": true,
                })}
                ref={blockElRef}
              >
                {props.children}
              </div>

              {props.action && trailing ? (
                <div className="maputnik-input-block-action flex shrink-0 items-center justify-end gap-0.5 self-center">
                  {props.action}
                </div>
              ) : null}
            </>
          )}
        </div>
        {props.error && (
          <p id={errorId} role="alert" className="text-body-sm text-destructive">
            {props.error.message}
          </p>
        )}
      </div>
    </FieldAccessibilityContext.Provider>
  )
}
