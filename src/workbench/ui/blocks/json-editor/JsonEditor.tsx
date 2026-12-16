import { Component, type ReactNode } from "react"
import { Textarea } from "../../components/textarea"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import CodeMirror from "@uiw/react-codemirror"
import { autocompletion } from "@codemirror/autocomplete"
import { json, jsonParseLinter } from "@codemirror/lang-json"
import {
  bracketMatching,
  foldGutter,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language"
import { lintGutter, linter } from "@codemirror/lint"
import { highlightSelectionMatches } from "@codemirror/search"
import { EditorState, type Extension } from "@codemirror/state"
import { EditorView, lineNumbers } from "@codemirror/view"
import { tags } from "@lezer/highlight"
import stringifyPretty from "json-stringify-pretty-compact"
import { cn } from "../../lib/utils"

export type JsonEditorTheme = "app" | "light" | "dark" | "none" | Extension

export interface JsonEditorProps {
  value: unknown
  fullDocument?: boolean
  onChange(value: unknown): void
  title?: string | null
  ariaLabel?: string
  className?: string
  editorClassName?: string
  headerClassName?: string
  titleClassName?: string
  theme?: JsonEditorTheme
  onFocus?(): void
  onBlur?(): void
  withScroll?: boolean
  validate?(value: unknown): string[]
  onValidationChange?(messages: string[]): void
}

const appJsonEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
    fontFamily: "var(--font-mono)",
    fontSize: "var(--text-body-md)",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.5",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "8px 0",
    caretColor: "var(--foreground)",
  },
  ".cm-line": {
    padding: "0 12px 0 8px",
  },
  ".cm-gutters": {
    backgroundColor: "var(--muted)",
    color: "var(--muted-foreground)",
    borderRight: "1px solid var(--border)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "32px",
    padding: "0 8px 0 6px",
  },
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 5px",
  },
  ".cm-gutter-lint": {
    width: "2px",
  },
  ".cm-gutter-lint .cm-gutterElement": {
    minWidth: "2px",
    padding: "0",
    overflow: "hidden",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--selection-bg)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--selection-bg)",
    color: "var(--foreground)",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "var(--selection-bg-mid)",
  },
  "&.cm-focused": {
    outline: "none",
  },
  "&.cm-focused .cm-cursor": {
    borderLeftColor: "var(--foreground)",
  },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--selection-bg-deep)",
    outline: "1px solid var(--primary)",
  },
  ".cm-tooltip": {
    border: "1px solid var(--border)",
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
  },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--selection-bg)",
    color: "var(--foreground)",
  },
  ".cm-diagnostic-error": {
    borderLeftColor: "var(--destructive)",
  },
  ".cm-lintRange-error": {
    backgroundImage:
      "linear-gradient(45deg, transparent 65%, var(--destructive) 80%, transparent 90%)",
  },
})

const appJsonHighlightStyle = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.propertyName, color: "var(--primary)" },
    { tag: tags.string, color: "var(--json-string)" },
    { tag: tags.number, color: "var(--json-number)" },
    { tag: tags.bool, color: "var(--cat-4)" },
    { tag: tags.null, color: "var(--muted-foreground)" },
    { tag: tags.punctuation, color: "var(--muted-foreground)" },
  ]),
)

function formatJsonValue(value: unknown) {
  return stringifyPretty(value === undefined ? {} : value, {
    indent: 2,
    maxLength: 40,
  })
}

type JsonValidation = {
  value: unknown
  messages: string[]
  invalidSyntax: boolean
}

const lintSyntax = jsonParseLinter()

function createJsonValidator(validate: JsonEditorProps["validate"]) {
  let cached: { code: string; result: JsonValidation } | undefined
  return (code: string) => {
    if (cached?.code === code) return cached.result

    let value: unknown
    let invalidSyntax = true
    let messages: string[]
    try {
      value = JSON.parse(code)
      invalidSyntax = false
      messages = validate?.(value) ?? []
    } catch (error) {
      messages = [error instanceof Error ? error.message : String(error)]
    }
    const result = { value, messages, invalidSyntax }
    cached = { code, result }
    return result
  }
}

class EditorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function JsonEditor({
  value,
  fullDocument = false,
  onChange,
  title = null,
  ariaLabel = "JSON editor",
  className,
  editorClassName,
  headerClassName,
  titleClassName,
  theme = "app",
  onFocus,
  onBlur,
  withScroll = false,
  validate,
  onValidationChange,
}: JsonEditorProps) {
  // The compact formatter re-serializes each subtree. For full styles, use
  // one native pass and keep numeric coordinate pairs together on one line.
  const formattedValue = useMemo(() => {
    if (!fullDocument) return formatJsonValue(value)
    return JSON.stringify(value ?? {}, null, 2).replace(
      /\[\n +([-+0-9.eE]+),\n +([-+0-9.eE]+)\n +\]/g,
      "[$1, $2]",
    )
  }, [value, fullDocument])
  const [code, setCode] = useState(formattedValue)
  const [isFocused, setIsFocused] = useState(false)
  const isFocusedRef = useRef(false)
  const formattedValueRef = useRef(code)
  const pendingFormattedValueRef = useRef<{ code: string } | null>(null)

  const getValidation = useMemo(() => createJsonValidator(validate), [validate])
  const extensions = useMemo(
    () => [
      lineNumbers(),
      foldGutter(),
      indentOnInput(),
      bracketMatching(),
      autocompletion(),
      highlightSelectionMatches(),
      json(),
      lintGutter(),
      linter((view) => {
        const { messages, invalidSyntax } = getValidation(view.state.doc.toString())
        if (invalidSyntax) return lintSyntax(view)
        return messages.map((message) => ({
          from: 0,
          to: view.state.doc.length,
          severity: "error" as const,
          message,
        }))
      }),
      theme === "app" ? [appJsonEditorTheme, appJsonHighlightStyle] : [],
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": ariaLabel, tabindex: "0" }),
    ],
    [theme, getValidation, ariaLabel],
  )
  const { messages } = getValidation(code)
  const messageKey = JSON.stringify(messages)
  useEffect(() => {
    onValidationChange?.(JSON.parse(messageKey) as string[])
  }, [messageKey, onValidationChange])

  const codeMirrorTheme = theme === "app" ? "none" : theme

  useLayoutEffect(() => {
    if (formattedValueRef.current !== formattedValue) {
      const hasInvalidDraft =
        isFocusedRef.current && code !== formattedValueRef.current && messages.length > 0
      formattedValueRef.current = formattedValue
      pendingFormattedValueRef.current = hasInvalidDraft ? null : { code: formattedValue }
    }

    const pending = pendingFormattedValueRef.current
    if (isFocused || !pending) return

    queueMicrotask(() => {
      if (isFocusedRef.current || pendingFormattedValueRef.current !== pending) return
      pendingFormattedValueRef.current = null
      setCode(pending.code)
    })
  }, [code, formattedValue, isFocused, messages.length])

  const handleChange = useCallback(
    (nextCode: string) => {
      pendingFormattedValueRef.current = null
      setCode(nextCode)
      const result = getValidation(nextCode)
      if (result.messages.length === 0) onChange(result.value)
    },
    [getValidation, onChange],
  )

  const handleFocus = useCallback(() => {
    isFocusedRef.current = true
    setIsFocused(true)
    onFocus?.()
  }, [onFocus])

  const handleBlur = useCallback(() => {
    isFocusedRef.current = false
    setIsFocused(false)
    onBlur?.()
  }, [onBlur])

  return (
    <fieldset
      className={cn(
        "relative flex h-90 max-h-full min-h-0 w-full flex-col overflow-hidden border border-input bg-background",
        withScroll && "h-full",
        className,
      )}
      data-wd-key="json-editor"
      aria-label={ariaLabel}
    >
      {title !== null ? (
        <div
          className={cn(
            "flex h-8 shrink-0 items-center border-b border-border bg-muted/40 px-3",
            headerClassName,
          )}
        >
          <span
            className={cn(
              "font-mono text-body-sm leading-none font-semibold tracking-section text-muted-foreground uppercase",
              titleClassName,
            )}
          >
            {title}
          </span>
        </div>
      ) : null}
      {messages.length > 0 && (
        <div role="alert" className="max-h-28 overflow-auto p-2 text-destructive">
          {messages.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
        </div>
      )}
      <div
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden bg-background text-body-md",
          editorClassName,
        )}
      >
        <EditorBoundary
          fallback={
            <Textarea
              aria-label={ariaLabel}
              value={code}
              onChange={(event) => handleChange(event.target.value)}
              onFocus={handleFocus}
              onBlur={handleBlur}
              className="h-full"
            />
          }
        >
          <CodeMirror
            value={code}
            onChange={handleChange}
            onFocus={handleFocus}
            onBlur={handleBlur}
            theme={codeMirrorTheme}
            extensions={extensions}
            basicSetup={false}
            height="100%"
            className="h-full"
          />
        </EditorBoundary>
      </div>
    </fieldset>
  )
}
