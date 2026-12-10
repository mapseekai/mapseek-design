import { Component, type ReactNode } from "react"
import { Textarea } from "../../components/textarea"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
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
    { tag: tags.string, color: "var(--cat-2)" },
    { tag: tags.number, color: "var(--cat-3)" },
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
  const [code, setCode] = useState(() => formatJsonValue(value))
  const [isFocused, setIsFocused] = useState(false)
  const isFocusedRef = useRef(false)
  const formattedValueRef = useRef(code)
  const pendingFormattedValueRef = useRef<string | null>(null)

  const formattedValue = useMemo(() => formatJsonValue(value), [value])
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
        const syntax = jsonParseLinter()(view)
        if (syntax.length) return syntax
        const messages = validate?.(JSON.parse(view.state.doc.toString())) ?? []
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
      EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
    ],
    [theme, validate, ariaLabel],
  )
  const messages = useMemo(() => {
    try {
      return validate?.(JSON.parse(code)) ?? []
    } catch (error) {
      return [error instanceof Error ? error.message : String(error)]
    }
  }, [code, validate])
  const messageKey = JSON.stringify(messages)
  useEffect(() => {
    onValidationChange?.(messages)
  }, [messageKey, onValidationChange])

  const codeMirrorTheme = theme === "app" ? "none" : theme

  useEffect(() => {
    isFocusedRef.current = isFocused
  }, [isFocused])

  useEffect(() => {
    if (formattedValueRef.current === formattedValue) {
      return
    }

    formattedValueRef.current = formattedValue
    pendingFormattedValueRef.current = formattedValue

    if (isFocused) {
      return
    }

    queueMicrotask(() => {
      if (isFocusedRef.current || formattedValueRef.current !== formattedValue) {
        return
      }

      pendingFormattedValueRef.current = null
      setCode((currentCode) => (currentCode === formattedValue ? currentCode : formattedValue))
    })
  }, [formattedValue, isFocused])

  useEffect(() => {
    if (isFocused || pendingFormattedValueRef.current === null) {
      return
    }

    const pendingFormattedValue = pendingFormattedValueRef.current
    queueMicrotask(() => {
      if (isFocusedRef.current || formattedValueRef.current !== pendingFormattedValue) {
        return
      }

      pendingFormattedValueRef.current = null
      setCode((currentCode) =>
        currentCode === pendingFormattedValue ? currentCode : pendingFormattedValue,
      )
    })
  }, [isFocused])

  const handleChange = useCallback(
    (nextCode: string) => {
      setCode(nextCode)

      try {
        onChange(JSON.parse(nextCode))
      } catch {
        // Keep invalid in-progress JSON visible until the user fixes it.
      }
    },
    [onChange],
  )

  const handleFocus = useCallback(() => {
    setIsFocused(true)
    onFocus?.()
  }, [onFocus])

  const handleBlur = useCallback(() => {
    setIsFocused(false)
    onBlur?.()
  }, [onBlur])

  return (
    <div
      className={cn(
        "relative flex h-[360px] max-h-full min-h-0 w-full flex-col overflow-hidden border border-input bg-background",
        withScroll && "h-full",
        className,
      )}
      data-wd-key="json-editor"
      role="group"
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
    </div>
  )
}
