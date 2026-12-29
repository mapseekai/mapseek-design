import { autocompletion } from "@codemirror/autocomplete"
import { defaultKeymap, history, historyKeymap, isolateHistory } from "@codemirror/commands"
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
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type ViewUpdate,
} from "@codemirror/view"
import { tags } from "@lezer/highlight"
import CodeMirror, { ExternalChange } from "@uiw/react-codemirror"
import stringifyPretty from "json-stringify-pretty-compact"
import {
  Component,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import { Textarea } from "../../components/textarea"
import { cn } from "../../lib/utils"
import { createEchoTracker } from "./echo-tracker"
import "./json-editor.css"

type BuiltInJsonEditorTheme = "app" | "light" | "dark" | "none"

export type JsonEditorTheme = BuiltInJsonEditorTheme | Extension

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
  initialText?: string
  onTextEdit?(text: string, invalid: boolean): void
  onValidationChange?(messages: string[]): void
}

const jsonEditorStructureTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontFamily: "var(--font-mono)",
    fontSize: "var(--body-md-font-size, 14px)",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.5",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "8px 0",
  },
  ".cm-line": {
    padding: "0 12px 0 8px",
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
  "&.cm-focused": {
    outline: "none",
  },
  // CodeMirror decorates the initial cursor line even before the editor receives focus.
  "&:not(.cm-focused) .cm-activeLine, &:not(.cm-focused) .cm-activeLineGutter": {
    backgroundColor: "transparent",
  },
})

const jsonEditorColorSpec = {
  "&": {
    backgroundColor: "var(--json-editor-background)",
    color: "var(--json-editor-foreground)",
  },
  ".cm-content": { caretColor: "var(--json-editor-foreground)" },
  ".cm-gutters": {
    backgroundColor: "var(--json-editor-muted)",
    color: "var(--json-editor-muted-foreground)",
    borderRight: "1px solid var(--json-editor-border)",
  },
  "&.cm-focused .cm-activeLine": { backgroundColor: "var(--json-editor-selection)" },
  "&.cm-focused .cm-activeLineGutter": {
    backgroundColor: "var(--json-editor-selection)",
    color: "var(--json-editor-foreground)",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "var(--json-editor-selection-mid)",
  },
  "&.cm-focused .cm-cursor": {
    borderLeftColor: "var(--json-editor-foreground)",
  },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--json-editor-selection-deep)",
    outline: "1px solid var(--json-editor-primary)",
  },
  ".cm-tooltip": {
    border: "1px solid var(--json-editor-border)",
    backgroundColor: "var(--json-editor-popover)",
    color: "var(--json-editor-popover-foreground)",
  },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--json-editor-selection)",
    color: "var(--json-editor-foreground)",
  },
  ".cm-diagnostic-error": {
    borderLeftColor: "var(--json-editor-destructive)",
  },
  ".cm-lintRange-error": {
    backgroundImage:
      "linear-gradient(45deg, transparent 65%, var(--json-editor-destructive) 80%, transparent 90%)",
  },
}

const jsonEditorColorTheme = EditorView.theme(jsonEditorColorSpec)
const darkJsonEditorColorTheme = EditorView.theme(jsonEditorColorSpec, { dark: true })

const jsonEditorHighlightStyle = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.propertyName, color: "var(--json-editor-cat-1)" },
    { tag: tags.string, color: "var(--json-editor-cat-2)" },
    { tag: tags.number, color: "var(--json-editor-cat-3)" },
    { tag: tags.bool, color: "var(--json-editor-cat-4)" },
    { tag: tags.null, color: "var(--json-editor-muted-foreground)" },
    { tag: tags.punctuation, color: "var(--json-editor-muted-foreground)" },
  ]),
)

const builtInThemeExtensions = {
  app: [jsonEditorColorTheme, jsonEditorHighlightStyle],
  light: [jsonEditorColorTheme, jsonEditorHighlightStyle],
  dark: [darkJsonEditorColorTheme, jsonEditorHighlightStyle],
  none: [],
} satisfies Record<BuiltInJsonEditorTheme, Extension>

function formatJsonValue(value: unknown, fullDocument: boolean) {
  // Avoid the compact formatter's repeated subtree serialization for whole styles.
  if (fullDocument) {
    return JSON.stringify(value ?? {}, null, 2).replace(
      /\[\n +([-+0-9.eE]+),\n +([-+0-9.eE]+)\n +\]/g,
      "[$1, $2]",
    )
  }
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

/** Observes parent mutations without serializing the prop again for each local edit. */
export function JsonEditor(props: JsonEditorProps) {
  const value = props.value === undefined ? {} : props.value
  let observed: string | undefined
  try {
    observed = JSON.stringify(value)
  } catch {
    // Non-JSON values cannot be displayed by either editor.
  }
  return (
    <JsonEditorField
      {...props}
      value={observed === undefined ? undefined : props.value}
      observed={observed ?? "{}"}
    />
  )
}

function JsonEditorField({
  observed,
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
  initialText,
  onTextEdit,
}: JsonEditorProps & { observed: string }) {
  const [code, setCode] = useState(() => initialText ?? formatJsonValue(value, fullDocument))
  const [isFocused, setIsFocused] = useState(false)
  const [echoes] = useState(createEchoTracker)
  const sync = useRef({
    value,
    observed,
    fullDocument,
    deferred: null as string | null,
    revision: 0,
    edited: false,
  })
  const titleId = useId()
  const labelledBy = title ? titleId : undefined
  const editorAriaLabel = title ? undefined : ariaLabel

  const themeName = typeof theme === "string" ? theme : "custom"
  const usesBuiltInPalette = themeName !== "none" && themeName !== "custom"
  const getValidation = useMemo(() => createJsonValidator(validate), [validate])
  const extensions = useMemo(
    () => [
      jsonEditorStructureTheme,
      history(),
      EditorState.transactionExtender.of((transaction) =>
        transaction.annotation(ExternalChange) ? { annotations: isolateHistory.of("full") } : null,
      ),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      lineNumbers(),
      highlightActiveLineGutter(),
      foldGutter(),
      indentOnInput(),
      bracketMatching(),
      autocompletion(),
      highlightSelectionMatches(),
      highlightActiveLine(),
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
      typeof theme === "string" ? builtInThemeExtensions[theme] : theme,
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of(
        labelledBy
          ? { "aria-labelledby": labelledBy, tabindex: "0" }
          : { "aria-label": ariaLabel, tabindex: "0" },
      ),
    ],
    [theme, getValidation, ariaLabel, labelledBy],
  )
  const { messages } = getValidation(code)
  const messageKey = JSON.stringify(messages)
  useEffect(() => {
    onValidationChange?.(JSON.parse(messageKey) as string[])
  }, [messageKey, onValidationChange])

  useEffect(() => {
    const state = sync.current
    const formatChanged = state.fullDocument !== fullDocument
    if (formatChanged || !Object.is(state.value, value) || state.observed !== observed) {
      const echo = formatChanged ? undefined : echoes.take(value, observed)
      if (echo) {
        // A delayed acknowledgement cannot cancel a newer external replacement.
        if (echo !== "replay" && echo.revision === state.revision) state.deferred = null
      } else if (formatChanged || state.observed !== observed) {
        state.revision++
        const invalidDraft = onTextEdit ? initialText !== undefined : isFocused && state.edited && messages.length > 0
        state.deferred = invalidDraft ? null : formatJsonValue(value, fullDocument)
      }
      state.value = value
      state.observed = observed
      state.fullDocument = fullDocument
    }
    if (!isFocused && state.deferred !== null) {
      setCode(state.deferred)
      state.edited = false
      state.deferred = null
    }
  }, [echoes, fullDocument, isFocused, messages.length, observed, value, initialText, onTextEdit])

  const handleChange = useCallback(
    (nextCode: string) => {
      sync.current.edited = true
      sync.current.deferred = null
      setCode(nextCode)
      const result = getValidation(nextCode)
      onTextEdit?.(nextCode, result.messages.length > 0)
      if (result.messages.length > 0) return
      echoes.record(result.value, sync.current.revision)
      onChange(result.value)
    },
    [echoes, getValidation, onChange, onTextEdit],
  )

  const handleUpdate = useCallback(
    (update: ViewUpdate) => {
      if (!update.docChanged || update.transactions.some((tr) => tr.annotation(ExternalChange)))
        return
      handleChange(update.state.doc.toString())
    },
    [handleChange],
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
    <fieldset
      className={cn(
        "relative m-0 flex h-90 max-h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border p-0",
        usesBuiltInPalette &&
          "border-(--json-editor-shell-border) bg-(--json-editor-background) text-(--json-editor-foreground)",
        withScroll && "h-full",
        className,
      )}
      data-wd-key="json-editor"
      data-json-editor-theme={themeName}
      aria-label={editorAriaLabel}
      aria-labelledby={labelledBy}
    >
      {title !== null ? (
        <div
          className={cn(
            "flex h-8 shrink-0 items-center border-b px-3",
            usesBuiltInPalette && "border-(--json-editor-border) bg-(--json-editor-muted)",
            headerClassName,
          )}
        >
          <span
            id={titleId}
            className={cn(
              "font-mono text-label-sm leading-none uppercase",
              usesBuiltInPalette && "text-(--json-editor-muted-foreground)",
              titleClassName,
            )}
          >
            {title}
          </span>
        </div>
      ) : null}
      {messages.length > 0 && (
        <div
          role="alert"
          className={cn(
            "max-h-28 overflow-auto p-2",
            usesBuiltInPalette ? "text-(--json-editor-destructive)" : "text-destructive",
          )}
        >
          {messages.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
        </div>
      )}
      <div
        className={cn(
          "relative min-h-0 flex-1 overflow-hidden text-body-md",
          usesBuiltInPalette && "bg-(--json-editor-background) text-(--json-editor-foreground)",
          editorClassName,
        )}
      >
        <EditorBoundary
          fallback={
            <Textarea
              aria-label={editorAriaLabel}
              aria-labelledby={labelledBy}
              aria-invalid={messages.length > 0}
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
            onUpdate={handleUpdate}
            onFocus={handleFocus}
            onBlur={handleBlur}
            theme="none"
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
